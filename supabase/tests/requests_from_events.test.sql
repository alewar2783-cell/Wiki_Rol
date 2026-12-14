-- Tests pgTAP de la F11b: pedir información desde el «???» de un evento de la línea de tiempo. El jugador
-- nunca recibe el id ni el título de la página oculta; el GM sí ve de qué evento salió.
begin;
select plan(35);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.as_bruno() returns void language sql as $$ select pg_temp.act_as('33333333-3333-3333-3333-333333333333'); $$;
create function pg_temp.world() returns uuid language sql as $$ select 'a0000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.eid(p_n int) returns uuid language sql as $$ select ('b3000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.req(p_message text) returns uuid language sql security definer as $$
  select id from public.knowledge_requests where message = p_message;
$$;
-- lo que recibe quien pide, como texto
create function pg_temp.mine() returns text language sql as $$
  select coalesce(jsonb_agg(to_jsonb(r))::text, '') from public.my_knowledge_requests(pg_temp.world()) r;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-req-ev', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id)
  values ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');
insert into public.campaigns (id, world_id, name)
  values ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000');
update public.world_members set active_participation_id = 'f1000000-0000-0000-0000-000000000000'
  where user_id = '22222222-2222-2222-2222-222222222222';
insert into public.pages (id, world_id, title, visibility, deleted_at) values
  ('f9000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Reino', 'all', null),
  ('f9000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'PaginaSecretisima', 'gm', null),
  ('f9000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', 'PaginaTirada', 'gm', now());
insert into public.calendars (id, world_id, name, config)
  values ('ca000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Eldorio', '{}');
insert into public.timelines (id, world_id, calendar_id, name)
  values ('b1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000',
          'ca000000-0000-0000-0000-000000000000', 'Historia');
insert into public.timeline_events (id, world_id, timeline_id, title, page_id, start_day, precision, visibility)
select pg_temp.eid(n), 'a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', title,
       page, n, 'day', vis::public.visibility_level
from (values
  (1, 'ConPaginaOculta', 'f9000000-0000-0000-0000-000000000002'::uuid, 'all'),
  (2, 'EventoOculto', 'f9000000-0000-0000-0000-000000000002'::uuid, 'gm'),
  (3, 'SinPagina', null, 'all'),
  (4, 'PaginaVisible', 'f9000000-0000-0000-0000-000000000001'::uuid, 'all'),
  (5, 'PaginaEnPapelera', 'f9000000-0000-0000-0000-000000000003'::uuid, 'all')
) v(n, title, page, vis);

-- ── Pedir ────────────────────────────────────────────────────────────
select pg_temp.as_ana();
select lives_ok($$ select public.request_from_event(pg_temp.eid(1), '  Uno  ') $$,
  'pide desde un evento que ve con una página que no ve');
select throws_ok($$ select public.request_from_event(pg_temp.eid(2), 'x') $$, 'P0002', 'event not found', 'no con el evento oculto');
select throws_ok($$ select public.request_from_event(pg_temp.eid(3), 'x') $$, 'P0002', 'event not found', 'ni sin página');
select throws_ok($$ select public.request_from_event(pg_temp.eid(4), 'x') $$, 'P0002', 'event not found', 'ni si ya ve la página');
select throws_ok($$ select public.request_from_event(pg_temp.eid(5), 'x') $$, 'P0002', 'event not found', 'ni con la página en la papelera');
select throws_ok($$ select public.request_from_event(pg_temp.eid(99), 'x') $$, 'P0002', 'event not found', 'ni un evento que no existe');
select throws_ok($$ select public.request_from_event(pg_temp.eid(1), '   ') $$, '22023', 'La solicitud necesita un motivo', 'hace falta motivo');
select throws_ok($$ select public.request_from_event(pg_temp.eid(1), 'x', array['f9000000-0000-0000-0000-000000000001'::uuid]) $$,
  '22023', 'Las pruebas tienen que ser entradas de tu diario', 'las pruebas son de su diario');

-- ── Mis solicitudes no delata la página ──────────────────────────────
select is((select page_id from public.my_knowledge_requests(pg_temp.world())), null::uuid, 'sin id de página');
select is((select page_title from public.my_knowledge_requests(pg_temp.world())), null, 'sin título');
select is((select source_event from public.my_knowledge_requests(pg_temp.world())), 'ConPaginaOculta', 'con el evento de origen');
select ok(pg_temp.mine() !~ 'PaginaSecretisima|f9000000-0000-0000-0000-000000000002', 'nada de la página viaja');

select pg_temp.as_gm();
update public.timeline_events set visibility = 'gm' where id = pg_temp.eid(1);
select pg_temp.as_ana();
select is((select source_event from public.my_knowledge_requests(pg_temp.world())), null,
  'si hoy no ve el evento, tampoco su título');

-- ── El GM ────────────────────────────────────────────────────────────
select pg_temp.as_gm();
select throws_ok($$ select public.request_from_event(pg_temp.eid(1), 'x') $$, '42501', 'Solo los jugadores piden información', 'el GM no pide');
select is((select page_title || ' / ' || source_event from public.gm_knowledge_requests(pg_temp.world())),
  'PaginaSecretisima / ConPaginaOculta', 'la bandeja trae la página y el evento');
select is(public.knowledge_request_source(pg_temp.req('Uno')), jsonb_build_object('event_title', 'ConPaginaOculta'),
  'al revisar ve de qué evento salió');
select is((public.knowledge_request_review(pg_temp.req('Uno')) -> 'page' ->> 'title'), 'PaginaSecretisima', 'y puede revisar la página');
update public.timeline_events set visibility = 'all' where id = pg_temp.eid(1);

-- ── Sin personaje, fuera del mundo y permisos ────────────────────────
select pg_temp.as_bruno();
select throws_ok($$ select public.request_from_event(pg_temp.eid(1), 'x') $$, 'P0002', 'event not found', 'fuera del mundo no existe');
select throws_ok($$ select public.knowledge_request_source(pg_temp.req('Uno')) $$, 'P0002', 'request not found', 'ni ve el origen');
select ok(not has_function_privilege('anon', 'public.request_from_event(uuid, text, uuid[])', 'execute'), 'anon no pide');
select ok(not has_function_privilege('authenticated', 'public.player_event(uuid)', 'execute'), 'el ayudante es interno');

select set_config('role', 'postgres', true);
update public.world_members set active_participation_id = null where user_id = '22222222-2222-2222-2222-222222222222';
select pg_temp.as_ana();
select throws_ok($$ select public.request_from_event(pg_temp.eid(1), 'x') $$, 'P0001', 'no_active', 'sin personaje elegido no');
select set_config('role', 'postgres', true);
update public.world_members set active_participation_id = 'f1000000-0000-0000-0000-000000000000'
  where user_id = '22222222-2222-2222-2222-222222222222';

-- ── Tope de 5 (sin «ya lo pediste») ──────────────────────────────────
select pg_temp.as_ana();
select lives_ok($$ select public.request_from_event(pg_temp.eid(1), 'n' || n) from generate_series(2, 5) n $$,
  'hasta 5 pendientes, aunque repita el evento');
select throws_ok($$ select public.request_from_event(pg_temp.eid(1), 'seis') $$, 'P0001', 'too_many', 'la sexta no');

-- ── Línea oculta: como si el evento no existiera ─────────────────────
select pg_temp.as_gm();
update public.timelines set visibility = 'gm' where id = 'b1000000-0000-0000-0000-000000000001';
select pg_temp.as_ana();
select throws_ok($$ select public.request_from_event(pg_temp.eid(1), 'x') $$, 'P0002', 'event not found',
  'ni con la línea oculta');
select pg_temp.as_gm();
update public.timelines set visibility = 'all' where id = 'b1000000-0000-0000-0000-000000000001';

-- ── Aprobar y rechazar: el título de la página, solo si se ve ────────
select is(public.resolve_knowledge_request(pg_temp.req('Uno'), true)::text, 'approved', 'el GM aprueba');
select pg_temp.as_ana();
select is((select page_title || ' / ' || source_event from public.my_knowledge_requests(pg_temp.world())
           where message = 'Uno'), 'PaginaSecretisima / ConPaginaOculta', 'aprobada: ya ve la página');
select pg_temp.as_gm();
select is(public.resolve_knowledge_request(pg_temp.req('n2'), false)::text, 'rejected', 'el GM rechaza otra');
update public.pages set visibility = 'gm' where id = 'f9000000-0000-0000-0000-000000000002';
update public.timeline_events set visibility = 'all' where id = pg_temp.eid(1);
select pg_temp.as_ana();
select is((select status::text from public.my_knowledge_requests(pg_temp.world()) where message = 'n2'),
  'rejected', 'Ana la ve rechazada');
select ok((select page_id is null and page_title is null from public.my_knowledge_requests(pg_temp.world())
           where message = 'n2'), 'rechazada y con la página oculta: sin id ni título');
select is((select source_event from public.my_knowledge_requests(pg_temp.world()) where message = 'n2'),
  'ConPaginaOculta', 'con el evento, que sí ve');
select ok(pg_temp.mine() !~ 'PaginaSecretisima', 'si la página se vuelve a ocultar, la aprobada tampoco la nombra');

-- ── Borrar el evento no borra la solicitud ───────────────────────────
select pg_temp.as_gm();
delete from public.timeline_events where id = pg_temp.eid(1);
select is((select count(*)::int from public.gm_knowledge_requests(pg_temp.world()) where source_event is null), 5,
  'las solicitudes siguen, sin origen');
select is(public.knowledge_request_source(pg_temp.req('Uno')), null::jsonb, 'y sin origen al revisar');
select pg_temp.as_ana();
select is((select count(*)::int from public.my_knowledge_requests(pg_temp.world()) where source_event is null), 5,
  'Ana tampoco ve el título borrado');

select * from finish();
rollback;
