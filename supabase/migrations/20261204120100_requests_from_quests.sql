-- F11d: pedir información desde el «???» de una misión del diario (REQ-01c, REQ-04, REQ-08).
--
-- El jugador manda la partida y la misión, que ya tiene; la base sabe a qué página apunta. Nunca le devuelve el
-- id ni el título de esa página mientras no la vea. El GM ve de qué misión salió. Una misión oculta, descartada,
-- de otra partida o que no existe responden todas lo mismo (P0002): no se filtra su existencia.

alter table public.knowledge_requests
  add column source_quest_id uuid references public.quests (id) on delete set null;
create index knowledge_requests_source_quest_idx on public.knowledge_requests (source_quest_id)
  where source_quest_id is not null;

-- La misión, si quien pregunta la ve hoy en el diario de esa partida (mismas reglas que get_quest_diary); si no,
-- null. Es para jugadores: no mira «ver como».
create function public.player_quest(p_playthrough_id uuid, p_quest_id uuid)
returns public.quests
language sql
stable
security definer
set search_path = ''
as $$
  select q
  from public.playthroughs pt
  join public.campaigns c on c.id = pt.campaign_id
  join public.playthrough_quests pq on pq.playthrough_id = pt.id
  join public.quests q on q.id = pq.quest_id
  where pt.id = p_playthrough_id and q.id = p_quest_id
    and pt.world_id = any (public.my_world_ids())
    and pt.deleted_at is null and c.deleted_at is null
    and pq.status not in ('hidden', 'discarded')
    and exists (select 1 from public.participations pa
                where pa.playthrough_id = pt.id and pa.id = any (public.my_participation_ids()::uuid[]))
    and (q.expansion_id is null
         or exists (select 1 from public.playthrough_expansions pe
                    where pe.playthrough_id = pt.id and pe.expansion_id = q.expansion_id and pe.active));
$$;

create function public.request_from_quest(
  p_playthrough_id uuid,
  p_quest_id uuid,
  p_message text,
  p_evidence_page_ids uuid[] default '{}'
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_world uuid;
  v_quest public.quests;
  v_part uuid;
  v_message text := btrim(coalesce(p_message, ''));
  v_evidence uuid[] := coalesce(array(select distinct unnest(p_evidence_page_ids)), '{}');
  v_id uuid;
begin
  select q.world_id into v_world from public.quests q where q.id = p_quest_id;
  if v_world = any (public.my_gm_world_ids()) then
    raise exception 'Solo los jugadores piden información' using errcode = '42501';
  end if;
  -- Misión oculta, descartada, de otra partida, sin página o con una página que ya ve: la misma respuesta
  v_quest := public.player_quest(p_playthrough_id, p_quest_id);
  if v_quest.id is null or not exists (
       select 1 from public.pages p
       where p.id = v_quest.page_id and p.world_id = v_quest.world_id and p.deleted_at is null
         and not public.timeline_sees(p.eff_visibility, p.eff_visible_to, p.owner_user_id,
                                      public.my_participation_ids()::uuid[], v_user)) then
    raise exception 'quest not found' using errcode = 'P0002';
  end if;
  -- Con el personaje que juega en esa partida (el elegido, si es de ella)
  select pa.id into v_part
  from public.participations pa
  where pa.playthrough_id = p_playthrough_id and pa.id = any (public.my_participation_ids()::uuid[])
  order by (pa.id = public.my_active_participation(v_quest.world_id)) desc, pa.id
  limit 1;
  if v_part is null then
    raise exception 'no_active' using errcode = 'P0001', hint = 'Elige con qué personaje juegas.';
  end if;
  if char_length(v_message) not between 1 and 1000 then
    raise exception 'La solicitud necesita un motivo' using errcode = '22023';
  end if;
  if cardinality(v_evidence) > 5 or exists (
       select 1 from unnest(v_evidence) as e(id)
       where not public.is_my_journal_entry(e.id)
          or not exists (select 1 from public.pages p
                         where p.id = e.id and p.journal_participation_id = v_part)) then
    raise exception 'Las pruebas tienen que ser entradas de tu diario' using errcode = '22023';
  end if;

  -- Sin «ya lo pediste» (diría si dos «???» son la misma página). Sí cuenta para el máximo.
  perform pg_advisory_xact_lock(hashtext('knowledge_requests:' || v_user::text || ':' || v_quest.world_id::text));
  if (select count(*) from public.knowledge_requests r
      where r.requester_user_id = v_user and r.world_id = v_quest.world_id and r.status = 'pending')
     >= public.max_pending_requests() then
    raise exception 'too_many' using errcode = 'P0001',
      hint = 'Tienes 5 solicitudes pendientes: espera a que el GM responda o retira alguna.';
  end if;

  insert into public.knowledge_requests (world_id, participation_id, requester_user_id, page_id,
                                         source_quest_id, message, evidence_page_ids)
  values (v_quest.world_id, v_part, v_user, v_quest.page_id, v_quest.id, v_message, v_evidence)
  returning id into v_id;
  return v_id;
end;
$$;

-- Mis solicitudes: además, el título de la misión, solo si hoy la veo
drop function public.my_knowledge_requests(uuid);
create function public.my_knowledge_requests(p_world_id uuid)
returns table (
  id uuid,
  status public.request_status,
  message text,
  gm_message text,
  created_at timestamptz,
  resolved_at timestamptz,
  participation_label text,
  page_id uuid,
  page_title text,
  source_snippet text,
  evidence jsonb,
  source_event text,
  source_quest text
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.status, r.message, r.gm_message, r.created_at, r.resolved_at,
         c.name || ' · ' || pt.name,
         case when vp.id is not null then r.page_id end,
         vp.title,
         (select nullif(left(public.block_plain_text(b.content, b.world_id), 200), '')
          from public.blocks b
          where b.id = r.source_block_id and b.deleted_at is null and public.page_is_live(b.page_id)
            and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)),
         coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title) order by e.title)
                   from public.pages e
                   where e.id = any (r.evidence_page_ids) and e.deleted_at is null
                     and public.can_see(e.world_id, e.eff_visibility, e.eff_visible_to, e.owner_user_id)),
                  '[]'),
         case when r.source_event_id is not null then (public.player_event(r.source_event_id)).title end,
         case when r.source_quest_id is not null
              then (public.player_quest(pa.playthrough_id, r.source_quest_id)).title end
  from public.knowledge_requests r
  join public.participations pa on pa.id = r.participation_id
  join public.characters c on c.id = pa.character_id
  join public.playthroughs pt on pt.id = pa.playthrough_id
  -- si se pidió desde un "???" a un bloque, también hay que ver ese bloque (si no, el título de
  -- la página diría dónde está el secreto)
  left join lateral (
    select p.id, p.title from public.pages p
    where p.id = r.page_id and p.deleted_at is null
      and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)
      and (r.target_block_id is null or exists (
            select 1 from public.blocks tb
            where tb.id = r.target_block_id and tb.deleted_at is null
              and public.can_see(tb.world_id, tb.eff_visibility, tb.eff_visible_to, tb.eff_owner_user_id)))
  ) vp on true
  where r.world_id = p_world_id and r.requester_user_id = (select auth.uid())
  order by (r.status = 'pending') desc, r.created_at desc;
