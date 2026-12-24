-- DM invitados (A8a): tope de mundos y de archivos por persona, uso a la vista y aviso de DM ausente.
-- Plan: docs/PLAN-DM-INVITADOS.md.
--
--   · Tope: 2 mundos y 200 MB de archivos por invitado, a menos que el administrador lo cambie. Él no tiene tope.
--     Cuentan también los mundos en la papelera, los que están a medio restaurar y los archivos que quedaron de un mundo
--     ya borrado (`world_leftovers`): si no, el tope se saltearía borrando y volviendo a crear.
--   · Lo ocupado se mide en el almacenamiento, nunca en lo que dice la app.
--   · Un jugador no recibe ningún número. Si el mundo está lleno, su foto no se sube, con el error de siempre.
--   · Al llegar al tope no se borra ni se bloquea nada de lo que ya está.
--
-- Errores propios: WC001 = ya tiene todos sus mundos; WC002 = los archivos no entran.
-- Volver atrás: borrar las políticas, los disparadores, las funciones y la tabla nuevas; recrear start_world_restore,
-- advance_world_restore, restore_space_used y my_notifications como estaban, y quitar las columnas nuevas.

-- ---------------------------------------------------------------------------
-- El tope de cada persona
-- ---------------------------------------------------------------------------
alter table public.world_creators
  add column max_worlds integer not null default 2 check (max_worlds between 0 and 100),
  add column max_bytes bigint not null default 209715200 check (max_bytes between 0 and 1073741824),
  -- La última vez que se la vio, y cuándo se avisó que no entra. Las escribe solo el robot nocturno.
  add column last_seen_at timestamptz,
  add column absence_noticed_at timestamptz;

grant update (max_worlds, max_bytes) on public.world_creators to authenticated;
create policy world_creators_update_admin on public.world_creators for update to authenticated
  using ((select public.is_app_admin()) and not is_admin)
  with check ((select public.is_app_admin()) and not is_admin);

-- Los mundos borrados del todo, para saber de quién son los archivos que dejaron. No guarda el nombre.
create table public.world_leftovers (
  -- El número del mundo que ya no existe, que es el nombre de su carpeta
  folder uuid primary key,
  owner_id uuid references public.profiles (id) on delete set null,
  deleted_at timestamptz not null default now()
);
comment on table public.world_leftovers is
  'Carpetas de archivos de mundos borrados del todo. Sin políticas: solo la usan las funciones del tope y de la limpieza.';
create index world_leftovers_owner_idx on public.world_leftovers (owner_id);
alter table public.world_leftovers enable row level security;
revoke all on public.world_leftovers from anon, authenticated;

create function public.note_world_leftover()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Siempre, también si hoy no tiene archivos: una subida que ya tenía permiso puede llegar después
  insert into public.world_leftovers (folder, owner_id) values (old.id, old.owner_id)
  on conflict (folder) do nothing;
  return null;
end;
$$;
create trigger worlds_note_leftover after delete on public.worlds
  for each row execute function public.note_world_leftover();

-- El dueño y el número de un mundo no cambian: con otro dueño, sus archivos dejarían de contar para quien los subió.
-- INVOKER a propósito: frena los pedidos de la app, no las tareas de mantenimiento.
create function public.worlds_keep_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    raise exception 'El dueño de un mundo no se cambia' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger worlds_keep_owner before update on public.worlds
  for each row when (old.id is distinct from new.id or old.owner_id is distinct from new.owner_id)
  execute function public.worlds_keep_owner();

-- Siempre una fila. Quien ya no está en la lista conserva sus mundos, con el lugar de cualquier invitado.
create function public.creator_quota(
  p_user uuid, out is_admin boolean, out listed boolean, out max_worlds integer, out max_bytes bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.world_creators a where a.is_admin and a.user_id = p_user),
         c.id is not null, coalesce(c.max_worlds, 2), coalesce(c.max_bytes, 209715200)
  from (select 1) one
  left join (
    select g.* from public.world_creators g
    join auth.users u on lower(u.email) = g.email
    where not g.is_admin and u.id = p_user and u.email_confirmed_at is not null
  ) c on true;
$$;

