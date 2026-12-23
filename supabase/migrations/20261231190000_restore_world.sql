-- T9a: restaurar un mundo desde su ZIP (H-02, BAK-03). Plan: docs/PLAN-RESTAURAR.md.
--
-- Siempre crea un mundo NUEVO. Mientras se carga está en la papelera (`deleted_at`) y tiene una fila en
-- `world_restores`: así no lo ve nadie, ni quien lo restaura, con las mismas reglas que ya esconden un mundo borrado.
--
-- El ZIP es un archivo que cualquiera pudo editar. Lo que lo frena, en orden:
--   1. Solo se escribe en el mundo que quien llama está restaurando, en las tablas de `restore_world_tables`.
--   2. Cada identificador, también los que van adentro de los textos, tiene que empezar con los 12 dígitos del mundo
--      nuevo. El navegador los cambia; la base rechaza la tanda si queda uno sin cambiar. Por eso una fila no puede
--      apuntar a otro mundo ni averiguar, por un error de clave repetida, si algo de otro mundo existe.
--   3. Los usuarios los pone la base: el GM donde hace falta alguien, vacío en el resto.
--   4. Quién ve cada cosa (`eff_*`) se vuelve a calcular con las mismas funciones que usan los disparadores.
--   5. Al final se revisan todas las relaciones entre tablas. Recién entonces el mundo se ve.
--
-- Camino A: los disparadores se apagan solo durante la carga (`session_replication_role`). Va con `set local` en el
-- cuerpo de la función: en la cabecera, o para otro rol que no sea `postgres`, Supabase no lo permite.
--
-- No cambia nada de `maps` ni `map_fog` (ni columnas, ni reglas, ni disparadores): solo agrega sus filas al mundo nuevo.
-- Volver atrás: borrar las funciones y las políticas nuevas y la tabla `world_restores` (antes, descartar lo que esté a
-- medias), y volver a crear list_trashed_worlds, restore_world, purge_world y las tres de exportar como estaban.

-- Si esta base no deja apagar los disparadores, la migración se corta acá y no cambia nada.
do $$
begin
  set local session_replication_role = replica;
  set local session_replication_role = origin;
exception when insufficient_privilege then
  raise exception 'Esta base no permite session_replication_role: no se aplicó nada. Hay que usar el camino B del plan.';
end;
$$;

-- ---------------------------------------------------------------------------
-- Exportar: tres tablas sin `world_id` que faltaban en el ZIP
-- ---------------------------------------------------------------------------
-- El texto de los enlaces con alias, las pestañas y recordatorios de la ficha, y qué páginas son de esas pestañas.
-- Se filtran por la tabla de la que cuelgan.
create function public.export_world_via(p_table text, out via_column text, out via_table text)
language sql
immutable
set search_path = ''
as $$
  select v.c, v.t from (values
    ('mention_aliases', 'block_id', 'blocks'),
    ('sheet_prefs', 'sheet_id', 'character_sheets'),
    ('sheet_tab_pages', 'page_id', 'pages')
  ) as v(tbl, c, t) where v.tbl = p_table;
$$;

