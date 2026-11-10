-- F8b (Mapas): mapas del mundo con capas de imagen y pines.
--
-- Un MAPA es raíz de visibilidad (como una página, S-01); su CAPA hereda del mapa y su PIN, de su capa
-- (o del mapa si no tiene capa). Todo lo que crea el GM nace oculto (R-06). Un mapa puede ser de una
-- expansión: solo existe en las partidas donde esa expansión está activa, y sus capas y pines lo heredan
-- por la cadena (la expansión vive solo en `maps`).
--
-- Las columnas de visibilidad no las lee la aplicación (permisos por columna, como la Infobox): el GM
-- las pide con `map_visibility_info`. Solo el GM escribe. La lectura de las imágenes (`can_read_asset`)
-- se amplía en otro paso de la fase.

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------
create table public.maps (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  page_id uuid, -- página asociada (opcional)
  base_asset_id uuid not null,
  -- píxeles de la imagen base: el pin se mide en ellos
  width integer not null check (width between 1 and 8000),
  height integer not null check (height between 1 and 8000),
  expansion_id uuid,
  visibility public.visibility_level not null default 'gm' check (visibility <> 'private'),
  visible_to uuid[] not null default '{}',
  eff_visibility public.visibility_level not null default 'gm',
  eff_visible_to uuid[] not null default '{}',
  eff_owner_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, world_id),
  foreign key (page_id, world_id) references public.pages (id, world_id) on delete set null (page_id),
  foreign key (base_asset_id, world_id) references public.assets (id, world_id),
  foreign key (expansion_id, world_id) references public.expansions (id, world_id)
    on delete set null (expansion_id)
);

create table public.map_layers (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  map_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 60),
  kind text not null default 'image' check (kind in ('image')), -- F9 suma 'annotations'
  asset_id uuid not null,
  position text not null default 'a0' collate "C", -- orden de apilado
  opacity numeric not null default 1 check (opacity between 0 and 1),
  visibility public.visibility_level not null default 'gm' check (visibility <> 'private'),
  visible_to uuid[] not null default '{}',
  eff_visibility public.visibility_level not null default 'gm',
  eff_visible_to uuid[] not null default '{}',
  eff_owner_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, map_id),
  foreign key (map_id, world_id) references public.maps (id, world_id) on delete cascade,
  foreign key (asset_id, world_id) references public.assets (id, world_id)
);

create table public.map_pins (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  map_id uuid not null,
  layer_id uuid, -- opcional: de ese mismo mapa
  -- píxeles de la imagen base: x hacia la derecha, y hacia abajo. Que caigan dentro del mapa lo vigila un disparador.
  x double precision not null check (x >= 0 and x <= 8000),
  y double precision not null check (y >= 0 and y <= 8000),
  label text not null default '' check (char_length(label) <= 80),
  icon text not null default 'pin' check (icon in (
    'pin', 'castle', 'city', 'temple', 'camp', 'mountain', 'forest', 'ship', 'port', 'danger', 'battle', 'flag',
    'house', 'tavern', 'treasure', 'fire', 'water', 'mine', 'crossroads', 'landmark', 'star', 'question', 'page')),
  color text not null default 'gold' check (color in (
    'gold', 'red', 'green', 'blue', 'purple', 'white', 'black', 'gray')),
  target_page_id uuid,
  target_map_id uuid,
  visibility public.visibility_level not null default 'gm' check (visibility <> 'private'),
  visible_to uuid[] not null default '{}',
  eff_visibility public.visibility_level not null default 'gm',
  eff_visible_to uuid[] not null default '{}',
  eff_owner_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- lleva a una página o a un mapa, no a los dos
  check (target_page_id is null or target_map_id is null),
  foreign key (map_id, world_id) references public.maps (id, world_id) on delete cascade,
  -- la capa es de ESTE mapa (si layer_id es nulo, no se comprueba)
  foreign key (layer_id, map_id) references public.map_layers (id, map_id) on delete cascade,
  foreign key (target_page_id, world_id) references public.pages (id, world_id) on delete set null (target_page_id),
  foreign key (target_map_id, world_id) references public.maps (id, world_id) on delete set null (target_map_id)
);

create index maps_world_idx on public.maps (world_id);
create index maps_expansion_idx on public.maps (expansion_id) where expansion_id is not null;
create index maps_visible_to_idx on public.maps using gin (visible_to);
create index map_layers_map_idx on public.map_layers (map_id, position);
create index map_layers_visible_to_idx on public.map_layers using gin (visible_to);
create index map_pins_map_idx on public.map_pins (map_id);
create index map_pins_layer_idx on public.map_pins (layer_id) where layer_id is not null;
create index map_pins_visible_to_idx on public.map_pins using gin (visible_to);

