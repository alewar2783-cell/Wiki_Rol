-- Tests pgTAP de «que el jugador no se entere de más» (20261231130000): el tipo de las salas de jefe y tesoro, los avisos
-- en vivo solo cuando cambia algo que se ve, y quién los lee.
--
-- Se mira como jugadora (Ana), como alguien que ya no juega (Bruno: su participación terminó) y como GM.
-- Mazmorra 1 «Cripta»: R1 entrada, R2 jefe, R3 tesoro (visibles al empezar: solo R1). Mazmorra 2 «Secreta»: nada visible.
begin;
select plan(47);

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
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;

-- mazmorras da…, pisos db…, salas dc…, puertas dd…, pines de…, fichas df…
create function pg_temp.did(p_n int) returns uuid language sql as $$ select ('da000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.fid(p_n int) returns uuid language sql as $$ select ('db000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.rid(p_n int) returns uuid language sql as $$ select ('dc000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.oid(p_n int) returns uuid language sql as $$ select ('dd000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.pid(p_n int) returns uuid language sql as $$ select ('de000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.kid(p_n int) returns uuid language sql as $$ select ('df000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.w() returns uuid language sql as $$ select 'a0000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.pt() returns uuid language sql as $$ select 'd1000000-0000-0000-0000-000000000000'::uuid; $$;

-- Hace un cambio como GM y dice cuántos avisos nuevos hubo, contados como servidor. Vuelve a dejar el rol de servidor.
create function pg_temp.events_of(p_sql text) returns int language plpgsql as $$
declare
  v_before bigint;
begin
  perform pg_temp.as_admin();
  select coalesce(max(id), 0) into v_before from public.dungeon_events;
  perform pg_temp.as_gm();
  execute p_sql;
  perform pg_temp.as_admin();
  return (select count(*)::int from public.dungeon_events where id > v_before);
end;
$$;
create function pg_temp.set_room(p_room int, p_revealed boolean, p_visited boolean default false) returns void language sql as $$
  insert into public.dungeon_room_states (playthrough_id, room_id, world_id, revealed, visited)
  values (pg_temp.pt(), pg_temp.rid(p_room), pg_temp.w(), p_revealed, p_visited)
  on conflict (playthrough_id, room_id) do update set revealed = excluded.revealed, visited = excluded.visited;
$$;
create function pg_temp.set_fog(p_cells text) returns void language sql as $$
  insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
  values (pg_temp.pt(), pg_temp.fid(1), pg_temp.w(), pg_temp.did(1), 10, 8, p_cells)
  on conflict (playthrough_id, floor_id) do update set cells = excluded.cells;
$$;

insert into public.worlds (id, name, slug, owner_id) values
  (pg_temp.w(), 'Eldoria', 'eldoria-quiet', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  (pg_temp.w(), '22222222-2222-2222-2222-222222222222'), (pg_temp.w(), '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name) values ('c1000000-0000-0000-0000-000000000000', pg_temp.w(), 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  (pg_temp.pt(), pg_temp.w(), 'c1000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', pg_temp.w(), 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', pg_temp.w(), 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id, status) values
  ('f1000000-0000-0000-0000-000000000000', pg_temp.w(), pg_temp.pt(), 'e1000000-0000-0000-0000-000000000000', 'active'),
  ('f2000000-0000-0000-0000-000000000000', pg_temp.w(), pg_temp.pt(), 'e2000000-0000-0000-0000-000000000000', 'left');

insert into public.dungeons (id, world_id, name) values (pg_temp.did(1), pg_temp.w(), 'Cripta'), (pg_temp.did(2), pg_temp.w(), 'Secreta');
insert into public.dungeon_floors (id, world_id, dungeon_id, name, position, cols, rows) values
  (pg_temp.fid(1), pg_temp.w(), pg_temp.did(1), 'Planta baja', 'a0', 10, 8),
  (pg_temp.fid(2), pg_temp.w(), pg_temp.did(2), 'Único', 'a0', 10, 8);
insert into public.dungeon_rooms (id, world_id, floor_id, x, y, w, h, name, room_type) values
  (pg_temp.rid(1), pg_temp.w(), pg_temp.fid(1), 0, 0, 3, 3, 'Entrada', 'entrance'),
  (pg_temp.rid(2), pg_temp.w(), pg_temp.fid(1), 3, 0, 3, 3, 'Trono', 'boss'),
  (pg_temp.rid(3), pg_temp.w(), pg_temp.fid(1), 6, 0, 3, 3, 'Bóveda', 'treasure'),
  (pg_temp.rid(4), pg_temp.w(), pg_temp.fid(2), 0, 0, 3, 3, 'Oculta', 'chamber');
-- O1 secreta entre R1 y R2; O2 normal entre R2 y R3; O3 normal en la otra mazmorra
insert into public.dungeon_doors (id, world_id, floor_id, x, y, side, kind) values
  (pg_temp.oid(1), pg_temp.w(), pg_temp.fid(1), 3, 1, 'w', 'secret'),
  (pg_temp.oid(2), pg_temp.w(), pg_temp.fid(1), 6, 1, 'w', 'normal');
-- P1 visible en R1; P2 en R1 pero no visible para jugadores; P3 visible en R2 (oculta)
insert into public.dungeon_pins (id, world_id, room_id, dx, dy, kind, label, player_visible) values
  (pg_temp.pid(1), pg_temp.w(), pg_temp.rid(1), 1, 1, 'object', 'Palanca', true),
  (pg_temp.pid(2), pg_temp.w(), pg_temp.rid(1), 0, 0, 'trap', 'Foso', false),
  (pg_temp.pid(3), pg_temp.w(), pg_temp.rid(2), 1, 1, 'loot', 'Cofre', true);

-- ── (1) Lo que no se ve no avisa ─────────────────────────────────────────
select is(pg_temp.events_of('select pg_temp.set_room(4, false, true)'), 0, '(1) visitar una sala de una mazmorra oculta no avisa');
select is(pg_temp.events_of($$insert into public.dungeon_parties (playthrough_id, dungeon_id, world_id, room_id)
  values (pg_temp.pt(), pg_temp.did(2), pg_temp.w(), pg_temp.rid(4))$$), 0, '(1) ni poner al grupo en ella');
select is(pg_temp.events_of($$insert into public.dungeon_tokens (id, world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
  values (pg_temp.kid(9), pg_temp.w(), pg_temp.pt(), pg_temp.did(2), pg_temp.fid(2), 'Guardia', 1, 1)$$), 0, '(1) ni poner una ficha');
select is(pg_temp.events_of('select pg_temp.set_room(1, true)'), 1, '(1) revelar la primera sala avisa una vez');
select is((select dungeon_id from public.dungeon_events order by id desc limit 1), pg_temp.did(1), '(1) con su mazmorra');
select is(pg_temp.events_of('select pg_temp.set_room(1, true)'), 0, '(1) revelarla otra vez no cambia nada y no avisa');
select is(pg_temp.events_of('select pg_temp.set_room(1, true, true)'), 0, '(1) marcarla visitada tampoco (los jugadores no lo reciben)');
select is(pg_temp.events_of('select pg_temp.set_room(2, false, true)'), 0, '(1) tocar una sala oculta de una mazmorra que se ve no avisa');
select is(pg_temp.events_of($$insert into public.dungeon_door_states (playthrough_id, door_id, world_id, state)
  values (pg_temp.pt(), pg_temp.oid(2), pg_temp.w(), 'open')$$), 0, '(1) ni abrir una puerta entre dos salas ocultas');
select is(pg_temp.events_of($$insert into public.dungeon_pin_states (playthrough_id, pin_id, world_id, resolved)
  values (pg_temp.pt(), pg_temp.pid(2), pg_temp.w(), true)$$), 0, '(1) ni resolver una trampa que no se muestra, en una sala que sí');
select is(pg_temp.events_of($$insert into public.dungeon_pin_states (playthrough_id, pin_id, world_id, resolved)
  values (pg_temp.pt(), pg_temp.pid(3), pg_temp.w(), true)$$), 0, '(1) ni un pin de una sala oculta');
select is(pg_temp.events_of($$insert into public.dungeon_parties (playthrough_id, dungeon_id, world_id, room_id)
  values (pg_temp.pt(), pg_temp.did(1), pg_temp.w(), pg_temp.rid(2))$$), 0, '(1) ni llevar al grupo a una sala oculta');
select is(pg_temp.events_of($$insert into public.dungeon_tokens (id, world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
  values (pg_temp.kid(1), pg_temp.w(), pg_temp.pt(), pg_temp.did(1), pg_temp.fid(1), 'Lobo', 4, 1)$$), 0, '(1) ni poner una ficha donde no ven');
select is(pg_temp.events_of($$select pg_temp.set_fog(overlay(repeat('0', 80) placing '2' from 5 for 1))$$), 0, '(1) ni tapar con el pincel lo que ya estaba tapado');

-- ── (2) Lo que se ve, sí ─────────────────────────────────────────────────
select is(pg_temp.events_of($$update public.dungeon_tokens set col = 1 where id = pg_temp.kid(1)$$), 1, '(2) una ficha que entra a la vista avisa');
select is(pg_temp.events_of($$update public.dungeon_tokens set col = 4 where id = pg_temp.kid(1)$$), 1, '(2) y una que sale también');
select is(pg_temp.events_of($$insert into public.dungeon_door_states (playthrough_id, door_id, world_id, state)
  values (pg_temp.pt(), pg_temp.oid(1), pg_temp.w(), 'revealed')$$), 1, '(2) mostrar una puerta secreta de una sala que se ve');
select is(pg_temp.events_of($$insert into public.dungeon_pin_states (playthrough_id, pin_id, world_id, resolved)
  values (pg_temp.pt(), pg_temp.pid(1), pg_temp.w(), true)$$), 1, '(2) resolver un pin que ven');
select is(pg_temp.events_of($$update public.dungeon_parties set room_id = pg_temp.rid(1) where dungeon_id = pg_temp.did(1)$$), 1, '(2) traer al grupo a una sala que ven');
select is(pg_temp.events_of($$select pg_temp.set_fog(overlay(repeat('0', 80) placing '1' from 80 for 1))$$), 1, '(2) mostrar una casilla con el pincel');
select is(pg_temp.events_of($$insert into public.dungeon_room_states (playthrough_id, room_id, world_id, revealed)
  select pg_temp.pt(), pg_temp.rid(n), pg_temp.w(), true from generate_series(2, 3) n
  on conflict (playthrough_id, room_id) do update set revealed = true$$), 1, '(2) revelar varias salas de una vez avisa una sola vez');

-- ── (3) El tipo de la sala ───────────────────────────────────────────────
select pg_temp.as_ana();
select is((select jsonb_object_agg(r ->> 'name', r ->> 'roomType')
           from jsonb_array_elements(public.get_player_dungeon(pg_temp.did(1), pg_temp.pt()) -> 'rooms') r),
  '{"Entrada": "entrance", "Trono": "chamber", "Bóveda": "chamber"}'::jsonb,
  '(3) Ana recibe jefe y tesoro como una sala común; los demás tipos, tal cual');
select ok(public.get_player_dungeon(pg_temp.did(1), pg_temp.pt())::text !~ 'boss|treasure', '(3) y nada más en la respuesta lo dice');
select pg_temp.as_gm();
select ok(public.get_player_dungeon(pg_temp.did(1), pg_temp.pt())::text !~ 'boss|treasure', '(3) la vista previa del GM es la misma');
select is((select array_agg(room_type order by id) from public.dungeon_rooms where floor_id = pg_temp.fid(1)),
  array['entrance', 'boss', 'treasure'], '(3) el GM los sigue viendo en su mazmorra');
select pg_temp.as_admin();
select is(pg_temp.events_of($$update public.dungeon_rooms set room_type = 'chamber' where id = pg_temp.rid(2)$$), 0, '(3) cambiar el tipo no avisa');
select is(pg_temp.events_of('select pg_temp.set_room(2, true, false)'), 0, '(3) y la huella no lo delata en el cambio siguiente');

-- ── (4) Quién lee los avisos ─────────────────────────────────────────────
select pg_temp.as_ana();
select ok((select count(*) from public.dungeon_events) > 0, '(4) Ana, que juega hoy, los lee');
select is((select count(*)::int from public.dungeon_events where dungeon_id is distinct from pg_temp.did(1)), 0,
  '(4) y ninguno es de la mazmorra secreta');
select pg_temp.as_bruno();
select is((select count(*)::int from public.dungeon_events), 0, '(4) Bruno, que ya no juega, no lee ninguno');
select pg_temp.as_gm();
select ok((select count(*) from public.dungeon_events) > 0, '(4) el GM los lee');
select pg_temp.as_admin();
update public.participations set status = 'dead' where id = 'f1000000-0000-0000-0000-000000000000';
select pg_temp.as_ana();
select is((select count(*)::int from public.dungeon_events), 0, '(4) si su participación termina, Ana deja de leerlos');
select pg_temp.as_admin();
update public.participations set status = 'active' where id = 'f1000000-0000-0000-0000-000000000000';
update public.playthroughs set deleted_at = now() where id = pg_temp.pt();
select pg_temp.as_ana();
select is((select count(*)::int from public.dungeon_events), 0, '(4) ni con la partida en la papelera');
select pg_temp.as_admin();
update public.playthroughs set deleted_at = null where id = pg_temp.pt();
delete from public.world_members where user_id = '22222222-2222-2222-2222-222222222222';
select pg_temp.as_ana();
select is((select count(*)::int from public.dungeon_events), 0, '(4) ni si la sacaron del mundo');
select pg_temp.as_admin();
insert into public.world_members (world_id, user_id) values (pg_temp.w(), '22222222-2222-2222-2222-222222222222');

-- ── (5) La huella no la lee nadie ────────────────────────────────────────
select ok((select relrowsecurity from pg_class where oid = 'public.dungeon_player_marks'::regclass), '(5) la tabla de huellas tiene RLS');
select is((select count(*)::int from pg_publication_tables where tablename = 'dungeon_player_marks'), 0, '(5) y no viaja en vivo');
select pg_temp.as_ana();
select throws_ok('select count(*) from public.dungeon_player_marks', '42501', null, '(5) Ana no la lee');
select throws_ok($$select public.dungeon_floor_player_view(pg_temp.pt(), pg_temp.fid(2))$$, '42501', null, '(5) ni ejecuta la vista sin control de acceso');
select throws_ok($$select public.dungeon_player_digest(pg_temp.pt(), pg_temp.did(2))$$, '42501', null, '(5) ni la huella');
select throws_ok($$select public.dungeon_notify_if_seen(pg_temp.pt(), pg_temp.did(2))$$, '42501', null, '(5) ni crea avisos');
select pg_temp.as_gm();
select throws_ok('select count(*) from public.dungeon_player_marks', '42501', null, '(5) el GM tampoco la lee');

-- ── (6) Borrados ─────────────────────────────────────────────────────────
select is(pg_temp.events_of($$delete from public.dungeon_rooms where id = pg_temp.rid(3)$$), 1, '(6) borrar una sala que se veía avisa una vez');
select is(pg_temp.events_of($$delete from public.dungeons where id = pg_temp.did(2)$$), 0, '(6) borrar una mazmorra oculta no avisa');
select is(pg_temp.events_of($$delete from public.dungeons where id = pg_temp.did(1)$$), 1, '(6) borrar una que se veía avisa una vez');
select is((select dungeon_id from public.dungeon_events order by id desc limit 1), pg_temp.did(1), '(6) con su mazmorra');
select lives_ok($$delete from public.playthroughs where id = pg_temp.pt()$$, '(6) borrar la partida funciona');
select is((select count(*)::int from public.dungeon_player_marks where playthrough_id = pg_temp.pt()), 0, '(6) y se lleva sus huellas');

select * from finish();
rollback;