-- Lo que ocupa cada carpeta de archivos de mundos, según el almacenamiento
create function public.world_folder_sizes()
returns table (folder text, files bigint, bytes bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select split_part(o.name, '/', 1), count(*), coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint
  from storage.objects o where o.bucket_id = 'world-assets'
  group by 1;
$$;

create function public.person_bytes(p_user uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(s.bytes), 0)::bigint
  from public.world_folder_sizes() s
  where s.folder in (
    select w.id::text from public.worlds w where w.owner_id = p_user
    union all
    select l.folder::text from public.world_leftovers l where l.owner_id = p_user
  );
$$;

-- ---------------------------------------------------------------------------
-- Tope de mundos: al crear y al restaurar
-- ---------------------------------------------------------------------------
create function public.check_world_cap(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quota record;
begin
  -- De a uno por persona: el segundo pedido espera y ya cuenta el mundo del primero
  perform pg_advisory_xact_lock(hashtextextended('world_cap:' || p_user::text, 0));
  select * into v_quota from public.creator_quota(p_user);
  -- A quien no está habilitado lo frena la regla de siempre (can_create_worlds)
  if v_quota.is_admin or not v_quota.listed then
    return;
  end if;
  if (select count(*) from public.worlds w where w.owner_id = p_user) >= v_quota.max_worlds then
    raise exception 'world_cap' using errcode = 'WC001';
  end if;
end;
$$;

create function public.worlds_check_cap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- A nombre de otra persona no contesta nada sobre ella: lo rechaza la política
  if new.owner_id = (select auth.uid()) then
    perform public.check_world_cap(new.owner_id);
  end if;
  return new;
end;
$$;
create trigger worlds_check_cap before insert on public.worlds
  for each row execute function public.worlds_check_cap();

create or replace function public.start_world_restore(p_name text, p_slug text, p_source text, p_expected jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_world uuid := gen_random_uuid();
  v_base text := btrim(left(coalesce(p_slug, ''), 50), '-');
  v_slug text;
  v_try integer := 1;
begin
  if v_user is null or not public.can_create_worlds() then
    raise exception 'No puedes crear mundos' using errcode = '42501';
  end if;
  perform public.check_world_cap(v_user);
  if exists (select 1 from public.world_restores r where r.user_id = v_user) then
    raise exception 'Ya hay una restauración sin terminar' using errcode = '55000';
  end if;
  if jsonb_typeof(p_expected) is distinct from 'object'
     or exists (
       select 1 from jsonb_each(p_expected) e
       where jsonb_typeof(e.value) <> 'number' or e.value::text !~ '^[0-9]{1,6}$'
          or (e.key not in ('worlds', 'world_members') and e.key not in (select public.restore_world_tables()))) then
    raise exception 'Respaldo no válido' using errcode = '22023';
  end if;
  if (select coalesce(sum(value::integer), 0) from jsonb_each_text(p_expected)) > 500000 then
    raise exception 'El respaldo es demasiado grande' using errcode = '54000';
  end if;

  v_slug := v_base;
  while exists (select 1 from public.worlds w where w.slug = v_slug) loop
    v_try := v_try + 1;
    v_slug := v_base || '-' || case when v_try <= 9 then v_try::text else left(v_world::text, 8) end;
  end loop;

  -- Sin disparadores: no se instalan las plantillas de un mundo nuevo (vienen en el ZIP)
  set local session_replication_role = replica;
  insert into public.worlds (id, name, slug, owner_id, deleted_at) values (v_world, btrim(p_name), v_slug, v_user, now());
  insert into public.world_members (world_id, user_id, role) values (v_world, v_user, 'gm');
  set local session_replication_role = origin;
  insert into public.world_restores (world_id, user_id, source, expected) values (v_world, v_user, p_source, p_expected);
  return jsonb_build_object('world_id', v_world, 'slug', v_slug);
end;
$$;

-- ---------------------------------------------------------------------------
-- Tope de espacio: al subir y al restaurar
-- ---------------------------------------------------------------------------
-- ¿Entran `p_bytes` más en el lugar del dueño de este mundo? Solo el dueño puede preguntar por un tamaño. A otro
-- miembro le dice nada más si está lleno, así no se puede averiguar cuánto falta probando. A los demás, que sí: el
-- permiso para subir lo deciden las otras reglas.
create function public.world_has_room(p_world_id uuid, p_bytes bigint)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_owner uuid;
  v_more bigint := greatest(coalesce(p_bytes, 0), 0);
  v_quota record;
begin
  select w.owner_id into v_owner from public.worlds w where w.id = p_world_id;
  if v_owner is null then
    return true;
  end if;
  if v_owner is distinct from v_user then
    if not exists (select 1 from public.world_members m where m.world_id = p_world_id and m.user_id = v_user) then
      return true;
    end if;
    v_more := least(v_more, 1);
  end if;
  select * into v_quota from public.creator_quota(v_owner);
  return v_quota.is_admin or public.person_bytes(v_owner) + v_more <= v_quota.max_bytes;
end;
$$;

create function public.world_folder_has_room(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case when (storage.foldername(p_name))[1] ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
              then public.world_has_room(((storage.foldername(p_name))[1])::uuid, 1) else true end;
$$;

-- Dos barreras. Al pedir permiso para subir todavía no se sabe cuánto pesa el archivo: ahí alcanza con que quede lugar.
-- Al registrarlo ya está guardado y se cuenta entero, junto con lo que otro pedido haya subido a la vez.
create policy world_assets_room on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'world-assets' or public.world_folder_has_room(name));
create policy assets_room on public.assets as restrictive for insert to authenticated
  with check (public.world_has_room(world_id, 0));

-- El GM ve todos los archivos de su mundo, también uno sin registrar: sin esto la app no puede borrar el que no entró
create policy world_assets_select_gm on storage.objects for select to authenticated
  using (bucket_id = 'world-assets' and public.is_gm_world_folder(name));

create or replace function public.advance_world_restore(p_world_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
set statement_timeout = '55s'
as $$
declare
  v_restore public.world_restores;
  v_report jsonb;
  v_table text;
  v_hidden integer := 0;
  v_count bigint;
  v_slug text;
begin
  select * into v_restore from public.world_restores r
  where r.world_id = p_world_id and r.user_id = (select auth.uid()) for update;
  if v_restore.world_id is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  -- Los archivos ya se subieron: si no entran en su tope, el mundo no aparece (se puede descartar, o seguir con más lugar)
  if not public.world_has_room(p_world_id, 0) then
    raise exception 'space_cap' using errcode = 'WC002';
  end if;
  v_report := v_restore.report;

  if v_restore.step = 0 then
    if exists (select 1 from jsonb_each_text(v_restore.expected) e
               where e.value::integer <> coalesce((v_restore.loaded ->> e.key)::integer, 0)) then
      raise exception 'Faltan filas por cargar' using errcode = '55000';
    end if;
    v_report := public.restore_world_prune(p_world_id);
    v_count := public.restore_world_tidy(p_world_id);
    -- Atlas: un mapa que termina adentro de sí mismo deja de colgar de otro
    set local session_replication_role = replica;
    update public.atlas_maps a set parent_id = null
    where a.world_id = p_world_id and a.parent_id is not null and a.map_id not in (
      with recursive tree as (
        select map_id from public.atlas_maps where world_id = p_world_id and parent_id is null
        union all
        select c.map_id from public.atlas_maps c join tree on c.parent_id = tree.map_id)
      select map_id from tree);
    set local session_replication_role = origin;
    if v_count > 0 then
      v_report := jsonb_set(v_report, '{removed,themes}',
                            to_jsonb(v_count + coalesce((v_report -> 'removed' ->> 'themes')::integer, 0)));
    end if;

  elsif v_restore.step in (1, 2) then
    foreach v_table in array case when v_restore.step = 1 then array['pages', 'blocks'] else array[
      'property_definitions', 'page_property_values', 'infobox_images', 'page_layers', 'maps', 'map_layers', 'map_pins',
      'timelines', 'timeline_events', 'boards', 'board_nodes', 'board_edges', 'anchors', 'links', 'atlas_marks'] end
    loop
      v_hidden := v_hidden + public.restore_world_visibility(p_world_id, v_table);
    end loop;
    v_report := v_report || jsonb_build_object('hidden', coalesce((v_report ->> 'hidden')::integer, 0) + v_hidden);

  elsif v_restore.step = 3 then
    insert into public.block_search (block_id, world_id, tsv)
    select b.id, b.world_id, to_tsvector('public.wiki_es', public.block_plain_text(b.content, b.world_id, false))
    from public.blocks b where b.world_id = p_world_id
    on conflict (block_id) do nothing;
    -- De cada archivo se cree lo que dice el almacenamiento, no el ZIP
    set local session_replication_role = replica;
    update public.assets a set mime = coalesce(o.metadata ->> 'mimetype', a.mime),
                               size_bytes = coalesce((o.metadata ->> 'size')::bigint, a.size_bytes)
    from storage.objects o
    where a.world_id = p_world_id and o.bucket_id = 'world-assets' and o.name = a.storage_path;
    update public.assets a set thumb_path = null
    where a.world_id = p_world_id and a.thumb_path is not null and not exists (
      select 1 from storage.objects o where o.bucket_id = 'world-assets' and o.name = a.thumb_path);
    set local session_replication_role = origin;
    select count(*) into v_count from public.assets a
    where a.world_id = p_world_id and not exists (
      select 1 from storage.objects o where o.bucket_id = 'world-assets' and o.name = a.storage_path);
    v_report := v_report || jsonb_build_object('missing_files', v_count);

  else
    -- Nada suelto y ninguna fila de más ni de menos. Recién ahora se ve.
    if public.restore_world_prune(p_world_id) <> '{"removed": {}, "emptied": {}}'::jsonb then
      raise exception 'La comprobación final encontró filas sueltas' using errcode = '55000';
    end if;
    for v_table in select t from public.restore_world_tables() t
                   where (select via_column from public.export_world_via(t)) is null loop
      execute format('select count(*) from public.%I where world_id = $1', v_table) into v_count using p_world_id;
      if v_count <> coalesce((v_restore.loaded ->> v_table)::integer, 0)
                    - coalesce((v_report -> 'removed' ->> v_table)::integer, 0) then
        raise exception 'La comprobación final no coincide en %', v_table using errcode = '55000';
      end if;
    end loop;
    set local session_replication_role = replica;
    update public.worlds set deleted_at = null, created_at = now(), updated_at = now()
    where id = p_world_id returning slug into v_slug;
    set local session_replication_role = origin;
    delete from public.world_restores where world_id = p_world_id;
    return jsonb_build_object('done', true, 'step', 5, 'steps', 5, 'slug', v_slug, 'report', v_report);
  end if;

  update public.world_restores set step = step + 1, report = v_report, updated_at = now() where world_id = p_world_id;
  return jsonb_build_object('done', false, 'step', v_restore.step + 1, 'steps', 5);
end;
$$;

-- El total de todos lo ve solo el administrador; el invitado, lo suyo
create or replace function public.restore_space_used()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.is_app_admin() then
      (select coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint from storage.objects o)
    when public.can_create_worlds() then public.person_bytes((select auth.uid()))
  end;
$$;

-- ---------------------------------------------------------------------------
-- Ver el uso
-- ---------------------------------------------------------------------------
-- La última vez que entró: el último ingreso o la última vez que su sesión se renovó (se renueva al usar la app)
create function public.person_last_seen(p_user uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(u.last_sign_in_at,
                  (select max(coalesce(s.refreshed_at at time zone 'utc', s.updated_at, s.created_at))
                   from auth.sessions s where s.user_id = u.id))
  from auth.users u where u.id = p_user;
$$;

-- Lo mío: nada para quien no crea mundos ni tiene ninguno (un jugador recibe `null`)
create function public.my_world_usage()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'can_create', q.is_admin or q.listed,
    'max_worlds', case when not q.is_admin then q.max_worlds end,
    'max_bytes', case when not q.is_admin then q.max_bytes end,
    'bytes', public.person_bytes(me.id),
    'worlds', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', w.id, 'name', w.name, 'bytes', coalesce(s.bytes, 0),
               'state', case when r.world_id is not null then 'restoring'
                             when w.deleted_at is not null then 'trash' else 'active' end)
             order by w.created_at, w.id)
      from public.worlds w
      left join public.world_folder_sizes() s on s.folder = w.id::text
      left join public.world_restores r on r.world_id = w.id
      where w.owner_id = me.id), '[]'))
  from (select (select auth.uid()) as id) me
  cross join lateral public.creator_quota(me.id) q
  where me.id is not null
    and (q.is_admin or q.listed or exists (select 1 from public.worlds w where w.owner_id = me.id));
