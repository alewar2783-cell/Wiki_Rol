-- Tests pgTAP de la receta de efectos (FM parte 3): la del mundo, la propia de una ficha y su validación.
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno). Hay un GM y una persona ajena al mundo.
begin;
select plan(19);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'ajena@test.local', '{"full_name": "Ajena"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.sheet() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
-- Una receta con n pasos distintos
create function pg_temp.steps(p_count integer) returns jsonb language sql as $$
  select jsonb_build_object('steps', jsonb_agg(jsonb_build_object(
    'key', 'paso_' || n, 'label', 'Paso ' || n, 'join', 'sum', 'formula', '@v + @x')))
  from generate_series(1, p_count) as n;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-recetas', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name)
  values ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name)
  values ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');

-- ── La validación ─────────────────────────────────────────────────────
select ok(public.effect_recipe_is_valid(public.default_effect_recipe()), 'la receta de fábrica es válida');
select is(jsonb_path_query_array(public.default_effect_recipe(), '$.steps[*].key'),
  '["fijar", "multiplicar", "sumar", "piso", "techo"]'::jsonb, 'y trae los cinco pasos, en ese orden');
select ok(public.effect_recipe_is_valid(pg_temp.steps(1)) and public.effect_recipe_is_valid(pg_temp.steps(12)),
  'se aceptan de 1 a 12 pasos');
select ok(not public.effect_recipe_is_valid('{"steps": []}') and not public.effect_recipe_is_valid(pg_temp.steps(13)),
  'pero no 0 ni 13');
select ok(not public.effect_recipe_is_valid(
  '{"steps": [{"key": "a", "label": "A", "join": "sum", "formula": "@x"}, {"key": "a", "label": "B", "join": "sum", "formula": "@x"}]}'),
  'ni claves repetidas');
select ok(not public.effect_recipe_is_valid('{"steps": [{"key": "A b", "label": "A", "join": "sum", "formula": "@x"}]}'),
  'ni una clave con mayúscula o espacio');
select ok(not public.effect_recipe_is_valid('{"steps": [{"key": "a", "label": "A", "join": "avg", "formula": "@x"}]}'),
  'ni un join desconocido');
select ok(not public.effect_recipe_is_valid(jsonb_build_object('steps', jsonb_build_array(
  jsonb_build_object('key', 'a', 'label', 'A', 'join', 'sum', 'formula', repeat('1', 201))))),
  'ni una fórmula de 201 caracteres');
select ok(not public.effect_recipe_is_valid('{"steps": [{"key": "a", "join": "sum", "formula": "@x"}]}'),
  'ni un paso sin nombre');

-- ── La receta del mundo ───────────────────────────────────────────────
select is((select effect_recipe from public.worlds where id = 'a0000000-0000-0000-0000-000000000000'),
  public.default_effect_recipe(), 'un mundo tiene la receta de fábrica');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.set_world_effect_recipe('a0000000-0000-0000-0000-000000000000', public.default_effect_recipe()) $$,
  '42501', null, 'Ana no cambia la receta del mundo');
select is(public.get_world_effect_recipe('a0000000-0000-0000-0000-000000000000'), public.default_effect_recipe(),
  'pero la lee: es una regla del sistema');
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is(public.get_world_effect_recipe('a0000000-0000-0000-0000-000000000000'), null,
  'una persona ajena al mundo no la lee');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.set_world_effect_recipe('a0000000-0000-0000-0000-000000000000', pg_temp.steps(2)) $$,
  'el GM cambia la receta del mundo');
select throws_ok($$ select public.set_world_effect_recipe('a0000000-0000-0000-0000-000000000000', pg_temp.steps(13)) $$,
  '22023', null, 'y una receta inválida se rechaza');

-- ── La receta de una ficha ────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok($$ select public.set_sheet_effect_recipe(pg_temp.sheet(), pg_temp.steps(3)) $$,
  'Ana cambia la receta de su ficha');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select public.set_sheet_effect_recipe(pg_temp.sheet(), pg_temp.steps(1)) $$,
  '42501', null, 'Bruno no cambia la ficha de Ana');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.set_sheet_effect_recipe(pg_temp.sheet(), null);
select pg_temp.as_admin();
select is((select effect_recipe from public.character_sheets where id = pg_temp.sheet()), null,
  'null vuelve a la receta del mundo');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.apply_view_as('a0000000-0000-0000-0000-000000000000', 'f1000000-0000-0000-0000-000000000000');
select throws_ok($$ select public.set_sheet_effect_recipe(pg_temp.sheet(), pg_temp.steps(1)) $$,
  '42501', null, '«Ver como» no escribe');

select * from finish();
rollback;