create or replace function public.export_world_table_ok(p_table text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_table <> all (array[
      'audit_log', 'change_batches', 'playthrough_invites', 'notifications', 'map_fog_events', 'dungeon_events',
      'roll_events', 'block_search', 'profiles', 'mention_ref_key', 'world_restores'])
    and exists (
      select 1 from pg_catalog.pg_class c
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
      join pg_catalog.pg_attribute a on a.attrelid = c.oid and not a.attisdropped
        and a.attname = case when p_table = 'worlds' then 'id'
                             else coalesce((select v.via_column from public.export_world_via(p_table) v), 'world_id') end
      where c.relname = p_table and c.relkind = 'r');
$$;

-- «de dónde salen las filas» de una tabla ya validada: el trozo de consulta que comparten contar y leer
create function public.export_world_from(p_table text)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when p_table = 'worlds' then 'public.worlds t where t.id = $1'
    when v.via_table is null then format('public.%I t where t.world_id = $1', p_table)
    else format('public.%I t join public.%I o on o.id = t.%I where o.world_id = $1', p_table, v.via_table, v.via_column)
  end
  from public.export_world_via(p_table) v;
$$;

create or replace function public.export_world_count(p_world_id uuid, p_table text)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_count bigint;
begin
  if p_world_id is null or p_world_id <> all (public.my_gm_world_ids()) then
    raise exception 'solo el GM exporta' using errcode = '42501';
  end if;
  if not public.export_world_table_ok(p_table) then
    raise exception 'tabla no exportable' using errcode = '22023';
  end if;
  execute 'select count(*) from ' || public.export_world_from(p_table) into v_count using p_world_id;
  return v_count;
end;
$$;

create or replace function public.export_world_rows(
  p_world_id uuid, p_table text, p_order text[], p_offset int, p_limit int
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_order text;
  v_result jsonb;
begin
  if p_world_id is null or p_world_id <> all (public.my_gm_world_ids()) then
    raise exception 'solo el GM exporta' using errcode = '42501';
  end if;
  if not public.export_world_table_ok(p_table) then
    raise exception 'tabla no exportable' using errcode = '22023';
  end if;
  if p_offset < 0 or p_limit < 1 or p_limit > 1000 then
    raise exception 'rango inválido' using errcode = '22023';
  end if;
  -- Las columnas de orden tienen que existir de verdad en la tabla
  if coalesce(array_length(p_order, 1), 0) = 0 or exists (
       select 1 from unnest(p_order) o
       where not exists (
         select 1 from pg_catalog.pg_attribute a
         where a.attrelid = ('public.' || quote_ident(p_table))::regclass and a.attname = o and not a.attisdropped)) then
    raise exception 'orden inválido' using errcode = '22023';
  end if;
  select string_agg('t.' || quote_ident(o), ', ' order by ord) into v_order
  from unnest(p_order) with ordinality as u(o, ord);
  execute format(
    -- («fila» y no «x»: hay tablas con una columna x)
    'select coalesce(jsonb_agg(to_jsonb(fila)), ''[]''::jsonb) from (select t.* from %s order by %s offset $2 limit $3) fila',
    public.export_world_from(p_table), v_order)
    into v_result using p_world_id, p_offset, p_limit;
  return v_result;
end;
$$;

revoke all on function public.export_world_via(text), public.export_world_from(text) from public, anon, authenticated;

-- Con qué versión de la base se hizo el respaldo: va en manifest.json, para rechazar un ZIP más nuevo que la app.
-- DEFINER: la lista de migraciones no la lee nadie más. Devuelve solo un número de versión.
create function public.app_schema_version()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select max(version) from supabase_migrations.schema_migrations;
$$;
revoke execute on function public.app_schema_version() from public, anon;
grant execute on function public.app_schema_version() to authenticated;

-- ---------------------------------------------------------------------------
-- La restauración en curso
-- ---------------------------------------------------------------------------
create table public.world_restores (
  world_id uuid primary key references public.worlds (id) on delete cascade,
  -- Una a la vez por persona
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  -- Huella del ZIP, para reconocerlo al seguir después de cerrar la pestaña
  source text not null check (char_length(source) between 1 and 100),
  -- {tabla: filas} que trae el ZIP y las que ya entraron
  expected jsonb not null,
  loaded jsonb not null default '{}',
  -- 0 = recibiendo filas; de 1 en adelante, los pasos de la comprobación ya hechos
  step integer not null default 0,
  report jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.world_restores is
  'Mundos a medio restaurar. Sin políticas: solo la leen y escriben las funciones de la restauración.';
alter table public.world_restores enable row level security;
revoke all on public.world_restores from anon, authenticated;

-- Las tablas que se restauran: las mismas de EXPORT_TABLES (src/lib/export/tables.ts). `worlds` y `world_members`
-- se tratan aparte. Un test compara esta lista con la de la exportación.
create function public.restore_world_tables()
returns setof text
language sql
immutable
set search_path = ''
as $$
  select unnest(array[
    'campaigns', 'playthroughs', 'characters', 'participations', 'pages', 'page_layers', 'page_player_notes',
    'blocks', 'mention_aliases', 'assets', 'property_definitions', 'page_property_values', 'infobox_images', 'links',
    'collections', 'collection_views', 'templates', 'expansions', 'campaign_expansions', 'playthrough_expansions',
    'playthrough_session_templates', 'roll_log', 'game_sessions', 'sheet_events', 'knowledge_requests',
    'sheet_templates', 'character_sheets', 'sheet_prefs', 'sheet_tab_pages', 'sheet_modules', 'sheet_fields',
    'sheet_items', 'world_items', 'sheet_temp_effects', 'effect_lines', 'sheet_abilities', 'sheet_ability_uses',
    'world_abilities', 'themes', 'maps', 'map_layers', 'map_pins', 'image_edits', 'map_fog', 'dungeons',
    'dungeon_floors', 'dungeon_rooms', 'dungeon_doors', 'dungeon_pins', 'dungeon_room_states', 'dungeon_door_states',
    'dungeon_pin_states', 'dungeon_parties', 'dungeon_clocks', 'dungeon_fog', 'dungeon_tokens', 'graph_positions',
    'calendars', 'calendar_moons', 'timelines', 'timeline_lanes', 'timeline_events', 'quests', 'quest_links',
    'playthrough_quests', 'boards', 'anchors', 'board_nodes', 'board_edges', 'bestiary_pieces', 'bestiary_recipes',
    'live_combats', 'roulette_skills', 'roulette_states']);
$$;

-- Las columnas de una tabla, y qué hacer con cada una:
--   data = se copia del ZIP; world = tiene que ser el mundo nuevo; user = la pone la base; auto = la numera la base
create function public.restore_world_columns(p_table text)
returns table (name text, handling text, required boolean)
language sql
stable
set search_path = ''
as $$
  select a.attname::text,
         case when a.attname = 'world_id' then 'world'
              when a.attidentity <> '' or a.attgenerated <> '' then 'auto'
              -- por nombre: hay columnas de usuario sin relación declarada (eff_owner_user_id, links.created_by)
              when a.atttypid = 'uuid'::regtype
                   and a.attname ~ '(^|_)user_id$|^(created|updated|uploaded|resolved)_by$' then 'user'
              else 'data' end,
         a.attnotnull
  from pg_catalog.pg_attribute a
  join pg_catalog.pg_class c on c.oid = a.attrelid
  where c.relnamespace = 'public'::regnamespace and c.relname = p_table and c.relkind = 'r'
    and a.attnum > 0 and not a.attisdropped
    and (p_table in ('worlds', 'world_members') or p_table in (select public.restore_world_tables()));
$$;

revoke all on function public.restore_world_tables(), public.restore_world_columns(text) from public, anon, authenticated;

-- Qué tablas y columnas acepta esta base, para que la app saltee (y avise) lo que un ZIP viejo trae de más.
-- DEFINER: las dos de arriba no son públicas. Solo describe la forma de las tablas, no datos.
create function public.restore_world_schema()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_object_agg(t.name, (select jsonb_agg(c.name order by c.name) from public.restore_world_columns(t.name) c))
  from (select 'worlds' as name union all select 'world_members' union all select public.restore_world_tables()) t
  where public.can_create_worlds();
$$;

-- Cuánto ocupan los archivos de todos los mundos, para avisar antes de empezar si el respaldo no entra en el espacio
-- gratis. Es un solo número, y lo ve solo quien puede crear mundos.
create function public.restore_space_used()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint from storage.objects o
  having public.can_create_worlds();
$$;

-- ---------------------------------------------------------------------------
-- Empezar, ver qué quedó a medias y descartar
-- ---------------------------------------------------------------------------
-- DEFINER (todas las que siguen): escriben en tablas sin permiso directo. Cada una revisa quién llama.
create function public.start_world_restore(p_name text, p_slug text, p_source text, p_expected jsonb)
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

create function public.my_world_restore()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('world_id', r.world_id, 'name', w.name, 'slug', w.slug, 'source', r.source,
                            'expected', r.expected, 'loaded', r.loaded, 'step', r.step, 'created_at', r.created_at)
  from public.world_restores r join public.worlds w on w.id = r.world_id
  where r.user_id = (select auth.uid());
$$;

-- Los archivos los borra antes la app, por la API de archivos: la base no puede.
create function public.discard_world_restore(p_world_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
set statement_timeout = '55s'
as $$
begin
  delete from public.worlds w
  where w.id = p_world_id
    and exists (select 1 from public.world_restores r where r.world_id = w.id and r.user_id = (select auth.uid()));
  if not found then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Recibir filas
-- ---------------------------------------------------------------------------
-- Devuelve cuántas filas de esa tabla ya entraron. Si `p_offset` no es donde iba, no escribe nada y devuelve lo mismo:
-- así una tanda repetida (se cortó internet) no duplica, y se puede seguir otro día.
create function public.restore_world_rows(p_world_id uuid, p_table text, p_offset integer, p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
set statement_timeout = '55s'
as $$
declare
  v_user uuid := (select auth.uid());
  v_restore public.world_restores;
  v_done integer;
  v_count integer;
  v_keys text[];
  v_foreign_id text;
  v_bad boolean;
  v_cols text;
  v_values text;
  v_world_col text;
begin
  select * into v_restore from public.world_restores r
  where r.world_id = p_world_id and r.user_id = v_user for update;
  if v_restore.world_id is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_restore.step <> 0 then
    raise exception 'La restauración ya se está comprobando' using errcode = '55000';
  end if;
  if p_table is null or not v_restore.expected ? p_table then
    raise exception 'Tabla no esperada' using errcode = '22023';
  end if;
  v_done := coalesce((v_restore.loaded ->> p_table)::integer, 0);
  if p_offset is distinct from v_done then
    return v_done;
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'Filas no válidas' using errcode = '22023';
  end if;
  v_count := jsonb_array_length(p_rows);
  if v_count = 0 then
    return v_done;
  end if;
  if v_count > 1000 or v_done + v_count > (v_restore.expected ->> p_table)::integer
     or exists (select 1 from jsonb_array_elements(p_rows) e where jsonb_typeof(e) <> 'object') then
    raise exception 'Filas no válidas' using errcode = '22023';
  end if;

  -- Todas las filas de una tanda traen las mismas columnas, y todas conocidas
  select array_agg(distinct k) into v_keys from jsonb_array_elements(p_rows) e, jsonb_object_keys(e) k;
  if exists (select 1 from jsonb_array_elements(p_rows) e
             where (select count(*) from jsonb_object_keys(e)) <> cardinality(v_keys)) then
    raise exception 'Filas no válidas' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(v_keys) k
             where k not in (select c.name from public.restore_world_columns(p_table) c)) then
    raise exception 'Columna desconocida' using errcode = '22023';
  end if;

  -- La fila es de este mundo…
  v_world_col := case when p_table = 'worlds' then 'id'
                      when exists (select 1 from public.restore_world_columns(p_table) c where c.handling = 'world')
                      then 'world_id' end;
  if v_world_col is not null and exists (
       select 1 from jsonb_array_elements(p_rows) e where e ->> v_world_col is distinct from p_world_id::text) then
    raise exception 'Hay filas de otro mundo' using errcode = '22023';
  end if;
  -- … y todo identificador que aparezca, en una columna o adentro de un texto, también. Se mira la fila ya convertida:
  -- una columna uuid acepta otras formas de escribir el mismo número.
  v_foreign_id := '(?!' || left(p_world_id::text, 13)
    || ')[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
  execute format('select exists (select 1 from jsonb_populate_recordset(null::public.%I, $1) t
                                 where to_jsonb(t)::text ~* $2)', p_table)
    into v_bad using p_rows, v_foreign_id;
  if v_bad then
    raise exception 'Hay identificadores de otro mundo' using errcode = '22023';
  end if;

  if p_table = 'worlds' then
    -- El nombre, la dirección y el dueño ya los puso la base
    select string_agg(format('%1$I = t.%1$I', k), ', ') into v_cols from unnest(v_keys) k
    where k in ('description', 'settings', 'journals_folder_id', 'notify_reveals', 'default_sheet_template_id',
                'effect_recipe', 'ability_use_policy', 'mini_models_folder_id', 'combat_system', 'combat_stat_map');
    set local session_replication_role = replica;
    if v_cols is not null then
      execute format('update public.worlds w set %s from jsonb_populate_recordset(null::public.worlds, $1) t
                      where w.id = $2', v_cols) using p_rows, p_world_id;
    end if;
  elsif p_table = 'world_members' then
    -- Los jugadores no vuelven. Del GM, solo en qué partida estaba
    set local session_replication_role = replica;
    if 'current_playthrough_id' = any (v_keys) and 'role' = any (v_keys) then
      update public.world_members m set current_playthrough_id = t.current_playthrough_id
      from jsonb_populate_recordset(null::public.world_members, p_rows) t
      where m.world_id = p_world_id and m.user_id = v_user and t.role = 'gm';
    end if;
  else
    -- Las columnas que el ZIP no trae toman su valor por defecto. Las de usuario van siempre, con lo que pone la base:
    -- el dueño de un diario es el GM hasta que asigne el personaje (character_hand_over se lo pasa al jugador).
    select string_agg(quote_ident(c.name), ', ' order by c.name),
           string_agg(case when c.handling <> 'user' then format('t.%I', c.name)
                           when c.required then '$2'
                           when p_table = 'pages' and c.name = 'owner_user_id' and 'journal_participation_id' = any (v_keys)
                             then 'case when t.journal_participation_id is not null then $2 end'
                           else 'null' end, ', ' order by c.name)
      into v_cols, v_values
    from public.restore_world_columns(p_table) c
    where c.handling = 'user' or (c.handling <> 'auto' and c.name = any (v_keys));
    set local session_replication_role = replica;
    execute format('insert into public.%I (%s) select %s from jsonb_populate_recordset(null::public.%1$I, $1) t',
                   p_table, v_cols, v_values) using p_rows, v_user;
  end if;
  set local session_replication_role = origin;

  update public.world_restores
  set loaded = loaded || jsonb_build_object(p_table, v_done + v_count), updated_at = now()
  where world_id = p_world_id;
  return v_done + v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- La comprobación final (las relaciones entre tablas no se controlaron al cargar)
-- ---------------------------------------------------------------------------
-- Lo que apunta a algo que no está en el mundo: se vacía o se borra, igual que haría la base si ese algo se borrara.
-- Pasa con cualquier ZIP: los bloques de una página de la papelera salen, pero la página no.
-- Devuelve {removed: {tabla: filas}, emptied: {tabla.columna: filas}}.
create function public.restore_world_prune(p_world_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_first uuid := (left(p_world_id::text, 13) || '-0000-0000-000000000000')::uuid;
  v_last uuid := (left(p_world_id::text, 13) || '-ffff-ffff-ffffffffffff')::uuid;
  v_removed jsonb := '{}';
  v_emptied jsonb := '{}';
  v_changed boolean := true;
  v_rows integer;
  v_scope text;
  v_orphan text;
  v_key text;
  f record;
begin
  set local session_replication_role = replica;
  while v_changed loop
    v_changed := false;
    for f in
      select r.relname::text as tbl, t.relname::text as target,
             array(select a.attname::text from unnest(k.conkey) with ordinality u(n, i)
                   join pg_catalog.pg_attribute a on a.attrelid = k.conrelid and a.attnum = u.n order by u.i) as cols,
             array(select a.attname::text from unnest(k.confkey) with ordinality u(n, i)
                   join pg_catalog.pg_attribute a on a.attrelid = k.confrelid and a.attnum = u.n order by u.i) as target_cols,
             k.confdeltype = 'n' as empties,
             array(select a.attname::text from unnest(coalesce(k.confdelsetcols, k.conkey)) n
                   join pg_catalog.pg_attribute a on a.attrelid = k.conrelid and a.attnum = n) as empty_cols
      from pg_catalog.pg_constraint k
      join pg_catalog.pg_class r on r.oid = k.conrelid
      join pg_catalog.pg_class t on t.oid = k.confrelid
      where k.contype = 'f' and k.connamespace = 'public'::regnamespace
        and t.relnamespace = 'public'::regnamespace and t.relname not in ('worlds', 'profiles')
        and (r.relname in ('worlds', 'world_members') or r.relname in (select public.restore_world_tables()))
      union all
      -- Relaciones sin declarar en la base
      select v.tbl, v.target, array[v.col], array['id'], v.empties, array[v.col]
      from (values ('anchors', 'target_map_id', 'maps', false), ('board_nodes', 'ref_map_id', 'maps', false),
                   ('characters', 'cover_asset_id', 'assets', true),
                   ('character_sheets', 'source_model_id', 'character_sheets', true),
                   ('sheet_modules', 'page_id', 'pages', true), ('sheet_fields', 'page_id', 'pages', true)
           ) as v(tbl, col, target, empties)
    loop
      v_scope := case when f.tbl = 'worlds' then 'r.id = $1'
                      when (select via_column from public.export_world_via(f.tbl)) is null then 'r.world_id = $1'
                      else (select format('r.%1$I between $2 and $3', via_column) from public.export_world_via(f.tbl)) end;
      v_orphan := (select string_agg(format('r.%I is not null', c), ' and ') from unnest(f.cols) c)
        || format(' and not exists (select 1 from public.%I t where t.world_id = $1 and ', f.target)
        || (select string_agg(format('t.%I = r.%I', x.a, x.b), ' and ') from unnest(f.target_cols, f.cols) as x(a, b))
        || ')';
      if f.empties then
        execute format('update public.%I r set %s where %s and %s', f.tbl,
                       (select string_agg(format('%I = null', c), ', ') from unnest(f.empty_cols) c), v_scope, v_orphan)
          using p_world_id, v_first, v_last;
      else
        execute format('delete from public.%I r where %s and %s', f.tbl, v_scope, v_orphan)
          using p_world_id, v_first, v_last;
      end if;
      get diagnostics v_rows = row_count;
      if v_rows > 0 then
        v_changed := true;
        if f.empties then
          v_key := f.tbl || '.' || f.empty_cols[1];
          v_emptied := v_emptied || jsonb_build_object(v_key, coalesce((v_emptied ->> v_key)::integer, 0) + v_rows);
        else
          v_removed := v_removed || jsonb_build_object(f.tbl, coalesce((v_removed ->> f.tbl)::integer, 0) + v_rows);
        end if;
      end if;
    end loop;
  end loop;
  set local session_replication_role = origin;
  return jsonb_build_object('removed', v_removed, 'emptied', v_emptied);
end;
$$;

-- Lo que las relaciones no dicen: árboles que se muerden la cola, listas con gente que no está, diarios sin jugador, y
-- lo que al escribirse a mano pasa por una validación que un disparador o una función hacían.
-- Devuelve cuántos temas no se aceptaron.
create function public.restore_world_tidy(p_world_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_table text;
  v_themes integer;
begin
  set local session_replication_role = replica;
  -- El tema se convierte en estilos para todo el mundo: solo valores de la lista (igual que save_theme)
  delete from public.themes t
  where t.world_id = p_world_id
    and public.theme_problem(p_world_id, t.colors, t.fonts, t.shape, t.background) is not null;
  get diagnostics v_themes = row_count;
  -- Una mención guarda solo a dónde va: un título o un alias ahí adentro lo leería quien no ve el destino
  update public.blocks b set content = public.canonical_mentions(b.content)
  where b.world_id = p_world_id and b.content @? '$.** ? (@.type == "mention")'
    and b.content <> public.canonical_mentions(b.content);

  update public.pages p set parent_id = null
  where p.world_id = p_world_id and p.parent_id is not null and p.id not in (
    with recursive tree as (
      select id from public.pages where world_id = p_world_id and parent_id is null
      union all
      select c.id from public.pages c join tree on c.parent_id = tree.id)
    select id from tree);
  update public.blocks b set parent_block_id = null
  where b.world_id = p_world_id and b.parent_block_id is not null and b.id not in (
    with recursive tree as (
      select id from public.blocks where world_id = p_world_id and parent_block_id is null
      union all
      select c.id from public.blocks c join tree on c.parent_block_id = tree.id)
    select id from tree);

  for v_table in
    select t from public.restore_world_tables() t
    where exists (select 1 from public.restore_world_columns(t) c where c.name = 'visible_to')
  loop
    execute format('update public.%I r
      set visible_to = array(select v from unnest(r.visible_to) v where public.audiences_belong_to_world($1, array[v]))
      where r.world_id = $1 and r.visible_to <> ''{}'' and not public.audiences_belong_to_world($1, r.visible_to)',
      v_table) using p_world_id;
  end loop;
  update public.page_player_notes n
  set shared_with = array(select p.id from public.participations p
                          where p.id = any (n.shared_with) and p.id <> n.participation_id
                            and p.playthrough_id = n.playthrough_id)
  where n.world_id = p_world_id and n.shared_with <> '{}';
  update public.knowledge_requests k
  set evidence_page_ids = array(select v from unnest(k.evidence_page_ids) with ordinality u(v, i)
                                join public.pages p on p.id = v and p.world_id = p_world_id order by i)
  where k.world_id = p_world_id and k.evidence_page_ids <> '{}';
  update public.worlds w set default_sheet_template_id = null
  where w.id = p_world_id and exists (
    select 1 from public.sheet_templates t where t.id = w.default_sheet_template_id and t.kind <> 'character');

  -- Un personaje sin jugador: la carpeta de su diario es solo del GM (como en character_hand_over)
  update public.pages p set visibility = 'private'
  from public.participations pa
  where p.world_id = p_world_id and pa.journal_page_id = p.id and p.journal_participation_id = pa.id;
  set local session_replication_role = origin;
  return v_themes;
end;
$$;

-- Quién ve cada fila. No se cree lo que dice el ZIP: se copian las filas a una tabla temporal que tiene el MISMO
-- disparador que la de verdad, y de ahí se traen los resultados. Así no hay una segunda versión de las reglas.
-- Si una fila no pasa la validación, queda solo para el GM. Devuelve cuántas quedaron así.
create function public.restore_world_visibility(p_world_id uuid, p_table text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trigger record;
  v_set text;
  v_level text := '';
  v_depth integer := 0;
  v_rows integer;
  v_hidden integer := 0;
  v_id text;
begin
  select t.tgname, pg_catalog.pg_get_triggerdef(t.oid) as def into strict v_trigger
  from pg_catalog.pg_trigger t join pg_catalog.pg_proc p on p.oid = t.tgfoid
  where t.tgrelid = format('public.%I', p_table)::regclass and not t.tgisinternal and p.proname ~ 'compute_visibility$';

  execute format('create temp table %1$I (like public.%1$I)', p_table);
  execute replace(v_trigger.def, format(' ON public.%I ', p_table), format(' ON pg_temp.%I ', p_table));
  execute format('alter table pg_temp.%I enable always trigger %I', p_table, v_trigger.tgname);

  select string_agg(format('%1$I = x.%1$I', c.name), ', ') into v_set from public.restore_world_columns(p_table) c
  where c.name in ('visibility', 'visible_to', 'eff_visibility', 'eff_visible_to', 'eff_owner_user_id');

  -- Los bloques van por niveles: cada uno depende del que lo contiene, ya resuelto
  if p_table = 'blocks' then
    create temp table restore_levels (id uuid primary key, depth integer not null);
    insert into pg_temp.restore_levels
    with recursive tree as (
      select id, 0 as depth from public.blocks where world_id = p_world_id and parent_block_id is null
      union all
      select c.id, tree.depth + 1 from public.blocks c join tree on c.parent_block_id = tree.id)
    select id, depth from tree;
    v_level := ' and r.id in (select l.id from pg_temp.restore_levels l where l.depth = $2)';
  end if;

  set local session_replication_role = replica;
  loop
    begin
      execute format('insert into pg_temp.%1$I select r.* from public.%1$I r where r.world_id = $1%2$s', p_table, v_level)
        using p_world_id, v_depth;
      get diagnostics v_rows = row_count;
    exception when check_violation or insufficient_privilege or invalid_parameter_value then
      v_rows := 0;
      for v_id in execute format('select r.id::text from public.%I r where r.world_id = $1%s', p_table, v_level)
        using p_world_id, v_depth
      loop
        v_rows := v_rows + 1;
        begin
          execute format('insert into pg_temp.%1$I select r.* from public.%1$I r where r.id::text = $1', p_table) using v_id;
        exception when check_violation or insufficient_privilege or invalid_parameter_value then
          execute format('update public.%I r set visibility = ''gm'', visible_to = ''{}'' where r.id::text = $1', p_table)
            using v_id;
          execute format('insert into pg_temp.%1$I select r.* from public.%1$I r where r.id::text = $1', p_table) using v_id;
          v_hidden := v_hidden + 1;
        end;
      end loop;
    end;
    exit when v_rows = 0;
    execute format('update public.%1$I r set %2$s from pg_temp.%1$I x where r.id = x.id%3$s', p_table, v_set, v_level)
      using p_world_id, v_depth;
    exit when p_table <> 'blocks';
    v_depth := v_depth + 1;
  end loop;
  set local session_replication_role = origin;

  execute format('drop table pg_temp.%I', p_table);
  if p_table = 'blocks' then
    drop table pg_temp.restore_levels;
  end if;
  return v_hidden;
end;
$$;

revoke all on function public.restore_world_prune(uuid), public.restore_world_tidy(uuid),
  public.restore_world_visibility(uuid, text) from public, anon, authenticated;

-- Hace el paso que sigue y dice si terminó. Va por pasos para que ninguno se pase del tiempo máximo.
create function public.advance_world_restore(p_world_id uuid)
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
  v_report := v_restore.report;

  if v_restore.step = 0 then
    if exists (select 1 from jsonb_each_text(v_restore.expected) e
               where e.value::integer <> coalesce((v_restore.loaded ->> e.key)::integer, 0)) then
      raise exception 'Faltan filas por cargar' using errcode = '55000';
    end if;
    v_report := public.restore_world_prune(p_world_id);
    v_count := public.restore_world_tidy(p_world_id);
    if v_count > 0 then
      v_report := jsonb_set(v_report, '{removed,themes}',
                            to_jsonb(v_count + coalesce((v_report -> 'removed' ->> 'themes')::integer, 0)));
    end if;

  elsif v_restore.step in (1, 2) then
    foreach v_table in array case when v_restore.step = 1 then array['pages', 'blocks'] else array[
      'property_definitions', 'page_property_values', 'infobox_images', 'page_layers', 'maps', 'map_layers', 'map_pins',
      'timelines', 'timeline_events', 'boards', 'board_nodes', 'board_edges', 'anchors', 'links'] end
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

revoke execute on function public.restore_world_schema(), public.restore_space_used(),
  public.start_world_restore(text, text, text, jsonb),
  public.my_world_restore(), public.discard_world_restore(uuid), public.restore_world_rows(uuid, text, integer, jsonb),
  public.advance_world_restore(uuid) from public, anon;
grant execute on function public.restore_world_schema(), public.restore_space_used(),
  public.start_world_restore(text, text, text, jsonb),
  public.my_world_restore(), public.discard_world_restore(uuid), public.restore_world_rows(uuid, text, integer, jsonb),
  public.advance_world_restore(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- La papelera no muestra ni recupera un mundo a medio restaurar
-- ---------------------------------------------------------------------------
create or replace function public.list_trashed_worlds()
returns table (id uuid, name text, deleted_at timestamptz, purge_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select w.id, w.name, w.deleted_at, w.deleted_at + interval '30 days'
  from public.worlds w
  where w.owner_id = (select auth.uid()) and w.deleted_at is not null
    and not exists (select 1 from public.world_restores r where r.world_id = w.id)
  order by w.deleted_at desc;
$$;

create or replace function public.restore_world(p_world_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.worlds set deleted_at = null
  where id = p_world_id and owner_id = (select auth.uid()) and deleted_at is not null
    and not exists (select 1 from public.world_restores r where r.world_id = p_world_id);
  if not found then
    raise exception 'only the owner can restore a world' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.purge_world(p_world_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.worlds
  where id = p_world_id and owner_id = (select auth.uid()) and deleted_at is not null
    and not exists (select 1 from public.world_restores r where r.world_id = p_world_id);
  if not found then
    raise exception 'only the owner can purge a world in the trash' using errcode = '42501';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Los archivos: solo a la carpeta del mundo que uno está restaurando
-- ---------------------------------------------------------------------------
-- Los tipos y tamaños permitidos son los del bucket, como siempre.
create function public.is_my_restore_folder(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.world_restores r
    where r.user_id = (select auth.uid()) and r.world_id::text = (storage.foldername(p_name))[1]);
$$;
revoke execute on function public.is_my_restore_folder(text) from public, anon;
grant execute on function public.is_my_restore_folder(text) to authenticated;

create policy world_assets_insert_restore on storage.objects for insert to authenticated
  with check (bucket_id = 'world-assets' and public.is_my_restore_folder(name));
create policy world_assets_select_restore on storage.objects for select to authenticated
  using (bucket_id = 'world-assets' and public.is_my_restore_folder(name));
create policy world_assets_delete_restore on storage.objects for delete to authenticated
  using (bucket_id = 'world-assets' and public.is_my_restore_folder(name));
