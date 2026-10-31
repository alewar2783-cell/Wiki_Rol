-- Tests pgTAP de F6.4: bandeja de solicitudes del GM (REQ-02, REQ-03, K-02).
--
-- Los Lobos (Lyra de Ana = f1, Tork de Bruno = f2) y Arena (Zara de Carla = f5).
-- «Vesna» la ven todos, con partes ocultas. «El refugio» solo la ve Arena.
begin;
select plan(27);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('55555555-5555-5555-5555-555555555555', 'carla@test.local', '{"full_name": "Carla"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
-- Los bloques que ve quien pregunta en una página, por su texto
create function pg_temp.sees(p_page uuid) returns text language sql as $$
  select coalesce(string_agg(content ->> 'k', ',' order by content ->> 'k'), '')
  from public.get_page_blocks(p_page);
$$;
create function pg_temp.req(p_message text) returns uuid language sql security definer as $$
  select id from public.knowledge_requests where message = p_message;
$$;
create function pg_temp.status(p_message text) returns text language sql security definer as $$
  select status::text from public.knowledge_requests where message = p_message;
$$;
create function pg_temp.review(p_message text) returns jsonb language sql as $$
  select public.knowledge_request_review(pg_temp.req(p_message));
$$;
-- "k:known" de cada bloque de la revisión, en orden
create function pg_temp.known(p_review jsonb) returns text language sql as $$
  select string_agg((b ->> 'text') || ':' || (b ->> 'known'), ',' order by i)
  from jsonb_array_elements(p_review -> 'blocks') with ordinality as t(b, i);
$$;
create function pg_temp.b(p_key text) returns jsonb language sql as $$
  select jsonb_build_object('k', p_key, 'rich', jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
    jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', p_key))))));
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333'),
  ('a0000000-0000-0000-0000-000000000000', '55555555-5555-5555-5555-555555555555');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Arena');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333'),
  ('e4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Zara', '55555555-5555-5555-5555-555555555555');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'),
  ('f5000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd3000000-0000-0000-0000-000000000000', 'e4000000-0000-0000-0000-000000000000');
update public.world_members set active_participation_id = 'f1000000-0000-0000-0000-000000000000'
  where user_id = '22222222-2222-2222-2222-222222222222';
update public.world_members set active_participation_id = 'f2000000-0000-0000-0000-000000000000'
  where user_id = '33333333-3333-3333-3333-333333333333';
update public.world_members set active_participation_id = 'f5000000-0000-0000-0000-000000000000'
  where user_id = '55555555-5555-5555-5555-555555555555';

insert into public.pages (id, world_id, title, visibility, visible_to) values
  ('9a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Vesna', 'all', '{}'),
  ('9a000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'El refugio', 'custom',
   '{d3000000-0000-0000-0000-000000000000}');
-- Vesna: b1 lo ven todos; el panel b2 está oculto (con b3 "como su panel" y b5 oculto dentro);
-- b4 solo lo sabe Tork
insert into public.blocks (id, world_id, page_id, type, content, position, visibility, visible_to) values
  ('b1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000001', 'paragraph', pg_temp.b('b1'), 'a0', 'all', '{}'),
  ('b1000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000001', 'panel', pg_temp.b('b2'), 'a1', 'gm', '{}'),
  ('b1000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000001', 'paragraph', pg_temp.b('b4'), 'a2', 'custom', '{f2000000-0000-0000-0000-000000000000}'),
  ('b1000000-0000-0000-0000-000000000011', 'a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000002', 'paragraph', pg_temp.b('s1'), 'a0', 'all', '{}'),
  ('b1000000-0000-0000-0000-000000000012', 'a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000002', 'paragraph', pg_temp.b('s2'), 'a1', 'all', '{}');
insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, position, visibility) values
  ('b1000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000002', 'paragraph', pg_temp.b('b3'), 'a0', 'all'),
  ('b1000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000002', 'paragraph', pg_temp.b('b5'), 'a1', 'gm');