create trigger maps_set_updated_at before update on public.maps
  for each row execute function public.set_updated_at();
create trigger map_layers_set_updated_at before update on public.map_layers
  for each row execute function public.set_updated_at();
create trigger map_pins_set_updated_at before update on public.map_pins
  for each row execute function public.set_updated_at();
create trigger maps_audit after insert or update or delete on public.maps
  for each row execute function public.audit_row();
create trigger map_layers_audit after insert or update or delete on public.map_layers
  for each row execute function public.audit_row();
create trigger map_pins_audit after insert or update or delete on public.map_pins
  for each row execute function public.audit_row();

comment on table public.maps is
  'Mapas del mundo (F8b). Raíz de visibilidad; opcionalmente de una expansión. Escribe solo el GM.';

-- ---------------------------------------------------------------------------
-- Visibilidad efectiva
-- ---------------------------------------------------------------------------

-- Mapa: raíz (como una página), recortado por su expansión
create function public.maps_compute_visibility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limited record;
begin
  new.visible_to := coalesce(array(select distinct unnest(new.visible_to)), '{}');

  if new.visibility = 'custom' then
    if not public.audiences_belong_to_world(new.world_id, new.visible_to) then
      raise exception 'Las audiencias deben ser campañas, partidas o personajes de este mundo'
        using errcode = '23514';
    end if;
    new.eff_visibility := 'custom';
    -- Puede quedar vacía (nadie salvo el GM) y llenarse cuando alguien se una a esa partida
    new.eff_visible_to := public.expand_audiences(new.world_id, new.visible_to);
  else
    new.visible_to := '{}';
    new.eff_visibility := new.visibility;
    new.eff_visible_to := '{}';
  end if;
  new.eff_owner_user_id := null;

  -- el contenido de una expansión solo existe donde está activa (EXP-02)
  if new.expansion_id is not null then
    select * into v_limited
    from public.limit_to_expansion(new.expansion_id, new.eff_visibility, new.eff_visible_to);
    new.eff_visibility := v_limited.eff_visibility;
    new.eff_visible_to := v_limited.eff_visible_to;
  end if;
  return new;
end;
$$;

create trigger maps_before_write_compute_visibility
  before insert or update of visibility, visible_to, expansion_id on public.maps
  for each row execute function public.maps_compute_visibility();

-- Capa y pin: combine(padre, propia). TG_ARGV[0]: 'layer' (el padre es el mapa) o 'pin' (el padre es la capa,
-- o el mapa si no tiene capa).
create function public.map_children_compute_visibility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent record;
  v_child_to uuid[] := '{}';
  v_result record;
  -- (la capa de un pin; una capa no tiene ese campo, por eso se lee como json)
  v_layer uuid := case when TG_ARGV[0] = 'pin' then (to_jsonb(new) ->> 'layer_id')::uuid end;
begin
  new.visible_to := coalesce(array(select distinct unnest(new.visible_to)), '{}');
  if new.visibility = 'custom' then
    if not public.audiences_belong_to_world(new.world_id, new.visible_to) then
      raise exception 'Las audiencias deben ser campañas, partidas o personajes de este mundo'
        using errcode = '23514';
    end if;
    v_child_to := public.expand_audiences(new.world_id, new.visible_to);
  else
    new.visible_to := '{}';
  end if;

  if v_layer is not null then
    select l.eff_visibility as vis, l.eff_visible_to as vis_to, l.eff_owner_user_id as owner
    into v_parent from public.map_layers l where l.id = v_layer;
  else
    select m.eff_visibility as vis, m.eff_visible_to as vis_to, m.eff_owner_user_id as owner
    into v_parent from public.maps m where m.id = new.map_id;
  end if;

  select * into v_result
  from public.combine_visibility(v_parent.vis, v_parent.vis_to, v_parent.owner,
                                 new.visibility, v_child_to);
  new.eff_visibility := v_result.visibility;
  new.eff_visible_to := v_result.visible_to;
  new.eff_owner_user_id := v_result.owner_user_id;
  return new;
end;
$$;

create trigger map_layers_before_write_compute_visibility
  before insert or update of visibility, visible_to on public.map_layers
  for each row execute function public.map_children_compute_visibility('layer');
create trigger map_pins_before_write_compute_visibility
  before insert or update of visibility, visible_to, layer_id on public.map_pins
  for each row execute function public.map_children_compute_visibility('pin');

-- Cascadas: mapa → capas y pines sin capa; capa → sus pines
create function public.maps_cascade_visibility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.map_layers set visibility = visibility where map_id = new.id;
  update public.map_pins set visibility = visibility where map_id = new.id and layer_id is null;
  return null;
