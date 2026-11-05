-- Tests pgTAP de las copias de efectos (FM parte 3): tomar del catálogo, guardar al catálogo, dar objetos,
-- copiar una ficha y los efectos de estado de los moldes.
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno). Partida La Otra: una copia de la ficha de Lyra.
begin;
select plan(23);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.world() returns uuid language sql as $$ select 'a0000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.sheet(p_part text) returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = (p_part || '000000-0000-0000-0000-000000000000')::uuid;
$$;
create function pg_temp.lyra() returns uuid language sql as $$ select pg_temp.sheet('f1'); $$;
create function pg_temp.tork() returns uuid language sql as $$ select pg_temp.sheet('f2'); $$;
create function pg_temp.otra() returns uuid language sql as $$ select pg_temp.sheet('f3'); $$;
create function pg_temp.item(p_name text, p_sheet uuid default null) returns uuid language sql security definer as $$
  select id from public.sheet_items where name = p_name and split_from_item_id is null
    and (p_sheet is null or sheet_id = p_sheet) order by created_at, id limit 1;
$$;
create function pg_temp.split(p_name text) returns uuid language sql security definer as $$
  select id from public.sheet_items where name = p_name and split_from_item_id is not null limit 1;
$$;
create function pg_temp.catalog(p_name text) returns uuid language sql security definer as $$
  select id from public.world_items where world_id = pg_temp.world() and name = p_name order by created_at, id limit 1;
$$;
create function pg_temp.field(p_sheet uuid, p_key text) returns uuid language sql security definer as $$
  select id from public.sheet_fields where sheet_id = p_sheet and key = p_key;
$$;
create function pg_temp.template() returns uuid language sql security definer as $$
  select id from public.sheet_templates where name = 'Mío';
$$;
-- Cuántos renglones guardados cumplen una condición sobre effect_lines
create function pg_temp.stored(p_filter text) returns bigint language plpgsql security definer as $$
declare v_count bigint;
begin
  execute format('select count(*) from public.effect_lines where world_id = %L and %s', pg_temp.world(), p_filter) into v_count;
  return v_count;
end;
$$;
create function pg_temp.make_item(p_sheet uuid, p_name text, p_patch jsonb default '{}') returns uuid
language plpgsql as $$
declare v_id uuid;
begin
  v_id := public.create_sheet_item(p_sheet, p_name);
  perform public.update_sheet_item(v_id, p_patch);
  return v_id;
end;
$$;
-- Un molde mínimo con un estado que lleva la configuración que se le pase
create function pg_temp.definition(p_status_config text, p_number_config text default '{}') returns jsonb language sql as $$
  select ('{"modules": [
    {"key": "identidad", "label": "Identidad", "group": "hud", "fields": [
      {"key": "nivel", "label": "Nivel", "kind": "number", "default": {"number": 1}}]},
    {"key": "atributos", "label": "Atributos", "group": "stats", "fields": [
      {"key": "fuerza", "label": "Fuerza", "kind": "number", "config": ' || p_number_config || ', "default": {"number": 10}}]},
    {"key": "estados", "label": "Estados", "group": "stats", "fields": [
      {"key": "furia", "label": "Furia", "kind": "status", "config": ' || p_status_config || ', "default": {"on": false}}]}]}')::jsonb;
$$;
-- La configuración de un estado con n efectos
create function pg_temp.effects(p_n integer) returns text language sql as $$
  select '{"effects": ' || jsonb_agg(jsonb_build_object('target', 'fuerza', 'step', 'sumar', 'value', n))::text || '}'
  from generate_series(1, p_n) as n;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-copias', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name)
  values ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'La Otra');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'),
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');
create function pg_temp.preset(p_preset text) returns uuid language sql security definer as $$
  select id from public.sheet_templates where world_id = 'a0000000-0000-0000-0000-000000000000' and preset = p_preset;
$$;
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000', pg_temp.preset('dnd_simplificado'));
select public.build_participation_sheet('f2000000-0000-0000-0000-000000000000', pg_temp.preset('dnd_simplificado'));

