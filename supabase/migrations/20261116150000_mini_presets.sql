-- Mini-fichas (FM parte 5), paso 4: los moldes. Los moldes de mini-ficha de fábrica (Invocación, Compañero, Objeto vivo y
-- Aliado) se instalan en cada mundo, y los de personaje suman el módulo `minifichas` (que decide si el grupo ve la lista).
-- Un test de Vitest une los bloques JSON de este archivo y los valida contra el esquema de Zod.

alter table public.sheet_modules drop constraint sheet_modules_group_check;
alter table public.sheet_modules add constraint sheet_modules_group_check
  check ("group" in ('hud', 'trasfondo', 'stats', 'inventario', 'habilidades', 'minifichas'));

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

alter table public.sheet_templates
  add column kind text not null default 'character' check (kind in ('character', 'mini'));
alter table public.sheet_templates drop constraint sheet_templates_preset_check;
alter table public.sheet_templates add constraint sheet_templates_preset_check
  check (preset in ('dnd_simplificado', 'rolleandou', 'blank', 'mini_invocacion', 'mini_companero', 'mini_objeto',
                    'mini_aliado'));

-- El molde predeterminado de un mundo es siempre de personaje
create function public.worlds_default_template_is_character()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.default_sheet_template_id is not null and exists (
       select 1 from public.sheet_templates t where t.id = new.default_sheet_template_id and t.kind <> 'character') then
    raise exception 'El molde predeterminado tiene que ser de personaje' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger worlds_default_template_is_character before insert or update of default_sheet_template_id
  on public.worlds
  for each row execute function public.worlds_default_template_is_character();

