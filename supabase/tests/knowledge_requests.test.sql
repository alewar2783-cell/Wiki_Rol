-- Tests pgTAP de F6.3: solicitudes de conocimiento del jugador (REQ-01, REQ-04..06, K-03, K-04).
--
-- Los Lobos (Lyra de Ana, Tork de Bruno). Puerto Niebla la ven todos (con un bloque oculto);
-- El traidor solo el GM.
begin;
select plan(23);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'sin@test.local', '{"full_name": "Sin personaje"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.ask(p_page uuid, p_message text default 'Lo vi en el puerto') returns uuid language sql as $$
  select public.create_knowledge_request(p_page, p_message);
$$;
create function pg_temp.mine() returns int language sql as $$
  select count(*)::int from public.my_knowledge_requests('a0000000-0000-0000-0000-000000000000');
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333'),
  ('a0000000-0000-0000-0000-000000000000', '44444444-4444-4444-4444-444444444444');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');
update public.world_members set active_participation_id = 'f1000000-0000-0000-0000-000000000000'
  where user_id = '22222222-2222-2222-2222-222222222222';
update public.world_members set active_participation_id = 'f2000000-0000-0000-0000-000000000000'
  where user_id = '33333333-3333-3333-3333-333333333333';
insert into public.pages (id, world_id, title, visibility) values
  ('9a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Puerto Niebla', 'all'),
  ('9a000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'El traidor', 'gm'),
  ('9a000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', 'Aldric', 'all'),
  ('9a000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000000', 'Vesna', 'all'),
  ('9a000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000000', 'Faro', 'all'),
  ('9a000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000000', 'Muelle', 'all');
insert into public.blocks (id, world_id, page_id, type, content, position, visibility) values
  ('b9000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000001',
   'paragraph', '{"rich": {"type": "doc", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "La niebla nunca se levanta."}]}]}}', 'a0', 'all'),
  ('b9000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000001',
   'paragraph', '{"rich": {"type": "doc", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "CANARIO bajo el faro hay un túnel"}]}]}}', 'a1', 'gm');

-- ── Pedir (REQ-01a/b) ─────────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.open_journal('f1000000-0000-0000-0000-000000000000');
create temp table evidence as
  select public.create_journal_entry('f1000000-0000-0000-0000-000000000000', 'Lo que vi', false) as id;
grant select on evidence to authenticated;
select lives_ok($$ select public.create_knowledge_request('9a000000-0000-0000-0000-000000000001',
  'Lyra creció en el puerto', 'b9000000-0000-0000-0000-000000000001', array[(select id from evidence)]) $$,
  'Ana pide más sobre un párrafo de Puerto Niebla, con una entrada de su diario como prueba');
select pg_temp.as_admin();
select is((select participation_id::text || '|' || status || '|' || cardinality(evidence_page_ids)
           from public.knowledge_requests where world_id = 'a0000000-0000-0000-0000-000000000000'),
  'f1000000-0000-0000-0000-000000000000|pending|1', 'queda pendiente, en su participación activa');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select pg_temp.ask('9a000000-0000-0000-0000-000000000002') $$, 'P0002', 'page not found',
  'no puede pedir sobre una página que no ve');
select throws_ok($$ select pg_temp.ask('9a000000-0000-0000-0000-0000000000ff') $$, 'P0002', 'page not found',
  'y es la misma respuesta que si no existiera (REQ-04)');
select throws_ok($$ select public.create_knowledge_request('9a000000-0000-0000-0000-000000000001', 'x',
  'b9000000-0000-0000-0000-000000000002') $$, 'P0002', 'block not found',
  'ni sobre un bloque oculto de una página que ve');
select throws_ok($$ select pg_temp.ask('9a000000-0000-0000-0000-000000000003', '   ') $$, '22023', null,
  'hace falta un motivo');
select throws_ok($$ select public.create_knowledge_request('9a000000-0000-0000-0000-000000000003', 'x', null,
  array['9a000000-0000-0000-0000-000000000004'::uuid]) $$, '22023', null,
  'las pruebas solo pueden ser entradas de su diario');