$$;

-- Lo de todos, solo para el administrador. Cuántos mundos y cuánto ocupa cada persona: nunca un nombre de mundo.
create function public.app_usage()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with owners as (
    select w.owner_id as id from public.worlds w
    union
    -- Quien ya no tiene mundos sale solo mientras queden archivos suyos
    select l.owner_id from public.world_leftovers l join public.world_folder_sizes() s on s.folder = l.folder::text
    where l.owner_id is not null
  ),
  people as (
    select c.id as creator_id, u.id as user_id, coalesce(c.email, lower(u.email)) as email,
           case when c.is_admin then 'admin' else 'guest' end as role, c.max_worlds, c.max_bytes, c.last_seen_at,
           c.created_at
    from public.world_creators c
    left join auth.users u on case when c.is_admin then u.id = c.user_id
                                   else lower(u.email) = c.email and u.email_confirmed_at is not null end
    union all
    -- Ya no está en la lista, pero sus mundos o sus archivos siguen
    select null, u.id, lower(u.email), 'removed', q.max_worlds, q.max_bytes, null, null
    from owners o join auth.users u on u.id = o.id
    cross join lateral public.creator_quota(o.id) q
    where not q.is_admin and not q.listed
  )
  select jsonb_build_object(
    'files_bytes', (select coalesce(sum((o.metadata ->> 'size')::bigint), 0) from storage.objects o),
    'db_bytes', pg_database_size(current_database()),
    'people', (
      select jsonb_agg(jsonb_build_object(
               'id', p.creator_id, 'email', p.email, 'role', p.role,
               'me', coalesce(p.user_id = (select auth.uid()), false),
               'max_worlds', case when p.role <> 'admin' then p.max_worlds end,
               'max_bytes', case when p.role <> 'admin' then p.max_bytes end,
               'worlds', (select count(*) from public.worlds w where w.owner_id = p.user_id),
               'bytes', public.person_bytes(p.user_id),
               'last_seen', seen.at,
               'absent', p.role = 'guest' and coalesce(seen.at < now() - interval '3 months', false))
             order by array_position(array['admin', 'guest', 'removed'], p.role), p.created_at, p.email)
      from people p
      left join lateral (select greatest(p.last_seen_at, public.person_last_seen(p.user_id)) as at) seen on true))
  where public.is_app_admin();
