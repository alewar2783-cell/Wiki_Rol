-- F11d (misiones): biblioteca de misiones por campaña, enlaces entre ellas y el estado de cada una en cada partida.
--
-- Solo el GM lee y escribe las tres tablas. Un jugador lee con get_quest_diary, que ya filtra lo revelado de SUS
-- partidas: nunca recibe misiones ocultas ni descartadas, de otra partida, de una campaña o partida en la papelera,
-- las fechas sugeridas, enlaces con una punta sin revelar, ni el id o el título de una página que no ve.
-- Sin fila en playthrough_quests = misión «oculta» (no se crean filas solas). Migración aditiva, salvo que reemplaza audit_row (una línea más, para no
-- anotar la página de una misión en el historial de esa página) y, en la segunda migración, tres funciones de
-- solicitudes (cada una gana una columna o una rama).

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------
create table public.quests (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  campaign_id uuid not null,
  title text not null check (length(btrim(title)) between 1 and 120),
  page_id uuid,
  requirements text not null default '' check (char_length(requirements) <= 1000),
  rewards text not null default '' check (char_length(rewards) <= 1000),
  suggested_start_day bigint check (abs(suggested_start_day) <= 1000000000000),
  suggested_end_day bigint check (abs(suggested_end_day) <= 1000000000000),
  expansion_id uuid,
  position text not null default 'a0' collate "C",
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- una ventana necesita inicio, y el fin no puede ser anterior
  check (suggested_end_day is null or (suggested_start_day is not null and suggested_end_day >= suggested_start_day)),
  unique (id, world_id),
  foreign key (campaign_id, world_id) references public.campaigns (id, world_id) on delete cascade,
  foreign key (page_id, world_id) references public.pages (id, world_id) on delete set null (page_id),
  foreign key (expansion_id, world_id) references public.expansions (id, world_id)
    on delete set null (expansion_id)
);

create table public.quest_links (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  from_quest_id uuid not null,
  to_quest_id uuid not null,
  kind text not null check (kind in ('unlocks', 'requires')),
  check (from_quest_id <> to_quest_id),
  unique (from_quest_id, to_quest_id, kind),
  foreign key (from_quest_id, world_id) references public.quests (id, world_id) on delete cascade,
  foreign key (to_quest_id, world_id) references public.quests (id, world_id) on delete cascade
);

