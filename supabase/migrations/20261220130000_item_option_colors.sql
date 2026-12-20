-- Inventario con el motor de vistas (bases de datos, PR 2): colores en las opciones de tipo y rareza, y el compañero
-- recibe solo las opciones que usan los objetos que ya ve.
--
-- 1) `itemOptions.colors` (opcional): nombre de la opción -> uno de los 8 colores del tema (nunca un color libre).
--    Los moldes viejos siguen siendo válidos. `itemOptions` solo admite types, rarities y colors.
-- 2) get_sheet_items: el dueño y el GM reciben las listas completas y los colores; un compañero (módulo público),
--    solo las opciones que usan sus objetos visibles, para no revelar una opción sin uso («Mítico»).

create or replace function public.sheet_definition_is_valid(p_definition jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_module jsonb;
  v_field jsonb;
  v_list text;
  v_keys text[] := '{}';
  v_module_keys text[] := '{}';
  v_identity boolean := false;
  v_inventory boolean;
  v_number numeric;
  v_key_pattern constant text := '^[a-z0-9_]{1,40}$';
begin
  if jsonb_typeof(p_definition) <> 'object' or jsonb_typeof(p_definition -> 'modules') <> 'array' then
    return false;
  end if;
  if p_definition ? 'itemOptions' then
    if jsonb_typeof(p_definition -> 'itemOptions') <> 'object' then
      return false;
    end if;
    foreach v_list in array array['types', 'rarities'] loop
      if jsonb_typeof(p_definition -> 'itemOptions' -> v_list) <> 'array'
         or jsonb_array_length(p_definition -> 'itemOptions' -> v_list) > 40
         or exists (select 1 from jsonb_array_elements(p_definition -> 'itemOptions' -> v_list) as o
                    where jsonb_typeof(o) <> 'string' or char_length(btrim(o #>> '{}')) not between 1 and 60) then
        return false;
      end if;
    end loop;
    -- Colores de las opciones: nombre de la opción -> uno de los 8 colores del tema
    if p_definition -> 'itemOptions' ? 'colors' then
      if jsonb_typeof(p_definition -> 'itemOptions' -> 'colors') <> 'object'
         or (select count(*) from jsonb_object_keys(p_definition -> 'itemOptions' -> 'colors')) > 80
         or exists (select 1 from jsonb_each(p_definition -> 'itemOptions' -> 'colors') as c
                    where char_length(c.key) not between 1 and 60
                       or jsonb_typeof(c.value) <> 'string'
                       or (c.value #>> '{}') not in
                          ('link', 'success', 'danger', 'private', 'unknown', 'accent', 'missing', 'muted')) then
        return false;
      end if;
    end if;
    if exists (select 1 from jsonb_object_keys(p_definition -> 'itemOptions') as k
               where k not in ('types', 'rarities', 'colors')) then
      return false;
    end if;
  end if;
  -- Las categorías de las habilidades: hasta 40, de 1 a 40 letras, sin repetir
  if p_definition ? 'abilityOptions' then
    if jsonb_typeof(p_definition -> 'abilityOptions') <> 'object'
       or exists (select 1 from jsonb_object_keys(p_definition -> 'abilityOptions') as k where k <> 'categories')
       or jsonb_typeof(p_definition -> 'abilityOptions' -> 'categories') <> 'array'
       or jsonb_array_length(p_definition -> 'abilityOptions' -> 'categories') > 40
       or exists (select 1 from jsonb_array_elements(p_definition -> 'abilityOptions' -> 'categories') as o
                  where jsonb_typeof(o) <> 'string' or char_length(btrim(o #>> '{}')) not between 1 and 40)
       or (select count(distinct btrim(o #>> '{}')) from jsonb_array_elements(p_definition -> 'abilityOptions' -> 'categories') as o)
          <> jsonb_array_length(p_definition -> 'abilityOptions' -> 'categories') then
      return false;
    end if;
  end if;
  for v_module in select * from jsonb_array_elements(p_definition -> 'modules') loop
    if jsonb_typeof(v_module) <> 'object'
       or coalesce(v_module ->> 'key', '') !~ v_key_pattern
       or v_module ->> 'key' = any (v_module_keys)
       or char_length(btrim(coalesce(v_module ->> 'label', ''))) not between 1 and 120
       or coalesce(v_module ->> 'group', '') not in
            ('hud', 'trasfondo', 'stats', 'inventario', 'habilidades', 'minifichas')
       or jsonb_typeof(v_module -> 'fields') <> 'array' then
      return false;
    end if;
    v_inventory := v_module ->> 'group' = 'inventario';
    if v_module ->> 'key' = 'objetos'
       and (not v_inventory or jsonb_array_length(v_module -> 'fields') > 0) then
      return false;
    end if;
    if v_module ->> 'key' = 'habilidades'
       and (v_module ->> 'group' <> 'habilidades' or jsonb_array_length(v_module -> 'fields') > 0) then
      return false;
    end if;
    if v_module ->> 'key' = 'minifichas'
       and (v_module ->> 'group' <> 'minifichas' or jsonb_array_length(v_module -> 'fields') > 0) then
      return false;
    end if;
    v_module_keys := v_module_keys || (v_module ->> 'key');
    if v_module ->> 'key' = 'identidad' and coalesce((v_module ->> 'enabled')::boolean, true) then
      v_identity := true;
    end if;
    for v_field in select * from jsonb_array_elements(v_module -> 'fields') loop
      if jsonb_typeof(v_field) <> 'object'
         or coalesce(v_field ->> 'key', '') !~ v_key_pattern
         or v_field ->> 'key' = any (v_keys)
         or char_length(btrim(coalesce(v_field ->> 'label', ''))) not between 1 and 120
         or coalesce(v_field ->> 'kind', '') not in
            ('number', 'dice', 'text', 'checkbox', 'resource', 'training', 'status', 'slot')
         or char_length(coalesce(v_field ->> 'formula', '')) > 500 then
        return false;
      end if;
      if v_field ->> 'kind' = 'resource'
         and coalesce(v_field -> 'config' ->> 'display', '') not in ('bar', 'pips', 'counter') then
        return false;
      end if;
      -- Un recurso puede quedar en negativo; otro tipo de campo no
      if v_field -> 'config' ? 'negative'
         and (v_field ->> 'kind' <> 'resource' or jsonb_typeof(v_field -> 'config' -> 'negative') <> 'boolean') then
        return false;
      end if;
      -- Los efectos de un estado; en otro tipo de campo no se admiten
      if v_field -> 'config' ? 'effects'
         and (v_field ->> 'kind' <> 'status' or not public.status_effects_are_valid(v_field -> 'config' -> 'effects')) then
        return false;
      end if;
      -- Un espacio: solo en inventario, con su cantidad
      if v_field ->> 'kind' = 'slot' then
        if not v_inventory or v_field ? 'formula' then
          return false;
        end if;
        if v_field -> 'default' ? 'capacity' then
          if jsonb_typeof(v_field -> 'default' -> 'capacity') <> 'number' then
            return false;
          end if;
          v_number := (v_field -> 'default' ->> 'capacity')::numeric;
          if v_number <> trunc(v_number) or v_number not between 0 and 999 then
            return false;
          end if;
        end if;
      end if;
      -- Una moneda: un número de inventario con su valor, sin fórmula
      if v_field -> 'config' ? 'coin_value' then
        if not v_inventory or v_field ->> 'kind' <> 'number' or v_field ? 'formula'
           or jsonb_typeof(v_field -> 'config' -> 'coin_value') <> 'number' then
          return false;
        end if;
        v_number := (v_field -> 'config' ->> 'coin_value')::numeric;
        if v_number <> trunc(v_number) or v_number not between 1 and 1000000000000 then
          return false;
        end if;
      end if;
      v_keys := v_keys || (v_field ->> 'key');
    end loop;
  end loop;
  return v_identity;
exception when invalid_text_representation then
  -- "enabled" no era un booleano
  return false;
end;
$$;

create or replace function public.get_sheet_items(p_sheet_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer text := public.sheet_viewer(p_sheet_id, p_as_participation);
  v_mate boolean := v_viewer = 'mate';
  v_options jsonb;
  v_items jsonb;
  v_types jsonb;
  v_rarities jsonb;
begin
  if v_viewer is null or (v_mate and not public.sheet_objects_public(p_sheet_id)) then
    return null;
  end if;
  -- Los moldes son del GM: las listas le llegan a quien edita por acá
  select t.definition -> 'itemOptions' into v_options
  from public.character_sheets s
  join public.sheet_templates t on t.id = s.template_id
  where s.id = p_sheet_id;

  select coalesce(jsonb_agg(public.sheet_item_json(i, not v_mate) order by i.position, i.id), '[]') into v_items
  from public.sheet_items i
  where i.sheet_id = p_sheet_id and i.deleted_at is null and i.pending_to_sheet_id is null;

  if v_mate then
    -- Solo las opciones en uso, en el orden del molde; lo que ya no está en la lista no tiene color
    select coalesce(jsonb_agg(o), '[]') into v_types
    from jsonb_array_elements_text(coalesce(v_options -> 'types', '[]')) with ordinality as t(o, n)
    where exists (select 1 from jsonb_array_elements(v_items) as it where it -> 'types' ? o);
    select coalesce(jsonb_agg(o), '[]') into v_rarities
    from jsonb_array_elements_text(coalesce(v_options -> 'rarities', '[]')) with ordinality as t(o, n)
    where exists (select 1 from jsonb_array_elements(v_items) as it where it ->> 'rarity' = o);
  else
    v_types := coalesce(v_options -> 'types', '[]');
    v_rarities := coalesce(v_options -> 'rarities', '[]');
  end if;

  return jsonb_build_object(
    'items', v_items,
    'deleted', case when v_mate then '[]'::jsonb else coalesce((
      select jsonb_agg(public.sheet_item_json(i) order by i.deleted_at desc, i.id)
      from public.sheet_items i
      where i.sheet_id = p_sheet_id and i.deleted_at is not null), '[]') end,
    'outgoing', case when v_mate then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'quantity', i.quantity,
                                          'toCharacter', c.name) order by i.position, i.id)
      from public.sheet_items i
      join public.character_sheets s on s.id = i.pending_to_sheet_id
      join public.participations pa on pa.id = s.participation_id
      join public.characters c on c.id = pa.character_id
      where i.sheet_id = p_sheet_id and i.deleted_at is null), '[]') end,
    'incoming', case when v_mate then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'quantity', i.quantity,
                                          'types', to_jsonb(i.types), 'rarity', i.rarity,
                                          'fromCharacter', c.name) order by i.position, i.id)
      from public.sheet_items i
      join public.character_sheets s on s.id = i.sheet_id
      join public.participations pa on pa.id = s.participation_id
      join public.characters c on c.id = pa.character_id
      where i.pending_to_sheet_id = p_sheet_id and i.deleted_at is null), '[]') end,
    'options', jsonb_build_object('types', v_types, 'rarities', v_rarities,
      'colors', coalesce((
        select jsonb_object_agg(c.key, c.value)
        from jsonb_each(coalesce(v_options -> 'colors', '{}')) as c
        where not v_mate or v_types ? c.key or v_rarities ? c.key), '{}')),
    'mates', case when v_mate then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('sheetId', other.id, 'characterName', c.name) order by c.name, other.id)
      from public.character_sheets s
      join public.participations pa on pa.id = s.participation_id
      join public.participations other_pa on other_pa.playthrough_id = pa.playthrough_id and other_pa.id <> pa.id
      join public.character_sheets other on other.participation_id = other_pa.id
      join public.characters c on c.id = other_pa.character_id
      where s.id = p_sheet_id and public.page_is_live(other.page_id)
        and exists (select 1 from public.sheet_modules m
                    where m.sheet_id = other.id and m.key = 'objetos' and m.archived_at is null)), '[]') end);
end;
$$;
