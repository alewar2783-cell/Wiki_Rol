-- Tests pgTAP de la F11d: pedir información desde el «???» de una misión del diario. El jugador nunca recibe el id ni
-- el título de la página oculta; una misión oculta, descartada, de otra partida o inexistente responden igual
-- (P0002); el GM ve de qué misión salió.
begin;
select plan(42);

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
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.world() returns uuid language sql as $$ select 'a0000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.pt(p_n int) returns uuid language sql as $$ select ('d1000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.qid(p_n int) returns uuid language sql as $$ select ('e5000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.req(p_message text) returns uuid language sql security definer as $$
  select id from public.knowledge_requests where message = p_message;
$$;
-- lo que recibe quien pide, como texto
create function pg_temp.mine() returns text language sql as $$
  select coalesce(jsonb_agg(to_jsonb(r))::text, '') from public.my_knowledge_requests(pg_temp.world()) r;
$$;
create function pg_temp.ask(p_pt int, p_q int, p_message text) returns uuid language sql as $$
  select public.request_from_quest(pg_temp.pt(p_pt), pg_temp.qid(p_q), p_message);
$$;
create function pg_temp.st(p_pt int, p_q int, p_status text) returns void language sql as $$
  select public.set_quest_status(pg_temp.pt(p_pt), pg_temp.qid(p_q), p_status);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-req-qst', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '44444444-4444-4444-4444-444444444444');
insert into public.campaigns (id, world_id, name, position) values
  ('c1000000-0000-0000-0000-000000000001', pg_temp.world(), 'Norte', 'a0'),
  ('c1000000-0000-0000-0000-000000000002', pg_temp.world(), 'Sur', 'a1');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  (pg_temp.pt(1), pg_temp.world(), 'c1000000-0000-0000-0000-000000000001', 'Los Lobos'),
  (pg_temp.pt(2), pg_temp.world(), 'c1000000-0000-0000-0000-000000000001', 'Los Cuervos'),
  (pg_temp.pt(3), pg_temp.world(), 'c1000000-0000-0000-0000-000000000002', 'Arena');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', pg_temp.world(), 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', pg_temp.world(), 'Mira', '22222222-2222-2222-2222-222222222222'),
  ('e4000000-0000-0000-0000-000000000000', pg_temp.world(), 'Cira', '44444444-4444-4444-4444-444444444444');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000001', pg_temp.world(), pg_temp.pt(1), 'e1000000-0000-0000-0000-000000000000'),
  ('f1000000-0000-0000-0000-000000000003', pg_temp.world(), pg_temp.pt(3), 'e2000000-0000-0000-0000-000000000000'),
  ('f1000000-0000-0000-0000-000000000004', pg_temp.world(), pg_temp.pt(2), 'e4000000-0000-0000-0000-000000000000');
update public.world_members set active_participation_id = 'f1000000-0000-0000-0000-000000000001'
  where user_id = '22222222-2222-2222-2222-222222222222';
insert into public.pages (id, world_id, title, visibility, deleted_at) values
  ('f9000000-0000-0000-0000-000000000001', pg_temp.world(), 'Reino', 'all', null),
  ('f9000000-0000-0000-0000-000000000002', pg_temp.world(), 'PaginaSecretisima', 'gm', null),
  ('f9000000-0000-0000-0000-000000000003', pg_temp.world(), 'PaginaTirada', 'gm', now());
insert into public.quests (id, world_id, campaign_id, title, page_id, position) values
  (pg_temp.qid(1), pg_temp.world(), 'c1000000-0000-0000-0000-000000000001', 'ConPaginaOculta', 'f9000000-0000-0000-0000-000000000002', 'a0'),
  (pg_temp.qid(2), pg_temp.world(), 'c1000000-0000-0000-0000-000000000001', 'Oculta', 'f9000000-0000-0000-0000-000000000002', 'a1'),
  (pg_temp.qid(3), pg_temp.world(), 'c1000000-0000-0000-0000-000000000001', 'Descartada', 'f9000000-0000-0000-0000-000000000002', 'a2'),
  (pg_temp.qid(4), pg_temp.world(), 'c1000000-0000-0000-0000-000000000001', 'PaginaVisible', 'f9000000-0000-0000-0000-000000000001', 'a3'),
  (pg_temp.qid(5), pg_temp.world(), 'c1000000-0000-0000-0000-000000000001', 'SinPagina', null, 'a4'),
  (pg_temp.qid(6), pg_temp.world(), 'c1000000-0000-0000-0000-000000000001', 'PaginaEnPapelera', 'f9000000-0000-0000-0000-000000000003', 'a5'),
  (pg_temp.qid(7), pg_temp.world(), 'c1000000-0000-0000-0000-000000000001', 'DeCuervos', 'f9000000-0000-0000-0000-000000000002', 'a6'),
  (pg_temp.qid(8), pg_temp.world(), 'c1000000-0000-0000-0000-000000000002', 'DeArena', 'f9000000-0000-0000-0000-000000000002', 'a0');

