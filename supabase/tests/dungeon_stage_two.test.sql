-- Tests pgTAP de Mazmorras, etapa 2 (20261231170000): pines por partida, trampas, turnos y permisos.
begin;
select plan(29);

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
  (pg_temp.w(), 'Eldoria', 'eldoria-stage2', '11111111-1111-1111-1111-111111111111');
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

-- lo que ve Ana de la Cripta: las etiquetas de los pines
create function pg_temp.seen_pins() returns text language plpgsql as $$
declare v text;
begin
  perform pg_temp.as_ana();
  select string_agg(p ->> 'label', ',' order by p ->> 'label') into v
  from jsonb_array_elements(public.get_player_dungeon(pg_temp.did(1), pg_temp.pt()) -> 'pins') p;
  perform pg_temp.as_admin();
  return coalesce(v, '');
end;
$$;
create function pg_temp.set_pin(p_pin int, p_revealed text) returns text language sql as $$
  select format('insert into public.dungeon_pin_states (playthrough_id, pin_id, world_id, revealed) values (%L, %L, %L, %s)
    on conflict (playthrough_id, pin_id) do update set revealed = excluded.revealed', pg_temp.pt(), pg_temp.pid(p_pin), pg_temp.w(), p_revealed);
$$;
create function pg_temp.advance() returns void language sql as $$
  select public.dungeon_advance_turn(pg_temp.pt(), pg_temp.did(1)); $$;
create function pg_temp.clock() returns text language sql as $$
  select concat_ws('/', turn, coalesce(light_left::text, '-'), coalesce(last_roll::text, '-'), coalesce(last_encounter, '-'))
  from public.dungeon_clocks where dungeon_id = pg_temp.did(1); $$;

-- ── (1) Descubrir pines por partida ──────────────────────────────────────
select pg_temp.as_gm();
select pg_temp.set_room(1, true);
select is(pg_temp.seen_pins(), 'Palanca', '(1) sin decidir nada se ve el pin marcado como visible');
select is(pg_temp.events_of(pg_temp.set_pin(2, 'true')), 1, '(1) mostrar un pin en una casilla que se ve avisa');
select is(pg_temp.seen_pins(), 'Foso,Palanca', '(1) y el jugador lo ve');
select is(pg_temp.events_of(pg_temp.set_pin(1, 'false')), 1, '(1) ocultar en esta partida un pin visible avisa');
select is(pg_temp.seen_pins(), 'Foso', '(1) y deja de verse');
select is(pg_temp.events_of(pg_temp.set_pin(1, 'null')), 1, '(1) sin decisión vuelve a mandar el pin');
select is(pg_temp.seen_pins(), 'Foso,Palanca', '(1) y se ve de nuevo');
select is(pg_temp.events_of(pg_temp.set_pin(3, 'true')), 0, '(1) mostrar un pin de una sala oculta no avisa');
select is(pg_temp.seen_pins(), 'Foso,Palanca', '(1) ni se ve');
select is(pg_temp.events_of($$update public.dungeon_pin_states set resolved = true where pin_id = pg_temp.pid(3)$$), 0,
  '(1) y resolverlo tampoco avisa');

-- ── (2) Trampas ──────────────────────────────────────────────────────────
select pg_temp.as_gm();
select lives_ok($$update public.dungeon_pins set check_target = 14, check_dice = '1d20', damage_dice = '2d6' where id = pg_temp.pid(2)$$,
  '(2) una trampa lleva dificultad y daño');
select throws_ok($$update public.dungeon_pins set damage_dice = '2d6' where id = pg_temp.pid(3)$$, '23514', null,
  '(2) lo que no es una trampa, no');
select throws_ok($$update public.dungeon_pins set kind = 'note' where id = pg_temp.pid(2)$$, '23514', null,
  '(2) ni puede dejar de ser trampa sin soltarlos');
select throws_ok($$update public.dungeon_pins set check_target = 0 where id = pg_temp.pid(2)$$, '23514', null,
  '(2) la dificultad va de 1 a 999');
select pg_temp.as_ana();
select unalike(public.get_player_dungeon(pg_temp.did(1), pg_temp.pt())::text, '%2d6%', '(2) el jugador que ve la trampa no recibe sus dados');

-- ── (3) Turnos, luz y encuentros ─────────────────────────────────────────
select is(pg_temp.events_of('select pg_temp.advance()'), 0, '(3) pasar un turno no avisa a los jugadores');
select is(pg_temp.clock(), '1/-/-/-', '(3) el primer turno crea el contador, sin luz ni encuentros');
select pg_temp.as_gm();
update public.dungeon_clocks set light_left = 1, encounter_every = 2, encounter_die = 1, encounters = E'\n  Tres ratas  \n\n';
select pg_temp.advance();
select is(pg_temp.clock(), '2/0/1/Tres ratas', '(3) gasta luz y, cuando toca, el 1 trae un encuentro de la lista');
select pg_temp.advance();
select is(pg_temp.clock(), '3/0/-/-', '(3) la luz no baja de cero y en este turno no se tira');
update public.dungeon_clocks set encounters = '';
select pg_temp.advance();
select is(pg_temp.clock(), '4/0/1/-', '(3) sin lista igual avisa que hay encuentro');
select throws_ok($$update public.dungeon_clocks set dungeon_id = pg_temp.did(2)$$, '23514', null, '(3) el contador no cambia de mazmorra');
select throws_ok($$select public.dungeon_advance_turn(pg_temp.pt(), pg_temp.did(9))$$, '42501', null, '(3) una mazmorra que no existe falla');

-- ── (4) Un jugador no llega a nada de esto ───────────────────────────────
select pg_temp.as_ana();
select is((select count(*)::int from public.dungeon_clocks), 0, '(4) no lee el contador');
select is((select count(*)::int from public.dungeon_pin_states), 0, '(4) ni el estado de los pines');
select throws_ok($$select pg_temp.advance()$$, '42501', null, '(4) ni pasa turnos: el mismo error que si no existiera');
select throws_ok($$insert into public.dungeon_clocks (playthrough_id, dungeon_id, world_id) values (pg_temp.pt(), pg_temp.did(2), pg_temp.w())$$,
  '42501', null, '(4) ni crea un contador');
select throws_ok($$insert into public.dungeon_pin_states (playthrough_id, pin_id, world_id, revealed) values (pg_temp.pt(), pg_temp.pid(1), pg_temp.w(), true)$$,
  '42501', null, '(4) ni descubre un pin');

-- ── (5) Cascada ──────────────────────────────────────────────────────────
select pg_temp.as_gm();
select lives_ok($$delete from public.dungeons where id = pg_temp.did(1)$$, '(5) la mazmorra se borra');
select is((select count(*)::int from public.dungeon_clocks), 0, '(5) y se lleva su contador');

select * from finish();
rollback;
