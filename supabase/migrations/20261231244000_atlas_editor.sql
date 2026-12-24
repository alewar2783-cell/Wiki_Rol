-- Atlas (M3): editar los mapas adentro de la wiki, con sus últimas versiones, sin que otra pestaña ni una importación
-- pisen nada en silencio. Plan: docs/PLAN-MAPAS.md.
--
--   * Solo el GM edita, y solo con estas funciones: las tablas del atlas siguen sin leerse ni escribirse directo.
--   * A un jugador no le llega nada nuevo: ni la revisión de un mapa, ni sus versiones, ni un aviso porque se movió algo.
--     `get_atlas` no cambia.
--   * Lo que se agrega nace oculto.
--
-- No cambia `maps` ni `map_fog`: ni columnas, ni permisos, ni disparadores. La versión anterior de la aplicación funciona
-- igual con esto puesto.
--
-- Volver atrás: borrar las ocho funciones nuevas, la tabla `atlas_versions` y las columnas `revision` y `edited_at` de
-- `atlas_maps`, y volver a crear atlas_import_state e import_atlas (20261231240000).

-- ---------------------------------------------------------------------------
-- Columnas y tabla nuevas
-- ---------------------------------------------------------------------------
-- La revisión no es un número: la elige quien guarda. Así, si se corta internet y no llega la respuesta, el que guardó
-- reconoce su propio cambio y no lo toma por uno ajeno.
alter table public.atlas_maps
  add column revision uuid not null default gen_random_uuid(),
  add column edited_at timestamptz; -- cuándo se editó en la wiki desde la última importación; null: está como vino
comment on column public.atlas_maps.revision is 'Cambia con cada guardado, para no pisar otra pestaña. Solo la recibe el GM.';

-- Cómo estaba un mapa antes de un cambio. Las últimas 20 por mapa: pesa mucho menos que auditar cada guardado.
create table public.atlas_versions (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  map_id uuid not null references public.atlas_maps (map_id) on delete cascade,
  -- Qué se estaba por hacer
  reason text not null check (reason in ('edit', 'import', 'restore')),
  -- {drawing, spots: [{mark, key, kind, name, data}], roads: [{from, to, via}]}. Sin islas: no se editan
  content jsonb not null,
  -- Las marcas que nombra: mientras alguna versión la nombre, una marca quitada conserva su página y quién la ve
  marks uuid[] not null default '{}',
  -- clock_timestamp y no now(): dos en la misma transacción quedan en orden
  created_at timestamptz not null default clock_timestamp()
);
comment on table public.atlas_versions is
  'Las últimas 20 versiones de cada mapa del atlas. Sin políticas: solo el GM, con las funciones de esta migración.';
