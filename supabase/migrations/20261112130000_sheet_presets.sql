-- Fichas modulares: los tres moldes de fábrica y su instalación en cada mundo.
-- Las definiciones viven acá y solo acá; un test de Vitest las valida contra el esquema de Zod.

create function public.sheet_preset_definition(p_preset text)
returns jsonb
language sql
immutable
set search_path = ''
as $sql$
  select case p_preset
    when 'dnd_simplificado' then $json${"modules": [
{"key": "identidad", "label": "Identidad", "group": "hud", "enabled": true, "hud": false, "public": false, "fields": [{"key": "clase", "label": "Clase", "kind": "text"}, {"key": "especie", "label": "Especie", "kind": "text"}, {"key": "nivel", "label": "Nivel", "kind": "number", "default": {"number": 1}}]},
{"key": "trasfondo", "label": "Trasfondo", "group": "trasfondo", "enabled": true, "hud": false, "public": false, "fields": [{"key": "historia", "label": "Historia", "kind": "text"}, {"key": "personalidad", "label": "Personalidad", "kind": "text"}, {"key": "apariencia", "label": "Apariencia", "kind": "text"}]},
{"key": "recursos", "label": "Recursos", "group": "hud", "enabled": true, "hud": false, "public": false, "fields": [{"key": "vida", "label": "Vida", "kind": "resource", "config": {"display": "bar"}, "default": {"current": 10, "max": 10}}, {"key": "spell_slots", "label": "Spell slots", "kind": "resource", "config": {"display": "pips"}, "default": {"current": 1, "max": 1}}]},
{"key": "estados", "label": "Estados", "group": "hud", "enabled": true, "hud": false, "public": false, "fields": [{"key": "envenenado", "label": "Envenenado", "kind": "status", "default": {"on": false}}, {"key": "cegado", "label": "Cegado", "kind": "status", "default": {"on": false}}, {"key": "asustado", "label": "Asustado", "kind": "status", "default": {"on": false}}, {"key": "aturdido", "label": "Aturdido", "kind": "status", "default": {"on": false}}, {"key": "inconsciente", "label": "Inconsciente", "kind": "status", "default": {"on": false}}, {"key": "otros_efectos", "label": "Otros efectos", "kind": "text"}]},
{"key": "combate", "label": "Combate", "group": "stats", "enabled": true, "hud": true, "public": false, "fields": [{"key": "armadura", "label": "Armadura", "kind": "number"}, {"key": "velocidad", "label": "Velocidad", "kind": "number"}, {"key": "iniciativa", "label": "Iniciativa", "kind": "number", "formula": "@mod_destreza"}]},
{"key": "atributos", "label": "Atributos", "group": "stats", "enabled": true, "hud": true, "public": false, "fields": [{"key": "fuerza", "label": "STR", "kind": "number", "default": {"number": 10}}, {"key": "mod_fuerza", "label": "Mod. STR", "kind": "number", "formula": "floor((@fuerza - 10) / 2)"}, {"key": "comp_salv_fuerza", "label": "Comp. salv. STR", "kind": "checkbox", "default": {"checked": false}}, {"key": "salv_fuerza", "label": "Salv. STR", "kind": "number", "formula": "@mod_fuerza + if(@comp_salv_fuerza, @bono_comp, 0)"}, {"key": "destreza", "label": "DEX", "kind": "number", "default": {"number": 10}}, {"key": "mod_destreza", "label": "Mod. DEX", "kind": "number", "formula": "floor((@destreza - 10) / 2)"}, {"key": "comp_salv_destreza", "label": "Comp. salv. DEX", "kind": "checkbox", "default": {"checked": false}}, {"key": "salv_destreza", "label": "Salv. DEX", "kind": "number", "formula": "@mod_destreza + if(@comp_salv_destreza, @bono_comp, 0)"}, {"key": "constitucion", "label": "CON", "kind": "number", "default": {"number": 10}}, {"key": "mod_constitucion", "label": "Mod. CON", "kind": "number", "formula": "floor((@constitucion - 10) / 2)"}, {"key": "comp_salv_constitucion", "label": "Comp. salv. CON", "kind": "checkbox", "default": {"checked": false}}, {"key": "salv_constitucion", "label": "Salv. CON", "kind": "number", "formula": "@mod_constitucion + if(@comp_salv_constitucion, @bono_comp, 0)"}, {"key": "inteligencia", "label": "INT", "kind": "number", "default": {"number": 10}}, {"key": "mod_inteligencia", "label": "Mod. INT", "kind": "number", "formula": "floor((@inteligencia - 10) / 2)"}, {"key": "comp_salv_inteligencia", "label": "Comp. salv. INT", "kind": "checkbox", "default": {"checked": false}}, {"key": "salv_inteligencia", "label": "Salv. INT", "kind": "number", "formula": "@mod_inteligencia + if(@comp_salv_inteligencia, @bono_comp, 0)"}, {"key": "sabiduria", "label": "WIS", "kind": "number", "default": {"number": 10}}, {"key": "mod_sabiduria", "label": "Mod. WIS", "kind": "number", "formula": "floor((@sabiduria - 10) / 2)"}, {"key": "comp_salv_sabiduria", "label": "Comp. salv. WIS", "kind": "checkbox", "default": {"checked": false}}, {"key": "salv_sabiduria", "label": "Salv. WIS", "kind": "number", "formula": "@mod_sabiduria + if(@comp_salv_sabiduria, @bono_comp, 0)"}, {"key": "carisma", "label": "CHA", "kind": "number", "default": {"number": 10}}, {"key": "mod_carisma", "label": "Mod. CHA", "kind": "number", "formula": "floor((@carisma - 10) / 2)"}, {"key": "comp_salv_carisma", "label": "Comp. salv. CHA", "kind": "checkbox", "default": {"checked": false}}, {"key": "salv_carisma", "label": "Salv. CHA", "kind": "number", "formula": "@mod_carisma + if(@comp_salv_carisma, @bono_comp, 0)"}]},
{"key": "habilidades_competencia", "label": "Habilidades y competencias", "group": "stats", "enabled": true, "hud": false, "public": false, "fields": [{"key": "comp_athletics", "label": "Comp. Athletics", "kind": "checkbox", "default": {"checked": false}}, {"key": "athletics", "label": "Athletics", "kind": "number", "formula": "@mod_fuerza + if(@comp_athletics, @bono_comp, 0)"}, {"key": "comp_acrobatics", "label": "Comp. Acrobatics", "kind": "checkbox", "default": {"checked": false}}, {"key": "acrobatics", "label": "Acrobatics", "kind": "number", "formula": "@mod_destreza + if(@comp_acrobatics, @bono_comp, 0)"}, {"key": "comp_sleight", "label": "Comp. Sleight", "kind": "checkbox", "default": {"checked": false}}, {"key": "sleight", "label": "Sleight", "kind": "number", "formula": "@mod_destreza + if(@comp_sleight, @bono_comp, 0)"}, {"key": "comp_stealth", "label": "Comp. Stealth", "kind": "checkbox", "default": {"checked": false}}, {"key": "stealth", "label": "Stealth", "kind": "number", "formula": "@mod_destreza + if(@comp_stealth, @bono_comp, 0)"}, {"key": "comp_arcane", "label": "Comp. Arcane", "kind": "checkbox", "default": {"checked": false}}, {"key": "arcane", "label": "Arcane", "kind": "number", "formula": "@mod_inteligencia + if(@comp_arcane, @bono_comp, 0)"}, {"key": "comp_history", "label": "Comp. History", "kind": "checkbox", "default": {"checked": false}}, {"key": "history", "label": "History", "kind": "number", "formula": "@mod_inteligencia + if(@comp_history, @bono_comp, 0)"}, {"key": "comp_investigate", "label": "Comp. Investigate", "kind": "checkbox", "default": {"checked": false}}, {"key": "investigate", "label": "Investigate", "kind": "number", "formula": "@mod_inteligencia + if(@comp_investigate, @bono_comp, 0)"}, {"key": "comp_nature", "label": "Comp. Nature", "kind": "checkbox", "default": {"checked": false}}, {"key": "nature", "label": "Nature", "kind": "number", "formula": "@mod_inteligencia + if(@comp_nature, @bono_comp, 0)"}, {"key": "comp_religion", "label": "Comp. Religion", "kind": "checkbox", "default": {"checked": false}}, {"key": "religion", "label": "Religion", "kind": "number", "formula": "@mod_inteligencia + if(@comp_religion, @bono_comp, 0)"}, {"key": "comp_animal", "label": "Comp. Animal", "kind": "checkbox", "default": {"checked": false}}, {"key": "animal", "label": "Animal", "kind": "number", "formula": "@mod_sabiduria + if(@comp_animal, @bono_comp, 0)"}, {"key": "comp_insight", "label": "Comp. Insight", "kind": "checkbox", "default": {"checked": false}}, {"key": "insight", "label": "Insight", "kind": "number", "formula": "@mod_sabiduria + if(@comp_insight, @bono_comp, 0)"}, {"key": "comp_medicine", "label": "Comp. Medicine", "kind": "checkbox", "default": {"checked": false}}, {"key": "medicine", "label": "Medicine", "kind": "number", "formula": "@mod_sabiduria + if(@comp_medicine, @bono_comp, 0)"}, {"key": "comp_perception", "label": "Comp. Perception", "kind": "checkbox", "default": {"checked": false}}, {"key": "perception", "label": "Perception", "kind": "number", "formula": "@mod_sabiduria + if(@comp_perception, @bono_comp, 0)"}, {"key": "comp_survival", "label": "Comp. Survival", "kind": "checkbox", "default": {"checked": false}}, {"key": "survival", "label": "Survival", "kind": "number", "formula": "@mod_sabiduria + if(@comp_survival, @bono_comp, 0)"}, {"key": "comp_deception", "label": "Comp. Deception", "kind": "checkbox", "default": {"checked": false}}, {"key": "deception", "label": "Deception", "kind": "number", "formula": "@mod_carisma + if(@comp_deception, @bono_comp, 0)"}, {"key": "comp_intimidate", "label": "Comp. Intimidate", "kind": "checkbox", "default": {"checked": false}}, {"key": "intimidate", "label": "Intimidate", "kind": "number", "formula": "@mod_carisma + if(@comp_intimidate, @bono_comp, 0)"}, {"key": "comp_perform", "label": "Comp. Perform", "kind": "checkbox", "default": {"checked": false}}, {"key": "perform", "label": "Perform", "kind": "number", "formula": "@mod_carisma + if(@comp_perform, @bono_comp, 0)"}, {"key": "comp_persuasion", "label": "Comp. Persuasion", "kind": "checkbox", "default": {"checked": false}}, {"key": "persuasion", "label": "Persuasion", "kind": "number", "formula": "@mod_carisma + if(@comp_persuasion, @bono_comp, 0)"}]},
{"key": "competencia", "label": "Competencia", "group": "stats", "enabled": true, "hud": false, "public": false, "fields": [{"key": "bono_comp", "label": "Bono de competencia", "kind": "number", "formula": "ceil(@nivel / 4) + 1"}, {"key": "percepcion_pasiva", "label": "Percepción pasiva", "kind": "number", "formula": "10 + @perception"}, {"key": "hit_dc", "label": "Hit DC", "kind": "number"}]}]}$json$::jsonb
    when 'rolleandou' then $json${"modules": [
{"key": "identidad", "label": "Identidad", "group": "hud", "enabled": true, "hud": false, "public": false, "fields": [{"key": "raza", "label": "Raza", "kind": "text"}, {"key": "clase", "label": "Clase", "kind": "text"}, {"key": "titulo", "label": "Título", "kind": "text"}, {"key": "nivel", "label": "Nivel", "kind": "number", "default": {"number": 1}}]},
{"key": "trasfondo", "label": "Trasfondo", "group": "trasfondo", "enabled": true, "hud": false, "public": false, "fields": [{"key": "historia", "label": "Historia", "kind": "text"}, {"key": "personalidad", "label": "Personalidad", "kind": "text"}, {"key": "apariencia", "label": "Apariencia", "kind": "text"}, {"key": "idiomas", "label": "Idiomas", "kind": "text"}]},
{"key": "recursos", "label": "Recursos", "group": "hud", "enabled": true, "hud": false, "public": false, "fields": [{"key": "vida", "label": "Vida", "kind": "resource", "config": {"display": "bar"}, "default": {"current": 10, "max": 10}}, {"key": "mana", "label": "Maná", "kind": "resource", "config": {"display": "bar"}, "default": {"current": 10, "max": 10}}]},
{"key": "estados", "label": "Estados", "group": "hud", "enabled": true, "hud": false, "public": false, "fields": [{"key": "cansancio", "label": "Cansancio", "kind": "number", "default": {"number": 0}}, {"key": "otros_efectos", "label": "Otros efectos", "kind": "text"}]},
{"key": "principales", "label": "Principales", "group": "stats", "enabled": true, "hud": true, "public": false, "fields": [{"key": "velocidad", "label": "Velocidad", "kind": "dice"}, {"key": "precision", "label": "Precisión", "kind": "dice"}, {"key": "rango", "label": "Rango", "kind": "number", "config": {"unit": "t"}}, {"key": "rango_invocaciones", "label": "Rango de invocaciones", "kind": "number", "config": {"unit": "t"}}, {"key": "fuerza", "label": "Fuerza", "kind": "dice"}, {"key": "dano", "label": "Daño", "kind": "dice"}, {"key": "dano_magico", "label": "Daño mágico", "kind": "dice"}, {"key": "dano_distancia", "label": "Daño a distancia", "kind": "dice"}]},
{"key": "secundarias", "label": "Secundarias", "group": "stats", "enabled": true, "hud": false, "public": false, "fields": [{"key": "voluntad", "label": "Voluntad", "kind": "number"}, {"key": "suerte", "label": "Suerte", "kind": "number"}, {"key": "karma", "label": "Karma", "kind": "number"}, {"key": "talento", "label": "Talento", "kind": "number"}, {"key": "miedo", "label": "Miedo", "kind": "number"}, {"key": "inteligencia", "label": "Inteligencia", "kind": "number"}]},
{"key": "manejos", "label": "Manejos", "group": "stats", "enabled": true, "hud": false, "public": false, "fields": [{"key": "mano_derecha", "label": "Mano derecha", "kind": "number"}, {"key": "mano_izquierda", "label": "Mano izquierda", "kind": "number"}, {"key": "manejo_magico", "label": "Manejo mágico", "kind": "number"}, {"key": "magia_invocacion", "label": "Magia de invocación", "kind": "number"}, {"key": "hechiceria", "label": "Hechicería", "kind": "number"}, {"key": "magia_espiritual", "label": "Magia espiritual", "kind": "text"}]},
{"key": "entrenamientos", "label": "Entrenamientos", "group": "stats", "enabled": true, "hud": false, "public": false, "fields": [{"key": "ent_hp", "label": "Entrenamiento de HP", "kind": "training", "default": {"current": 0, "target": null}}, {"key": "ent_mana", "label": "Entrenamiento de maná", "kind": "training", "default": {"current": 0, "target": null}}, {"key": "ent_velocidad", "label": "Entrenamiento de velocidad", "kind": "training", "default": {"current": 0, "target": null}}, {"key": "ent_fuerza", "label": "Entrenamiento de fuerza", "kind": "training", "default": {"current": 0, "target": null}}, {"key": "ent_voluntad", "label": "Entrenamiento de voluntad", "kind": "training", "default": {"current": 0, "target": null}}, {"key": "ent_talento", "label": "Entrenamiento de talento", "kind": "training", "default": {"current": 0, "target": null}}, {"key": "ent_miedo", "label": "Entrenamiento de miedo", "kind": "training", "default": {"current": 0, "target": null}}, {"key": "ent_inteligencia", "label": "Entrenamiento de inteligencia", "kind": "training", "default": {"current": 0, "target": null}}]}]}$json$::jsonb
    when 'blank' then $json${"modules": [
{"key": "identidad", "label": "Identidad", "group": "hud", "enabled": true, "hud": false, "public": false, "fields": []}]}$json$::jsonb
  end;