$$;

-- La bandeja del GM: además, la misión de origen
drop function public.gm_knowledge_requests(uuid);
create function public.gm_knowledge_requests(p_world_id uuid)
returns table (
  id uuid,
  status public.request_status,
  message text,
  gm_message text,
  created_at timestamptz,
  resolved_at timestamptz,
  participation_label text,
  player_name text,
  page_id uuid,
  page_title text,
  source_event text,
  source_quest text
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.status, r.message, r.gm_message, r.created_at, r.resolved_at,
         c.name || ' · ' || pt.name, pr.display_name, p.id, p.title, ev.title, qu.title
  from public.knowledge_requests r
  join public.participations pa on pa.id = r.participation_id
  join public.characters c on c.id = pa.character_id
  join public.playthroughs pt on pt.id = pa.playthrough_id
  join public.pages p on p.id = r.page_id
  left join public.profiles pr on pr.id = r.requester_user_id
  left join public.timeline_events ev on ev.id = r.source_event_id
  left join public.quests qu on qu.id = r.source_quest_id
  where r.world_id = p_world_id and p_world_id = any (public.my_gm_world_ids())
  order by (r.status = 'pending') desc, r.created_at desc;
$$;

-- REQ-08: de dónde salió la solicitud: {event_title} desde la línea de tiempo, {quest_title} desde una misión;
-- si no, el bloque
create or replace function public.knowledge_request_source(p_request_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select jsonb_build_object('event_title', ev.title)
     from public.timeline_events ev where ev.id = r.source_event_id),
    (select jsonb_build_object('quest_title', qu.title)
     from public.quests qu where qu.id = r.source_quest_id),
    (select jsonb_build_object('page_id', p.id, 'page_title', p.title,
                               'text', left(public.block_plain_text(b.content, b.world_id), 300))
     from public.blocks b join public.pages p on p.id = b.page_id
     where b.id = r.source_block_id))
  from public.knowledge_requests r
  where r.id = (public.gm_request(p_request_id)).id;
$$;

revoke all on function public.player_quest(uuid, uuid) from public, anon, authenticated;
revoke all on function public.request_from_quest(uuid, uuid, text, uuid[]),
  public.my_knowledge_requests(uuid), public.gm_knowledge_requests(uuid)
  from public, anon;
grant execute on function public.request_from_quest(uuid, uuid, text, uuid[]),
  public.my_knowledge_requests(uuid), public.gm_knowledge_requests(uuid)
  to authenticated;