create index atlas_versions_map_idx on public.atlas_versions (map_id, created_at desc);
create index atlas_versions_world_idx on public.atlas_versions (world_id);
alter table public.atlas_versions enable row level security;
revoke all on public.atlas_versions from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Guardar una versión
-- ---------------------------------------------------------------------------
-- Al editar, una cada 10 minutos: la de antes de empezar. Antes de importar o de volver atrás, siempre.
create function public.atlas_keep_version(p_map_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid := (select world_id from public.atlas_maps where map_id = p_map_id);
begin
  if p_reason = 'edit' and exists (
       select 1 from public.atlas_versions v
       where v.map_id = p_map_id and v.created_at > clock_timestamp() - interval '10 minutes') then
    return;
  end if;
  insert into public.atlas_versions (world_id, map_id, reason, content, marks)
  select a.world_id, a.map_id, p_reason, jsonb_build_object(
      'drawing', a.drawing,
      'spots', coalesce(s.spots, '[]'::jsonb),
      'roads', (select coalesce(jsonb_agg(jsonb_build_object('from', r.from_mark, 'to', r.to_mark, 'via', r.via)), '[]'::jsonb)
                from public.atlas_roads r where r.map_id = a.map_id)),
    coalesce(s.marks, '{}')
  from public.atlas_maps a
  cross join lateral (
    select jsonb_agg(jsonb_build_object('mark', k.id, 'key', k.key, 'kind', k.kind, 'name', k.name, 'data', o.data)) as spots,
           array_agg(k.id) as marks
    from public.atlas_spots o join public.atlas_marks k on k.id = o.mark_id
    where o.map_id = a.map_id and k.kind <> 'island') s
  where a.map_id = p_map_id;

  delete from public.atlas_versions v
  where v.map_id = p_map_id and v.id not in (
    select n.id from public.atlas_versions n where n.map_id = p_map_id order by n.created_at desc limit 20);
  perform public.atlas_drop_loose_marks(v_world);
end;
$$;

-- Una marca que no está en ningún mapa ni en ninguna versión se borra. Mientras tanto no la recibe ningún jugador:
-- `get_atlas` parte de los lugares de cada mapa.
create function public.atlas_drop_loose_marks(p_world_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.atlas_marks k
  where k.world_id = p_world_id
    and not exists (select 1 from public.atlas_spots o where o.mark_id = k.id)
    and not exists (select 1 from public.atlas_versions v where v.world_id = p_world_id and k.id = any (v.marks));
$$;

-- ¿Es el GM de ese mundo, y no una IA conectada en su nombre? Si no, corta con el error de siempre.
create function public.atlas_only_gm(p_world_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_world_id is null or public.is_ai_request()
     or not coalesce(p_world_id = any (public.my_gm_world_ids()), false) then
    raise exception 'Solo el GM cambia un atlas' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public.atlas_keep_version(uuid, text), public.atlas_drop_loose_marks(uuid),
  public.atlas_only_gm(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Abrir el editor
-- ---------------------------------------------------------------------------
-- El atlas entero y la revisión de cada mapa, leídos en el mismo instante: {atlas, revisions: {mapa: revisión}}.
-- DEFINER: las tablas no se leen directo.
create function public.open_atlas_editor(p_world_id uuid, p_map_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.atlas_only_gm(p_world_id);
  return jsonb_build_object(
    'atlas', public.get_atlas(p_world_id, p_map_id),
    'revisions', (select coalesce(jsonb_object_agg(a.map_id, a.revision), '{}'::jsonb)
                  from public.atlas_maps a where a.world_id = p_world_id));
end;
$$;

-- ---------------------------------------------------------------------------
-- Guardar lo editado
-- ---------------------------------------------------------------------------
-- Todo junto o nada. p_data = {
--   marks: [{id, kind, name, rename}],   las nuevas (nacen ocultas) y las que cambiaron de nombre (rename)
--   maps: [{id, bases: [revisión], next, drawing?, spots: [{mark, data}], gone: [marca], roads?: [{from, to, via}]}]}
-- `spots` son los que cambiaron y `gone` los que se quitaron: lo que no se nombra queda como está. `drawing` y `roads`
-- van enteros, o no van. `bases` son las revisiones que quien guarda reconoce como suyas.
-- Devuelve {conflicts: [mapa]}: si otro cambió alguno de esos mapas, no guarda nada.
-- DEFINER: las tablas no se escriben directo.
create function public.save_atlas_edit(p_world_id uuid, p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conflicts jsonb;
  v_map record;
begin
  perform public.atlas_only_gm(p_world_id);
  if jsonb_typeof(p_data -> 'maps') is distinct from 'array'
     or jsonb_typeof(p_data -> 'marks') is distinct from 'array' then
    raise exception 'Cambio no válido' using errcode = '22023';
  end if;
  if jsonb_array_length(p_data -> 'maps') > 60 or jsonb_array_length(p_data -> 'marks') > 3000
     or octet_length(p_data::text) > 5000000 then
    raise exception 'El cambio es demasiado grande' using errcode = '54000';
  end if;
  -- De a uno por mundo, también con las importaciones
  perform pg_advisory_xact_lock(hashtextextended('atlas:' || p_world_id::text, 0));

  -- Un mapa de otro mundo, o que ya no está, responde igual que uno que cambió
  select jsonb_agg(x.id) into v_conflicts
  from jsonb_to_recordset(p_data -> 'maps') as x(id uuid, bases jsonb)
  left join public.atlas_maps a on a.map_id = x.id and a.world_id = p_world_id
  where a.map_id is null or not coalesce(x.bases ? a.revision::text, false);
  if v_conflicts is not null then
    return jsonb_build_object('conflicts', v_conflicts);
  end if;

  for v_map in select x.id from jsonb_to_recordset(p_data -> 'maps') as x(id uuid) loop
    perform public.atlas_keep_version(v_map.id, 'edit');
  end loop;

  insert into public.atlas_marks (id, world_id, key, kind, name)
  select x.id, p_world_id, 'w:' || x.id, x.kind, btrim(x.name)
  from jsonb_to_recordset(p_data -> 'marks') as x(id uuid, kind text, name text)
  where x.kind in ('place', 'zone')
  on conflict (id) do nothing;
  update public.atlas_marks k set name = btrim(x.name)
  from jsonb_to_recordset(p_data -> 'marks') as x(id uuid, name text, rename boolean)
  where k.id = x.id and k.world_id = p_world_id and x.rename and k.name is distinct from btrim(x.name);

  for v_map in
    select x.* from jsonb_to_recordset(p_data -> 'maps')
      as x(id uuid, next uuid, drawing jsonb, spots jsonb, gone jsonb, roads jsonb)
  loop
    -- Lo que contiene a otro mapa no se quita: ese mapa quedaría suelto
    if exists (select 1 from public.atlas_maps c
               where c.parent_id = v_map.id and coalesce(v_map.gone ? c.mark_id::text, false)) then
      raise exception 'Ese lugar tiene un mapa adentro' using errcode = '23514';
    end if;
    -- (se lleva los caminos que llegaban)
    delete from public.atlas_spots o using public.atlas_marks k
    where o.map_id = v_map.id and k.id = o.mark_id and k.kind <> 'island' and v_map.gone ? o.mark_id::text;

    -- Una marca de otro mundo no entra: se cuenta lo que se guardó
    if exists (select 1 from jsonb_to_recordset(v_map.spots) as o(mark uuid)
               where not exists (select 1 from public.atlas_marks k
                                 where k.id = o.mark and k.world_id = p_world_id and k.kind <> 'island')) then
      raise exception 'Cambio no válido' using errcode = '22023';
    end if;
    insert into public.atlas_spots (map_id, mark_id, world_id, data)
    select v_map.id, o.mark, p_world_id, o.data
    from jsonb_to_recordset(v_map.spots) as o(mark uuid, data jsonb)
    on conflict (map_id, mark_id) do update set data = excluded.data;

    if jsonb_typeof(v_map.roads) = 'array' then
      -- Los que siguen igual no se tocan: su orden lo recibe también quien no ve lo que cambió
      delete from public.atlas_roads r
      where r.map_id = v_map.id and not exists (
        select 1 from jsonb_to_recordset(v_map.roads) as n("from" uuid, "to" uuid, via jsonb)
        where n."from" = r.from_mark and n."to" = r.to_mark and n.via = r.via);
      insert into public.atlas_roads (world_id, map_id, from_mark, to_mark, via)
      select distinct p_world_id, v_map.id, n."from", n."to", n.via
      from jsonb_to_recordset(v_map.roads) as n("from" uuid, "to" uuid, via jsonb)
      where not exists (select 1 from public.atlas_roads r
                        where r.map_id = v_map.id and r.from_mark = n."from" and r.to_mark = n."to" and r.via = n.via);
    end if;

    update public.atlas_maps a
    set drawing = case when jsonb_typeof(v_map.drawing) = 'object' then v_map.drawing else a.drawing end,
        revision = v_map.next, edited_at = now()
    where a.map_id = v_map.id;
  end loop;
  return jsonb_build_object('conflicts', '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Las versiones de un mapa
-- ---------------------------------------------------------------------------
-- DEFINER (las dos): la tabla no se lee ni se escribe directo.
create function public.get_atlas_versions(p_map_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  -- Un mapa que no existe responde igual que uno ajeno
  perform public.atlas_only_gm((select a.world_id from public.atlas_maps a where a.map_id = p_map_id));
  return (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'at', v.created_at, 'reason', v.reason)
                                    order by v.created_at desc), '[]'::jsonb)
          from public.atlas_versions v where v.map_id = p_map_id);
end;
$$;

-- Vuelve un mapa a como estaba, y guarda antes cómo está ahora. Los nombres no cambian: son del lugar, no del mapa. Una
-- marca que ya no existe se vuelve a crear, oculta y sin página.
create function public.restore_atlas_version(p_version_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.atlas_versions;
begin
  select * into v from public.atlas_versions where id = p_version_id;
  perform public.atlas_only_gm(v.world_id);
  perform pg_advisory_xact_lock(hashtextextended('atlas:' || v.world_id::text, 0));
  perform public.atlas_keep_version(v.map_id, 'restore');

  insert into public.atlas_marks (id, world_id, key, kind, name)
  select s.mark, v.world_id, s.key, s.kind, s.name
  from jsonb_to_recordset(v.content -> 'spots') as s(mark uuid, key text, kind text, name text)
  on conflict do nothing;

  -- Lo que hoy contiene a otro mapa se queda aunque la versión no lo tenga
  delete from public.atlas_spots o using public.atlas_marks k
  where o.map_id = v.map_id and k.id = o.mark_id and k.kind <> 'island'
    and not exists (select 1 from public.atlas_maps c where c.parent_id = v.map_id and c.mark_id = o.mark_id);
  -- (una marca borrada y vuelta a importar tiene otro id: se la reconoce por su clave)
  insert into public.atlas_spots (map_id, mark_id, world_id, data)
  select v.map_id, k.id, v.world_id, s.data
  from jsonb_to_recordset(v.content -> 'spots') as s(mark uuid, key text, data jsonb)
  join public.atlas_marks k on k.world_id = v.world_id and k.key = s.key
  on conflict (map_id, mark_id) do update set data = excluded.data;

  delete from public.atlas_roads where map_id = v.map_id;
  insert into public.atlas_roads (world_id, map_id, from_mark, to_mark, via)
  select v.world_id, v.map_id, f.id, t.id, r.via
  from jsonb_to_recordset(v.content -> 'roads') as r("from" uuid, "to" uuid, via jsonb)
  join jsonb_to_recordset(v.content -> 'spots') as sf(mark uuid, key text) on sf.mark = r."from"
  join jsonb_to_recordset(v.content -> 'spots') as st(mark uuid, key text) on st.mark = r."to"
  join public.atlas_marks f on f.world_id = v.world_id and f.key = sf.key
  join public.atlas_marks t on t.world_id = v.world_id and t.key = st.key;

  update public.atlas_maps set drawing = v.content -> 'drawing', revision = gen_random_uuid(), edited_at = now()
  where map_id = v.map_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Volver a importar sin pisar lo editado
-- ---------------------------------------------------------------------------
-- Es la de 20261231240000 y además dice qué mapas se editaron en la wiki y con qué revisión.
create or replace function public.atlas_import_state(p_world_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_world_id is null or not coalesce(p_world_id = any (public.my_gm_world_ids()), false) then
    raise exception 'Solo el GM importa un atlas' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'maps', (select coalesce(jsonb_agg(jsonb_build_object('key', a.key, 'id', a.map_id, 'hash', a.ground_hash,
                                                          'revision', a.revision, 'edited', a.edited_at is not null)), '[]')
             from public.atlas_maps a where a.world_id = p_world_id),
    'islands', (select coalesce(jsonb_agg(jsonb_build_object(
                         'key', k.key, 'asset', o.asset_id, 'hash', o.data ->> 'hash')), '[]')
                from public.atlas_spots o join public.atlas_marks k on k.id = o.mark_id
                where o.world_id = p_world_id and o.asset_id is not null));
end;
$$;

-- Es la de 20261231240000 con una regla más: un mapa editado en la wiki no se pisa sin decirlo. Cada mapa del archivo
-- puede traer `keep` (conserva lo editado: solo cambian el suelo, las islas y dónde encaja) o `base` (lo reemplaza: es la
-- revisión que vio quien aceptó perderlo). Sin ninguna de las dos, o si cambió desde entonces, no se importa nada. Antes de
-- reemplazarlo se guarda una versión. Un mapa sin editar se actualiza como siempre.
create or replace function public.import_atlas(p_world_id uuid, p_data jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_maps uuid[];
  v_kept uuid[];
  v_map uuid;
begin
  if p_world_id is null or not coalesce(p_world_id = any (public.my_gm_world_ids()), false) then
    raise exception 'Solo el GM importa un atlas' using errcode = '42501';
  end if;
  if jsonb_typeof(p_data -> 'maps') is distinct from 'array'
     or jsonb_typeof(p_data -> 'marks') is distinct from 'array' then
    raise exception 'Atlas no válido' using errcode = '22023';
  end if;
  if jsonb_array_length(p_data -> 'maps') not between 1 and 60 or jsonb_array_length(p_data -> 'marks') > 3000
     or octet_length(p_data::text) > 5000000 then
    raise exception 'El atlas es demasiado grande' using errcode = '54000';
  end if;
  -- Dos importaciones del mismo mundo van de a una
  perform pg_advisory_xact_lock(hashtextextended('atlas:' || p_world_id::text, 0));

  -- Lo editado en la wiki: se conserva, se reemplaza a sabiendas, o no se importa
  select coalesce(array_agg(a.map_id), '{}') into v_kept
  from jsonb_to_recordset(p_data -> 'maps') as x(id uuid, keep boolean)
  join public.atlas_maps a on a.map_id = x.id and a.world_id = p_world_id
  where a.edited_at is not null and x.keep;
  if exists (select 1 from jsonb_to_recordset(p_data -> 'maps') as x(id uuid, base uuid)
             join public.atlas_maps a on a.map_id = x.id and a.world_id = p_world_id
             where a.edited_at is not null and a.map_id <> all (v_kept) and x.base is distinct from a.revision) then
    raise exception 'El atlas se editó en la wiki' using errcode = '55000';
  end if;
  for v_map in
    select a.map_id from jsonb_to_recordset(p_data -> 'maps') as x(id uuid)
    join public.atlas_maps a on a.map_id = x.id and a.world_id = p_world_id
    where a.edited_at is not null and a.map_id <> all (v_kept)
  loop
    perform public.atlas_keep_version(v_map, 'import');
  end loop;

  insert into public.atlas_marks as k (world_id, key, kind, name)
  select p_world_id, x.key, x.kind, btrim(x.name)
  from jsonb_to_recordset(p_data -> 'marks') as x(key text, kind text, name text)
  on conflict (world_id, key) do update set name = excluded.name
    where k.name is distinct from excluded.name
      -- el nombre también se edita: el de un lugar de un mapa que se conserva no cambia
      and not exists (select 1 from public.atlas_spots o where o.mark_id = k.id and o.map_id = any (v_kept));

  -- (la clave foránea compuesta rechaza un mapa de otro mundo)
  insert into public.atlas_maps (map_id, world_id, key, ground_hash, drawing)
  select x.id, p_world_id, x.key, x.hash, x.drawing
  from jsonb_to_recordset(p_data -> 'maps') as x(id uuid, key text, hash text, drawing jsonb)
  on conflict (map_id) do update set
      ground_hash = excluded.ground_hash,
      drawing = case when atlas_maps.map_id = any (v_kept) then atlas_maps.drawing else excluded.drawing end,
      edited_at = case when atlas_maps.map_id = any (v_kept) then atlas_maps.edited_at end,
      revision = case when atlas_maps.map_id = any (v_kept) then atlas_maps.revision else gen_random_uuid() end
    where atlas_maps.world_id = p_world_id and atlas_maps.key = excluded.key;

  select array_agg(a.map_id) into v_maps
  from jsonb_to_recordset(p_data -> 'maps') as x(id uuid, key text)
  join public.atlas_maps a on a.map_id = x.id and a.key = x.key and a.world_id = p_world_id;
  if coalesce(cardinality(v_maps), 0) <> jsonb_array_length(p_data -> 'maps') then
    raise exception 'Atlas no válido' using errcode = '22023';
  end if;

  update public.atlas_maps a
  set parent_id = up.map_id, mark_id = k.id, center_x = x.x, center_y = x.y, scale = x.scale
  from jsonb_to_recordset(p_data -> 'maps')
         as x(id uuid, parent text, mark text, x double precision, y double precision, scale double precision)
  left join public.atlas_maps up on up.world_id = p_world_id and up.key = x.parent
  left join public.atlas_marks k on k.world_id = p_world_id and k.key = x.mark
  where a.map_id = x.id;

  -- (borra también los caminos, que cuelgan de los lugares). De un mapa que se conserva, solo cambian las islas
  delete from public.atlas_spots o using public.atlas_marks k
  where k.id = o.mark_id and o.map_id = any (v_maps) and (o.map_id <> all (v_kept) or k.kind = 'island');
  insert into public.atlas_spots (map_id, mark_id, world_id, data, asset_id)
  select x.id, k.id, p_world_id, o.data, o.asset
  from jsonb_to_recordset(p_data -> 'maps') as x(id uuid, spots jsonb)
  cross join jsonb_to_recordset(x.spots) as o(mark text, data jsonb, asset uuid)
  join public.atlas_marks k on k.world_id = p_world_id and k.key = o.mark
  where x.id <> all (v_kept) or k.kind = 'island';

  insert into public.atlas_roads (world_id, map_id, from_mark, to_mark, via)
  select p_world_id, x.id, f.id, t.id, r.via
  from jsonb_to_recordset(p_data -> 'maps') as x(id uuid, roads jsonb)
  cross join jsonb_to_recordset(x.roads) as r("from" text, "to" text, via jsonb)
  join public.atlas_marks f on f.world_id = p_world_id and f.key = r."from"
  join public.atlas_marks t on t.world_id = p_world_id and t.key = r."to"
  where x.id <> all (v_kept);

  -- Una marca que ya no está en ningún mapa se borra (o espera, si una versión todavía la nombra)
  perform public.atlas_drop_loose_marks(p_world_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Borrar un mapa del atlas: desaparece enseguida de quien lo tenga abierto
-- ---------------------------------------------------------------------------
-- El borrado y el aviso salen juntos, sin otro disparador en `maps`. El aviso es el de siempre, sin datos, y le llega solo
-- a quien veía ese mapa. Devuelve false si no es un mapa del atlas o no es suyo: la aplicación sigue como con los demás.
-- DEFINER: tiene que alcanzar a todos los jugadores del mundo.
create function public.delete_atlas_map(p_map_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_map public.maps;
  v_viewers uuid[];
begin
  select m.* into v_map from public.maps m join public.atlas_maps a on a.map_id = m.id
  where m.id = p_map_id and m.world_id = any (public.my_gm_world_ids());
  if v_map.id is null or public.is_ai_request() then
    return false;
  end if;
  select array_agg(u.id) into v_viewers
  from public.atlas_viewers(v_map.world_id, v_map.eff_visibility, v_map.eff_visible_to, v_map.eff_owner_user_id) as u(id);
  delete from public.maps where id = v_map.id;
  insert into public.atlas_events (world_id, user_id) select v_map.world_id, u from unnest(v_viewers) u;
  return true;
end;
$$;

revoke execute on function public.open_atlas_editor(uuid, uuid), public.save_atlas_edit(uuid, jsonb),
  public.get_atlas_versions(uuid), public.restore_atlas_version(uuid), public.delete_atlas_map(uuid) from public, anon;
grant execute on function public.open_atlas_editor(uuid, uuid), public.save_atlas_edit(uuid, jsonb),
  public.get_atlas_versions(uuid), public.restore_atlas_version(uuid), public.delete_atlas_map(uuid) to authenticated;