create function public.sheet_mini_preset_definition(p_preset text)
returns jsonb
language sql
immutable
set search_path = ''
as $sql$
  select case p_preset
    when 'mini_invocacion' then $json${"modules": [{"key": "identidad", "label": "Identidad", "group": "hud", "enabled": true, "hud": false, "public": false, "fields": [{"key": "tipo", "label": "Tipo", "kind": "text"}, {"key": "nivel", "label": "Nivel", "kind": "number", "default": {"number": 1}}]}, {"key": "recursos", "label": "Recursos", "group": "hud", "enabled": true, "hud": false, "public": false, "fields": [{"key": "vida", "label": "Vida", "kind": "resource", "config": {"display": "bar"}, "default": {"current": 10, "max": 10}}, {"key": "energia", "label": "Energía", "kind": "resource", "config": {"display": "bar"}, "default": {"current": 5, "max": 5}}]}, {"key": "estados", "label": "Estados", "group": "hud", "enabled": true, "hud": false, "public": false, "fields": [{"key": "aturdido", "label": "Aturdido", "kind": "status", "default": {"on": false}}, {"key": "asustado", "label": "Asustado", "kind": "status", "default": {"on": false}}, {"key": "envenenado", "label": "Envenenado", "kind": "status", "default": {"on": false}}]}, {"key": "estadisticas", "label": "Estadísticas", "group": "stats", "enabled": true, "hud": true, "public": false, "fields": [{"key": "ataque", "label": "Ataque", "kind": "number", "default": {"number": 0}}, {"key": "defensa", "label": "Defensa", "kind": "number", "default": {"number": 0}}, {"key": "velocidad", "label": "Velocidad", "kind": "number", "default": {"number": 0}}]}, {"key": "habilidades", "label": "Habilidades", "group": "habilidades", "enabled": true, "hud": false, "public": false, "fields": []}], "abilityOptions": {"categories": ["Ataques", "Pasivas"]}}$json$::jsonb
    when 'mini_companero' then $json${"modules": [{"key": "identidad", "label": "Identidad", "group": "hud", "enabled": true, "hud": false, "public": false, "fields": [{"key": "especie", "label": "Especie", "kind": "text"}, {"key": "nivel", "label": "Nivel", "kind": "number", "default": {"number": 1}}]}, {"key": "recursos", "label": "Recursos", "group": "hud", "enabled": true, "hud": false, "public": false, "fields": [{"key": "vida", "label": "Vida", "kind": "resource", "config": {"display": "bar"}, "default": {"current": 10, "max": 10}}, {"key": "aguante", "label": "Aguante", "kind": "resource", "config": {"display": "bar"}, "default": {"current": 5, "max": 5}}]}, {"key": "estados", "label": "Estados", "group": "hud", "enabled": true, "hud": false, "public": false, "fields": [{"key": "herido", "label": "Herido", "kind": "status", "default": {"on": false}}, {"key": "asustado", "label": "Asustado", "kind": "status", "default": {"on": false}}, {"key": "dormido", "label": "Dormido", "kind": "status", "default": {"on": false}}]}, {"key": "estadisticas", "label": "Estadísticas", "group": "stats", "enabled": true, "hud": true, "public": false, "fields": [{"key": "ataque", "label": "Ataque", "kind": "number", "default": {"number": 0}}, {"key": "defensa", "label": "Defensa", "kind": "number", "default": {"number": 0}}, {"key": "velocidad", "label": "Velocidad", "kind": "number", "default": {"number": 0}}, {"key": "instinto", "label": "Instinto", "kind": "number", "default": {"number": 0}}]}, {"key": "habilidades", "label": "Habilidades", "group": "habilidades", "enabled": true, "hud": false, "public": false, "fields": []}, {"key": "objetos", "label": "Objetos", "group": "inventario", "enabled": true, "hud": false, "public": false, "fields": []}], "abilityOptions": {"categories": ["Trucos", "Ataques", "Pasivas"]}}$json$::jsonb
    when 'mini_objeto' then $json${"modules": [{"key": "identidad", "label": "Identidad", "group": "hud", "enabled": true, "hud": false, "public": false, "fields": [{"key": "tipo", "label": "Tipo", "kind": "text"}, {"key": "nivel", "label": "Nivel", "kind": "number", "default": {"number": 1}}]}, {"key": "recursos", "label": "Recursos", "group": "hud", "enabled": true, "hud": false, "public": false, "fields": [{"key": "integridad", "label": "Integridad", "kind": "resource", "config": {"display": "bar"}, "default": {"current": 10, "max": 10}}, {"key": "energia", "label": "Energía", "kind": "resource", "config": {"display": "bar"}, "default": {"current": 5, "max": 5}}]}, {"key": "estados", "label": "Estados", "group": "hud", "enabled": true, "hud": false, "public": false, "fields": [{"key": "activo", "label": "Activo", "kind": "status", "default": {"on": false}}, {"key": "danado", "label": "Dañado", "kind": "status", "default": {"on": false}}]}, {"key": "estadisticas", "label": "Estadísticas", "group": "stats", "enabled": true, "hud": true, "public": false, "fields": [{"key": "ataque", "label": "Ataque", "kind": "number", "default": {"number": 0}}, {"key": "defensa", "label": "Defensa", "kind": "number", "default": {"number": 0}}]}, {"key": "habilidades", "label": "Habilidades", "group": "habilidades", "enabled": true, "hud": false, "public": false, "fields": []}], "abilityOptions": {"categories": ["Poderes", "Pasivas"]}}$json$::jsonb
    when 'mini_aliado' then $json${"modules": [{"key": "identidad", "label": "Identidad", "group": "hud", "enabled": true, "hud": false, "public": false, "fields": [{"key": "rol", "label": "Rol", "kind": "text"}, {"key": "nivel", "label": "Nivel", "kind": "number", "default": {"number": 1}}]}, {"key": "recursos", "label": "Recursos", "group": "hud", "enabled": true, "hud": false, "public": false, "fields": [{"key": "vida", "label": "Vida", "kind": "resource", "config": {"display": "bar"}, "default": {"current": 10, "max": 10}}, {"key": "moral", "label": "Moral", "kind": "resource", "config": {"display": "bar"}, "default": {"current": 5, "max": 5}}]}, {"key": "estados", "label": "Estados", "group": "hud", "enabled": true, "hud": false, "public": false, "fields": [{"key": "herido", "label": "Herido", "kind": "status", "default": {"on": false}}, {"key": "asustado", "label": "Asustado", "kind": "status", "default": {"on": false}}, {"key": "aturdido", "label": "Aturdido", "kind": "status", "default": {"on": false}}]}, {"key": "estadisticas", "label": "Estadísticas", "group": "stats", "enabled": true, "hud": true, "public": false, "fields": [{"key": "ataque", "label": "Ataque", "kind": "number", "default": {"number": 0}}, {"key": "defensa", "label": "Defensa", "kind": "number", "default": {"number": 0}}, {"key": "velocidad", "label": "Velocidad", "kind": "number", "default": {"number": 0}}, {"key": "punteria", "label": "Puntería", "kind": "number", "default": {"number": 0}}]}, {"key": "habilidades", "label": "Habilidades", "group": "habilidades", "enabled": true, "hud": false, "public": false, "fields": []}, {"key": "objetos", "label": "Objetos", "group": "inventario", "enabled": true, "hud": false, "public": false, "fields": []}], "abilityOptions": {"categories": ["Ataques", "Apoyo", "Pasivas"]}}$json$::jsonb
  end;
$sql$;