create table public.playthrough_quests (
  playthrough_id uuid not null,
  quest_id uuid not null,
  world_id uuid not null references public.worlds (id) on delete cascade,
  status text not null default 'hidden'
    check (status in ('hidden', 'available', 'active', 'completed', 'failed', 'discarded')),
  timeline_event_id uuid references public.timeline_events (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (playthrough_id, quest_id),
  foreign key (playthrough_id, world_id) references public.playthroughs (id, world_id) on delete cascade,
  foreign key (quest_id, world_id) references public.quests (id, world_id) on delete cascade
);

create index quests_campaign_idx on public.quests (campaign_id, position);
create index quests_page_idx on public.quests (page_id) where page_id is not null;
create index quests_expansion_idx on public.quests (expansion_id) where expansion_id is not null;
create index quest_links_from_idx on public.quest_links (from_quest_id);
create index quest_links_to_idx on public.quest_links (to_quest_id);
create index quest_links_world_idx on public.quest_links (world_id);
create index playthrough_quests_quest_idx on public.playthrough_quests (quest_id);
create index playthrough_quests_event_idx on public.playthrough_quests (timeline_event_id)
  where timeline_event_id is not null;
create index playthrough_quests_world_idx on public.playthrough_quests (world_id);

create trigger quests_set_updated_at before update on public.quests
  for each row execute function public.set_updated_at();
create trigger playthrough_quests_set_updated_at before update on public.playthrough_quests
  for each row execute function public.set_updated_at();
create trigger quests_audit after insert or update or delete on public.quests
  for each row execute function public.audit_row();
create trigger quest_links_audit after insert or update or delete on public.quest_links
  for each row execute function public.audit_row();
create trigger playthrough_quests_audit after insert or update or delete on public.playthrough_quests
  for each row execute function public.audit_row('playthrough_id', 'quest_id');

comment on table public.quests is
  'Misiones de una campaña (F11d). Solo el GM las lee; los jugadores leen con get_quest_diary.';
comment on table public.playthrough_quests is
  'Estado de cada misión en cada partida (F11d). Sin fila = oculta. Solo el GM; se escribe con set_quest_status.';

-- audit_row, igual que en 20261202120000, salvo que una misión tampoco queda en el historial de su página: sus cambios
-- la marcarían «sin guardar» y compactar un punto podría borrarlos.
create or replace function public.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_row_id text;
  v_world uuid;
  v_page uuid;
  v_actor uuid := (select auth.uid());
  v_batch uuid;
  v_via text := 'web';
  v_header text;
  v_existing bigint;
  v_key text;
begin
  -- Clave de la fila
  if tg_nargs = 0 then
    v_row_id := v_row ->> 'id';
  else
    v_row_id := '';
    foreach v_key in array tg_argv loop
      v_row_id := v_row_id || case when v_row_id = '' then '' else ':' end || coalesce(v_row ->> v_key, '');
    end loop;
  end if;

  -- Mundo (las tablas de contenido tienen world_id; en worlds es su propio id)
  v_world := case
    when tg_table_name = 'worlds' then (v_row ->> 'id')::uuid
    else nullif(v_row ->> 'world_id', '')::uuid
  end;
  -- Página (para el historial de cada página)
  v_page := case
    when tg_table_name = 'pages' then (v_row ->> 'id')::uuid
    -- F11b/F11d: el enlace de un evento o de una misión no es contenido de la página (no la deja «sin guardar»)
    when tg_table_name in ('timeline_events', 'quests') then null
    else nullif(v_row ->> 'page_id', '')::uuid
  end;

  -- FP.3: al borrar un mundo de verdad, sus filas se van en cascada y el mundo ya no
  -- existe. Su historial se borra con él, así que no hay nada que anotar.
  if tg_op = 'DELETE' and v_world is not null
     and not exists (select 1 from public.worlds w where w.id = v_world) then
    return null;
  end if;

  -- Lote: solo se acepta si existe y es del mismo usuario (la cabecera se puede falsificar)
  v_header := nullif(current_setting('request.headers', true), '')::json ->> 'x-batch-id';
  if v_header is not null and v_header ~ '^[0-9a-f-]{36}$' then
    select b.id, b.via into v_batch, v_via
    from public.change_batches b
    where b.id = v_header::uuid and b.actor_user_id is not distinct from v_actor;
    v_via := coalesce(v_via, 'web');
  end if;

  -- AUDIT-08: dentro de un mismo lote, varios cambios seguidos a la misma fila
  -- se juntan en una sola entrada (primer "antes", último "después").
  if tg_op = 'UPDATE' and v_batch is not null then
    select a.id into v_existing
    from public.audit_log a
    where a.batch_id = v_batch and a.table_name = tg_table_name and a.row_id = v_row_id
      and a.op in ('insert', 'update')
    order by a.id desc
    limit 1;
    if v_existing is not null then
      update public.audit_log set new_row = v_new, at = now() where id = v_existing;
      return null;
    end if;
  end if;

  insert into public.audit_log
    (world_id, page_id, batch_id, actor_user_id, via, table_name, row_id, op, old_row, new_row)
  values
    (v_world, v_page, v_batch, v_actor, v_via, tg_table_name, v_row_id, lower(tg_op), v_old, v_new);
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Reglas y límites (se bloquea la campaña: dos altas a la vez no se cuelan)
-- ---------------------------------------------------------------------------
create function public.quests_check_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.campaigns c where c.id = new.campaign_id for no key update;
  if (select count(*) from public.quests q where q.campaign_id = new.campaign_id) >= 200 then
    raise exception 'Una campaña tiene como máximo 200 misiones' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger quests_before_insert_check_limit
  before insert on public.quests
  for each row execute function public.quests_check_limit();

-- La campaña de una misión no cambia (no se concede update sobre campaign_id), pero se vigila igual
create function public.quests_check_campaign_frozen()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.campaign_id is distinct from old.campaign_id or new.world_id is distinct from old.world_id then
    raise exception 'Una misión no cambia de campaña' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger quests_before_update_check_campaign
  before update on public.quests
  for each row execute function public.quests_check_campaign_frozen();

-- Un enlace une misiones de la MISMA campaña; máximo 400 por campaña
create function public.quest_links_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from uuid;
  v_to uuid;
begin
  select q.campaign_id into v_from from public.quests q where q.id = new.from_quest_id;
  select q.campaign_id into v_to from public.quests q where q.id = new.to_quest_id;
  if v_from is null or v_to is null or v_from <> v_to then
    raise exception 'Las dos misiones de un enlace tienen que ser de la misma campaña' using errcode = '23514';
  end if;
  perform 1 from public.campaigns c where c.id = v_from for no key update;
  if (select count(*) from public.quest_links l
      join public.quests q on q.id = l.from_quest_id
      where q.campaign_id = v_from) >= 400 then
    raise exception 'Una campaña tiene como máximo 400 enlaces entre misiones' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger quest_links_before_insert_check
  before insert on public.quest_links
  for each row execute function public.quest_links_check();

-- Una misión solo tiene estado en las partidas de SU campaña
create function public.playthrough_quests_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1
                 from public.quests q
                 join public.playthroughs pt on pt.campaign_id = q.campaign_id
                 where q.id = new.quest_id and pt.id = new.playthrough_id) then
    raise exception 'Esa misión no es de la campaña de esa partida' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger playthrough_quests_before_write_check
  before insert or update of playthrough_id, quest_id on public.playthrough_quests
  for each row execute function public.playthrough_quests_check();