end;
$$;

create trigger maps_after_update_cascade
  after update on public.maps
  for each row
  when (old.eff_visibility is distinct from new.eff_visibility
        or old.eff_visible_to is distinct from new.eff_visible_to
        or old.eff_owner_user_id is distinct from new.eff_owner_user_id)
  execute function public.maps_cascade_visibility();

create function public.map_layers_cascade_visibility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.map_pins set visibility = visibility where layer_id = new.id;
  return null;
end;
$$;

create trigger map_layers_after_update_cascade
  after update on public.map_layers
  for each row
  when (old.eff_visibility is distinct from new.eff_visibility
        or old.eff_visible_to is distinct from new.eff_visible_to
        or old.eff_owner_user_id is distinct from new.eff_owner_user_id)
  execute function public.map_layers_cascade_visibility();

-- Alguien entra o sale de una partida: re-expandir lo revelado a su partida, campaña o personaje
create function public.refresh_maps_audience_expansion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.participations := coalesce(new, old);
  v_campaign uuid;
  v_keys uuid[];
begin
  select campaign_id into v_campaign from public.playthroughs where id = v_row.playthrough_id;
  v_keys := array[v_row.id, v_row.playthrough_id, v_row.character_id, v_campaign];
  update public.maps set visible_to = visible_to
    where world_id = v_row.world_id and visibility = 'custom' and visible_to && v_keys;
  update public.map_layers set visible_to = visible_to
    where world_id = v_row.world_id and visibility = 'custom' and visible_to && v_keys;
  update public.map_pins set visible_to = visible_to
    where world_id = v_row.world_id and visibility = 'custom' and visible_to && v_keys;
  return null;
end;
$$;

create trigger participations_after_change_refresh_maps
  after insert or delete on public.participations
  for each row execute function public.refresh_maps_audience_expansion();

-- Activar o desactivar una expansión (o entrar a una partida que la tiene) recalcula también sus mapas;
-- las cascadas de arriba bajan a las capas y a los pines.
create or replace function public.refresh_expansion(p_expansion_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.pages set visibility = visibility where expansion_id = p_expansion_id;
  update public.property_definitions set visibility = visibility where expansion_id = p_expansion_id;
  update public.maps set visibility = visibility where expansion_id = p_expansion_id;
$$;

-- ---------------------------------------------------------------------------
-- Reglas que dependen de otras filas
-- ---------------------------------------------------------------------------

-- Las medidas del mapa coinciden con las de su imagen base (si el archivo las tiene registradas)
create function public.maps_check_base_asset()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_asset record;
begin
  select a.width, a.height into v_asset from public.assets a where a.id = new.base_asset_id;
  if v_asset.width is not null and v_asset.height is not null
     and (v_asset.width <> new.width or v_asset.height <> new.height) then
    raise exception 'El tamaño del mapa (% × %) no coincide con el de su imagen (% × %)',
      new.width, new.height, v_asset.width, v_asset.height using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger maps_before_write_check_base_asset
  before insert or update of base_asset_id, width, height on public.maps
  for each row execute function public.maps_check_base_asset();

-- Achicar un mapa no puede dejar pines afuera
create function public.maps_check_pins_inside()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.map_pins p
             where p.map_id = new.id and (p.x > new.width or p.y > new.height)) then
    raise exception 'Hay pines fuera del nuevo tamaño del mapa' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger maps_before_update_check_pins_inside
  before update of width, height on public.maps
  for each row execute function public.maps_check_pins_inside();

-- Un pin cae dentro de la imagen del mapa (no se puede con un CHECK: depende de otra tabla)
create function public.map_pins_check_inside()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_map record;
begin
  select m.width, m.height into v_map from public.maps m where m.id = new.map_id;
  if v_map.width is not null and (new.x > v_map.width or new.y > v_map.height) then
    raise exception 'El pin tiene que caer dentro de la imagen del mapa (% × %)', v_map.width, v_map.height
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger map_pins_before_write_check_inside
  before insert or update of x, y, map_id on public.map_pins
  for each row execute function public.map_pins_check_inside();

-- Máximo 12 capas y 300 pines por mapa (se bloquea la fila del mapa: dos altas a la vez no se cuelan)
create function public.map_layers_check_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.maps m where m.id = new.map_id for update;
  if (select count(*) from public.map_layers l where l.map_id = new.map_id) >= 12 then
    raise exception 'Un mapa tiene como máximo 12 capas' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger map_layers_before_insert_check_limit
  before insert on public.map_layers
  for each row execute function public.map_layers_check_limit();

