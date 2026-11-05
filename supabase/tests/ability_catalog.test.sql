-- Tests pgTAP del catálogo de habilidades (FM parte 4): administrar, tomar, guardar desde una ficha y copiar
-- una ficha a otra partida.
--
-- Partida Los Lobos: Lyra (Ana). Partida La Otra: una copia de la ficha de Lyra.
begin;
select plan(38);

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
create function pg_temp.otra() returns uuid language sql as $$ select pg_temp.sheet('f3'); $$;
-- Una habilidad de una ficha por su nombre, y una del catálogo
create function pg_temp.ability(p_name text, p_sheet uuid default null) returns uuid language sql security definer as $$
  select id from public.sheet_abilities where name = p_name and (p_sheet is null or sheet_id = p_sheet)
  order by created_at, id limit 1;
$$;
create function pg_temp.cat(p_name text) returns uuid language sql security definer as $$
  select id from public.world_abilities where world_id = pg_temp.world() and name = p_name order by created_at, id limit 1;
$$;
create function pg_temp.item(p_name text, p_sheet uuid) returns uuid language sql security definer as $$
  select id from public.sheet_items where name = p_name and sheet_id = p_sheet order by created_at, id limit 1;
$$;
-- Cuántos renglones guardados cumplen una condición sobre effect_lines
create function pg_temp.stored(p_filter text) returns bigint language plpgsql security definer as $$
declare v_count bigint;
begin
  execute format('select count(*) from public.effect_lines where world_id = %L and %s', pg_temp.world(), p_filter) into v_count;
  return v_count;
end;
$$;
-- Un dato de una habilidad de ficha o del catálogo (como texto)
create function pg_temp.of_sheet(p_id uuid, p_column text) returns text language plpgsql security definer as $$
declare v_value text;
begin
  execute format('select %I::text from public.sheet_abilities where id = %L', p_column, p_id) into v_value;
  return v_value;
end;
$$;
create function pg_temp.of_cat(p_id uuid, p_column text) returns text language plpgsql security definer as $$
declare v_value text;
begin
  execute format('select %I::text from public.world_abilities where id = %L', p_column, p_id) into v_value;
  return v_value;
end;
$$;
create function pg_temp.vis(p_page uuid) returns text language sql security definer as $$
  select visibility::text from public.pages where id = p_page;
$$;
create function pg_temp.names() returns text language sql as $$
  select coalesce(string_agg(a ->> 'name', ',' order by a ->> 'name'), '')
  from jsonb_array_elements(public.get_world_abilities(pg_temp.world())) a;
$$;
create function pg_temp.listed(p_name text) returns jsonb language sql as $$
  select a from jsonb_array_elements(public.get_world_abilities(pg_temp.world())) a where a ->> 'name' = p_name;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-catalogo-habilidades', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name)
  values ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'La Otra');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000');
create function pg_temp.preset(p_preset text) returns uuid language sql security definer as $$
  select id from public.sheet_templates where world_id = 'a0000000-0000-0000-0000-000000000000' and preset = p_preset;
$$;
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000', pg_temp.preset('dnd_simplificado'));

-- ── El GM administra el catálogo ────────────────────────────────────────
select pg_temp.as_gm();
select public.create_world_ability(pg_temp.world(), 'Rayo');
select public.update_world_ability(pg_temp.cat('Rayo'), '{"category": "Hechizos", "description": "Quema", "usesMax": 3,
  "recovery": "rest", "useKind": "rounds", "useRounds": 2, "useMode": "stack",
  "costs": [{"kind": "resource", "key": "vida", "amount": 1}]}');
select public.set_effect_lines('catalog_ability_passive', pg_temp.cat('Rayo'),
  '[{"target": "fuerza", "step": "sumar", "value": 1}, {"target": "vida_max", "step": "sumar", "value": 3, "hidden": true}]');
select public.set_effect_lines('catalog_ability_use', pg_temp.cat('Rayo'), '[{"target": "fuerza", "step": "sumar", "value": 4}]');
select public.create_world_ability(pg_temp.world(), 'Secreta');
select is(pg_temp.of_cat(pg_temp.cat('Rayo'), 'is_public'), 'false', 'una habilidad nueva del catálogo es privada');
select throws_ok($$ select public.update_world_ability(pg_temp.cat('Rayo'), '{"usesCurrent": 2}') $$, '22023', null,
  'el catálogo no lleva usos que quedan');
select throws_ok($$ select public.update_world_ability(pg_temp.cat('Rayo'),
  '{"costs": [{"kind": "item", "itemId": "11111111-1111-4111-8111-111111111111", "amount": 1}]}') $$, '22023', null,
  'ni costos de objeto');
