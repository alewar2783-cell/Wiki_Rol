-- Inventario en los moldes: monedas y espacios son campos de módulos con grupo "inventario", el
-- módulo "objetos" representa la tabla de objetos, y itemOptions guarda las listas de tipo y rareza.

alter table public.sheet_modules drop constraint sheet_modules_group_check;
alter table public.sheet_modules add constraint sheet_modules_group_check
  check ("group" in ('hud', 'trasfondo', 'stats', 'inventario'));

-- La misma forma que valida Zod en la app (src/lib/sheets/definition.ts)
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
  end if;
  for v_module in select * from jsonb_array_elements(p_definition -> 'modules') loop
    if jsonb_typeof(v_module) <> 'object'
       or coalesce(v_module ->> 'key', '') !~ v_key_pattern
       or v_module ->> 'key' = any (v_module_keys)
       or char_length(btrim(coalesce(v_module ->> 'label', ''))) not between 1 and 120
       or coalesce(v_module ->> 'group', '') not in ('hud', 'trasfondo', 'stats', 'inventario')
       or jsonb_typeof(v_module -> 'fields') <> 'array' then
      return false;
    end if;
    v_inventory := v_module ->> 'group' = 'inventario';
    if v_module ->> 'key' = 'objetos'
       and (not v_inventory or jsonb_array_length(v_module -> 'fields') > 0) then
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

-- Los presets: lo de antes más su inventario. Mismo orden que en 20261112130000: un test de Vitest
-- los une y los valida contra el esquema de Zod.
alter function public.sheet_preset_definition(text) rename to sheet_preset_base_definition;

create function public.sheet_inventory_definition(p_preset text)
returns jsonb
language sql
immutable
set search_path = ''
as $sql$
  select case p_preset
    when 'dnd_simplificado' then $json${"modules": [
{"key": "economia", "label": "Economía", "group": "inventario", "enabled": true, "hud": false, "public": false, "fields": [{"key": "cobre", "label": "Cobre", "kind": "number", "config": {"coin_value": 1}, "default": {"number": 0}}, {"key": "plata", "label": "Plata", "kind": "number", "config": {"coin_value": 10}, "default": {"number": 0}}, {"key": "oro", "label": "Oro", "kind": "number", "config": {"coin_value": 100}, "default": {"number": 0}}, {"key": "platino", "label": "Platino", "kind": "number", "config": {"coin_value": 1000}, "default": {"number": 0}}]},
{"key": "equipo", "label": "Equipo", "group": "inventario", "enabled": true, "hud": false, "public": false, "fields": [{"key": "esp_armadura", "label": "Armadura", "kind": "slot", "default": {"capacity": 1}}, {"key": "esp_escudo", "label": "Escudo", "kind": "slot", "default": {"capacity": 1}}, {"key": "esp_sintonizados", "label": "Sintonizados", "kind": "slot", "default": {"capacity": 3}}]},
{"key": "objetos", "label": "Objetos", "group": "inventario", "enabled": true, "hud": false, "public": false, "fields": []}],
"itemOptions": {"types": ["Arma", "Armadura", "Consumible", "Herramienta", "Otros"], "rarities": ["Común", "Poco común", "Raro", "Muy raro", "Legendario"]}}$json$::jsonb
    when 'rolleandou' then $json${"modules": [
{"key": "economia", "label": "Economía", "group": "inventario", "enabled": true, "hud": false, "public": false, "fields": [{"key": "cobre", "label": "Cobre", "kind": "number", "config": {"coin_value": 1}, "default": {"number": 0}}, {"key": "plata", "label": "Plata", "kind": "number", "config": {"coin_value": 100}, "default": {"number": 0}}, {"key": "oro", "label": "Oro", "kind": "number", "config": {"coin_value": 10000}, "default": {"number": 0}}, {"key": "platino", "label": "Platino", "kind": "number", "config": {"coin_value": 1000000}, "default": {"number": 0}}]},
{"key": "reliquias", "label": "Reliquias", "group": "inventario", "enabled": true, "hud": false, "public": false, "fields": [{"key": "esp_reliquias_normales", "label": "Normales", "kind": "slot", "default": {"capacity": 4}}, {"key": "esp_reliquias_personales", "label": "Personales", "kind": "slot", "default": {"capacity": 2}}]},
{"key": "armaduras", "label": "Armaduras", "group": "inventario", "enabled": true, "hud": false, "public": false, "fields": [{"key": "esp_casco", "label": "Casco", "kind": "slot", "default": {"capacity": 1}}, {"key": "esp_cuello", "label": "Cuello", "kind": "slot", "default": {"capacity": 1}}, {"key": "esp_pechera", "label": "Pechera", "kind": "slot", "default": {"capacity": 1}}, {"key": "esp_espaldar", "label": "Espaldar", "kind": "slot", "default": {"capacity": 1}}, {"key": "esp_abdomen", "label": "Abdomen", "kind": "slot", "default": {"capacity": 1}}, {"key": "esp_hombreras", "label": "Hombreras", "kind": "slot", "default": {"capacity": 2}}, {"key": "esp_grebas", "label": "Grebas", "kind": "slot", "default": {"capacity": 2}}, {"key": "esp_rodilleras", "label": "Rodilleras", "kind": "slot", "default": {"capacity": 2}}, {"key": "esp_pantorrillas", "label": "Pantorrillas", "kind": "slot", "default": {"capacity": 2}}, {"key": "esp_botas", "label": "Botas", "kind": "slot", "default": {"capacity": 2}}, {"key": "esp_brazos", "label": "Brazos", "kind": "slot", "default": {"capacity": 2}}, {"key": "esp_coderas", "label": "Coderas", "kind": "slot", "default": {"capacity": 2}}, {"key": "esp_antebrazos", "label": "Antebrazos", "kind": "slot", "default": {"capacity": 2}}, {"key": "esp_guantes", "label": "Guantes", "kind": "slot", "default": {"capacity": 2}}]},
{"key": "accesorios", "label": "Accesorios", "group": "inventario", "enabled": true, "hud": false, "public": false, "fields": [{"key": "esp_anillos", "label": "Anillos", "kind": "slot", "default": {"capacity": 20}}, {"key": "esp_colgantes", "label": "Colgantes", "kind": "slot", "default": {"capacity": 3}}, {"key": "esp_lentes", "label": "Lentes", "kind": "slot", "default": {"capacity": 1}}, {"key": "esp_gorros", "label": "Gorros", "kind": "slot", "default": {"capacity": 1}}, {"key": "esp_brazaletes", "label": "Brazaletes/Tobilleras", "kind": "slot", "default": {"capacity": 4}}]},
{"key": "objetos", "label": "Objetos", "group": "inventario", "enabled": true, "hud": false, "public": false, "fields": []}],
"itemOptions": {"types": ["Poli", "Arma", "Armadura", "Reliquia", "Accesorio", "Consumible", "Otros"], "rarities": ["Común", "Raro", "Heroico", "Épico", "Mítico"]}}$json$::jsonb
    when 'blank' then $json${"modules": [], "itemOptions": {"types": [], "rarities": []}}$json$::jsonb
  end;