-- ── Tomar del catálogo copia los renglones, también los ocultos ──────
select pg_temp.as_gm();
select public.create_catalog_item(pg_temp.world(), 'Amuleto');
select public.set_catalog_item_public(pg_temp.catalog('Amuleto'), true);
select public.set_effect_lines('catalog', pg_temp.catalog('Amuleto'),
  '[{"target": "fuerza", "step": "sumar", "value": 1}, {"target": "vida_max", "step": "sumar", "value": 3, "hidden": true}]');
select pg_temp.as_ana();
select public.take_catalog_item(pg_temp.lyra(), pg_temp.catalog('Amuleto'), 1);
select is(pg_temp.stored('item_id = ' || quote_literal(pg_temp.item('Amuleto'))), 2::bigint, 'tomar del catálogo copia los dos renglones');
select is(pg_temp.stored('item_id = ' || quote_literal(pg_temp.item('Amuleto')) || ' and is_hidden'), 1::bigint,
  'y el oculto sigue oculto');
select is(pg_temp.stored('catalog_item_id = ' || quote_literal(pg_temp.catalog('Amuleto'))), 2::bigint, 'el catálogo conserva los suyos');

-- ── Guardar al catálogo copia los de la ficha ────────────────────────
select pg_temp.make_item(pg_temp.lyra(), 'Anillo');
select public.set_effect_lines('item', pg_temp.item('Anillo'), '[{"target": "fuerza", "step": "sumar", "value": 2}]');
select pg_temp.as_gm();
select public.save_item_to_catalog(pg_temp.item('Anillo'));
select is(pg_temp.stored('catalog_item_id = ' || quote_literal(pg_temp.catalog('Anillo'))), 1::bigint,
  'guardar al catálogo copia el renglón del objeto');
select is(pg_temp.stored('item_id = ' || quote_literal(pg_temp.item('Anillo'))), 1::bigint, 'y el objeto conserva el suyo');

-- ── Dar objetos ───────────────────────────────────────────────────────
select pg_temp.as_ana();
select pg_temp.make_item(pg_temp.lyra(), 'Daga', '{"quantity": 5}');
select public.set_effect_lines('item', pg_temp.item('Daga'), '[{"target": "fuerza", "step": "sumar", "value": 1}]');
select public.send_sheet_item(pg_temp.item('Daga'), pg_temp.tork(), 2);
select is(pg_temp.stored('item_id = ' || quote_literal(pg_temp.split('Daga'))), 1::bigint, 'dar una parte copia el renglón al objeto nuevo');
select is(pg_temp.stored('item_id = ' || quote_literal(pg_temp.item('Daga'))), 1::bigint, 'y la original conserva el suyo');
select pg_temp.make_item(pg_temp.lyra(), 'Lanza', '{"quantity": 1}');
select public.set_effect_lines('item', pg_temp.item('Lanza'), '[{"target": "fuerza", "step": "sumar", "value": 4}]');
select public.send_sheet_item(pg_temp.item('Lanza'), pg_temp.tork(), 1);
select is(pg_temp.stored('item_id = ' || quote_literal(pg_temp.item('Lanza'))), 1::bigint, 'dar todo conserva los renglones');

-- ── Copiar una ficha a otra partida ───────────────────────────────────
select public.set_effect_lines('status', pg_temp.field(pg_temp.lyra(), 'envenenado'),
  '[{"target": "fuerza", "step": "multiplicar", "value": 0.5}]');
select public.add_temp_effect(pg_temp.lyra(), 'Bendición', 'rounds', 3, '[{"target": "fuerza", "step": "sumar", "value": 2}]');
select public.set_sheet_effect_recipe(pg_temp.lyra(),
  '{"steps": [{"key": "sumar", "label": "Sumar", "join": "sum", "formula": "@v + @x"}]}');
select pg_temp.as_admin();
select public.build_participation_sheet('f3000000-0000-0000-0000-000000000000', null, 'f1000000-0000-0000-0000-000000000000');
select is(pg_temp.stored('item_id = ' || quote_literal(pg_temp.item('Amuleto', pg_temp.otra()))), 2::bigint,
  'la copia de la ficha trae los renglones de sus objetos');