-- Infobox de Vesna: «Nombre real» (fila visible, valor oculto) y «Lealtad» (oculta)
insert into public.property_definitions (id, world_id, page_id, key, label, type, position, visibility) values
  ('ab000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000001', 'nombre', 'Nombre real', 'text', 'a0', 'all'),
  ('ab000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000001', 'lealtad', 'Lealtad', 'text', 'a1', 'gm'),
  ('ab000000-0000-0000-0000-000000000011', 'a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000002', 'clave', 'Clave', 'text', 'a0', 'all');
insert into public.page_property_values (world_id, page_id, property_id, value, visibility) values
  ('a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000001', 'ab000000-0000-0000-0000-000000000001', '{"text": "Draskova"}', 'gm'),
  ('a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000001', 'ab000000-0000-0000-0000-000000000002', '{"text": "Resistencia"}', 'all');

-- Ana y Bruno piden sobre Vesna (F6.3); «El refugio» lo pide Lyra desde un ??? (F6.5: aquí a mano)
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.create_knowledge_request('9a000000-0000-0000-0000-000000000001', 'Lyra: el panel');
select public.create_knowledge_request('9a000000-0000-0000-0000-000000000001', 'Lyra: otra vez',
  'b1000000-0000-0000-0000-000000000001');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select public.create_knowledge_request('9a000000-0000-0000-0000-000000000001', 'Tork: todo');
select pg_temp.as_admin();
insert into public.knowledge_requests (world_id, participation_id, requester_user_id, page_id, message) values
  ('a0000000-0000-0000-0000-000000000000', 'f1000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222',
   '9a000000-0000-0000-0000-000000000002', 'Lyra: el refugio');

-- ── La bandeja ────────────────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.gm_knowledge_requests('a0000000-0000-0000-0000-000000000000')), 4,
  'el GM ve todas las solicitudes de su mundo');
select is((select participation_label || '|' || player_name || '|' || page_title
           from public.gm_knowledge_requests('a0000000-0000-0000-0000-000000000000') where message = 'Lyra: el refugio'),
  'Lyra · Los Lobos|Ana|El refugio', 'con quién la pidió y la página real (aunque Lyra no la vea)');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.gm_knowledge_requests('a0000000-0000-0000-0000-000000000000')), 0,
  'un jugador no ve la bandeja');
select throws_ok($$ select pg_temp.review('Lyra: el panel') $$, 'P0002', null, 'ni puede revisar una solicitud');
select throws_ok($$ select public.resolve_knowledge_request(pg_temp.req('Lyra: el panel'), true) $$, 'P0002', null,
  'ni resolverla (ni siquiera la suya)');

-- ── Revisar: la página entera, marcando lo que Lyra aún no ve (REQ-02) ─
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(pg_temp.known(pg_temp.review('Lyra: el panel')), 'b1:true,b2:false,b3:false,b5:false,b4:false',
  'el GM ve todos los bloques en orden, y cuáles no conoce Lyra');
select is((select string_agg((p ->> 'label') || ':' || (p ->> 'known'), ',' order by i)
           from jsonb_array_elements(pg_temp.review('Lyra: el panel') -> 'properties') with ordinality as t(p, i)),
  'Nombre real:false,Lealtad:false', 'y de la Infobox: el valor oculto de «Nombre real» y la fila «Lealtad»');
select is((select string_agg(p ->> 'label', ',' order by p ->> 'label') from jsonb_array_elements(pg_temp.review('Lyra: el panel') -> 'participations') as p),
  'Lyra,Tork', 'a quién se puede revelar: los personajes de su partida');

-- ── Revelar una parte (solo b3): su panel va con él; b5, no ───────────
select is(public.resolve_knowledge_request(pg_temp.req('Lyra: el panel'), true, 'Lo oíste en la taberna.',
  array['b1000000-0000-0000-0000-000000000003'::uuid])::text, 'partially_approved',
  'el GM revela solo un párrafo del panel: aprobada en parte');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.sees('9a000000-0000-0000-0000-000000000001'), 'b1,b2,b3',
  'Lyra ya ve el panel y ese párrafo, pero no lo demás oculto');