$sql$;

create function public.sheet_preset_definition(p_preset text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'modules', (public.sheet_preset_base_definition(p_preset) -> 'modules')
               || (public.sheet_inventory_definition(p_preset) -> 'modules'),
    'itemOptions', public.sheet_inventory_definition(p_preset) -> 'itemOptions');
$$;

-- Suma el inventario de un preset a un molde que ya existe. Lo que el GM ya tiene se respeta: un
-- módulo o un campo con la misma clave no entra, y sus listas se conservan.
create function public.sheet_merge_inventory(p_definition jsonb, p_preset text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  with existing as (
    select array_agg(m ->> 'key') as module_keys,
           coalesce(array_agg(f ->> 'key') filter (where f is not null), '{}') as field_keys
    from jsonb_array_elements(p_definition -> 'modules') as m
    left join lateral jsonb_array_elements(m -> 'fields') as f on true
  ),
  added as (
    select coalesce(jsonb_agg(
             jsonb_set(m.value, '{fields}', coalesce((
               select jsonb_agg(f.value order by f.ordinality)
               from jsonb_array_elements(m.value -> 'fields') with ordinality as f
               where f.value ->> 'key' <> all (e.field_keys)), '[]'))
             order by m.ordinality), '[]') as modules
    from existing e,
         jsonb_array_elements(public.sheet_inventory_definition(p_preset) -> 'modules') with ordinality as m
    where m.value ->> 'key' <> all (e.module_keys)
  )
  select jsonb_build_object(
           'modules', (p_definition -> 'modules') || added.modules,
           'itemOptions', coalesce(p_definition -> 'itemOptions',
                                   public.sheet_inventory_definition(p_preset) -> 'itemOptions'))
  from added;
$$;

revoke all on function public.sheet_preset_base_definition(text), public.sheet_inventory_definition(text),
  public.sheet_merge_inventory(jsonb, text) from public, anon, authenticated;

-- Los moldes de fábrica que ya existen reciben su inventario. Las fichas no cambian hasta que el GM
-- aplique el molde, con la vista previa de siempre.
update public.sheet_templates
set definition = public.sheet_merge_inventory(definition, preset),
    version = version + 1,
    updated_at = now()
where preset in ('dnd_simplificado', 'rolleandou');