select is(pg_temp.stored('item_id = ' || quote_literal(pg_temp.item('Anillo', pg_temp.otra()))), 1::bigint, 'de todos los objetos');
select is(pg_temp.stored('field_id = ' || quote_literal(pg_temp.field(pg_temp.otra(), 'envenenado'))), 1::bigint,
  'y los de sus estados, unidos por la clave del campo');
select is((select count(*) from public.sheet_temp_effects where sheet_id = pg_temp.otra() and name = 'Bendición'
           and rounds_left = 3 and is_active), 1::bigint, 'los temporales con sus rondas');
select is(pg_temp.stored('temp_id in (select id from public.sheet_temp_effects where sheet_id = ' || quote_literal(pg_temp.otra()) || ')'),
  1::bigint, 'y con sus renglones');
select is((select effect_recipe -> 'steps' -> 0 ->> 'key' from public.character_sheets where id = pg_temp.otra()), 'sumar',
  'y la receta propia');
select is(pg_temp.stored('field_id = ' || quote_literal(pg_temp.field(pg_temp.lyra(), 'envenenado'))), 1::bigint,
  'la ficha de origen no pierde nada');

-- ── Efectos de estado en los moldes ───────────────────────────────────
select pg_temp.as_gm();
select public.create_sheet_template(pg_temp.world(), 'Mío');
select lives_ok($$ select public.save_sheet_template(pg_temp.template(), 'Mío', pg_temp.definition(pg_temp.effects(2))) $$,
  'un molde con efectos de estado válidos se guarda');
select lives_ok($$ select public.save_sheet_template(pg_temp.template(), 'Mío', pg_temp.definition(pg_temp.effects(20))) $$,
  'hasta con veinte');
select throws_ok($$ select public.save_sheet_template(pg_temp.template(), 'Mío', pg_temp.definition(pg_temp.effects(21))) $$,
  '22023', null, 'pero no con veintiuno');
select throws_ok($$ select public.save_sheet_template(pg_temp.template(), 'Mío',
  pg_temp.definition('{}', pg_temp.effects(1))) $$, '22023', null, 'ni efectos en un campo que no es un estado');
select throws_ok($$ select public.save_sheet_template(pg_temp.template(), 'Mío', pg_temp.definition(
  '{"effects": [{"target": "fuerza", "step": "sumar", "value": "mucho"}]}')) $$, '22023', null, 'ni un valor que no es número');
select throws_ok($$ select public.save_sheet_template(pg_temp.template(), 'Mío', pg_temp.definition(
  '{"effects": [{"target": "fuerza", "step": "", "value": 1}]}')) $$, '22023', null, 'ni un paso vacío');
select throws_ok($$ select public.save_sheet_template(pg_temp.template(), 'Mío', pg_temp.definition(
  '{"effects": [{"target": "fuerza", "step": "sumar", "value": 1, "extra": true}]}')) $$, '22023', null, 'ni claves de más');

-- ── Aplicar a fichas ──────────────────────────────────────────────────
select public.save_sheet_template(pg_temp.template(), 'Mío', pg_temp.definition(
  '{"effects": [{"target": "fuerza", "step": "sumar", "value": 4}]}'));
select pg_temp.as_admin();
select public.build_participation_sheet('f4000000-0000-0000-0000-000000000000', pg_temp.template());
select pg_temp.as_gm();
select public.save_sheet_template(pg_temp.template(), 'Mío', pg_temp.definition(
  '{"effects": [{"target": "fuerza", "step": "sumar", "value": 7}]}'));
select public.apply_sheet_template(pg_temp.template(), array[pg_temp.sheet('f4')]);
select pg_temp.as_admin();
select is((select config #>> '{effects,0,value}' from public.sheet_fields where id = pg_temp.field(pg_temp.sheet('f4'), 'furia')), '7',
  'aplicar el molde actualiza los efectos del estado en la ficha');

select * from finish();
rollback;