-- ---------------------------------------------------------------------------
-- RLS y permisos: solo el GM del mundo lee y escribe las tablas
-- ---------------------------------------------------------------------------
alter table public.quests enable row level security;
alter table public.quest_links enable row level security;
alter table public.playthrough_quests enable row level security;

create policy quests_gm on public.quests for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy quest_links_gm on public.quest_links for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy playthrough_quests_gm on public.playthrough_quests for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

revoke all on public.quests, public.quest_links, public.playthrough_quests from public, anon, authenticated;
grant select, delete on public.quests, public.quest_links, public.playthrough_quests to authenticated;
grant insert (id, world_id, campaign_id, title, page_id, requirements, rewards, suggested_start_day,
              suggested_end_day, expansion_id, position)
  on public.quests to authenticated;
grant update (title, page_id, requirements, rewards, suggested_start_day, suggested_end_day, expansion_id, position)
  on public.quests to authenticated;
grant insert (id, world_id, from_quest_id, to_quest_id, kind) on public.quest_links to authenticated;
-- el estado de una misión en una partida solo se escribe con set_quest_status

-- ---------------------------------------------------------------------------
-- Escribir el estado (solo el GM; estilo de errores de set_playthrough_today)
-- ---------------------------------------------------------------------------
create function public.set_quest_status(
  p_playthrough_id uuid,
  p_quest_id uuid,
  p_status text,
  p_event_id uuid default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_pt public.playthroughs;
  v_quest public.quests;
begin
  select pt.* into v_pt
  from public.playthroughs pt
  join public.campaigns c on c.id = pt.campaign_id
  where pt.id = p_playthrough_id and pt.deleted_at is null and c.deleted_at is null;
  if v_pt.id is null then
    raise exception 'Esa partida no existe' using errcode = '22023';
  end if;
  if not (v_pt.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM cambia el estado de una misión' using errcode = '42501';
  end if;
  select * into v_quest from public.quests q where q.id = p_quest_id;
  if v_quest.id is null or v_quest.campaign_id <> v_pt.campaign_id then
    raise exception 'Esa misión no es de la campaña de esa partida' using errcode = '22023';
  end if;
  if p_status is null or p_status not in ('hidden', 'available', 'active', 'completed', 'failed', 'discarded') then
    raise exception 'Ese estado no existe' using errcode = '22023';
  end if;
  if p_event_id is not null and not exists (
       select 1 from public.timeline_events e where e.id = p_event_id and e.world_id = v_pt.world_id) then
    raise exception 'Ese evento no es de este mundo' using errcode = '22023';
  end if;

  insert into public.playthrough_quests (playthrough_id, quest_id, world_id, status, timeline_event_id)
  values (v_pt.id, v_quest.id, v_pt.world_id, p_status, p_event_id)
  on conflict (playthrough_id, quest_id) do update
    set status = excluded.status,
        timeline_event_id = coalesce(excluded.timeline_event_id, public.playthrough_quests.timeline_event_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Leer: el diario de misiones del jugador
-- ---------------------------------------------------------------------------
-- [{playthroughId, playthroughName, campaignName, quests: [{id, title, status, requirements, rewards,
--   page: {id,title,icon} | {hidden:true} | null, links: [{kind, otherId, direction, otherTitle}]}]}]
-- Solo las partidas donde participa (o a las que «ve como» el GM) y solo lo revelado. El GM sin «ver como» no usa
-- el diario (lee las tablas): recibe [].
create function public.get_quest_diary(p_world_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_parts uuid[];
  v_user uuid;
  v_result jsonb;
begin
  perform public.apply_view_as(p_world_id, p_as_participation);
  if p_world_id is null or not (p_world_id = any (public.my_world_ids())) then
    return '[]';
  end if;
  if public.acts_as_gm(p_world_id) then
    return '[]';
  end if;
  if p_world_id = any (public.my_gm_world_ids()) then -- el GM «viendo como»
    v_parts := public.view_as_parts(p_world_id);
    v_user := public.view_as_user(p_world_id);
  else
    v_parts := public.my_participation_ids();
    v_user := (select auth.uid());
  end if;

  with pts as (
    select pt.id, pt.name, c.name as campaign_name, c.position as cpos
    from public.playthroughs pt
    join public.campaigns c on c.id = pt.campaign_id
    where pt.world_id = p_world_id and pt.deleted_at is null and c.deleted_at is null
      and exists (select 1 from public.participations pa
                  where pa.playthrough_id = pt.id and pa.id = any (v_parts))
  ),
  rev as (
    select pts.id as pt_id, q.id, q.title, q.requirements, q.rewards, q.page_id, q.position, pq.status
    from pts
    join public.playthrough_quests pq on pq.playthrough_id = pts.id
    join public.quests q on q.id = pq.quest_id
    where pq.status not in ('hidden', 'discarded')
      and (q.expansion_id is null
           or exists (select 1 from public.playthrough_expansions pe
                      where pe.playthrough_id = pts.id and pe.expansion_id = q.expansion_id and pe.active))
  )
  select coalesce(jsonb_agg(
           jsonb_build_object(
             'playthroughId', pts.id, 'playthroughName', pts.name, 'campaignName', pts.campaign_name,
             'quests', (
               select jsonb_agg(
                 jsonb_build_object(
                   'id', rv.id, 'title', rv.title, 'status', rv.status,
                   'requirements', rv.requirements, 'rewards', rv.rewards,
                   -- de una página que no se ve no viajan ni el id ni el título
                   'page', (select case
                              when p.id is null or p.deleted_at is not null then null
                              when public.timeline_sees(p.eff_visibility, p.eff_visible_to, p.owner_user_id,
                                                        v_parts, v_user)
                                then jsonb_build_object('id', p.id, 'title', p.title, 'icon', p.icon)
                              else jsonb_build_object('hidden', true)
                            end
                            from (select 1) one
                            left join public.pages p on p.id = rv.page_id),
                   -- un enlace llega solo si las dos puntas están reveladas en esta partida
                   'links', coalesce((
                     select jsonb_agg(
                              jsonb_build_object(
                                'kind', l.kind, 'otherId', o.id, 'otherTitle', o.title,
                                'direction', case when l.from_quest_id = rv.id then 'out' else 'in' end)
                              order by o.position, o.title, o.id, l.kind)
                     from public.quest_links l
                     join rev o on o.pt_id = rv.pt_id
                               and o.id = case when l.from_quest_id = rv.id then l.to_quest_id else l.from_quest_id end
                     where l.from_quest_id = rv.id or l.to_quest_id = rv.id), '[]'))
                 order by rv.position, rv.title, rv.id)
               from rev rv where rv.pt_id = pts.id))
           order by pts.cpos, pts.campaign_name, pts.name, pts.id), '[]')
  into v_result
  from pts
  where exists (select 1 from rev where rev.pt_id = pts.id);
  return v_result;
end;
$$;

revoke all on function public.quests_check_limit(), public.quests_check_campaign_frozen(),
  public.quest_links_check(), public.playthrough_quests_check() from public, anon, authenticated;
revoke all on function public.set_quest_status(uuid, uuid, text, uuid),
  public.get_quest_diary(uuid, uuid) from public, anon;
grant execute on function public.set_quest_status(uuid, uuid, text, uuid),
  public.get_quest_diary(uuid, uuid) to authenticated;
