-- DM invitados (A8b): los archivos de un mundo borrado del todo se pueden limpiar, y las tiradas de quien se va quedan.
-- Plan: docs/PLAN-DM-INVITADOS.md. Va después de 20261231250000 (`world_leftovers`).
--
--   · Los archivos no se borran con SQL: la base dice cuáles sobran y la app los borra con la sesión de quien era el
--     dueño o del administrador. Sin claves nuevas.
--   · Sobra solo lo que está en la carpeta de un mundo que ya no existe. Uno en la papelera o a medio restaurar existe.
--     Lo decide la política, archivo por archivo, en el momento de borrar.
--   · El administrador puede borrar los sobrantes de otro, pero no abrirlos.
--
-- Volver atrás: borrar las dos políticas y las tres funciones nuevas; recrear list_trashed_worlds, worlds_check_cap,
-- get_roll_log y get_session_report como estaban. Para volver a `on delete cascade` hay que decidir antes qué hacer con
-- las tiradas sin persona.

-- ---------------------------------------------------------------------------
-- Qué archivos sobran
-- ---------------------------------------------------------------------------
create function public.can_clean_file(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  -- Solo carpetas con forma de número de mundo: lo que no se reconoce no se toca
  select case when split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    not exists (select 1 from public.worlds w where w.id = split_part(p_name, '/', 1)::uuid)
    and (public.is_app_admin() or exists (
      select 1 from public.world_leftovers l
      where l.folder = split_part(p_name, '/', 1)::uuid and l.owner_id = (select auth.uid())))
  else false end;
$$;

-- Cuántos son y cuánto ocupan, para mostrarlo antes de borrar. A quien no tiene ninguno, `null`.
create function public.leftover_usage()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when count(*) > 0 then
    jsonb_build_object('files', count(*), 'bytes', coalesce(sum((o.metadata ->> 'size')::bigint), 0)) end
  from storage.objects o
  where o.bucket_id = 'world-assets' and public.can_clean_file(o.name);
$$;

-- Los próximos 1000 para borrar; con `p_world_id`, solo los de ese mundo
create function public.leftover_files(p_world_id uuid default null)
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select o.name from storage.objects o
  where o.bucket_id = 'world-assets' and public.can_clean_file(o.name)
    and (p_world_id is null or split_part(o.name, '/', 1) = p_world_id::text)
  order by o.name limit 1000;
$$;

create policy world_assets_delete_leftover on storage.objects for delete to authenticated
  using (bucket_id = 'world-assets' and public.can_clean_file(name));
-- El almacenamiento pide poder ver lo que se borra. Al administrador, solo mientras borra: así no abre lo de otro DM.
create policy world_assets_select_leftover on storage.objects for select to authenticated
  using (bucket_id = 'world-assets' and public.can_clean_file(name)
         and (current_setting('storage.operation', true) like 'storage.object.delete%'
              or not (select public.is_app_admin())));

-- El número de un mundo borrado no se vuelve a usar: quien lo conoce se quedaría con los archivos que dejó
create or replace function public.worlds_check_cap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- A nombre de otra persona no contesta nada sobre ella: lo rechaza la política
  if new.owner_id = (select auth.uid()) then
    if exists (select 1 from public.world_leftovers l where l.folder = new.id)
       or exists (select 1 from storage.objects o
                  where o.bucket_id = 'world-assets' and split_part(o.name, '/', 1) = new.id::text) then
      raise exception 'Ese número de mundo ya se usó' using errcode = '42501';
    end if;
    perform public.check_world_cap(new.owner_id);
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- La papelera dice cuántos archivos se van con cada mundo
-- ---------------------------------------------------------------------------
drop function public.list_trashed_worlds();
create function public.list_trashed_worlds()
returns table (id uuid, name text, deleted_at timestamptz, purge_at timestamptz, files bigint, bytes bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select w.id, w.name, w.deleted_at, w.deleted_at + interval '30 days', coalesce(s.files, 0), coalesce(s.bytes, 0)
  from public.worlds w
  left join public.world_folder_sizes() s on s.folder = w.id::text
  where w.owner_id = (select auth.uid()) and w.deleted_at is not null
    and not exists (select 1 from public.world_restores r where r.world_id = w.id)
  order by w.deleted_at desc;
$$;

-- ---------------------------------------------------------------------------
-- Las tiradas de quien borra su cuenta quedan, sin nombre
-- ---------------------------------------------------------------------------
-- Las privadas las sigue viendo solo el GM: sin persona, no son de nadie más.
alter table public.roll_log alter column user_id drop not null;
alter table public.roll_log drop constraint roll_log_user_id_fkey;
alter table public.roll_log add constraint roll_log_user_id_fkey
  foreign key (user_id) references public.profiles (id) on delete set null;

-- (igual que en 20261231232500, pero `player_name` es null si la persona ya no está)
create or replace function public.get_roll_log(
  p_world_id uuid,
  p_playthrough_id uuid default null,
  p_limit int default 50,
  p_as_participation uuid default null,
  p_before timestamptz default null
)
returns table (
  id uuid,
  created_at timestamptz,
  playthrough_id uuid,
  session_id uuid,
  session_number int,
  session_title text,
  player_name text,
  character_name text,
  by_gm boolean,
  mine boolean,
  secret boolean,
  visibility public.roll_visibility,
  source_label text,
  expression text,
  original_formula text,
  modifiers jsonb,
  dice jsonb,
  kind text,
  message text,
  undone_at timestamptz,
  offline boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_is_gm boolean;
  v_viewer uuid;
  v_playthrough uuid;
begin
  if not (p_world_id = any (public.my_world_ids())) then
    return;
  end if;
  perform public.apply_view_as(p_world_id, p_as_participation);
  v_is_gm := public.acts_as_gm(p_world_id);

  if v_is_gm then
    v_viewer := (select auth.uid());
    v_playthrough := coalesce(p_playthrough_id, (
      select current_playthrough_id from public.world_members
      where world_id = p_world_id and user_id = v_viewer));
  else
    v_viewer := coalesce(public.view_as_user(p_world_id), (select auth.uid()));
    select pa.playthrough_id into v_playthrough
    from public.participations pa
    where pa.id = coalesce(public.view_as_participation(p_world_id),
                           public.my_active_participation(p_world_id));
  end if;
  if v_playthrough is null then
    return;
  end if;

  return query
  select r.id, r.created_at, r.playthrough_id,
         r.session_id, gs.number, gs.title,
         pr.display_name,
         ch.name,
         r.participation_id is null,
         coalesce(r.user_id = v_viewer, false),
         hide,
         r.visibility,
         case when hide then null else r.source_label end,
         case when hide then null else r.expression end,
         case when hide then null else r.original_formula end,
         case when hide then null else r.modifiers end,
         case when hide then null else r.dice end,
         r.kind,
         case when hide then null else r.message end,
         r.undone_at,
         r.offline_id is not null
  from public.roll_log r
  left join public.profiles pr on pr.id = r.user_id
  left join public.game_sessions gs on gs.id = r.session_id
  left join public.participations pa on pa.id = r.participation_id
  left join public.characters ch on ch.id = pa.character_id
  cross join lateral (select not v_is_gm and r.visibility = 'gm' as hide) h
  where r.playthrough_id = v_playthrough
    and r.world_id = p_world_id
    and (v_is_gm or r.visibility <> 'private' or r.user_id = v_viewer)
    and (p_before is null or r.created_at < p_before)
  order by r.created_at desc, r.id
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

create or replace function public.get_session_report(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_session public.game_sessions;
  v_from timestamptz;
  v_to timestamptz;
begin
  select * into v_session from public.game_sessions where id = p_session_id;
  if v_session.id is null or not (v_session.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM ve el informe de sesión' using errcode = '42501';
  end if;
  v_from := v_session.started_at;
  v_to := coalesce(v_session.ended_at, clock_timestamp());

  return jsonb_build_object(
    'rolls', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', r.id, 'created_at', r.created_at, 'player_name', pr.display_name,
               'character_name', ch.name, 'by_gm', r.participation_id is null,
               'visibility', r.visibility, 'source_label', r.source_label,
               'expression', r.expression, 'original_formula', r.original_formula,
               'modifiers', r.modifiers, 'dice', r.dice,
               'offline', r.offline_id is not null) order by r.created_at, r.id)
      from public.roll_log r
      left join public.profiles pr on pr.id = r.user_id
      left join public.participations pa on pa.id = r.participation_id
      left join public.characters ch on ch.id = pa.character_id
      where r.session_id = v_session.id and r.kind = 'roll'), '[]'),
    'sheet_changes', coalesce((
      select jsonb_agg(change.body order by change.at, change.id)
      from (
        select a.at, a.id, jsonb_build_object(
                 'at', a.at, 'actor', pr.display_name, 'character', ch.name, 'page_id', p.id,
                 'page_title', p.title, 'type', a.new_row ->> 'type',
                 'before', a.old_row -> 'content', 'after', a.new_row -> 'content') as body
        from public.audit_log a
        join public.participations pa on pa.sheet_page_id = a.page_id
        join public.characters ch on ch.id = pa.character_id
        join public.pages p on p.id = a.page_id
        left join public.profiles pr on pr.id = a.actor_user_id
        where a.world_id = v_session.world_id and pa.playthrough_id = v_session.playthrough_id
          and a.table_name = 'blocks' and a.op = 'update'
          and a.new_row ->> 'type' in ('counter', 'progress', 'status_list')
          and a.old_row -> 'content' is distinct from a.new_row -> 'content'
          and a.at between v_from and v_to
        union all
        -- Los campos de las fichas modulares
        select a.at, a.id, jsonb_build_object(
                 'at', a.at, 'actor', pr.display_name, 'character', ch.name, 'page_id', p.id,
                 'page_title', p.title, 'type', 'sheet_field',
                 'before', jsonb_build_object('label', a.old_row ->> 'label', 'kind', a.old_row ->> 'kind',
                                              'value', a.old_row -> 'value'),
                 'after', jsonb_build_object('label', a.new_row ->> 'label', 'kind', a.new_row ->> 'kind',
                                             'value', a.new_row -> 'value'))
        from public.audit_log a
        join public.participations pa on pa.sheet_page_id = a.page_id
        join public.characters ch on ch.id = pa.character_id
        join public.pages p on p.id = a.page_id
        left join public.profiles pr on pr.id = a.actor_user_id
        where a.world_id = v_session.world_id and pa.playthrough_id = v_session.playthrough_id
          and a.table_name = 'sheet_fields' and a.op = 'update'
          and a.old_row -> 'value' is distinct from a.new_row -> 'value'
          and a.at between v_from and v_to
      ) change), '[]'),
    'revelations', coalesce((
      select jsonb_agg(jsonb_build_object(
               'at', a.at, 'page_id', p.id, 'page_title', p.title,
               'before', a.old_row ->> 'visibility', 'after', a.new_row ->> 'visibility')
             order by a.at, a.id)
      from public.audit_log a
      join public.pages p on p.id = a.page_id
      where a.world_id = v_session.world_id and a.table_name = 'pages' and a.op = 'update'
        and (a.old_row -> 'visibility' is distinct from a.new_row -> 'visibility'
             or a.old_row -> 'visible_to' is distinct from a.new_row -> 'visible_to')
        and a.at between v_from and v_to), '[]'),
    'pages_created', coalesce((
      select jsonb_agg(jsonb_build_object('at', a.at, 'page_id', p.id, 'page_title', p.title)
             order by a.at, a.id)
      from public.audit_log a
      join public.pages p on p.id = a.page_id
      where a.world_id = v_session.world_id and a.table_name = 'pages' and a.op = 'insert'
        and p.kind = 'page' and p.id is distinct from v_session.summary_page_id
        and a.at between v_from and v_to), '[]'));
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------
revoke execute on function public.can_clean_file(text), public.leftover_usage(), public.leftover_files(uuid),
  public.list_trashed_worlds() from public, anon;
grant execute on function public.can_clean_file(text), public.leftover_usage(), public.leftover_files(uuid),
  public.list_trashed_worlds() to authenticated;
