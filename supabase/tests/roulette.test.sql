-- Tests pgTAP de la Ruleta: roulette_skills, roulette_states y roulette_views, save_roulette y pull_roulette.
-- El catálogo, la bolsa y el turno ya sorteado son solo del GM; el jugador lee su fila recortada y solo puede revelar
-- lo que se sorteó para él.
begin;
select plan(43);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'carla@test.local', '{"full_name": "Carla"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.as_bruno() returns void language sql as $$ select pg_temp.act_as('33333333-3333-3333-3333-333333333333'); $$;
create function pg_temp.as_carla() returns void language sql as $$ select pg_temp.act_as('44444444-4444-4444-4444-444444444444'); $$;
create function pg_temp.as_anon() returns void language sql as $$
  select set_config('role', 'anon', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;

-- Mundo Uno (GM; Ana juega con Nira y Bruno con Teo) y mundo Dos (su GM es Carla)
insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Uno', 'uno-combate', '11111111-1111-1111-1111-111111111111'),
  ('a1000000-0000-0000-0000-000000000000', 'Dos', 'dos-combate', '44444444-4444-4444-4444-444444444444');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name) values
  ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Campaña'),
  ('c1000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000', 'Otra');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Mesa'),
  ('d1000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Ajena');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Nira', '22222222-2222-2222-2222-222222222222'),
  ('e0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'Teo', '33333333-3333-3333-3333-333333333333'),
  ('e0000000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000000', 'Lejana', null);
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'd0000000-0000-0000-0000-000000000000', 'e0000000-0000-0000-0000-000000000001'),
  ('f0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'd0000000-0000-0000-0000-000000000000', 'e0000000-0000-0000-0000-000000000002'),
  ('f0000000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e0000000-0000-0000-0000-000000000003');
select public.build_participation_sheet('f0000000-0000-0000-0000-000000000001');

-- La ficha de Nira y la de Teo
select public.build_participation_sheet('f0000000-0000-0000-0000-000000000002');
create temp table sheet_of as
  select s.participation_id, s.id from public.character_sheets s where s.kind = 'character';
grant select on sheet_of to authenticated;

create function pg_temp.option(p_key text, p_ability uuid, p_name text) returns jsonb language sql as $$
  select jsonb_build_object(
    'key', p_key, 'pity', 1, 'out', '{"reason":"drawn","at":1}'::jsonb,
    'entry', jsonb_build_object('id', 'e-' || p_key), 'owner', jsonb_build_object('participation', 'f0000000-0000-0000-0000-000000000001', 'ability', p_ability),
    'last', jsonb_build_object('entryId', 'e-' || p_key),
    'ability', jsonb_build_object('id', p_ability, 'name', p_name, 'range', '', 'description', 'Quema', 'nature', 'active'),
    'view', jsonb_build_object('state', 'result', 'id', 'e-' || p_key));
$$;
create function pg_temp.state(p_turn jsonb) returns jsonb language sql as $$
  select jsonb_build_object('session', '{"pity":0,"out":{"x":{"reason":"manual","at":1}},"history":[]}'::jsonb,
                            'owners', '{}'::jsonb, 'turn', p_turn, 'last', null);
$$;
create function pg_temp.turn(p_offer jsonb) returns jsonb language sql as $$
  select jsonb_build_object('by', 'player', 'participation', 'f0000000-0000-0000-0000-000000000001', 'mode', 'wheel',
    'offered', false, 'offerView', p_offer,
    'options', jsonb_build_array(pg_temp.option('a', 'aa000000-0000-0000-0000-000000000001', 'Llama'),
                                 pg_temp.option('b', 'aa000000-0000-0000-0000-000000000002', 'Hielo')));
$$;

-- Catálogo
select pg_temp.as_gm();
select lives_ok($$ insert into public.roulette_skills (world_id, key, game, name, rank)
  values ('a0000000-0000-0000-0000-000000000000', 'a', 'Prueba', 'Llama', 'S') $$, 'el GM carga su catálogo');
select throws_ok($$ insert into public.roulette_skills (world_id, key, game, name, rank)
  values ('a1000000-0000-0000-0000-000000000000', 'a', 'Prueba', 'Llama', 'S') $$, '42501', null, 'no en el mundo de otro');
select throws_ok($$ insert into public.roulette_skills (world_id, key, game, name, rank)
  values ('a0000000-0000-0000-0000-000000000000', 'z', 'Prueba', 'Llama', 'Z') $$, '23514', null, 'un rango que no existe no entra');
select throws_ok($$ insert into public.roulette_states (playthrough_id, world_id, state)
  values ('d0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', '{}') $$, '42501', null, 'la bolsa no se escribe directo');
select throws_ok($$ insert into public.roulette_views (participation_id, playthrough_id, world_id, view)
  values ('f0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', '{}') $$, '42501', null, 'ni las vistas');

-- Guardar
select is(public.save_roulette('d0000000-0000-0000-0000-000000000000', 0, pg_temp.state(null),
  '[{"participation":"f0000000-0000-0000-0000-000000000001","view":{"state":"none","mine":[]}},
    {"participation":"f0000000-0000-0000-0000-000000000002","view":{"state":"none","mine":[]}},
    {"participation":"f0000000-0000-0000-0000-000000000003","view":{"state":"none","mine":[]}}]'), 1, 'la primera vez crea la bolsa');
select is((select count(*)::int from public.roulette_views), 2, 'una participación de otra partida se saltea');
select is(public.save_roulette('d0000000-0000-0000-0000-000000000000', 0, pg_temp.state(null)), null, 'dos «primeras veces» no se pisan');
select is(public.save_roulette('d0000000-0000-0000-0000-000000000000', 7, pg_temp.state(null)), null, 'con una versión vieja no guarda');
select throws_ok($$ select public.save_roulette('d1000000-0000-0000-0000-000000000000', 0, '{}') $$, '42501', 'Solo el GM lleva la ruleta', 'el GM de otro mundo no puede');
select throws_ok($$ select public.roulette_give('a0000000-0000-0000-0000-000000000000', 'f0000000-0000-0000-0000-000000000001', '{}') $$, '42501', null, 'la función interna no se llama de afuera');

-- El turno de Nira
select is(public.save_roulette('d0000000-0000-0000-0000-000000000000', 1, pg_temp.state(pg_temp.turn(null)),
  '[{"participation":"f0000000-0000-0000-0000-000000000001","view":{"state":"turn"}}]'), 2, 'el GM da el turno');

select pg_temp.as_ana();
select is((select count(*)::int from public.roulette_skills), 0, 'Ana no ve el catálogo');
select is((select count(*)::int from public.roulette_states), 0, 'ni la bolsa ni lo ya sorteado');
select is((select count(*)::int from public.roulette_views), 1, 'solo su fila');
select is((select view ->> 'state' from public.roulette_views), 'turn', 'le toca');
select throws_ok($$ update public.roulette_views set view = '{}' $$, '42501', null, 'no la puede escribir');
select throws_ok($$ select public.save_roulette('d0000000-0000-0000-0000-000000000000', 2, '{}') $$, '42501', 'Solo el GM lleva la ruleta', 'Ana no guarda la ruleta');
select throws_ok($$ select public.pull_roulette('f0000000-0000-0000-0000-000000000002') $$, '42501', 'No es tu turno', 'Ana no tira por Teo');

select pg_temp.as_bruno();
select throws_ok($$ select public.pull_roulette('f0000000-0000-0000-0000-000000000002') $$, '42501', 'No es tu turno', 'a Bruno no le toca');
select throws_ok($$ select public.pull_roulette('f0000000-0000-0000-0000-000000000001') $$, '42501', 'No es tu turno', 'Bruno no tira por Nira');
select is((select view ->> 'state' from public.roulette_views), 'none', 'Bruno ve lo suyo, no el turno de Nira');
select pg_temp.as_carla();
select is((select count(*)::int from public.roulette_skills) + (select count(*)::int from public.roulette_views), 0, 'otro mundo no ve nada');
select pg_temp.as_gm();
select throws_ok($$ select public.pull_roulette('f0000000-0000-0000-0000-000000000001') $$, '42501', 'No es tu turno', 'el GM no tira en nombre del jugador');
select pg_temp.as_anon();
select throws_ok($$ select public.pull_roulette('f0000000-0000-0000-0000-000000000001') $$, '42501', null, 'sin cuenta, nada');
select throws_ok($$ select 1 from public.roulette_views $$, '42501', null, 'ni leer');

select pg_temp.as_ana();
select lives_ok($$ select public.pull_roulette('f0000000-0000-0000-0000-000000000001', 1) $$, 'Ana tira');
select is((select view ->> 'id' from public.roulette_views), 'e-a', 'sale la sorteada, aunque pida otra');
select throws_ok($$ select public.pull_roulette('f0000000-0000-0000-0000-000000000001') $$, '42501', 'No es tu turno', 'el turno se usa una vez');
select pg_temp.as_admin();
select results_eq($$ select a.name, a.description, a.nature from public.sheet_abilities a join sheet_of s on s.id = a.sheet_id
  where s.participation_id = 'f0000000-0000-0000-0000-000000000001' and a.deleted_at is null $$,
  $$ values ('Llama', 'Quema', 'active') $$, 'queda en la ficha de Nira');
select is((select state -> 'session' from public.roulette_states where playthrough_id = 'd0000000-0000-0000-0000-000000000000'),
  '{"pity":1,"out":{"x":{"reason":"manual","at":1},"a":{"reason":"drawn","at":1}},"history":[{"id":"e-a"}]}'::jsonb, 'la bolsa se actualiza');
select is((select state -> 'turn' from public.roulette_states where playthrough_id = 'd0000000-0000-0000-0000-000000000000'), 'null'::jsonb, 'el turno se cierra');
select is((select version from public.roulette_states where playthrough_id = 'd0000000-0000-0000-0000-000000000000'), 3, 'sube la versión');

-- Devolver
select pg_temp.as_gm();
select is(public.save_roulette('d0000000-0000-0000-0000-000000000000', 3, pg_temp.state(pg_temp.turn('{"state":"offer"}')), '[]', '[]',
  array['aa000000-0000-0000-0000-000000000001']::uuid[]), 4, 'devolver y dar cartas');
select pg_temp.as_admin();
select is((select count(*)::int from public.sheet_abilities a where a.id = 'aa000000-0000-0000-0000-000000000001' and a.deleted_at is null), 0, 'sale de la ficha');

-- Cartas
select pg_temp.as_ana();
select lives_ok($$ select public.pull_roulette('f0000000-0000-0000-0000-000000000001', 1) $$, 'primero se reparten');
select is((select view ->> 'state' from public.roulette_views), 'offer', 've las cartas');
select throws_ok($$ select public.pull_roulette('f0000000-0000-0000-0000-000000000001', 5) $$, '22023', 'Esa carta no está', 'una carta que no está');
select throws_ok($$ select public.pull_roulette('f0000000-0000-0000-0000-000000000001', -1) $$, '22023', 'Esa carta no está', 'ni contando desde atrás');
select throws_ok($$ select public.pull_roulette('f0000000-0000-0000-0000-000000000001') $$, '22023', 'Esa carta no está', 'hay que elegir');
select lives_ok($$ select public.pull_roulette('f0000000-0000-0000-0000-000000000001', 1) $$, 'elige la segunda');
select is((select view ->> 'id' from public.roulette_views), 'e-b', 'y es la que le toca');

-- El GM reparte a un personaje de otra partida: no pasa nada
select pg_temp.as_gm();
select lives_ok($$ select public.save_roulette('d0000000-0000-0000-0000-000000000000', 6, pg_temp.state(null), '[]',
  '[{"participation":"f0000000-0000-0000-0000-000000000003","ability":{"id":"aa000000-0000-0000-0000-000000000009","name":"X"}}]') $$, 'se saltea');

select * from finish();
rollback;