select pg_temp.as_gm();
select lives_ok($$
  select pg_temp.st(1, 1, 'active'), pg_temp.st(1, 3, 'discarded'), pg_temp.st(1, 4, 'active'), pg_temp.st(1, 5, 'active'),
         pg_temp.st(1, 6, 'completed'), pg_temp.st(2, 7, 'active'), pg_temp.st(3, 8, 'active');
$$, 'el GM revela misiones en cada partida');

-- ── Pedir ────────────────────────────────────────────────────────────
select pg_temp.as_ana();
select lives_ok($$ select pg_temp.ask(1, 1, '  Uno  ') $$, 'pide desde una misión que ve con una página que no ve');
select throws_ok($$ select pg_temp.ask(1, 2, 'x') $$, 'P0002', 'quest not found', 'no con la misión oculta (sin fila)');
select throws_ok($$ select pg_temp.ask(1, 3, 'x') $$, 'P0002', 'quest not found', 'ni con la descartada');
select throws_ok($$ select pg_temp.ask(1, 4, 'x') $$, 'P0002', 'quest not found', 'ni si ya ve la página');
select throws_ok($$ select pg_temp.ask(1, 5, 'x') $$, 'P0002', 'quest not found', 'ni sin página');
select throws_ok($$ select pg_temp.ask(1, 6, 'x') $$, 'P0002', 'quest not found', 'ni con la página en la papelera');
select throws_ok($$ select pg_temp.ask(1, 7, 'x') $$, 'P0002', 'quest not found', 'ni una misión revelada solo en otra partida');
select throws_ok($$ select pg_temp.ask(2, 7, 'x') $$, 'P0002', 'quest not found', 'ni de una partida donde no juega');
select throws_ok($$ select pg_temp.ask(3, 1, 'x') $$, 'P0002', 'quest not found', 'ni la misión de una partida con la partida de otra');
select throws_ok($$ select pg_temp.ask(1, 99, 'x') $$, 'P0002', 'quest not found', 'ni una misión que no existe');
select throws_ok($$ select public.request_from_quest('d1000000-0000-0000-0000-0000000000aa', pg_temp.qid(1), 'x') $$,
  'P0002', 'quest not found', 'ni una partida que no existe');
select throws_ok($$ select pg_temp.ask(1, 1, '   ') $$, '22023', 'La solicitud necesita un motivo', 'hace falta motivo');
select throws_ok($$ select public.request_from_quest(pg_temp.pt(1), pg_temp.qid(1), 'x', array['f9000000-0000-0000-0000-000000000001'::uuid]) $$,
  '22023', 'Las pruebas tienen que ser entradas de tu diario', 'las pruebas son de su diario');

-- ── Con el personaje de esa partida (Mira juega en Arena, la elegida es Lyra) ──
select lives_ok($$ select pg_temp.ask(3, 8, 'Arena') $$, 'pide desde otra de sus partidas');
select pg_temp.as_admin();
select is((select participation_id from public.knowledge_requests where message = 'Arena'),
  'f1000000-0000-0000-0000-000000000003'::uuid, 'queda con el personaje que juega en esa partida');
select pg_temp.as_ana();

-- ── Mis solicitudes no delata la página ──────────────────────────────
select is((select page_id from public.my_knowledge_requests(pg_temp.world()) where message = 'Uno'), null::uuid, 'sin id de página');
select is((select page_title from public.my_knowledge_requests(pg_temp.world()) where message = 'Uno'), null, 'sin título');
select is((select source_quest from public.my_knowledge_requests(pg_temp.world()) where message = 'Uno'), 'ConPaginaOculta',
  'con la misión de origen');
select ok(pg_temp.mine() !~ 'PaginaSecretisima|f9000000-0000-0000-0000-000000000002', 'nada de la página viaja');

select pg_temp.as_gm();
select pg_temp.st(1, 1, 'hidden');
select pg_temp.as_ana();
select is((select source_quest from public.my_knowledge_requests(pg_temp.world()) where message = 'Uno'), null,
  'si hoy no ve la misión (oculta), tampoco su título');
select pg_temp.as_gm();
select pg_temp.st(1, 1, 'discarded');
select pg_temp.as_ana();
select is((select source_quest from public.my_knowledge_requests(pg_temp.world()) where message = 'Uno'), null, 'ni descartada');
select pg_temp.as_gm();
select pg_temp.st(1, 1, 'active');

