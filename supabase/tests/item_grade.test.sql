-- Tests pgTAP de la categoría de 1 a 10 de los objetos: qué se acepta, que las copias la llevan y quién la ve.
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno). El molde dice que las Reliquias y los Orbes llevan categoría.
begin;
select plan(27);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'ext@test.local', '{"full_name": "Extraño"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.as_bruno() returns void language sql as $$ select pg_temp.act_as('33333333-3333-3333-3333-333333333333'); $$;
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.world() returns uuid language sql as $$ select 'a0000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.lyra() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.tork() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f2000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.catalog(p_name text) returns uuid language sql security definer as $$
  select id from public.world_items where world_id = pg_temp.world() and name = p_name;
$$;
create function pg_temp.first_item(p_sheet uuid, p_name text) returns public.sheet_items language sql security definer as $$
  select * from public.sheet_items where sheet_id = p_sheet and name = p_name and pending_to_sheet_id is null order by created_at, id limit 1;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-grade', '11111111-1111-1111-1111-111111111111');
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
select public.build_participation_sheet('f2000000-0000-0000-0000-000000000000');


create function pg_temp.grade_of(p_sheet uuid, p_name text) returns numeric language sql security definer as $$
  select grade from public.sheet_items where sheet_id = p_sheet and name = p_name order by created_at desc, id limit 1;
$$;
create function pg_temp.definition(p_options jsonb) returns jsonb language sql security definer as $$
  select jsonb_set(definition, '{itemOptions}', p_options)
  from public.sheet_templates where id = (select default_sheet_template_id from public.worlds where id = pg_temp.world());
$$;

-- ── El molde dice qué tipos la llevan ────────────────────────────────
select ok(public.sheet_definition_is_valid(pg_temp.definition('{"types": ["Arma"], "rarities": []}')), 'un molde sin esa lista sigue siendo válido');
select ok(public.sheet_definition_is_valid(pg_temp.definition('{"types": ["Reliquia"], "rarities": [], "graded": ["Reliquia"]}')), 'con la lista, también');
select ok(not public.sheet_definition_is_valid(pg_temp.definition('{"types": [], "rarities": [], "graded": "Reliquia"}')), 'tiene que ser una lista');
select ok(not public.sheet_definition_is_valid(pg_temp.definition('{"types": [], "rarities": [], "graded": [3]}')), 'de textos');
select ok(not public.sheet_definition_is_valid(pg_temp.definition('{"types": [], "rarities": [], "otra": []}')), 'y nada más que lo conocido');
update public.sheet_templates
  set definition = pg_temp.definition('{"types": ["Arma", "Reliquia", "Orbe"], "rarities": ["Común", "Raro"], "graded": ["Reliquia", "Orbe"]}')
  where id = (select default_sheet_template_id from public.worlds where id = pg_temp.world());

-- ── Qué se acepta ────────────────────────────────────────────────────
select ok(public.sheet_item_patch_is_valid('{"grade": 1}'), '1 vale');
select ok(public.sheet_item_patch_is_valid('{"grade": 3.5}'), '3,5 vale');
select ok(public.sheet_item_patch_is_valid('{"grade": 10}'), '10 vale');
select ok(public.sheet_item_patch_is_valid('{"grade": null}'), 'vacía vale');
select ok(not public.sheet_item_patch_is_valid('{"grade": 0.5}'), 'menos de 1 no');
select ok(not public.sheet_item_patch_is_valid('{"grade": 10.5}'), 'más de 10 no');
select ok(not public.sheet_item_patch_is_valid('{"grade": 3.55}'), 'dos decimales no');
select ok(not public.sheet_item_patch_is_valid('{"grade": "3"}'), 'un texto no');