select throws_ok($$ select public.create_knowledge_request('9a000000-0000-0000-0000-000000000001',
  'otra vez', 'b9000000-0000-0000-0000-000000000001') $$, 'P0001', 'duplicate',
  'no puede pedir dos veces lo mismo mientras está pendiente');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select pg_temp.ask('9a000000-0000-0000-0000-000000000003') $$, '42501', null,
  'el GM no pide información');
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select throws_ok($$ select pg_temp.ask('9a000000-0000-0000-0000-000000000003') $$, 'P0001', 'no_active',
  'quien no tiene personaje activo, tampoco');

-- ── Máximo 5 pendientes (K-03) ────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select pg_temp.ask('9a000000-0000-0000-0000-000000000001');
select pg_temp.ask('9a000000-0000-0000-0000-000000000003');
select pg_temp.ask('9a000000-0000-0000-0000-000000000004');
select pg_temp.ask('9a000000-0000-0000-0000-000000000005');
select throws_ok($$ select pg_temp.ask('9a000000-0000-0000-0000-000000000006') $$, 'P0001', 'too_many',
  'la sexta pendiente no entra');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select lives_ok($$ select pg_temp.ask('9a000000-0000-0000-0000-000000000006') $$,
  'el límite es de cada jugador: Bruno sí puede');

-- ── Ver las suyas y nada más (REQ-05, K-04) ───────────────────────────
select is(pg_temp.mine(), 1, 'Bruno solo ve la suya');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.mine(), 5, 'Ana ve sus cinco');
select throws_ok($$ select count(*) from public.knowledge_requests $$, '42501', null,
  'nadie lee la tabla directamente');
select is((select participation_label || '|' || page_title || '|' || source_snippet || '|' || (evidence -> 0 ->> 'title')
           from public.my_knowledge_requests('a0000000-0000-0000-0000-000000000000') where source_snippet is not null),
  'Lyra · Los Lobos|Puerto Niebla|La niebla nunca se levanta.|Lo que vi',
  'de cada una ve el personaje, la página, la parte y sus pruebas');
-- Si el GM oculta después la página, ya no ve ni su título ni la parte (solo "???")
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.pages set visibility = 'gm' where id = '9a000000-0000-0000-0000-000000000003';
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.my_knowledge_requests('a0000000-0000-0000-0000-000000000000')
           where page_id is null and page_title is null), 1,
  'si el GM oculta la página, su solicitud sigue ahí pero sin id ni título');
select ok((select bool_and(coalesce(source_snippet, '') not like '%CANARIO%')
           from public.my_knowledge_requests('a0000000-0000-0000-0000-000000000000')),
  'y nunca recibe texto oculto');

-- ── Retirar ───────────────────────────────────────────────────────────
select pg_temp.as_admin();
create temp table anas as select id from public.knowledge_requests
  where requester_user_id = '22222222-2222-2222-2222-222222222222' limit 1;
grant select on anas to authenticated;
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select public.withdraw_knowledge_request((select id from anas)) $$,
  'P0002', null, 'Bruno no puede retirar una de Ana');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok($$ select public.withdraw_knowledge_request((select id from anas)) $$, 'Ana retira una');
select is(pg_temp.mine(), 4, 'y le queda sitio para otra');
select lives_ok($$ select pg_temp.ask('9a000000-0000-0000-0000-000000000006') $$, 'que ya puede pedir');
-- Una resuelta ya no se puede retirar
select pg_temp.as_admin();
update public.knowledge_requests set status = 'rejected' where id = (
  select id from public.knowledge_requests where requester_user_id = '22222222-2222-2222-2222-222222222222' limit 1);
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.my_knowledge_requests('a0000000-0000-0000-0000-000000000000')
           where status = 'rejected'), 1, 'las resueltas también las ve, con su estado');

select * from finish();
rollback;