-- ── El GM ────────────────────────────────────────────────────────────
select throws_ok($$ select pg_temp.ask(1, 1, 'x') $$, '42501', 'Solo los jugadores piden información', 'el GM no pide');
select is((select page_title || ' / ' || source_quest from public.gm_knowledge_requests(pg_temp.world()) where message = 'Uno'),
  'PaginaSecretisima / ConPaginaOculta', 'la bandeja trae la página y la misión');
select is(public.knowledge_request_source(pg_temp.req('Uno')), jsonb_build_object('quest_title', 'ConPaginaOculta'),
  'al revisar ve de qué misión salió');
select is((public.knowledge_request_review(pg_temp.req('Uno')) -> 'page' ->> 'title'), 'PaginaSecretisima', 'y puede revisar la página');

-- ── Fuera del mundo y permisos ────────────────────────────────────────
select pg_temp.as_bruno();
select throws_ok($$ select pg_temp.ask(1, 1, 'x') $$, 'P0002', 'quest not found', 'fuera del mundo no existe');
select throws_ok($$ select public.knowledge_request_source(pg_temp.req('Uno')) $$, 'P0002', 'request not found', 'ni ve el origen');
select pg_temp.as_carla();
select throws_ok($$ select pg_temp.ask(1, 1, 'x') $$, 'P0002', 'quest not found', 'otro jugador de otra partida tampoco');
select pg_temp.as_admin();
select ok(not has_function_privilege('anon', 'public.request_from_quest(uuid, uuid, text, uuid[])', 'execute'), 'anon no pide');
select ok(not has_function_privilege('authenticated', 'public.player_quest(uuid, uuid)', 'execute'), 'el ayudante es interno');

-- ── Tope de 5 (sin «ya lo pediste») ──────────────────────────────────
select pg_temp.as_ana();
select lives_ok($$ select pg_temp.ask(1, 1, 'n' || n) from generate_series(1, 3) n $$, 'hasta 5 pendientes, aunque repita la misión');
select throws_ok($$ select pg_temp.ask(1, 1, 'seis') $$, 'P0001', 'too_many', 'la sexta no');

-- ── Aprobar: la página, solo si se ve ────────────────────────────────
select pg_temp.as_gm();
select is(public.resolve_knowledge_request(pg_temp.req('Uno'), true)::text, 'approved', 'el GM aprueba');
select pg_temp.as_ana();
select is((select page_title || ' / ' || source_quest from public.my_knowledge_requests(pg_temp.world()) where message = 'Uno'),
  'PaginaSecretisima / ConPaginaOculta', 'aprobada: ya ve la página');
select is((select count(*)::int from public.my_knowledge_requests(pg_temp.world()) where source_quest is not null), 5,
  'las cinco que salen de una misión que ve traen su título');

-- ── Papelera: la campaña o la partida ────────────────────────────────
select pg_temp.as_admin();
update public.campaigns set deleted_at = now() where id = 'c1000000-0000-0000-0000-000000000001';
select pg_temp.as_ana();
select throws_ok($$ select pg_temp.ask(1, 1, 'x') $$, 'P0002', 'quest not found', 'con la campaña en la papelera, como si no existiera');
select is((select source_quest from public.my_knowledge_requests(pg_temp.world()) where message = 'Uno'), null,
  'y su título tampoco');
select pg_temp.as_admin();
update public.campaigns set deleted_at = null where id = 'c1000000-0000-0000-0000-000000000001';
update public.playthroughs set deleted_at = now() where id = pg_temp.pt(1);
select pg_temp.as_ana();
select throws_ok($$ select pg_temp.ask(1, 1, 'x') $$, 'P0002', 'quest not found', 'con la partida en la papelera, igual');
select pg_temp.as_admin();
update public.playthroughs set deleted_at = null where id = pg_temp.pt(1);

-- ── Borrar la misión no borra la solicitud ───────────────────────────
select pg_temp.as_gm();
delete from public.quests where id = pg_temp.qid(1);
select is((select count(*)::int from public.gm_knowledge_requests(pg_temp.world()) where source_quest is null and message in ('Uno', 'n1', 'n2', 'n3')), 4,
  'las solicitudes siguen, sin origen');
select is(public.knowledge_request_source(pg_temp.req('Uno')), null::jsonb, 'y sin origen al revisar');
select pg_temp.as_ana();
select is((select count(*)::int from public.my_knowledge_requests(pg_temp.world()) where source_quest is null and message = 'Uno'), 1,
  'Ana tampoco ve el título borrado');

select * from finish();
rollback;
