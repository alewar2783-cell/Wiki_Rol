-- Tests pgTAP: la criatura del bestiario en un pin de enemigo. Solo el GM la guarda y la lee; el jugador que ve el pin no
-- recibe ni la criatura ni que haya una elegida.
begin;
select plan(11);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}');
create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Prueba', 'prueba-pin-beast', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Mesa');
insert into public.characters (id, world_id, name, player_user_id) values
  ('71000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', '71000000-0000-0000-0000-000000000000');
insert into public.dungeons (id, world_id, name) values
  ('da000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Cueva');
insert into public.dungeon_floors (id, world_id, dungeon_id, name, cols, rows, position) values
  ('db000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'da000000-0000-0000-0000-000000000001', 'Piso', 10, 10, 'a0');
insert into public.dungeon_rooms (id, world_id, floor_id, x, y, w, h) values
  ('dc000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'db000000-0000-0000-0000-000000000001', 0, 0, 4, 4);

-- ── El GM ──
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ insert into public.dungeon_pins (id, world_id, room_id, kind, label, quantity, player_visible, beast) values
  ('de000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'dc000000-0000-0000-0000-000000000001',
   'enemy', 'Bulto', 2, true, '{"name": "CANARIO-criatura"}') $$, 'el GM elige la criatura de un enemigo');
select is((select beast ->> 'name' from public.dungeon_pins), 'CANARIO-criatura', 'y la lee');
select lives_ok($$ insert into public.dungeon_pins (id, world_id, room_id, kind) values
  ('de000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'dc000000-0000-0000-0000-000000000001', 'trap') $$,
  'un pin sin criatura sigue entrando igual');
select throws_ok($$ update public.dungeon_pins set beast = '{"name": "x"}' where kind = 'trap' $$,
  '23514', null, 'una trampa no puede ser una criatura');
select throws_ok($$ update public.dungeon_pins set beast = '[1]' where kind = 'enemy' $$,
  '23514', null, 'la receta es un objeto');
select throws_ok($$ update public.dungeon_pins set beast = jsonb_build_object('name', repeat('x', 9000)) where kind = 'enemy' $$,
  '23514', null, 'y tiene un tope de tamaño');
insert into public.dungeon_room_states (playthrough_id, room_id, world_id, revealed) values
  ('d1000000-0000-0000-0000-000000000000', 'dc000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', true);

-- ── La jugadora: ve el pin, no la criatura ──
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
create temp table seen as select public.get_player_dungeon(
  'da000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000000', null) as view;
select is((select jsonb_array_length(view -> 'pins') from seen), 1, 'la jugadora ve el pin visible');
select ok((select position('CANARIO' in view::text) = 0 from seen), 'sin el nombre de la criatura');
select ok((select not (view -> 'pins' -> 0) ? 'beast' from seen), 'ni que haya una elegida');
select is((select count(*)::int from public.dungeon_pins), 0, 'y no lee la tabla');
update public.dungeon_pins set beast = null;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.dungeon_pins where beast is not null), 1, 'ni la cambia');

select * from finish();
rollback;