create function public.sheet_minis_module_definition(p_preset text)
returns jsonb
language sql
immutable
set search_path = ''
as $sql$
  select case p_preset
    when 'dnd_simplificado' then $json${"modules": [{"key": "minifichas", "label": "Mini-fichas", "group": "minifichas", "enabled": true, "hud": false, "public": false, "fields": []}]}$json$::jsonb
    when 'rolleandou' then $json${"modules": [{"key": "minifichas", "label": "Mini-fichas", "group": "minifichas", "enabled": true, "hud": false, "public": false, "fields": []}]}$json$::jsonb
    when 'blank' then $json${"modules": []}$json$::jsonb
  end;
$sql$;

-- Los moldes de personaje de fábrica traen también el módulo de mini-fichas
create or replace function public.sheet_preset_definition(p_preset text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select x.def || jsonb_build_object('modules',
           (x.def -> 'modules') || coalesce(public.sheet_minis_module_definition(p_preset) -> 'modules', '[]'))
  from (select case
                 when a.abilities is null or jsonb_array_length(a.abilities -> 'modules') = 0 then a.base
                 else a.base || jsonb_build_object('modules', (a.base -> 'modules') || (a.abilities -> 'modules'),
                                                   'abilityOptions', a.abilities -> 'abilityOptions')
               end as def
        from (select public.sheet_preset_inventory_definition(p_preset) as base,
                     public.sheet_ability_definition(p_preset) as abilities) a) x;
$$;

-- Suma el módulo a un molde que ya existe. Si el GM ya tiene uno propio con esa clave, o el resultado quedaría
-- inválido, el molde se deja como estaba.
create function public.sheet_merge_minis(p_definition jsonb, p_preset text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  with preset as (select public.sheet_minis_module_definition(p_preset) as def),
  merged as (
    select p_definition
      || jsonb_build_object('modules', (p_definition -> 'modules') || coalesce((
           select jsonb_agg(m.value order by m.ordinality)
           from jsonb_array_elements(preset.def -> 'modules') with ordinality as m
           where not exists (select 1 from jsonb_array_elements(p_definition -> 'modules') as e
                             where e ->> 'key' = m.value ->> 'key')), '[]')) as definition
    from preset)
  select case when public.sheet_definition_is_valid(merged.definition) then merged.definition else p_definition end
  from merged;
$$;

-- Instala (una sola vez) los cuatro moldes de mini-ficha de un mundo
create function public.install_mini_templates(p_world_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.sheet_templates (world_id, name, preset, kind, definition)
  select p_world_id, preset.name, preset.key, 'mini', public.sheet_mini_preset_definition(preset.key)
  from (values ('mini_invocacion', 'Invocación'), ('mini_companero', 'Compañero'), ('mini_objeto', 'Objeto vivo'),
               ('mini_aliado', 'Aliado')) as preset (key, name)
  where not exists (select 1 from public.sheet_templates t where t.world_id = p_world_id and t.preset = preset.key);
end;
$$;

-- Un mundo nuevo recibe también los moldes de mini-ficha (los de personaje se instalan una sola vez, como antes)
create or replace function public.install_sheet_presets(p_world_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_default uuid;
begin
  if not exists (select 1 from public.sheet_templates t
                 where t.world_id = p_world_id and t.kind = 'character' and t.preset is not null) then
    insert into public.sheet_templates (world_id, name, preset, definition)
    select p_world_id, preset.name, preset.key, public.sheet_preset_definition(preset.key)
    from (values ('dnd_simplificado', 'D&D Simplificado'), ('rolleandou', 'Rolleandou'), ('blank', 'En blanco'))
      as preset (key, name);
    select t.id into v_default from public.sheet_templates t
    where t.world_id = p_world_id and t.preset = 'dnd_simplificado';
    update public.worlds set default_sheet_template_id = v_default where id = p_world_id;
  end if;
  perform public.install_mini_templates(p_world_id);
end;
$$;

revoke all on function public.sheet_mini_preset_definition(text), public.sheet_minis_module_definition(text),
  public.sheet_merge_minis(jsonb, text), public.install_mini_templates(uuid),
  public.worlds_default_template_is_character() from public, anon, authenticated;

-- Los mundos que ya existen reciben sus moldes de mini-ficha, y los moldes de personaje de fábrica el módulo. Las
-- fichas no cambian hasta que el GM aplique el molde, con la vista previa de siempre.
select public.install_mini_templates(id) from public.worlds;
update public.sheet_templates
set definition = public.sheet_merge_minis(definition, preset),
    version = version + 1,
    updated_at = now()
where kind = 'character' and preset in ('dnd_simplificado', 'rolleandou')
  and public.sheet_merge_minis(definition, preset) <> definition;
