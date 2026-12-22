-- Bestiario: «Poner en la partida». Cada criatura entra como una mini-ficha suelta (solo la ve el GM), con sus números ya
-- calculados: cambiar una pieza del bestiario después no toca lo que está en juego.
--
-- 1) Un molde de mini-ficha más, «Criatura», con los campos que lee el combate de Rolleandou. No se instala en todos los
--    mundos: aparece en el mundo la primera vez que el GM pone una criatura.
-- 2) place_beasts: crea todas o ninguna, dentro del límite de 40 mini-fichas vivas por partida.
--
-- Solo agrega; la app vieja sigue funcionando igual.
--
-- Volver atrás:
--   drop function public.place_beasts(uuid, jsonb); drop function public.beast_template_definition();
--   (el molde «Criatura» puede quedar: es un molde como los demás)

alter table public.sheet_templates drop constraint sheet_templates_preset_check;
alter table public.sheet_templates add constraint sheet_templates_preset_check
  check (preset in ('dnd_simplificado', 'rolleandou', 'blank', 'mini_invocacion', 'mini_companero', 'mini_objeto',
                    'mini_aliado', 'mini_criatura'));

create function public.beast_template_definition()
returns jsonb
language sql
immutable
set search_path = ''
as $sql$
  select $json${"modules": [
    {"key": "identidad", "label": "Identidad", "group": "hud", "enabled": true, "hud": false, "public": false, "fields": [
      {"key": "especie", "label": "Especie", "kind": "text"}]},
    {"key": "recursos", "label": "Recursos", "group": "hud", "enabled": true, "hud": false, "public": false, "fields": [
      {"key": "vida", "label": "Vida", "kind": "resource", "config": {"display": "bar"}, "default": {"current": 10, "max": 10}},
      {"key": "mana", "label": "Maná", "kind": "resource", "config": {"display": "bar"}, "default": {"current": 0, "max": 0}}]},
    {"key": "principales", "label": "Estadísticas", "group": "stats", "enabled": true, "hud": true, "public": false, "fields": [
      {"key": "velocidad", "label": "Velocidad", "kind": "dice"},
      {"key": "precision", "label": "Precisión", "kind": "dice"},
      {"key": "fuerza", "label": "Fuerza", "kind": "dice"},
      {"key": "dano", "label": "Daño", "kind": "dice"},
      {"key": "dano_distancia", "label": "Daño a distancia", "kind": "dice"},
      {"key": "dano_magico", "label": "Daño mágico", "kind": "dice"}]},
    {"key": "habilidades", "label": "Habilidades", "group": "habilidades", "enabled": true, "hud": false, "public": false, "fields": []},
    {"key": "objetos", "label": "Objetos", "group": "inventario", "enabled": true, "hud": false, "public": false, "fields": []},
    {"key": "notas", "label": "Notas", "group": "trasfondo", "enabled": true, "hud": false, "public": false, "fields": [
      {"key": "pelea", "label": "Cómo pelea", "kind": "text"},
      {"key": "reglas", "label": "Reglas especiales", "kind": "text"},
      {"key": "botin", "label": "Botín", "kind": "text"}]}
  ], "abilityOptions": {"categories": []}}$json$::jsonb;
$sql$;

-- p_beasts: [{"name", "fields": {clave: valor del campo}, "abilities": [{"name", "patch", "combat"}]}]
-- DEFINER: instala el molde y reúne varias altas en una. Solo el GM de la partida; lo demás lo validan las funciones de
-- fichas de siempre. Quien no es el GM recibe el mismo error exista o no la partida.
create function public.place_beasts(p_playthrough_id uuid, p_beasts jsonb)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_world uuid;
  v_template uuid;
  v_sheet uuid;
  v_ability uuid;
  v_beast jsonb;
  v_item jsonb;
  v_key text;
  v_value jsonb;
  v_field uuid;
begin
  select pt.world_id into v_world from public.playthroughs pt
  where pt.id = p_playthrough_id and pt.deleted_at is null and pt.world_id = any (public.my_gm_world_ids());
  if v_world is null then
    raise exception 'Solo el GM pone criaturas en la partida' using errcode = '42501';
  end if;
  if jsonb_typeof(p_beasts) is distinct from 'array' or jsonb_array_length(p_beasts) = 0 then
    raise exception 'Datos no válidos' using errcode = '22023';
  end if;

  -- El mismo candado que create_mini_sheet: dos clics a la vez no pasan el límite
  perform pg_advisory_xact_lock(hashtextextended('mini:' || p_playthrough_id::text, 0));
  if jsonb_array_length(p_beasts) + (select count(*) from public.character_sheets s
      where s.kind = 'mini' and s.playthrough_id = p_playthrough_id and s.dismissed_at is null) > 40 then
    raise exception 'mini_limit' using errcode = 'P0001', hint = 'La partida ya tiene 40 mini-fichas.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('mini_criatura:' || v_world::text, 0));
  select t.id into v_template from public.sheet_templates t
  where t.world_id = v_world and t.preset = 'mini_criatura' and t.kind = 'mini'
  order by t.created_at limit 1;
  if v_template is null then
    insert into public.sheet_templates (world_id, name, preset, kind, definition)
    values (v_world, 'Criatura', 'mini_criatura', 'mini', public.beast_template_definition())
    returning id into v_template;
  end if;

  for v_beast in select value from jsonb_array_elements(p_beasts) loop
    v_sheet := public.create_mini_sheet(p_playthrough_id, v_beast ->> 'name', v_template);
    for v_key, v_value in select key, value from jsonb_each(coalesce(v_beast -> 'fields', '{}'::jsonb)) loop
      -- Un campo que el GM sacó del molde se saltea
      select f.id into v_field from public.sheet_fields f
      where f.sheet_id = v_sheet and f.key = v_key and f.archived_at is null;
      if found then
        perform public.change_sheet_field(v_field, v_value);
      end if;
    end loop;
    for v_item in select value from jsonb_array_elements(coalesce(v_beast -> 'abilities', '[]'::jsonb)) loop
      v_ability := public.create_sheet_ability(v_sheet, v_item ->> 'name');
      perform public.update_sheet_ability(v_ability, v_item -> 'patch');
      if jsonb_typeof(v_item -> 'combat') = 'object' then
        perform public.set_sheet_ability_combat(v_ability, v_item -> 'combat');
      end if;
    end loop;
  end loop;
  return jsonb_array_length(p_beasts);
end;
$$;

revoke all on function public.beast_template_definition() from public, anon, authenticated;
revoke all on function public.place_beasts(uuid, jsonb) from public, anon;
grant execute on function public.place_beasts(uuid, jsonb) to authenticated;
