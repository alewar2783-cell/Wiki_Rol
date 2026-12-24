-- Atlas (M1): mapas que se acercan, uno adentro de otro. Plan: docs/PLAN-MAPAS.md.
--
-- Cada nivel (mundo, región, ciudad) es una fila común de `maps`; acá se guarda lo que `maps` no tiene: qué mapa va
-- adentro de cuál, los dibujos sueltos, y los lugares, zonas y caminos. Un lugar es uno solo aunque se vea en varios
-- niveles (`atlas_marks`), con una posición por mapa (`atlas_spots`).
--
-- Quién ve qué:
--   * Las tablas no se leen ni se escriben directo: solo por las tres funciones del final.
--   * Lo que alguien no ve no viaja: ni nombre, ni posición, ni id, ni cuántos hay.
--   * Un mapa de adentro sale solo si se ven el mapa, el de arriba y el lugar o la zona que lo contiene.
--   * Todo nace oculto. Una importación nunca abre nada, y conserva lo ya descubierto.
--
-- No cambia nada que ya exista: ni columnas, permisos o disparadores de `maps`, `map_layers`, `map_pins` y `map_fog`, ni
-- el cuerpo de ninguna función. Volver atrás: borrar las tres funciones, los disparadores `*_atlas*` y las cuatro tablas;
-- los mapas quedan como una imagen común.

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------
create table public.atlas_marks (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  -- La reconoce al volver a importar, para no perder quién la ve ni su página
  key text not null check (char_length(key) between 1 and 200),
  kind text not null check (kind in ('place', 'zone', 'island')),
  name text not null check (length(btrim(name)) between 1 and 120),
  page_id uuid,
  visibility public.visibility_level not null default 'gm' check (visibility <> 'private'),
  visible_to uuid[] not null default '{}',
  eff_visibility public.visibility_level not null default 'gm',
  eff_visible_to uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (world_id, key),
  unique (id, world_id),
  foreign key (page_id, world_id) references public.pages (id, world_id) on delete set null (page_id)
);
comment on table public.atlas_marks is
  'Lugares, zonas e islas del atlas: uno solo aunque se vea en varios mapas. Sin políticas: se lee con get_atlas.';