select public.set_world_ability_public(pg_temp.cat('Rayo'), true);
select is(pg_temp.names(), 'Rayo,Secreta', 'el GM ve todas');
select is(jsonb_array_length(pg_temp.listed('Rayo') -> 'passiveLines'), 2, 'con todos sus renglones, también los ocultos');

-- ── Un jugador ve solo lo público ───────────────────────────────────────
select pg_temp.as_ana();
select is(pg_temp.names(), 'Rayo', 'Ana ve solo las públicas');
select is(jsonb_array_length(pg_temp.listed('Rayo') -> 'passiveLines'), 1, 'y sin los renglones ocultos');
select is(jsonb_array_length(pg_temp.listed('Rayo') -> 'useLines'), 1, 'pero con los de «al usar»');
select throws_ok($$ select public.create_world_ability(pg_temp.world(), 'Mía') $$, '42501', null, 'Ana no crea en el catálogo');
select throws_ok($$ select public.update_world_ability(pg_temp.cat('Rayo'), '{"name": "Mío"}') $$, '42501', null, 'ni cambia');
select throws_ok($$ select public.set_world_ability_public(pg_temp.cat('Secreta'), true) $$, '42501', null, 'ni publica');
select throws_ok($$ select public.delete_world_ability(pg_temp.cat('Rayo')) $$, '42501', null, 'ni borra');
select throws_ok($$ select public.take_world_ability(pg_temp.lyra(), pg_temp.cat('Secreta')) $$, '42501', null,
  'una privada responde como si no existiera');

-- ── Tomar una pública hace una copia independiente ──────────────────────
select public.take_world_ability(pg_temp.lyra(), pg_temp.cat('Rayo'));
select is(pg_temp.of_sheet(pg_temp.ability('Rayo'), 'category'), 'Hechizos', 'la copia lleva su categoría');
select is(pg_temp.of_sheet(pg_temp.ability('Rayo'), 'uses_current') || '/' || pg_temp.of_sheet(pg_temp.ability('Rayo'), 'uses_max'),
  '3/3', 'y empieza con todos sus usos');
select is(pg_temp.of_sheet(pg_temp.ability('Rayo'), 'catalog_ability_id'), pg_temp.cat('Rayo')::text, 'guarda de dónde salió');
select is(pg_temp.stored('ability_id = ' || quote_literal(pg_temp.ability('Rayo')) || ' and ability_part = ''passive'''), 2::bigint,
  'copia sus renglones pasivos, también el oculto');
select is(pg_temp.stored('ability_id = ' || quote_literal(pg_temp.ability('Rayo')) || ' and ability_part = ''use'''), 1::bigint,
  'y los de «al usar»');
select is(jsonb_array_length((public.get_sheet_abilities(pg_temp.lyra()) -> 'abilities' -> 0) -> 'passiveLines'), 1,
  'Ana ve solo el renglón que no está oculto');
select is(pg_temp.of_sheet(pg_temp.ability('Rayo'), 'costs'), '[{"key": "vida", "kind": "resource", "amount": 1}]',
  'el costo de recurso viaja');

-- Cambiar o borrar la original no toca la copia
select pg_temp.as_gm();
select public.update_world_ability(pg_temp.cat('Rayo'), '{"name": "Rayo mayor"}');
select is(pg_temp.of_sheet(pg_temp.ability('Rayo'), 'name'), 'Rayo', 'cambiar la original no cambia la copia');
select public.delete_world_ability(pg_temp.cat('Rayo mayor'));
select is(pg_temp.of_sheet(pg_temp.ability('Rayo'), 'name') || '/' || coalesce(pg_temp.of_sheet(pg_temp.ability('Rayo'), 'catalog_ability_id'), 'nada'),
  'Rayo/nada', 'borrarla deja la copia, sin el origen');
select is(pg_temp.stored('ability_id = ' || quote_literal(pg_temp.ability('Rayo')) || ' and ability_part = ''passive'''), 2::bigint,
  'y con sus renglones');

-- ── Guardar una habilidad de la ficha en el catálogo ────────────────────
select pg_temp.as_ana();
select public.create_sheet_item(pg_temp.lyra(), 'Poción');
select public.create_sheet_ability(pg_temp.lyra(), 'Escudo');
select public.update_sheet_ability(pg_temp.ability('Escudo'), jsonb_build_object('category', 'Defensa', 'costs', jsonb_build_array(
  jsonb_build_object('kind', 'resource', 'key', 'vida', 'amount', 2),
  jsonb_build_object('kind', 'item', 'itemId', pg_temp.item('Poción', pg_temp.lyra()), 'amount', 1))));
