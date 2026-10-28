-- Tests pgTAP de F4.6: lore de campaña (HIER-10): ámbito de una página e insignia.
-- Campaña Norte: "Los Lobos" (Lyra de Ana, Tork de Bruno) y "Solo de Ana" (Lyra).
-- Campaña Desierto: "Arena" (Kael de Bruno, Zara de Carla). La expansión "Magia oscura" se
-- (Mismo mundo que los tests de expansiones.)
begin;
select plan(7);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('55555555-5555-5555-5555-555555555555', 'carla@test.local', '{"full_name": "Carla"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
-- ¿Ve la página? (y si su personaje activo la conoce)
create function pg_temp.sees(p_page uuid) returns text language sql as $$
  select coalesce((select case when known_by_active then 'sí' else 'sí (no lo sabe)' end
                   from public.get_page_view(p_page)), 'no');
$$;
create function pg_temp.set_active(p_user uuid, p_participation uuid) returns void language sql as $$
  update public.world_members set active_participation_id = p_participation
  where world_id = 'a0000000-0000-0000-0000-000000000000' and user_id = p_user;
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333'),
  ('a0000000-0000-0000-0000-000000000000', '55555555-5555-5555-5555-555555555555');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte'),
  ('c2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Desierto');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Solo de Ana'),
  ('d3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c2000000-0000-0000-0000-000000000000', 'Arena');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333'),
  ('e3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Kael', '33333333-3333-3333-3333-333333333333'),
  ('e4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Zara', '55555555-5555-5555-5555-555555555555');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'), -- Lyra · Los Lobos
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'), -- Lyra · Solo de Ana
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'), -- Tork · Los Lobos
  ('f4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd3000000-0000-0000-0000-000000000000', 'e3000000-0000-0000-0000-000000000000'), -- Kael · Arena
  ('f5000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd3000000-0000-0000-0000-000000000000', 'e4000000-0000-0000-0000-000000000000'); -- Zara · Arena
select pg_temp.set_active('22222222-2222-2222-2222-222222222222', 'f1000000-0000-0000-0000-000000000000');
select pg_temp.set_active('33333333-3333-3333-3333-333333333333', 'f4000000-0000-0000-0000-000000000000');
select pg_temp.set_active('55555555-5555-5555-5555-555555555555', 'f5000000-0000-0000-0000-000000000000');

insert into public.worlds (id, name, slug, owner_id) values
  ('a9000000-0000-0000-0000-000000000000', 'Ajeno', 'ajeno-test', '11111111-1111-1111-1111-111111111111');
insert into public.campaigns (id, world_id, name)
  values ('c9000000-0000-0000-0000-000000000000', 'a9000000-0000-0000-0000-000000000000', 'Otra');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into public.pages (id, world_id, title, visibility, visible_to) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'La guerra del norte', 'custom',
   '{c1000000-0000-0000-0000-000000000000,d3000000-0000-0000-0000-000000000000}');
select lives_ok($$
  update public.pages set campaign_id = 'c1000000-0000-0000-0000-000000000000'
  where id = 'b0000000-0000-0000-0000-000000000001'
$$, 'El GM hace que una página sea lore de la campaña Norte');
select is(public.get_page_badges('b0000000-0000-0000-0000-000000000001') -> 'scope',
  '{"kind": "campaign", "id": "c1000000-0000-0000-0000-000000000000", "name": "Norte"}'::jsonb,
  'La página lleva la insignia de su campaña');
select throws_ok($$
  update public.pages set campaign_id = 'c9000000-0000-0000-0000-000000000000'
  where id = 'b0000000-0000-0000-0000-000000000001'
$$, '23503', null, 'No puede ser lore de una campaña de otro mundo');
select throws_ok($$
  update public.pages set playthrough_id = 'd1000000-0000-0000-0000-000000000000'
  where id = 'b0000000-0000-0000-0000-000000000001'
$$, '23514', null, 'Es de una campaña o de una partida, no de las dos');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.sees('b0000000-0000-0000-0000-000000000001'), 'sí', 'Ana (Lyra en Norte) lo sabe');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.sees('b0000000-0000-0000-0000-000000000001'), 'sí (no lo sabe)',
  'Bruno lo ve (también se reveló a Arena), pero con Kael · Arena activo es de otra campaña: "no lo sabe"');
update public.pages set campaign_id = null where id = 'b0000000-0000-0000-0000-000000000001';
select is(public.get_page_badges('b0000000-0000-0000-0000-000000000001') -> 'scope' ->> 'name', 'Norte',
  'Un jugador no puede cambiar el ámbito de una página');

select * from finish();
rollback;