create table public.atlas_maps (
  map_id uuid primary key,
  world_id uuid not null references public.worlds (id) on delete cascade,
  key text not null check (key ~ '^[a-z0-9-]{1,60}$'),
  -- Adentro de qué mapa va y qué lugar o zona lo contiene. Si la marca se borra, el mapa deja de mostrarse adentro.
  parent_id uuid references public.atlas_maps (map_id) on delete set null,
  mark_id uuid,
  center_x double precision,
  center_y double precision,
  scale double precision check (scale between 0.1 and 1000),
  -- Huella del suelo, para no volver a subir el que no cambió
  ground_hash text not null check (char_length(ground_hash) between 1 and 100),
  -- Dibujos sueltos, calles y murallas: se ven con el mapa. Nada secreto va acá.
  drawing jsonb not null check (jsonb_typeof(drawing) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (world_id, key),
  check (parent_id <> map_id),
  foreign key (map_id, world_id) references public.maps (id, world_id) on delete cascade,
  foreign key (mark_id, world_id) references public.atlas_marks (id, world_id) on delete set null (mark_id)
);
comment on table public.atlas_maps is
  'Qué mapas forman el atlas y cómo se anidan. Sin políticas: se lee con get_atlas.';

create table public.atlas_spots (
  map_id uuid not null references public.atlas_maps (map_id) on delete cascade,
  mark_id uuid not null,
  world_id uuid not null references public.worlds (id) on delete cascade,
  -- Lugar: posición, pieza y tamaño. Zona: borde y color. Isla: caja, costa y huella.
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  asset_id uuid, -- solo una isla: su imagen
  primary key (map_id, mark_id),
  foreign key (mark_id, world_id) references public.atlas_marks (id, world_id) on delete cascade,
  foreign key (asset_id, world_id) references public.assets (id, world_id)
);
comment on table public.atlas_spots is
  'Dónde está cada marca en cada mapa. Sin políticas: se lee con get_atlas.';

create table public.atlas_roads (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  map_id uuid not null,
  from_mark uuid not null,
  to_mark uuid not null,
  via jsonb not null default '[]' check (jsonb_typeof(via) = 'array'),
  foreign key (map_id, from_mark) references public.atlas_spots (map_id, mark_id) on delete cascade,
  foreign key (map_id, to_mark) references public.atlas_spots (map_id, mark_id) on delete cascade
);
comment on table public.atlas_roads is
  'Caminos entre dos lugares de un mapa. Sin políticas: se lee con get_atlas.';

create index atlas_marks_page_idx on public.atlas_marks (page_id) where page_id is not null;
create index atlas_marks_visible_to_idx on public.atlas_marks using gin (visible_to);
create index atlas_maps_parent_idx on public.atlas_maps (parent_id) where parent_id is not null;
create index atlas_maps_mark_idx on public.atlas_maps (mark_id) where mark_id is not null;
create index atlas_spots_mark_idx on public.atlas_spots (mark_id);
create index atlas_spots_asset_idx on public.atlas_spots (asset_id) where asset_id is not null;
create index atlas_roads_map_idx on public.atlas_roads (map_id);

alter table public.atlas_marks enable row level security;
alter table public.atlas_maps enable row level security;
alter table public.atlas_spots enable row level security;
alter table public.atlas_roads enable row level security;
revoke all on public.atlas_marks, public.atlas_maps, public.atlas_spots, public.atlas_roads from anon, authenticated;

create trigger atlas_marks_set_updated_at before update on public.atlas_marks
  for each row execute function public.set_updated_at();
create trigger atlas_maps_set_updated_at before update on public.atlas_maps
  for each row execute function public.set_updated_at();
-- Solo las marcas van a la auditoría. El dibujo pesa hasta 100 KB por mapa: guardarlo en cada cambio llenaría la base.
create trigger atlas_marks_audit after insert or update or delete on public.atlas_marks
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- Visibilidad efectiva de una marca (la del mapa se consulta al leer, no se copia)
-- ---------------------------------------------------------------------------
-- DEFINER: lee las partidas del mundo para abrir la lista.
create function public.atlas_marks_compute_visibility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.visible_to := coalesce(array(select distinct unnest(new.visible_to)), '{}');
  if new.visibility = 'custom' then
    if not public.audiences_belong_to_world(new.world_id, new.visible_to) then
      raise exception 'Las audiencias deben ser campañas, partidas o personajes de este mundo'
        using errcode = '23514';
    end if;
    new.eff_visible_to := public.expand_audiences(new.world_id, new.visible_to);
  else
    new.visible_to := '{}';
    new.eff_visible_to := '{}';
  end if;
  new.eff_visibility := new.visibility;
  return new;
end;
$$;
create trigger atlas_marks_before_write_compute_visibility
  before insert or update of visibility, visible_to on public.atlas_marks
  for each row execute function public.atlas_marks_compute_visibility();

-- Alguien entra o sale de una partida: se vuelve a abrir la lista de lo revelado a esa partida, campaña o personaje.
-- DEFINER: la llama un disparador y tiene que alcanzar todas las filas del mundo.
create function public.refresh_atlas_audience_expansion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.participations := coalesce(new, old);
  v_campaign uuid;
begin
  select campaign_id into v_campaign from public.playthroughs where id = v_row.playthrough_id;
  update public.atlas_marks set visible_to = visible_to
    where world_id = v_row.world_id and visibility = 'custom'
      and visible_to && array[v_row.id, v_row.playthrough_id, v_row.character_id, v_campaign];
  return null;
end;
$$;
create trigger participations_after_change_refresh_atlas
  after insert or delete on public.participations
  for each row execute function public.refresh_atlas_audience_expansion();

-- Antes de borrar una audiencia, su id sale de las listas (lo mismo que prune_deleted_audience, sin cambiar esa función).
-- DEFINER: la llama un disparador y tiene que alcanzar todas las filas del mundo.
create function public.prune_deleted_atlas_audience()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Si se está borrando el mundo entero, sus filas se van solas
  if exists (select 1 from public.worlds where id = old.world_id) then
    update public.atlas_marks set visible_to = array_remove(visible_to, old.id)
      where world_id = old.world_id and visible_to @> array[old.id];
  end if;
  return old;
end;
$$;
create trigger campaigns_before_delete_prune_atlas before delete on public.campaigns
  for each row execute function public.prune_deleted_atlas_audience();
create trigger playthroughs_before_delete_prune_atlas before delete on public.playthroughs
  for each row execute function public.prune_deleted_atlas_audience();
create trigger characters_before_delete_prune_atlas before delete on public.characters
  for each row execute function public.prune_deleted_atlas_audience();
create trigger participations_before_delete_prune_atlas before delete on public.participations
  for each row execute function public.prune_deleted_atlas_audience();

revoke execute on function public.atlas_marks_compute_visibility(), public.refresh_atlas_audience_expansion(),
  public.prune_deleted_atlas_audience() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Leer: el atlas al que pertenece un mapa, para quien pregunta
-- ---------------------------------------------------------------------------
-- Null si no es del mundo, si no ve el mapa o si ese mapa no es del atlas: las tres respuestas son iguales.
-- DEFINER: las tablas no se leen directo; cada fila pasa por scope_sees.
create function public.get_atlas(p_world_id uuid, p_map_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s record;
  v_root uuid;
  v_result jsonb;
begin
  if p_world_id is null or not coalesce(p_world_id = any (public.my_world_ids()), false) then
    return null;
  end if;
  -- «Ver como» solo vale para el GM; si lo manda un jugador, se ignora
  perform public.apply_view_as(p_world_id,
    case when p_world_id = any (public.my_gm_world_ids()) then p_as_participation end);
  s := public.viewer_scope(p_world_id);

  with recursive seen_marks as materialized (
    select k.id from public.atlas_marks k
    where k.world_id = p_world_id
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer, k.eff_visibility, k.eff_visible_to, null)
  ), seen_maps as materialized (
    select a.map_id,
           -- Sin su marca a la vista, el mapa no cuelga de nadie
           case when a.mark_id in (select id from seen_marks) then a.parent_id end as parent_id
    from public.atlas_maps a
    join public.maps m on m.id = a.map_id
    where a.world_id = p_world_id
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                            m.eff_visibility, m.eff_visible_to, m.eff_owner_user_id)
  ), up as (
    select q.map_id, q.parent_id, 0 as depth from seen_maps q where q.map_id = p_map_id
    union all
    select q.map_id, q.parent_id, up.depth + 1 from up join seen_maps q on q.map_id = up.parent_id where up.depth < 12
  )
  select up.map_id into v_root from up order by up.depth desc limit 1;
  if v_root is null then
    return null;
  end if;

  with recursive seen_marks as materialized (
    select k.id, k.kind, k.eff_visibility,
           k.page_id is not null as linked, p.id as page_id, p.title as page_title, k.name
    from public.atlas_marks k
    left join public.pages p on p.id = k.page_id and p.deleted_at is null
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                            p.eff_visibility, p.eff_visible_to, p.owner_user_id)
    where k.world_id = p_world_id
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer, k.eff_visibility, k.eff_visible_to, null)
      -- Una isla es una imagen aparte: hasta que `can_read_asset` la conozca (M2), solo la recibe el GM
      and (s.sees_all or k.kind <> 'island')
  ), tree as (
    select a.map_id, 0 as depth from public.atlas_maps a where a.map_id = v_root
    union
    select a.map_id, tree.depth + 1
    from tree
    join public.atlas_maps a on a.parent_id = tree.map_id and a.world_id = p_world_id
    join public.maps m on m.id = a.map_id
    where tree.depth < 12
      and a.mark_id in (select id from seen_marks)
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                            m.eff_visibility, m.eff_visible_to, m.eff_owner_user_id)
  )
  select jsonb_build_object(
    'root', v_root,
    'focus', p_map_id,
    'gm', s.sees_all,
    'maps', jsonb_agg(jsonb_build_object(
      'id', a.map_id,
      'name', m.name,
      'ground', m.base_asset_id,
      -- El de más arriba no dice si cuelga de otro: sería contar que existe algo que no ve
      'parent', case when a.map_id <> v_root then jsonb_build_object(
        'id', a.parent_id, 'mark', a.mark_id, 'x', a.center_x, 'y', a.center_y, 'scale', a.scale) end,
      'drawing', a.drawing,
      'marks', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'id', k.id, 'kind', k.kind, 'data', o.data - 'hash',
                 -- Con página, manda su título. Página que no se ve: «???», sin enlace (S-06). Al GM, el nombre de siempre
                 'name', case when k.page_id is not null then k.page_title
                              when k.linked and not s.sees_all then '???' else k.name end,
                 'page', case when k.page_id is not null
                              then jsonb_build_object('id', k.page_id, 'title', k.page_title) end,
                 'shown', not s.sees_all or k.eff_visibility <> 'gm')
                 || case when k.kind = 'island' then jsonb_build_object('asset', o.asset_id) else '{}'::jsonb end
                 order by k.id), '[]'::jsonb)
        from public.atlas_spots o join seen_marks k on k.id = o.mark_id
        where o.map_id = a.map_id),
      -- Un camino, solo si se ven sus dos puntas
      'roads', (
        select coalesce(jsonb_agg(jsonb_build_object('from', r.from_mark, 'to', r.to_mark, 'via', r.via)
                                  order by r.id), '[]'::jsonb)
        from public.atlas_roads r
        where r.map_id = a.map_id
          and r.from_mark in (select id from seen_marks) and r.to_mark in (select id from seen_marks)))
      order by tree.depth, a.map_id))
  into v_result
  from tree
  join public.atlas_maps a on a.map_id = tree.map_id
  join public.maps m on m.id = a.map_id;
  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Importar (solo el GM)
