-- Notas compartidas: aviso en la campana y «pasar la nota a la capa de la partida» (aprobado por el
-- dueño 2026-12-21).
--
-- El aviso guarda solo ids (NOTIF-04). Al LEERLO se comprueba que la nota siga compartida con quien
-- pregunta y que vea la página: si no, el aviso no sale ni cuenta. Quien comparte no se entera de
-- que el otro no ve la página.

alter table public.notifications
  add column note_id uuid references public.page_player_notes (id) on delete cascade;
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('knowledge_request', 'request_resolved', 'revealed', 'note_shared'));

-- Una nota avisa una sola vez a cada persona: dejar de compartir y volver a compartir no insiste
create unique index notifications_note_idx on public.notifications (user_id, note_id)
  where kind = 'note_shared';
create index notifications_note_id_idx on public.notifications (note_id) where note_id is not null;

create function public.notify_note_shared()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (world_id, user_id, kind, page_id, note_id)
  select distinct new.world_id, c.player_user_id, 'note_shared', new.page_id, new.id
  from public.participations pa
  join public.characters c on c.id = pa.character_id
  where pa.id = any (new.shared_with)
    and (tg_op = 'INSERT' or not (pa.id = any (old.shared_with)))
    and c.player_user_id is not null and c.player_user_id <> new.author_user_id
  on conflict (user_id, note_id) where kind = 'note_shared' do nothing;
  return null;
end;
$$;

create trigger page_player_notes_notify_shared
  after insert or update of shared_with on public.page_player_notes
  for each row execute function public.notify_note_shared();

revoke all on function public.notify_note_shared() from public, anon, authenticated;

create or replace function public.my_notifications(p_world_id uuid, p_limit integer default 30)
returns table (
  id uuid,
  kind text,
  created_at timestamptz,
  read boolean,
  -- el destino al pulsar (solo si lo veo)
  request_id uuid,
  page_id uuid,
  -- piezas del texto: título de la página (null = "???"), quién y el estado
  page_title text,
  who text,
  status public.request_status
)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.kind, n.created_at, n.read_at is not null,
         n.request_id,
         vp.id,
         vp.title,
         case n.kind when 'knowledge_request' then c.name || ' · ' || pt.name
                     when 'note_shared' then sn.author end,
         r.status
  from public.notifications n
  left join public.knowledge_requests r on r.id = n.request_id
  left join public.participations pa on pa.id = r.participation_id
  left join public.characters c on c.id = pa.character_id
  left join public.playthroughs pt on pt.id = pa.playthrough_id
  left join lateral (
    select p.id, p.title from public.pages p
    where p.id = coalesce(n.page_id, r.page_id) and p.world_id = n.world_id
      and (n.world_id = any (public.my_gm_world_ids())
           or (p.deleted_at is null
               and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)
               -- una solicitud desde un "???" a un bloque: también hay que ver ese bloque
               and (r.target_block_id is null or exists (
                     select 1 from public.blocks tb
                     where tb.id = r.target_block_id and tb.deleted_at is null
                       and public.can_see(tb.world_id, tb.eff_visibility, tb.eff_visible_to,
                                          tb.eff_owner_user_id)))))
  ) vp on true
  -- la nota, solo si sigue compartida conmigo
  left join lateral (
    select ac.name as author
    from public.page_player_notes pn
    join public.participations ap on ap.id = pn.participation_id
    join public.characters ac on ac.id = ap.character_id
    where pn.id = n.note_id and pn.shared_with && public.my_participation_ids()
  ) sn on true
  where n.user_id = (select auth.uid()) and n.world_id = p_world_id
    -- "nueva información" o una nota de algo que ya no veo: no se muestra
    and (n.kind not in ('revealed', 'note_shared') or vp.id is not null)
    and (n.kind <> 'note_shared' or sn.author is not null)
  order by n.created_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 100);
$$;

-- El GM suma el texto de una nota a la capa de ESA partida. La nota queda como está. Si la capa no
-- existe nace oculta; si existe conserva quién la ve. Repetirlo no duplica el texto.
create function public.add_note_to_layer(p_note_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  n public.page_player_notes;
  l public.page_layers;
  v_body text;
begin
  select * into n from public.page_player_notes where id = p_note_id;
  if n.id is null or not coalesce(n.world_id = any (public.my_gm_world_ids()), false) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select * into l from public.page_layers
  where page_id = n.page_id and playthrough_id = n.playthrough_id for update;
  if l.id is not null and strpos(l.body, n.body) > 0 then
    return l.id;
  end if;
  v_body := case when btrim(coalesce(l.body, '')) = '' then n.body
                 else rtrim(l.body) || E'\n\n' || n.body end;
  if char_length(v_body) > 8000 then
    raise exception 'Límite alcanzado' using errcode = '54000';
  end if;
  return public.save_page_layer(n.page_id, 'playthrough', n.playthrough_id, v_body);
end;
$$;

revoke execute on function public.add_note_to_layer(uuid) from public, anon;
grant execute on function public.add_note_to_layer(uuid) to authenticated;