select public.set_effect_lines('ability_passive', pg_temp.ability('Escudo'), '[{"target": "fuerza", "step": "sumar", "value": 2}]');
select public.ensure_ability_page(pg_temp.ability('Escudo'));
select pg_temp.as_gm();
select public.save_sheet_ability_to_catalog(pg_temp.ability('Escudo'));
select is(pg_temp.of_cat(pg_temp.cat('Escudo'), 'costs'), '[{"key": "vida", "kind": "resource", "amount": 2}]',
  'guardar en el catálogo omite los costos de objeto');
select is(pg_temp.of_cat(pg_temp.cat('Escudo'), 'category') || '/' || pg_temp.of_cat(pg_temp.cat('Escudo'), 'is_public'),
  'Defensa/false', 'lleva la categoría y queda privada');
select is(pg_temp.stored('catalog_ability_id = ' || quote_literal(pg_temp.cat('Escudo')) || ' and ability_part = ''passive'''), 1::bigint,
  'y los renglones');
select ok(pg_temp.of_cat(pg_temp.cat('Escudo'), 'page_id') is not null, 'y copia la página');
select pg_temp.as_ana();
select throws_ok($$ select public.save_sheet_ability_to_catalog(pg_temp.ability('Escudo')) $$, '42501', null,
  'Ana no guarda en el catálogo');

-- ── La página del catálogo sigue a la habilidad ─────────────────────────
select pg_temp.as_gm();
select is(pg_temp.vis(pg_temp.of_cat(pg_temp.cat('Escudo'), 'page_id')::uuid), 'gm', 'la página del catálogo es privada del GM');
select public.set_world_ability_public(pg_temp.cat('Escudo'), true);
select is(pg_temp.vis(pg_temp.of_cat(pg_temp.cat('Escudo'), 'page_id')::uuid), 'all', 'y se abre mientras la habilidad sea pública');

select public.ensure_world_ability_page(pg_temp.cat('Secreta'));
select is(pg_temp.vis(pg_temp.of_cat(pg_temp.cat('Secreta'), 'page_id')::uuid), 'gm', 'una página nueva de una privada nace privada');
select public.set_world_ability_public(pg_temp.cat('Secreta'), true);
select is(pg_temp.vis(pg_temp.of_cat(pg_temp.cat('Secreta'), 'page_id')::uuid), 'all', 'y se abre al publicarla');
select pg_temp.as_ana();
select throws_ok($$ select public.ensure_world_ability_page(pg_temp.cat('Secreta')) $$, '42501', null, 'Ana no crea páginas del catálogo');
select pg_temp.as_gm();

-- ── Las opciones del catálogo traen las categorías del molde ────────────
select pg_temp.as_admin();
update public.sheet_templates
set definition = jsonb_set(definition, '{abilityOptions}', '{"categories": ["Hechizos", "Técnicas"]}')
where id = pg_temp.preset('dnd_simplificado');
select pg_temp.as_gm();
select is(public.get_catalog_options(pg_temp.world()) -> 'abilityCategories', '["Hechizos", "Técnicas"]'::jsonb,
  'las opciones suman las categorías de habilidades del molde predeterminado');

-- ── Copiar una ficha a otra partida ─────────────────────────────────────
select pg_temp.as_ana();
select public.update_sheet_ability(pg_temp.ability('Escudo', pg_temp.lyra()), '{"usesMax": 4}');
select public.add_sheet_ability_category(pg_temp.lyra(), 'Mi categoría');
select pg_temp.as_admin();
select public.build_participation_sheet('f3000000-0000-0000-0000-000000000000', null, 'f1000000-0000-0000-0000-000000000000');
select is(pg_temp.of_sheet(pg_temp.ability('Escudo', pg_temp.otra()), 'name'), 'Escudo', 'copiar la ficha conserva las habilidades');
select is((select extra_ability_categories::text from public.character_sheets where id = pg_temp.otra()), '{"Mi categoría"}',
  'y las categorías propias');
select is(pg_temp.stored('ability_id = ' || quote_literal(pg_temp.ability('Escudo', pg_temp.otra())) || ' and ability_part = ''passive'''),
  1::bigint, 'y los renglones');
select is(pg_temp.of_sheet(pg_temp.ability('Escudo', pg_temp.otra()), 'costs'),
  jsonb_build_array(jsonb_build_object('kind', 'resource', 'key', 'vida', 'amount', 2),
                    jsonb_build_object('kind', 'item', 'itemId', pg_temp.item('Poción', pg_temp.otra()), 'amount', 1))::text,
  'el costo de objeto apunta al objeto nuevo de la ficha copiada');

select * from finish();
rollback;