$$;

-- ---------------------------------------------------------------------------
-- DM ausente: un aviso al administrador, uno solo por ausencia
-- ---------------------------------------------------------------------------
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('knowledge_request', 'request_resolved', 'revealed', 'note_shared',
                  'ai_proposal', 'ai_sheet_change', 'ai_change_undone', 'dm_absent'));
alter table public.notifications add column creator_id uuid references public.world_creators (id) on delete cascade;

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
                     when 'note_shared' then sn.author
                     when 'dm_absent' then wc.email end,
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
  -- el DM que no entra, solo si sigo siendo administrador
  left join public.world_creators wc on wc.id = n.creator_id and public.is_app_admin()
  where n.user_id = (select auth.uid()) and n.world_id = p_world_id
    and (n.kind <> 'dm_absent' or wc.id is not null)
    -- "nueva información" o una nota de algo que ya no veo: no se muestra
    and (n.kind not in ('revealed', 'note_shared') or vp.id is not null)
    and (n.kind <> 'note_shared' or sn.author is not null)
  order by n.created_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 100);
$$;

-- La corre el robot nocturno. No borra ni bloquea nada. El aviso va a la campana del primer mundo del administrador.
create function public.notice_absent_creators()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  -- Se anota cada noche: al cerrar sesión, la base olvida cuándo se usó
  update public.world_creators c
  set last_seen_at = greatest(c.last_seen_at, public.person_last_seen(u.id))
  from auth.users u
  where not c.is_admin and lower(u.email) = c.email and u.email_confirmed_at is not null;

  with absent as (
    update public.world_creators c set absence_noticed_at = now()
    where not c.is_admin and c.last_seen_at < now() - interval '3 months'
      and (c.absence_noticed_at is null or c.absence_noticed_at < c.last_seen_at)
    returning c.id
  )
  insert into public.notifications (world_id, user_id, kind, creator_id)
  select home.id, a.user_id, 'dm_absent', absent.id
  from absent
  cross join public.world_creators a
  cross join lateral (
    select w.id from public.worlds w
    where w.owner_id = a.user_id and w.deleted_at is null
    order by w.created_at, w.id limit 1
  ) home
  where a.is_admin;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------
revoke execute on function public.note_world_leftover(), public.worlds_keep_owner(), public.worlds_check_cap(),
  public.creator_quota(uuid), public.world_folder_sizes(), public.person_bytes(uuid), public.check_world_cap(uuid),
  public.person_last_seen(uuid), public.notice_absent_creators() from public, anon, authenticated;
revoke execute on function public.world_has_room(uuid, bigint), public.world_folder_has_room(text),
  public.my_world_usage(), public.app_usage() from public, anon;
grant execute on function public.world_has_room(uuid, bigint), public.world_folder_has_room(text),
  public.my_world_usage(), public.app_usage() to authenticated;
