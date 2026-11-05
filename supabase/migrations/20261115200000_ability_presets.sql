-- Habilidades en los moldes de fábrica: el módulo «habilidades» y sus cuatro categorías. «En blanco» queda como
-- estaba, y «Habilidades y competencias» y «Manejos» no se tocan: son otra cosa. Mismo patrón que el inventario
-- (20261113130000_inventory_presets.sql): un test de Vitest une los bloques JSON y los valida contra el esquema de Zod.

alter function public.sheet_preset_definition(text) rename to sheet_preset_inventory_definition;

create function public.sheet_ability_definition(p_preset text)
returns jsonb
language sql
immutable
set search_path = ''
as $sql$
  select case p_preset
    when 'dnd_simplificado' then $json${"modules": [
{"key": "habilidades", "label": "Habilidades", "group": "habilidades", "enabled": true, "hud": false, "public": false, "fields": []}],
"abilityOptions": {"categories": ["Hechizos", "Técnicas", "Pasivas", "Competencias"]}}$json$::jsonb
    when 'rolleandou' then $json${"modules": [
{"key": "habilidades", "label": "Habilidades", "group": "habilidades", "enabled": true, "hud": false, "public": false, "fields": []}],
"abilityOptions": {"categories": ["Hechizos", "Técnicas", "Pasivas", "Competencias"]}}$json$::jsonb
    when 'blank' then $json${"modules": []}$json$::jsonb
  end;
$sql$;

create function public.sheet_preset_definition(p_preset text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case
    when x.abilities is null or jsonb_array_length(x.abilities -> 'modules') = 0 then x.base
    else x.base || jsonb_build_object('modules', (x.base -> 'modules') || (x.abilities -> 'modules'),
                                      'abilityOptions', x.abilities -> 'abilityOptions')
  end
  from (select public.sheet_preset_inventory_definition(p_preset) as base,
               public.sheet_ability_definition(p_preset) as abilities) x;
$$;

-- Suma las habilidades de un preset a un molde que ya existe. Lo que el GM ya tiene se respeta: un módulo con la
-- misma clave no entra, y sus categorías se conservan.
create function public.sheet_merge_abilities(p_definition jsonb, p_preset text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  with preset as (select public.sheet_ability_definition(p_preset) as abilities),
  merged as (
    select p_definition
      || jsonb_build_object('modules', (p_definition -> 'modules') || coalesce((
           select jsonb_agg(m.value order by m.ordinality)
           from jsonb_array_elements(preset.abilities -> 'modules') with ordinality as m
           where not exists (select 1 from jsonb_array_elements(p_definition -> 'modules') as e
                             where e ->> 'key' = m.value ->> 'key')), '[]'))
      || case when p_definition ? 'abilityOptions' or preset.abilities -> 'abilityOptions' is null then '{}'::jsonb
              else jsonb_build_object('abilityOptions', preset.abilities -> 'abilityOptions') end as definition
    from preset)
  -- Un molde que ya tiene su propio módulo «habilidades» (de otro grupo o con campos) quedaría inválido: se deja como estaba
  select case when public.sheet_definition_is_valid(merged.definition) then merged.definition else p_definition end
  from merged;
$$;

revoke all on function public.sheet_preset_inventory_definition(text), public.sheet_ability_definition(text),
  public.sheet_merge_abilities(jsonb, text) from public, anon, authenticated;

-- Los moldes de fábrica que ya existen reciben sus habilidades. Las fichas no cambian hasta que el GM aplique el
-- molde, con la vista previa de siempre.
update public.sheet_templates
set definition = public.sheet_merge_abilities(definition, preset),
    version = version + 1,
    updated_at = now()
where preset in ('dnd_simplificado', 'rolleandou');
