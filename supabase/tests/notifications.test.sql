-- Tests pgTAP de F6.6: campana de avisos (NOTIF-01..04, REQ-05, S-04).
--
-- Los Lobos (Lyra de Ana, Tork de Bruno) y Arena (Zara de Carla). «Vesna» la ven todos (con un
-- panel oculto); «El traidor» solo el GM.
begin;
select plan(20);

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
-- Los avisos de quien pregunta, en una línea: "tipo:título(o ???):quién:estado"
create function pg_temp.bell() returns text language sql as $$
  select coalesce(string_agg(kind || ':' || coalesce(page_title, '???') || ':' || coalesce(who, '-') || ':'
                             || coalesce(status::text, '-'), ' | ' order by created_at, kind), '')
  from public.my_notifications('a0000000-0000-0000-0000-000000000000');
$$;
create function pg_temp.unread() returns int language sql as $$
  select public.my_unread_notifications('a0000000-0000-0000-0000-000000000000');
$$;
create function pg_temp.req(p_message text) returns uuid language sql security definer as $$
  select id from public.knowledge_requests where message = p_message;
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
insert into public.pages (id, world_id, title, visibility) values
  ('9a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Vesna', 'all'),
  ('9a000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'El traidor', 'gm');
insert into public.blocks (id, world_id, page_id, type, content, position, visibility) values
  ('b1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000001', 'paragraph', '{}', 'a0', 'gm'),
  ('b1000000-0000-0000-0000-000000000011', 'a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000002', 'paragraph', '{}', 'a0', 'all'),
  ('b1000000-0000-0000-0000-000000000012', 'a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000002', 'paragraph', '{}', 'a1', 'all');

-- ── Nueva solicitud → aviso al GM (NOTIF-02) ──────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.create_knowledge_request('9a000000-0000-0000-0000-000000000001', 'Sobre Vesna');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(pg_temp.bell(), 'knowledge_request:Vesna:Lyra · Los Lobos:pending',
  'el GM recibe «Lyra · Los Lobos pidió información sobre Vesna»');
select is(pg_temp.unread(), 1, 'con el contador en 1');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.bell(), '', 'Bruno no recibe nada (ni sabe que Ana pidió algo, K-04)');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.bell(), '', 'ni Ana por pedir');
select throws_ok($$ select count(*) from public.notifications $$, '42501', null, 'nadie lee la tabla directamente');

-- ── Solicitud resuelta → aviso a quien la pidió (NOTIF-03, REQ-05) ────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.resolve_knowledge_request(pg_temp.req('Sobre Vesna'), true, null,
  array['b1000000-0000-0000-0000-000000000001'::uuid]);
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.bell(), 'request_resolved:Vesna:-:approved',
  'Ana recibe «tu solicitud sobre Vesna fue aprobada» (sin otro aviso repetido de «nueva información»)');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.bell(), '', 'Bruno, nada (no se le reveló)');

-- ── Revelar → «Nueva información» (S-04) ──────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.pages set visibility = 'custom', visible_to = '{d1000000-0000-0000-0000-000000000000}'
  where id = '9a000000-0000-0000-0000-000000000002';
select is(pg_temp.bell(), 'knowledge_request:Vesna:Lyra · Los Lobos:approved', 'el GM no se avisa a sí mismo');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.bell(), 'revealed:El traidor:-:-',
  'el GM revela El traidor a Los Lobos: Bruno recibe UN aviso (aunque cambiaron la página y sus bloques)');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.unread(), 2, 'Ana también');
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select is(pg_temp.bell(), '', 'Carla (Arena) no');

-- Si vuelve a revelar antes de que lo lea, sigue siendo uno
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.blocks set visibility = 'gm' where id = 'b1000000-0000-0000-0000-000000000012';
update public.blocks set visibility = 'all' where id = 'b1000000-0000-0000-0000-000000000012';
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is((select count(*)::int from public.my_notifications('a0000000-0000-0000-0000-000000000000')), 1,
  'revelar otra parte de la misma página no repite el aviso');

-- Si el GM lo vuelve a ocultar, el aviso desaparece (nunca dice un título que ya no ve)
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.pages set visibility = 'gm', visible_to = '{}' where id = '9a000000-0000-0000-0000-000000000002';
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.bell(), '', 'el GM lo oculta otra vez: el aviso ya no se muestra (NOTIF-04)');

-- Revelar en silencio (S-04)
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.worlds set notify_reveals = false where id = 'a0000000-0000-0000-0000-000000000000';
update public.pages set visibility = 'all' where id = '9a000000-0000-0000-0000-000000000002';
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select is(pg_temp.bell(), '', 'con «avisar al revelar» apagado, el GM revela en silencio');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.worlds set notify_reveals = true where id = 'a0000000-0000-0000-0000-000000000000';
update public.pages set visibility = 'gm' where id = '9a000000-0000-0000-0000-000000000002';

-- Un jugador que comparte su diario no genera avisos «el GM te reveló…»
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.open_journal('f1000000-0000-0000-0000-000000000000');
select public.create_journal_entry('f1000000-0000-0000-0000-000000000000', 'Mi entrada');
select public.share_journal_entry((select id from public.pages where title = 'Mi entrada'),
  array['f2000000-0000-0000-0000-000000000000'::uuid]);
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.bell(), '', 'compartir una sección del diario con Tork no genera avisos');

-- ── Una solicitud desde un ??? resuelta: el aviso no dice el título ───
select pg_temp.as_admin();
insert into public.knowledge_requests (world_id, participation_id, requester_user_id, page_id, message) values
  ('a0000000-0000-0000-0000-000000000000', 'f2000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333',
   '9a000000-0000-0000-0000-000000000002', 'Sobre el ???');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.resolve_knowledge_request(pg_temp.req('Sobre el ???'), false, 'No');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.bell(), 'request_resolved:???:-:rejected',
  'Bruno recibe «tu solicitud sobre ??? fue rechazada»: nunca el título de lo que no ve');
select ok((select page_id is null from public.my_notifications('a0000000-0000-0000-0000-000000000000')),
  'ni su id');

-- ── Marcar como leído ─────────────────────────────────────────────────
select is(pg_temp.unread(), 1, 'un aviso sin leer');
select lives_ok($$ select public.mark_notifications_read('a0000000-0000-0000-0000-000000000000') $$,
  'Bruno los marca como leídos');
select is(pg_temp.unread(), 0, 'y el contador vuelve a 0');

select * from finish();
rollback;