create function public.map_pins_check_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.maps m where m.id = new.map_id for update;
  if (select count(*) from public.map_pins p where p.map_id = new.map_id) >= 300 then
    raise exception 'Un mapa tiene como máximo 300 pines' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger map_pins_before_insert_check_limit
  before insert on public.map_pins
  for each row execute function public.map_pins_check_limit();

-- ---------------------------------------------------------------------------
-- RLS y permisos por columna (las columnas de visibilidad no las lee la app)
-- ---------------------------------------------------------------------------
alter table public.maps enable row level security;
alter table public.map_layers enable row level security;
alter table public.map_pins enable row level security;

create policy maps_select on public.maps for select to authenticated
  using (
    world_id = any ((select public.my_gm_world_ids())::uuid[])
    or public.can_see(world_id, eff_visibility, eff_visible_to, eff_owner_user_id)
  );
create policy map_layers_select on public.map_layers for select to authenticated
  using (
    world_id = any ((select public.my_gm_world_ids())::uuid[])
    or public.can_see(world_id, eff_visibility, eff_visible_to, eff_owner_user_id)
  );
create policy map_pins_select on public.map_pins for select to authenticated
  using (
    world_id = any ((select public.my_gm_world_ids())::uuid[])
    or public.can_see(world_id, eff_visibility, eff_visible_to, eff_owner_user_id)
  );

-- Solo el GM del mundo escribe
create policy maps_write_gm on public.maps for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy map_layers_write_gm on public.map_layers for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy map_pins_write_gm on public.map_pins for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

revoke all on public.maps, public.map_layers, public.map_pins from anon, authenticated;

grant select (id, world_id, name, page_id, base_asset_id, width, height, expansion_id, created_at, updated_at)
  on public.maps to authenticated;
grant insert (id, world_id, name, page_id, base_asset_id, width, height, expansion_id, visibility, visible_to)
  on public.maps to authenticated;
grant update (name, page_id, base_asset_id, width, height, expansion_id, visibility, visible_to)
  on public.maps to authenticated;
grant delete on public.maps to authenticated;

grant select (id, world_id, map_id, name, kind, asset_id, position, opacity, created_at, updated_at)
  on public.map_layers to authenticated;
grant insert (id, world_id, map_id, name, kind, asset_id, position, opacity, visibility, visible_to)
  on public.map_layers to authenticated;
grant update (name, asset_id, position, opacity, visibility, visible_to)
  on public.map_layers to authenticated;
grant delete on public.map_layers to authenticated;

grant select (id, world_id, map_id, layer_id, x, y, label, icon, color, target_page_id, target_map_id,
              created_at, updated_at)
  on public.map_pins to authenticated;
grant insert (id, world_id, map_id, layer_id, x, y, label, icon, color, target_page_id, target_map_id,
              visibility, visible_to)
  on public.map_pins to authenticated;
grant update (layer_id, x, y, label, icon, color, target_page_id, target_map_id, visibility, visible_to)
  on public.map_pins to authenticated;
grant delete on public.map_pins to authenticated;

-- ---------------------------------------------------------------------------
-- La visibilidad de un mapa, para el GM (la aplicación no lee esas columnas)
-- ---------------------------------------------------------------------------
create function public.map_visibility_info(p_map_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_map record;
begin
  select m.world_id, m.visibility, m.visible_to, m.expansion_id into v_map
  from public.maps m where m.id = p_map_id;
  -- un mapa que no existe responde igual que uno ajeno
  if v_map.world_id is null or not (v_map.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM puede ver la visibilidad de un mapa de su mundo' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'map', jsonb_build_object('visibility', v_map.visibility, 'visibleTo', to_jsonb(v_map.visible_to),
                              'expansionId', v_map.expansion_id),
    'layers', coalesce((
      select jsonb_object_agg(l.id, jsonb_build_object('visibility', l.visibility, 'visibleTo', to_jsonb(l.visible_to)))
      from public.map_layers l where l.map_id = p_map_id), '{}'),
    'pins', coalesce((
      select jsonb_object_agg(p.id, jsonb_build_object('visibility', p.visibility, 'visibleTo', to_jsonb(p.visible_to)))
      from public.map_pins p where p.map_id = p_map_id), '{}'));
end;
$$;

revoke execute on function public.maps_compute_visibility(), public.map_children_compute_visibility(),
  public.maps_cascade_visibility(), public.map_layers_cascade_visibility(),
  public.refresh_maps_audience_expansion(), public.maps_check_base_asset(), public.maps_check_pins_inside(),
  public.map_pins_check_inside(), public.map_layers_check_limit(), public.map_pins_check_limit()
  from public, anon, authenticated;
revoke execute on function public.map_visibility_info(uuid) from public, anon;
grant execute on function public.map_visibility_info(uuid) to authenticated;