select is((select status || '|' || gm_message from public.my_knowledge_requests('a0000000-0000-0000-0000-000000000000')
           where message = 'Lyra: el panel'),
  'partially_approved|Lo oíste en la taberna.', 'y ve su solicitud «aprobada en parte», con el mensaje del GM');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.sees('9a000000-0000-0000-0000-000000000001'), 'b1,b4', 'Tork no gana nada (solo a quien lo pidió)');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.resolve_knowledge_request(pg_temp.req('Lyra: el panel'), false) $$, 'P0001', 'already_resolved',
  'una solicitud resuelta no se vuelve a resolver');

-- ── A quién (K-02) ────────────────────────────────────────────────────
select throws_ok($$ select public.resolve_knowledge_request(pg_temp.req('Lyra: otra vez'), true, null,
  array['b1000000-0000-0000-0000-000000000005'::uuid], '{}', '{}', array['d3000000-0000-0000-0000-000000000000'::uuid]) $$,
  '22023', null, 'no se revela fuera de su partida');
select throws_ok($$ select public.resolve_knowledge_request(pg_temp.req('Lyra: otra vez'), true, null,
  array['b1000000-0000-0000-0000-000000000005'::uuid], '{}', '{}', array['f2000000-0000-0000-0000-000000000000'::uuid]) $$,
  '22023', null, 'y siempre incluye a quien lo pidió');
select throws_ok($$ select public.resolve_knowledge_request(pg_temp.req('Lyra: otra vez'), true) $$,
  'P0001', 'nothing_chosen', 'aprobar sin marcar nada (con la página ya visible) no vale');

-- ── Una página oculta, revelada en parte a toda la partida ────────────
select is(pg_temp.known(pg_temp.review('Lyra: el refugio')), 's1:false,s2:false', 'Lyra no ve nada de El refugio');
select is(public.resolve_knowledge_request(pg_temp.req('Lyra: el refugio'), true, null,
  array['b1000000-0000-0000-0000-000000000011'::uuid], '{}', '{}', array['d1000000-0000-0000-0000-000000000000'::uuid])::text,
  'partially_approved', 'el GM revela solo s1, a toda Los Lobos');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.sees('9a000000-0000-0000-0000-000000000002'), 's1', 'Tork (de su partida) ve la página y s1, no s2');
select is(jsonb_array_length(public.get_page_infobox('9a000000-0000-0000-0000-000000000002') -> 'properties'), 0,
  'ni la propiedad que no se marcó');
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select is(pg_temp.sees('9a000000-0000-0000-0000-000000000002'), 's1,s2', 'Arena sigue viéndolo todo, como antes');
select pg_temp.as_admin();
select is((select visibility || ':' || visible_to::text from public.blocks where id = 'b1000000-0000-0000-0000-000000000012'),
  'custom:{d3000000-0000-0000-0000-000000000000}', '(s2 se fijó con la visibilidad que tenía la página)');

-- ── Revelar todo ──────────────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(public.resolve_knowledge_request(pg_temp.req('Tork: todo'), true, null,
  (select array_agg((b ->> 'id')::uuid) from jsonb_array_elements(pg_temp.review('Tork: todo') -> 'blocks') as b
   where not (b ->> 'known')::boolean),
  (select array_agg((p ->> 'id')::uuid) from jsonb_array_elements(pg_temp.review('Tork: todo') -> 'properties') as p
   where not (p ->> 'known')::boolean))::text,
  'approved', '«Revelar todo» a Tork: aprobada');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.sees('9a000000-0000-0000-0000-000000000001'), 'b1,b2,b3,b4,b5', 'Tork lo ve todo');
select is((select string_agg((p ->> 'label') || '=' || coalesce(p -> 'value' ->> 'text', '?'), ',' order by p ->> 'label')
           from jsonb_array_elements(public.get_page_infobox('9a000000-0000-0000-0000-000000000001') -> 'properties') as p),
  'Lealtad=Resistencia,Nombre real=Draskova', 'también la Infobox');

-- ── Rechazar ──────────────────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(public.resolve_knowledge_request(pg_temp.req('Lyra: otra vez'), false, 'Tu personaje no estaba allí.')::text,
  'rejected', 'el GM rechaza la otra, con un mensaje');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.sees('9a000000-0000-0000-0000-000000000001'), 'b1,b2,b3', 'y Lyra no gana nada más');

select * from finish();
rollback;