$sql$;

-- La misma forma que valida Zod en la app (src/lib/sheets/definition.ts), para que un molde
-- inválido no entre por ningún camino.
create function public.sheet_definition_is_valid(p_definition jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_module jsonb;
  v_field jsonb;
  v_keys text[] := '{}';
  v_module_keys text[] := '{}';
  v_identity boolean := false;
  v_key_pattern constant text := '^[a-z0-9_]{1,40}$';
begin
  if jsonb_typeof(p_definition) <> 'object' or jsonb_typeof(p_definition -> 'modules') <> 'array' then
    return false;
  end if;
  for v_module in select * from jsonb_array_elements(p_definition -> 'modules') loop
    if jsonb_typeof(v_module) <> 'object'
       or coalesce(v_module ->> 'key', '') !~ v_key_pattern
       or v_module ->> 'key' = any (v_module_keys)
       or char_length(btrim(coalesce(v_module ->> 'label', ''))) not between 1 and 120
       or coalesce(v_module ->> 'group', '') not in ('hud', 'trasfondo', 'stats')
       or jsonb_typeof(v_module -> 'fields') <> 'array' then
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
            ('number', 'dice', 'text', 'checkbox', 'resource', 'training', 'status')
         or char_length(coalesce(v_field ->> 'formula', '')) > 500 then
        return false;
      end if;
      if v_field ->> 'kind' = 'resource'
         and coalesce(v_field -> 'config' ->> 'display', '') not in ('bar', 'pips', 'counter') then
        return false;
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

alter table public.sheet_templates add constraint sheet_templates_definition_valid
  check (public.sheet_definition_is_valid(definition));
alter table public.sheet_templates alter column definition drop default;

-- Copia los tres presets a un mundo y marca D&D como predeterminado. Si ya los tiene, no hace nada.
create function public.install_sheet_presets(p_world_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_default uuid;
begin
  if exists (select 1 from public.sheet_templates t where t.world_id = p_world_id and t.preset is not null) then
    return;
  end if;
  insert into public.sheet_templates (world_id, name, preset, definition)
  select p_world_id, preset.name, preset.key, public.sheet_preset_definition(preset.key)
  from (values ('dnd_simplificado', 'D&D Simplificado'), ('rolleandou', 'Rolleandou'), ('blank', 'En blanco'))
    as preset (key, name);
  select t.id into v_default from public.sheet_templates t
  where t.world_id = p_world_id and t.preset = 'dnd_simplificado';
  update public.worlds set default_sheet_template_id = v_default where id = p_world_id;
end;
$$;

create function public.worlds_install_sheet_presets()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.install_sheet_presets(new.id);
  return null;
end;
$$;
create trigger worlds_install_sheet_presets after insert on public.worlds
  for each row execute function public.worlds_install_sheet_presets();

revoke execute on function public.install_sheet_presets(uuid), public.worlds_install_sheet_presets()
  from public, anon, authenticated;

-- Los mundos que ya existen también los reciben
select public.install_sheet_presets(id) from public.worlds;