-- ── Las copias la llevan ─────────────────────────────────────────────
select pg_temp.as_gm();
select public.create_catalog_item(pg_temp.world(), 'Reliquia de prueba');
select public.update_catalog_item(pg_temp.catalog('Reliquia de prueba'), '{"grade": 3.5, "types": ["Reliquia"], "rarity": "Raro"}');
select public.set_catalog_item_public(pg_temp.catalog('Reliquia de prueba'), true);
select is((select grade from public.world_items where id = pg_temp.catalog('Reliquia de prueba')), 3.5, 'el catálogo la guarda');
select public.update_catalog_item(pg_temp.catalog('Reliquia de prueba'), '{"name": "Reliquia de prueba"}');
select is((select grade from public.world_items where id = pg_temp.catalog('Reliquia de prueba')), 3.5, 'cambiar otra cosa no la borra');
select is(public.get_catalog_options(pg_temp.world()) -> 'graded', '["Reliquia", "Orbe"]'::jsonb, 'las opciones del catálogo dicen qué tipos la llevan');

select pg_temp.as_ana();
select public.take_catalog_item(pg_temp.lyra(), pg_temp.catalog('Reliquia de prueba'), 2);
select is(pg_temp.grade_of(pg_temp.lyra(), 'Reliquia de prueba'), 3.5, 'tomar la copia');
select public.update_sheet_item((pg_temp.first_item(pg_temp.lyra(), 'Reliquia de prueba')).id, '{"grade": 7}');
select is(pg_temp.grade_of(pg_temp.lyra(), 'Reliquia de prueba'), 7.0, 'la dueña la cambia en su ficha');
select throws_ok($$ select public.update_sheet_item((pg_temp.first_item(pg_temp.lyra(), 'Reliquia de prueba')).id, '{"grade": 11}') $$,
  null, null, 'fuera de rango no se guarda');
select throws_ok($$ select public.update_catalog_item(pg_temp.catalog('Reliquia de prueba'), '{"grade": 1}') $$,
  '42501', null, 'una jugadora no cambia la del catálogo');
select is(public.get_sheet_items(pg_temp.lyra()) -> 'items' -> 0 -> 'grade', '7.0'::jsonb, 'la ficha la lee');
select is(public.get_sheet_items(pg_temp.lyra()) -> 'options' -> 'graded', '["Reliquia", "Orbe"]'::jsonb, 'quien edita recibe la lista entera');

-- Dar una parte crea otra fila, con su categoría
select public.send_sheet_item((pg_temp.first_item(pg_temp.lyra(), 'Reliquia de prueba')).id, pg_temp.tork(), 1);
select pg_temp.as_admin();
select is((select count(*) from public.sheet_items where name = 'Reliquia de prueba' and grade = 7 and sheet_id in (pg_temp.lyra(), pg_temp.tork())),
  2::bigint, 'al dar una parte, las dos filas la tienen');

select pg_temp.as_gm();
select public.save_item_to_catalog((pg_temp.first_item(pg_temp.lyra(), 'Reliquia de prueba')).id);
select is((select count(*) from public.world_items where name = 'Reliquia de prueba' and grade = 7), 1::bigint, 'guardar en el catálogo la copia');

-- ── Quién la ve ──────────────────────────────────────────────────────
select pg_temp.as_admin();
update public.sheet_modules set is_public = true where key = 'objetos' and sheet_id = pg_temp.lyra();
select pg_temp.as_bruno();
select is(public.get_sheet_items(pg_temp.lyra()) -> 'options' -> 'graded', '["Reliquia"]'::jsonb,
  'un compañero recibe solo los tipos que ya ve en la tabla: el Orbe no se nombra');
select pg_temp.as_admin();
update public.sheet_modules set is_public = false where key = 'objetos' and sheet_id = pg_temp.lyra();
select pg_temp.as_bruno();
select ok(coalesce(public.get_sheet_items(pg_temp.lyra())::text, '') not like '%Reliquia%', 'con la tabla privada no le llega nada');
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is(public.get_catalog_options(pg_temp.world()) -> 'graded', '[]'::jsonb, 'alguien de afuera no recibe la lista');

select * from finish();
rollback;