-- ---------------------------------------------------------------------------
-- Lo que ya está adentro, para no subir otra vez lo que no cambió.
-- DEFINER: las tablas no se leen directo.
create function public.atlas_import_state(p_world_id uuid)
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
    'maps', (select coalesce(jsonb_agg(jsonb_build_object('key', a.key, 'id', a.map_id, 'hash', a.ground_hash)), '[]')
             from public.atlas_maps a where a.world_id = p_world_id),
    'islands', (select coalesce(jsonb_agg(jsonb_build_object(
                         'key', k.key, 'asset', o.asset_id, 'hash', o.data ->> 'hash')), '[]')
                from public.atlas_spots o join public.atlas_marks k on k.id = o.mark_id
                where o.world_id = p_world_id and o.asset_id is not null));
end;
$$;

-- Guarda todo junto o nada. p_data = {
--   marks: [{key, kind, name}],
--   maps: [{id, key, parent, mark, x, y, scale, hash, drawing, spots: [{mark, data, asset}], roads: [{from, to, via}]}]}
-- `parent`, `mark`, `from` y `to` son claves. Las marcas que ya estaban conservan su página y quién las ve; las nuevas
-- nacen ocultas. Los mapas que no vienen no se tocan.
-- DEFINER: las tablas no se escriben directo.
create function public.import_atlas(p_world_id uuid, p_data jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_maps uuid[];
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

  insert into public.atlas_marks as k (world_id, key, kind, name)
  select p_world_id, x.key, x.kind, btrim(x.name)
  from jsonb_to_recordset(p_data -> 'marks') as x(key text, kind text, name text)
  on conflict (world_id, key) do update set name = excluded.name
    where k.name is distinct from excluded.name;

  -- (la clave foránea compuesta rechaza un mapa de otro mundo)
  insert into public.atlas_maps (map_id, world_id, key, ground_hash, drawing)
  select x.id, p_world_id, x.key, x.hash, x.drawing
  from jsonb_to_recordset(p_data -> 'maps') as x(id uuid, key text, hash text, drawing jsonb)
  on conflict (map_id) do update set ground_hash = excluded.ground_hash, drawing = excluded.drawing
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

  -- (borra también los caminos, que cuelgan de los lugares)
  delete from public.atlas_spots where map_id = any (v_maps);
  insert into public.atlas_spots (map_id, mark_id, world_id, data, asset_id)
  select x.id, k.id, p_world_id, o.data, o.asset
  from jsonb_to_recordset(p_data -> 'maps') as x(id uuid, spots jsonb)
  cross join jsonb_to_recordset(x.spots) as o(mark text, data jsonb, asset uuid)
  join public.atlas_marks k on k.world_id = p_world_id and k.key = o.mark;

  insert into public.atlas_roads (world_id, map_id, from_mark, to_mark, via)
  select p_world_id, x.id, f.id, t.id, r.via
  from jsonb_to_recordset(p_data -> 'maps') as x(id uuid, roads jsonb)
  cross join jsonb_to_recordset(x.roads) as r("from" text, "to" text, via jsonb)
  join public.atlas_marks f on f.world_id = p_world_id and f.key = r."from"
  join public.atlas_marks t on t.world_id = p_world_id and t.key = r."to";

  -- Una marca que ya no está en ningún mapa se borra
  delete from public.atlas_marks k
  where k.world_id = p_world_id and not exists (select 1 from public.atlas_spots o where o.mark_id = k.id);
end;
$$;

revoke execute on function public.get_atlas(uuid, uuid, uuid), public.atlas_import_state(uuid),
  public.import_atlas(uuid, jsonb) from public, anon;
grant execute on function public.get_atlas(uuid, uuid, uuid), public.atlas_import_state(uuid),
  public.import_atlas(uuid, jsonb) to authenticated;
