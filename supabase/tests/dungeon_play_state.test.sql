-- Tests pgTAP de Mazmorras 2a: estado por partida (dungeon_room_states, dungeon_door_states, dungeon_pin_states,
-- dungeon_parties), avisos del tiempo real (dungeon_events), la columna dungeon_pins.player_visible y la función
-- dungeon_move_party.
--
-- Todo el estado es SOLO del GM del mundo (RLS): ni Ana (Los Lobos) ni Bruno (Los Cuervos) leen o escriben una fila.
-- Los avisos los leen el GM y quienes juegan en esa partida, y nunca llevan datos. Todo se prueba con la identidad
-- real (rol authenticated), así que cuentan las políticas, los permisos y los disparadores.
--
-- Mundo Eldoria (GM, Ana y Bruno) y otro mundo Ajeno (su GM es Carla). Partidas de Eldoria: Los Lobos (Ana),
-- Los Cuervos (Bruno) y Arena (nadie); partida de Ajeno: Ajena.
begin;
select plan(121);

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

-- ids legibles: mazmorras da…, pisos db…, salas dc…, puertas dd…, pines de…; partidas d1…, d2…, d3…, d9…
create function pg_temp.did(p_n int) returns uuid language sql as $$ select ('da000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.fid(p_n int) returns uuid language sql as $$ select ('db000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.rid(p_n int) returns uuid language sql as $$ select ('dc000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.oid(p_n int) returns uuid language sql as $$ select ('dd000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.pid(p_n int) returns uuid language sql as $$ select ('de000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.tid(p_n int) returns uuid language sql as $$ select ('d' || p_n::text || '000000-0000-0000-0000-000000000000')::uuid; $$;

-- cuántas filas toca una sentencia (para probar que un jugador no cambia nada sin que dé error)
create function pg_temp.changed(p_sql text) returns int language plpgsql as $$
declare n int;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- filas de estado del mundo Eldoria que ve quien llama: salas/puertas/pines/grupos
create function pg_temp.seen() returns text language sql as $$
  select (select count(*) from public.dungeon_room_states where world_id = 'a0000000-0000-0000-0000-000000000000') || '/'
      || (select count(*) from public.dungeon_door_states where world_id = 'a0000000-0000-0000-0000-000000000000') || '/'
      || (select count(*) from public.dungeon_pin_states where world_id = 'a0000000-0000-0000-0000-000000000000') || '/'
      || (select count(*) from public.dungeon_parties where world_id = 'a0000000-0000-0000-0000-000000000000');
$$;

-- avisos de una partida (y de una mazmorra de esa partida)
create function pg_temp.n_events(p_playthrough uuid) returns int language sql as $$
  select count(*)::int from public.dungeon_events where playthrough_id = p_playthrough;
$$;
create function pg_temp.n_events_d(p_playthrough uuid, p_dungeon uuid) returns int language sql as $$
  select count(*)::int from public.dungeon_events where playthrough_id = p_playthrough and dungeon_id = p_dungeon;
$$;

-- ── Mundos, partidas, participaciones ────────────────────────────────────
insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-play', '11111111-1111-1111-1111-111111111111'),
  ('a1000000-0000-0000-0000-000000000000', 'Ajeno', 'ajeno-play', '44444444-4444-4444-4444-444444444444');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte'),
  ('c2000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000', 'Sur');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Cuervos'),
  ('d3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Arena'),
  ('d9000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000', 'c2000000-0000-0000-0000-000000000000', 'Ajena');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');

-- ── Mazmorras de prueba (como servidor) ──────────────────────────────────
-- mazmorra 1: piso 1 (salas 1, 2; puerta 1), piso 2 (sala 3), piso 3 (vacío, para replace_floor_content)
-- mazmorra 2: piso 9 (sala 9) · mazmorra 8 (mundo Ajeno): piso 8 (salas 8 y 7, puerta 8)
select pg_temp.as_admin();
insert into public.dungeons (id, world_id, name) values
  (pg_temp.did(1), 'a0000000-0000-0000-0000-000000000000', 'Cripta'),
  (pg_temp.did(2), 'a0000000-0000-0000-0000-000000000000', 'Otra mazmorra'),
  (pg_temp.did(8), 'a1000000-0000-0000-0000-000000000000', 'Ajena');
insert into public.dungeon_floors (id, world_id, dungeon_id, name, position, cols, rows) values
  (pg_temp.fid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 'Planta baja', 'a0', 10, 8),
  (pg_temp.fid(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 'Sótano', 'a1', 10, 8),
  (pg_temp.fid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 'Torre', 'a2', 10, 8),
  (pg_temp.fid(9), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(2), 'Otro piso', 'a0', 10, 8),
  (pg_temp.fid(8), 'a1000000-0000-0000-0000-000000000000', pg_temp.did(8), 'Piso ajeno', 'a0', 10, 8);
insert into public.dungeon_rooms (id, world_id, floor_id, x, y, w, h, name) values
  (pg_temp.rid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 0, 0, 3, 3, 'Entrada'),
  (pg_temp.rid(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 3, 0, 3, 3, 'Sala'),
  (pg_temp.rid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(2), 0, 0, 3, 3, 'Sótano'),
  (pg_temp.rid(9), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(9), 0, 0, 3, 3, 'De la otra'),
  (pg_temp.rid(8), 'a1000000-0000-0000-0000-000000000000', pg_temp.fid(8), 0, 0, 3, 3, 'Ajena 1'),
  (pg_temp.rid(7), 'a1000000-0000-0000-0000-000000000000', pg_temp.fid(8), 3, 0, 3, 3, 'Ajena 2');
insert into public.dungeon_doors (id, world_id, floor_id, x, y, side, kind) values
  (pg_temp.oid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 3, 1, 'w', 'secret'),
  (pg_temp.oid(8), 'a1000000-0000-0000-0000-000000000000', pg_temp.fid(8), 3, 1, 'w', 'normal');
insert into public.dungeon_pins (id, world_id, room_id, dx, dy, kind, label) values
  (pg_temp.pid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(1), 1, 1, 'enemy', 'Goblin'),
  (pg_temp.pid(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(2), 1, 1, 'loot', 'Cofre'),
  (pg_temp.pid(8), 'a1000000-0000-0000-0000-000000000000', pg_temp.rid(8), 1, 1, 'loot', 'Cofre ajeno');

-- ── (1) dungeon_pins.player_visible: falso por defecto; lo cambia solo el GM ──
select is((select player_visible from public.dungeon_pins where id = pg_temp.pid(1)), false,
  '(1) un pin nace con player_visible = false');
select pg_temp.as_gm();
select lives_ok($$
  select public.replace_floor_content(pg_temp.fid(3),
    '[{"x":0,"y":0,"w":3,"h":3,"name":"Generada","pins":[{"dx":0,"dy":0,"kind":"loot","label":"Oro"}]}]'::jsonb, '[]'::jsonb)
$$, '(1) replace_floor_content sigue funcionando (inserta pines sin la columna nueva)');
select is((select player_visible from public.dungeon_pins where label = 'Oro'), false,
  '(1) y esos pines también nacen no visibles');
select is(pg_temp.changed($$update public.dungeon_pins set player_visible = true where id = pg_temp.pid(1)$$), 1,
  '(1) el GM marca un pin como visible para jugadores');
select is((select player_visible from public.dungeon_pins where id = pg_temp.pid(1)), true, '(1) y se guarda');
select pg_temp.as_ana();
select is(pg_temp.changed($$update public.dungeon_pins set player_visible = true where id = pg_temp.pid(2)$$), 0,
  '(1) Ana no cambia player_visible (0 filas)');
select is((select count(*)::int from public.dungeon_pins), 0, '(1) Ana sigue sin leer ningún pin');
select pg_temp.as_admin();
select is((select player_visible from public.dungeon_pins where id = pg_temp.pid(2)), false, '(1) y el pin de Ana no cambió');

-- ── (2) El GM escribe y lee el estado de Los Lobos ───────────────────────
select pg_temp.as_gm();
select lives_ok($$
  insert into public.dungeon_room_states (playthrough_id, room_id, world_id, revealed)
    values (pg_temp.tid(1), pg_temp.rid(1), 'a0000000-0000-0000-0000-000000000000', true);
  insert into public.dungeon_door_states (playthrough_id, door_id, world_id, state)
    values (pg_temp.tid(1), pg_temp.oid(1), 'a0000000-0000-0000-0000-000000000000', 'revealed');
  insert into public.dungeon_pin_states (playthrough_id, pin_id, world_id, resolved)
    values (pg_temp.tid(1), pg_temp.pid(1), 'a0000000-0000-0000-0000-000000000000', true);
  insert into public.dungeon_parties (playthrough_id, dungeon_id, world_id, room_id)
    values (pg_temp.tid(1), pg_temp.did(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(1));
$$, '(2) el GM crea el estado de una sala, una puerta, un pin y el grupo');
select is(pg_temp.seen(), '1/1/1/1', '(2) el GM lee las cuatro filas');
select is((select visited from public.dungeon_room_states where room_id = pg_temp.rid(1)), false,
  '(2) visited es falso por defecto');
select lives_ok($$
  update public.dungeon_room_states set visited = true where room_id = pg_temp.rid(1);
  update public.dungeon_door_states set state = 'open' where door_id = pg_temp.oid(1);
  update public.dungeon_pin_states set resolved = false where pin_id = pg_temp.pid(1);
  update public.dungeon_parties set room_id = pg_temp.rid(2) where dungeon_id = pg_temp.did(1);
$$, '(2) el GM actualiza las cuatro');
select is((select state from public.dungeon_door_states where door_id = pg_temp.oid(1)), 'open', '(2) la puerta quedó abierta');
select is((select room_id from public.dungeon_parties where dungeon_id = pg_temp.did(1)), pg_temp.rid(2),
  '(2) el grupo quedó en la sala 2');
select is((select visited from public.dungeon_room_states where room_id = pg_temp.rid(1)), true,
  '(2) «visitada» no exige «revelada»: la sala 1 sigue revelada y visitada, y se puede visitar sin revelar');
select lives_ok($$
  insert into public.dungeon_room_states (playthrough_id, room_id, world_id, visited)
    values (pg_temp.tid(1), pg_temp.rid(2), 'a0000000-0000-0000-0000-000000000000', true)
$$, '(2) visitar sin revelar es válido (revealed por defecto falso)');
select is((select revealed from public.dungeon_room_states where room_id = pg_temp.rid(2)), false,
  '(2) revealed es falso por defecto');
select throws_ok($$
  insert into public.dungeon_door_states (playthrough_id, door_id, world_id, state)
    values (pg_temp.tid(2), pg_temp.oid(1), 'a0000000-0000-0000-0000-000000000000', 'hidden')
$$, '23514', null, '(2) el estado de una puerta es revealed o open (no hidden)');
select pg_temp.as_admin();
select ok(exists (select 1 from public.audit_log
                  where table_name = 'dungeon_room_states'
                    and row_id = 'd1000000-0000-0000-0000-000000000000:' || pg_temp.rid(1)::text),
  '(2) crear el estado de una sala queda en la auditoría (clave partida:sala)');
select is((select count(*)::int from information_schema.columns
           where table_schema = 'public' and column_name in ('created_at', 'updated_at')
             and table_name in ('dungeon_room_states', 'dungeon_door_states', 'dungeon_pin_states', 'dungeon_parties')), 8,
  '(2) las cuatro tablas de estado tienen created_at y updated_at');

-- ── (3) Ana (Los Lobos) y Bruno (Los Cuervos) no leen ni escriben nada ────
select pg_temp.as_ana();
select is(pg_temp.seen(), '0/0/0/0', '(3) Ana lee 0 filas en las cuatro tablas, aunque Los Lobos sea su partida');
select throws_ok($$
  insert into public.dungeon_room_states (playthrough_id, room_id, world_id, revealed)
    values (pg_temp.tid(1), pg_temp.rid(3), 'a0000000-0000-0000-0000-000000000000', true)
$$, '42501', null, '(3) Ana no puede revelar una sala');
select throws_ok($$
  insert into public.dungeon_door_states (playthrough_id, door_id, world_id, state)
    values (pg_temp.tid(2), pg_temp.oid(1), 'a0000000-0000-0000-0000-000000000000', 'open')
$$, '42501', null, '(3) Ana no puede abrir una puerta');
select throws_ok($$
  insert into public.dungeon_pin_states (playthrough_id, pin_id, world_id, resolved)
    values (pg_temp.tid(1), pg_temp.pid(2), 'a0000000-0000-0000-0000-000000000000', true)
$$, '42501', null, '(3) Ana no puede resolver un pin');
select throws_ok($$
  insert into public.dungeon_parties (playthrough_id, dungeon_id, world_id)
    values (pg_temp.tid(2), pg_temp.did(2), 'a0000000-0000-0000-0000-000000000000')
$$, '42501', null, '(3) Ana no puede poner al grupo');
select is(pg_temp.changed($$update public.dungeon_room_states set revealed = false$$), 0, '(3) el update de Ana no toca salas');
select is(pg_temp.changed($$update public.dungeon_door_states set state = 'revealed'$$), 0, '(3) el update de Ana no toca puertas');
select is(pg_temp.changed($$update public.dungeon_pin_states set resolved = true$$), 0, '(3) el update de Ana no toca pines');
select is(pg_temp.changed($$update public.dungeon_parties set room_id = null$$), 0, '(3) el update de Ana no toca el grupo');
select is(pg_temp.changed($$delete from public.dungeon_room_states$$), 0, '(3) el delete de Ana no toca salas');
select is(pg_temp.changed($$delete from public.dungeon_parties$$), 0, '(3) el delete de Ana no toca el grupo');

select pg_temp.as_bruno();
select is(pg_temp.seen(), '0/0/0/0', '(3) Bruno lee 0 filas');
select throws_ok($$
  insert into public.dungeon_room_states (playthrough_id, room_id, world_id, revealed)
    values (pg_temp.tid(2), pg_temp.rid(3), 'a0000000-0000-0000-0000-000000000000', true)
$$, '42501', null, '(3) Bruno no puede revelar una sala de su propia partida');
select is(pg_temp.changed($$delete from public.dungeon_pin_states$$), 0, '(3) el delete de Bruno no toca pines');

select pg_temp.as_anon();
select throws_ok($$select count(*) from public.dungeon_room_states$$, '42501', null, '(3) un anónimo no lee el estado de salas');
select throws_ok($$select count(*) from public.dungeon_events$$, '42501', null, '(3) un anónimo no lee los avisos');

select pg_temp.as_admin();
select is(pg_temp.seen(), '2/1/1/1', '(3) y las filas siguen ahí (2 salas, 1 puerta, 1 pin, 1 grupo)');

-- el GM de OTRO mundo (Carla) no ve ni escribe nada de Eldoria
select pg_temp.as_carla();
select is(pg_temp.seen(), '0/0/0/0', '(3) el GM de otro mundo no lee el estado de Eldoria');
select throws_ok($$
  insert into public.dungeon_room_states (playthrough_id, room_id, world_id, revealed)
    values (pg_temp.tid(1), pg_temp.rid(3), 'a0000000-0000-0000-0000-000000000000', true)
$$, '42501', null, '(3) ni escribir en Eldoria');

-- ── (4) Reglas de integridad (como GM) ───────────────────────────────────
select pg_temp.as_gm();
select throws_ok($$
  insert into public.dungeon_room_states (playthrough_id, room_id, world_id)
    values (pg_temp.tid(1), pg_temp.rid(1), 'a0000000-0000-0000-0000-000000000000')
$$, '23505', null, '(4) un solo estado por partida y sala');
select throws_ok($$
  insert into public.dungeon_door_states (playthrough_id, door_id, world_id, state)
    values (pg_temp.tid(1), pg_temp.oid(1), 'a0000000-0000-0000-0000-000000000000', 'open')
$$, '23505', null, '(4) un solo estado por partida y puerta');
select throws_ok($$
  insert into public.dungeon_pin_states (playthrough_id, pin_id, world_id)
    values (pg_temp.tid(1), pg_temp.pid(1), 'a0000000-0000-0000-0000-000000000000')
$$, '23505', null, '(4) un solo estado por partida y pin');
select throws_ok($$
  insert into public.dungeon_parties (playthrough_id, dungeon_id, world_id)
    values (pg_temp.tid(1), pg_temp.did(1), 'a0000000-0000-0000-0000-000000000000')
$$, '23505', null, '(4) un solo grupo por partida y mazmorra');
select lives_ok($$
  insert into public.dungeon_parties (playthrough_id, dungeon_id, world_id)
    values (pg_temp.tid(1), pg_temp.did(2), 'a0000000-0000-0000-0000-000000000000')
$$, '(4) pero la misma partida puede tener su grupo en otra mazmorra (sin sala marcada)');
select is((select room_id from public.dungeon_parties where dungeon_id = pg_temp.did(2)), null,
  '(4) room_id nulo = el grupo está en la mazmorra sin sala marcada');

-- una partida de otro mundo, o una sala/puerta/pin de otro mundo, no encajan (claves compuestas con el mundo)
select throws_ok($$
  insert into public.dungeon_room_states (playthrough_id, room_id, world_id)
    values (pg_temp.tid(9), pg_temp.rid(3), 'a0000000-0000-0000-0000-000000000000')
$$, '23503', null, '(4) la partida de otro mundo no encaja en el estado de una sala');
select throws_ok($$
  insert into public.dungeon_room_states (playthrough_id, room_id, world_id)
    values (pg_temp.tid(1), pg_temp.rid(8), 'a0000000-0000-0000-0000-000000000000')
$$, '23503', null, '(4) una sala de otro mundo tampoco');
select throws_ok($$
  insert into public.dungeon_door_states (playthrough_id, door_id, world_id, state)
    values (pg_temp.tid(2), pg_temp.oid(8), 'a0000000-0000-0000-0000-000000000000', 'open')
$$, '23503', null, '(4) una puerta de otro mundo no encaja');
select throws_ok($$
  insert into public.dungeon_pin_states (playthrough_id, pin_id, world_id)
    values (pg_temp.tid(2), pg_temp.pid(8), 'a0000000-0000-0000-0000-000000000000')
$$, '23503', null, '(4) un pin de otro mundo no encaja');
select throws_ok($$
  insert into public.dungeon_parties (playthrough_id, dungeon_id, world_id)
    values (pg_temp.tid(9), pg_temp.did(2), 'a0000000-0000-0000-0000-000000000000')
$$, '23503', null, '(4) el grupo de una partida de otro mundo no encaja');
select throws_ok($$
  insert into public.dungeon_parties (playthrough_id, dungeon_id, world_id)
    values (pg_temp.tid(2), pg_temp.did(8), 'a0000000-0000-0000-0000-000000000000')
$$, '23503', null, '(4) ni la mazmorra de otro mundo');
-- el GM de Eldoria no escribe en el mundo Ajeno
select throws_ok($$
  insert into public.dungeon_room_states (playthrough_id, room_id, world_id)
    values (pg_temp.tid(9), pg_temp.rid(8), 'a1000000-0000-0000-0000-000000000000')
$$, '42501', null, '(4) el GM de Eldoria no escribe estado en el mundo Ajeno');

-- el grupo: la sala (si hay) pertenece a esa mazmorra
select throws_ok($$
  insert into public.dungeon_parties (playthrough_id, dungeon_id, world_id, room_id)
    values (pg_temp.tid(2), pg_temp.did(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(1))
$$, '23514', null, '(4) el grupo no puede estar en una sala de otra mazmorra (alta)');
select throws_ok($$
  update public.dungeon_parties set room_id = pg_temp.rid(9) where dungeon_id = pg_temp.did(1)
$$, '23514', null, '(4) ni moverse a una sala de otra mazmorra (cambio)');
select lives_ok($$
  update public.dungeon_parties set room_id = pg_temp.rid(3) where dungeon_id = pg_temp.did(1)
$$, '(4) pero sí a una sala de otro piso de la misma mazmorra');
select pg_temp.as_ana();
select throws_ok($$
  insert into public.dungeon_parties (playthrough_id, dungeon_id, world_id, room_id)
    values (pg_temp.tid(2), pg_temp.did(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(1))
$$, '42501', null, '(4) quien no es GM recibe 42501 aunque la sala no sea de esa mazmorra (no sondea)');

-- una fila de estado no se muda a otra partida, sala, puerta, pin, mazmorra ni mundo
select pg_temp.as_gm();
select throws_ok($$
  update public.dungeon_room_states set playthrough_id = pg_temp.tid(2) where room_id = pg_temp.rid(1)
$$, '23514', null, '(4) el estado de una sala no se pasa a otra partida');
select throws_ok($$
  update public.dungeon_room_states set room_id = pg_temp.rid(3) where room_id = pg_temp.rid(1)
$$, '23514', null, '(4) ni a otra sala');
select throws_ok($$
  update public.dungeon_door_states set playthrough_id = pg_temp.tid(2)
$$, '23514', null, '(4) el estado de una puerta no se pasa a otra partida');
select throws_ok($$
  update public.dungeon_pin_states set pin_id = pg_temp.pid(2)
$$, '23514', null, '(4) el estado de un pin no se pasa a otro pin');
select throws_ok($$
  update public.dungeon_parties set playthrough_id = pg_temp.tid(2) where dungeon_id = pg_temp.did(1)
$$, '23514', null, '(4) el grupo no se pasa a otra partida');
select throws_ok($$
  update public.dungeon_parties set dungeon_id = pg_temp.did(2) where dungeon_id = pg_temp.did(1)
$$, '23514', null, '(4) ni a otra mazmorra');
select throws_ok($$
  update public.dungeon_room_states set world_id = 'a1000000-0000-0000-0000-000000000000' where room_id = pg_temp.rid(1)
$$, '23514', null, '(4) ni el mundo cambia');

-- ── (5) Avisos del tiempo real ───────────────────────────────────────────
-- Solo avisa lo que cambia algo que los jugadores ven (se prueba a fondo en dungeon_quiet_events). Aquí se mira que cada
-- aviso traiga la mazmorra correcta y la partida.
select pg_temp.as_admin();
select ok(pg_temp.n_events(pg_temp.tid(1)) >= 2, '(5) los cambios que se ven crearon avisos en Los Lobos');
select is(pg_temp.n_events_d(pg_temp.tid(1), pg_temp.did(1)) + pg_temp.n_events_d(pg_temp.tid(1), pg_temp.did(2)),
  pg_temp.n_events(pg_temp.tid(1)),
  '(5) todos los avisos de Los Lobos traen la mazmorra (de sala, puerta, pin y grupo), derivada del estado');
select is((select array_agg(column_name::text order by column_name)
           from information_schema.columns where table_schema = 'public' and table_name = 'dungeon_events'),
  array['created_at', 'dungeon_id', 'id', 'playthrough_id', 'world_id'],
  '(5) el aviso solo lleva id, world_id, dungeon_id, playthrough_id y created_at (nada del estado)');
select is((select count(*)::int from information_schema.table_constraints
           where table_schema = 'public' and table_name = 'dungeon_events' and constraint_type = 'FOREIGN KEY'), 0,
  '(5) dungeon_events no tiene claves foráneas (la cascada no puede fallar por un aviso)');

-- un aviso por cambio visible, con la mazmorra que corresponde (partida Arena, sin avisos previos)
select is(pg_temp.n_events(pg_temp.tid(3)), 0, '(5) Arena arranca sin avisos');
select pg_temp.as_gm();
insert into public.dungeon_room_states (playthrough_id, room_id, world_id, revealed)
  values (pg_temp.tid(3), pg_temp.rid(9), 'a0000000-0000-0000-0000-000000000000', true);
select pg_temp.as_admin();
select is(pg_temp.n_events_d(pg_temp.tid(3), pg_temp.did(2)), 1, '(5) una sala de la mazmorra 2 avisa con la mazmorra 2');
select pg_temp.as_gm();
insert into public.dungeon_door_states (playthrough_id, door_id, world_id, state)
  values (pg_temp.tid(3), pg_temp.oid(1), 'a0000000-0000-0000-0000-000000000000', 'open');
select pg_temp.as_admin();
select is(pg_temp.n_events_d(pg_temp.tid(3), pg_temp.did(1)), 0, '(5) una puerta de una mazmorra oculta no avisa');
select pg_temp.as_gm();
insert into public.dungeon_pin_states (playthrough_id, pin_id, world_id, resolved)
  values (pg_temp.tid(3), pg_temp.pid(2), 'a0000000-0000-0000-0000-000000000000', true);
select pg_temp.as_admin();
select is(pg_temp.n_events_d(pg_temp.tid(3), pg_temp.did(1)), 0, '(5) ni un pin');
select pg_temp.as_gm();
insert into public.dungeon_parties (playthrough_id, dungeon_id, world_id)
  values (pg_temp.tid(3), pg_temp.did(2), 'a0000000-0000-0000-0000-000000000000');
select pg_temp.as_admin();
select is(pg_temp.n_events_d(pg_temp.tid(3), pg_temp.did(2)), 1, '(5) ni el grupo mientras no está en una sala');
select pg_temp.as_gm();
delete from public.dungeon_door_states where playthrough_id = pg_temp.tid(3);
select pg_temp.as_admin();
select is(pg_temp.n_events(pg_temp.tid(3)), 1, '(5) ni borrar un estado que no se veía (total: 1)');

-- quién lee los avisos: Ana los de Los Lobos; Bruno no; el GM todos
select pg_temp.as_ana();
select is(pg_temp.n_events(pg_temp.tid(1)), (select count(*)::int from public.dungeon_events where playthrough_id = pg_temp.tid(1)),
  '(5) Ana lee los avisos de su partida');
select ok(pg_temp.n_events(pg_temp.tid(1)) > 0, '(5) y hay avisos');
select is(pg_temp.n_events(pg_temp.tid(2)), 0, '(5) Ana no lee los avisos de otra partida');
select is(pg_temp.n_events(pg_temp.tid(3)), 0, '(5) ni los de una partida sin participantes');
select pg_temp.as_bruno();
select is(pg_temp.n_events(pg_temp.tid(1)), 0, '(5) Bruno no lee los avisos de Los Lobos');
select throws_ok($$
  insert into public.dungeon_events (world_id, dungeon_id, playthrough_id)
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.did(1), pg_temp.tid(2))
$$, '42501', null, '(5) nadie escribe un aviso directamente');
select throws_ok($$delete from public.dungeon_events$$, '42501', null, '(5) ni los borra');
select pg_temp.as_gm();
select ok(pg_temp.n_events(pg_temp.tid(1)) > 0 and pg_temp.n_events(pg_temp.tid(3)) = 1, '(5) el GM lee los avisos de todas las partidas');
select pg_temp.as_carla();
select is((select count(*)::int from public.dungeon_events where world_id = 'a0000000-0000-0000-0000-000000000000'), 0,
  '(5) el GM de otro mundo no lee los avisos de Eldoria');

-- el realtime: solo dungeon_events está publicada (el estado nunca viaja por ahí)
select pg_temp.as_admin();
select ok(exists (select 1 from pg_publication_tables
                  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'dungeon_events'),
  '(5) dungeon_events está en la publicación supabase_realtime');
select is((select count(*)::int from pg_publication_tables
           where pubname = 'supabase_realtime' and schemaname = 'public'
             and tablename in ('dungeon_room_states', 'dungeon_door_states', 'dungeon_pin_states', 'dungeon_parties',
                               'dungeon_pins', 'dungeon_rooms')), 0,
  '(5) y ninguna tabla de estado ni de mazmorra lo está');

-- los avisos de más de una hora se borran en el siguiente cambio que avisa
update public.dungeon_events set created_at = now() - interval '2 hours' where playthrough_id = pg_temp.tid(3);
select pg_temp.as_gm();
update public.dungeon_room_states set revealed = false where playthrough_id = pg_temp.tid(3);
select pg_temp.as_admin();
select is((select array_agg(created_at > now() - interval '1 hour') from public.dungeon_events where playthrough_id = pg_temp.tid(3)),
  array[true], '(5) los avisos de más de una hora se barrieron; queda el del cambio nuevo');

-- ── (6) Cascadas ─────────────────────────────────────────────────────────
-- fixtures: sala 4 (6,0) con puerta 2 hacia la sala 2, pines 3 (en la sala 2) y 4 (en la sala 4); estado de Los Cuervos
insert into public.dungeon_rooms (id, world_id, floor_id, x, y, w, h, name) values
  (pg_temp.rid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 6, 0, 3, 3, 'Cuarta');
insert into public.dungeon_doors (id, world_id, floor_id, x, y, side) values
  (pg_temp.oid(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 6, 1, 'w');
insert into public.dungeon_pins (id, world_id, room_id, dx, dy, kind) values
  (pg_temp.pid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(2), 0, 0, 'trap'),
  (pg_temp.pid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(4), 0, 0, 'trap');
insert into public.dungeon_room_states (playthrough_id, room_id, world_id, revealed) values
  (pg_temp.tid(2), pg_temp.rid(4), 'a0000000-0000-0000-0000-000000000000', true);
insert into public.dungeon_door_states (playthrough_id, door_id, world_id, state) values
  (pg_temp.tid(2), pg_temp.oid(2), 'a0000000-0000-0000-0000-000000000000', 'open');
insert into public.dungeon_pin_states (playthrough_id, pin_id, world_id, resolved) values
  (pg_temp.tid(2), pg_temp.pid(3), 'a0000000-0000-0000-0000-000000000000', true),
  (pg_temp.tid(2), pg_temp.pid(4), 'a0000000-0000-0000-0000-000000000000', true);
insert into public.dungeon_parties (playthrough_id, dungeon_id, world_id, room_id) values
  (pg_temp.tid(2), pg_temp.did(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(4));

delete from public.dungeon_pins where id = pg_temp.pid(3);
select is((select count(*)::int from public.dungeon_pin_states where pin_id = pg_temp.pid(3)), 0,
  '(6) borrar un pin borra su estado');
delete from public.dungeon_doors where id = pg_temp.oid(2);
select is((select count(*)::int from public.dungeon_door_states where door_id = pg_temp.oid(2)), 0,
  '(6) borrar una puerta borra su estado');
create temp table pg_temp_ev as select coalesce(max(id), 0) as m from public.dungeon_events;
delete from public.dungeon_rooms where id = pg_temp.rid(4);
select is((select count(*)::int from public.dungeon_room_states where room_id = pg_temp.rid(4)), 0,
  '(6) borrar una sala borra su estado');
select is((select count(*)::int from public.dungeon_pin_states where pin_id = pg_temp.pid(4)), 0,
  '(6) y el estado de sus pines (cascada de dos niveles)');
select is((select count(*)::int from public.dungeon_parties where playthrough_id = pg_temp.tid(2)), 1,
  '(6) pero el grupo que estaba en la sala sigue en la mazmorra...');
select is((select room_id from public.dungeon_parties where playthrough_id = pg_temp.tid(2)), null,
  '(6) ...sin sala marcada (on delete set null)');
select ok((select count(*) from public.dungeon_events where id > (select m from pg_temp_ev) and playthrough_id = pg_temp.tid(2) and dungeon_id = pg_temp.did(1)) = 1,
  '(6) borrar una sala que se veía avisa una vez, con su mazmorra (aunque la sala ya no exista)');

delete from public.playthroughs where id = pg_temp.tid(3);
select is((select count(*)::int from public.dungeon_room_states where playthrough_id = pg_temp.tid(3))
        + (select count(*)::int from public.dungeon_pin_states where playthrough_id = pg_temp.tid(3))
        + (select count(*)::int from public.dungeon_parties where playthrough_id = pg_temp.tid(3)), 0,
  '(6) borrar una partida borra todo su estado (y los avisos no rompen la cascada)');

-- una mazmorra descartable (3) con su estado: al borrarla se va todo
insert into public.dungeons (id, world_id, name) values (pg_temp.did(3), 'a0000000-0000-0000-0000-000000000000', 'Descartable');
insert into public.dungeon_floors (id, world_id, dungeon_id, name, position, cols, rows) values
  (pg_temp.fid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(3), 'Piso', 'a0', 10, 8);
insert into public.dungeon_rooms (id, world_id, floor_id, x, y, w, h) values
  (pg_temp.rid(5), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(4), 0, 0, 3, 3);
insert into public.dungeon_room_states (playthrough_id, room_id, world_id, revealed) values
  (pg_temp.tid(2), pg_temp.rid(5), 'a0000000-0000-0000-0000-000000000000', true);
insert into public.dungeon_parties (playthrough_id, dungeon_id, world_id, room_id) values
  (pg_temp.tid(2), pg_temp.did(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(5));
delete from public.dungeons where id = pg_temp.did(3);
select is((select count(*)::int from public.dungeon_parties where dungeon_id = pg_temp.did(3)), 0,
  '(6) borrar una mazmorra borra los grupos de esa mazmorra');
select is((select count(*)::int from public.dungeon_room_states where room_id = pg_temp.rid(5)), 0,
  '(6) y el estado de sus salas (cascada de pisos y salas)');

-- ── (7) dungeon_move_party: mover al grupo y revelar, en una sola transacción ──
select pg_temp.as_gm();
select lives_ok($$ select public.dungeon_move_party(pg_temp.tid(2), pg_temp.did(1), pg_temp.rid(2), true) $$,
  '(7) el GM mueve al grupo a la sala 2 revelándola');
select is((select room_id from public.dungeon_parties where playthrough_id = pg_temp.tid(2) and dungeon_id = pg_temp.did(1)),
  pg_temp.rid(2), '(7) el grupo quedó en la sala 2');
select is((select revealed::text || '/' || visited::text from public.dungeon_room_states
           where playthrough_id = pg_temp.tid(2) and room_id = pg_temp.rid(2)), 'true/true',
  '(7) y la sala 2 quedó revelada y visitada');
-- la sala ya tenía estado (revelada solo): se actualiza
update public.dungeon_room_states set revealed = false, visited = false
  where playthrough_id = pg_temp.tid(2) and room_id = pg_temp.rid(2);
select lives_ok($$ select public.dungeon_move_party(pg_temp.tid(2), pg_temp.did(1), pg_temp.rid(2), true) $$,
  '(7) repetir el movimiento actualiza el estado existente (no choca con la clave)');
select is((select revealed::text || '/' || visited::text from public.dungeon_room_states
           where playthrough_id = pg_temp.tid(2) and room_id = pg_temp.rid(2)), 'true/true', '(7) y vuelve a quedar revelada y visitada');
select lives_ok($$ select public.dungeon_move_party(pg_temp.tid(2), pg_temp.did(1), pg_temp.rid(3), false) $$,
  '(7) sin revelar: el grupo va a la sala 3');
select is((select room_id from public.dungeon_parties where playthrough_id = pg_temp.tid(2) and dungeon_id = pg_temp.did(1)),
  pg_temp.rid(3), '(7) el grupo quedó en la sala 3');
select is((select count(*)::int from public.dungeon_room_states where playthrough_id = pg_temp.tid(2) and room_id = pg_temp.rid(3)), 0,
  '(7) y la sala 3 no tiene estado (no se reveló)');
select lives_ok($$ select public.dungeon_move_party(pg_temp.tid(2), pg_temp.did(1), null, true) $$,
  '(7) con sala nula quita al grupo de la sala aunque se pida revelar');
select is((select room_id from public.dungeon_parties where playthrough_id = pg_temp.tid(2) and dungeon_id = pg_temp.did(1)), null,
  '(7) el grupo quedó sin sala marcada');
select is((select count(*)::int from public.dungeon_room_states where playthrough_id = pg_temp.tid(2)), 1,
  '(7) y no apareció ningún estado de sala nuevo (solo el de la sala 2)');
select lives_ok($$ select public.dungeon_move_party(pg_temp.tid(2), pg_temp.did(1), pg_temp.rid(1), true) $$,
  '(7) mover y revelar una sala que no tenía estado crea la fila');
select is((select count(*)::int from public.dungeon_room_states
           where playthrough_id = pg_temp.tid(2) and room_id = pg_temp.rid(1) and revealed and visited), 1,
  '(7) revelada y visitada');

-- fallos: nada cambia
select throws_ok($$ select public.dungeon_move_party(pg_temp.tid(2), pg_temp.did(1), pg_temp.rid(9), true) $$,
  '23514', null, '(7) una sala de otra mazmorra falla');
select is((select room_id from public.dungeon_parties where playthrough_id = pg_temp.tid(2) and dungeon_id = pg_temp.did(1)),
  pg_temp.rid(1), '(7) y el grupo sigue donde estaba');
select throws_ok($$ select public.dungeon_move_party(pg_temp.tid(9), pg_temp.did(1), pg_temp.rid(2), true) $$,
  '23503', null, '(7) una partida de otro mundo falla');
select is((select count(*)::int from public.dungeon_parties where playthrough_id = pg_temp.tid(9)), 0, '(7) y no deja nada');
select throws_ok($$ select public.dungeon_move_party(pg_temp.tid(2), pg_temp.did(8), null, false) $$,
  '42501', null, '(7) una mazmorra de otro mundo responde 42501');
select throws_ok($$ select public.dungeon_move_party(pg_temp.tid(2), 'ffffffff-ffff-ffff-ffff-ffffffffffff', null, false) $$,
  '42501', null, '(7) una mazmorra que no existe responde igual (42501)');

select pg_temp.as_ana();
select throws_ok($$ select public.dungeon_move_party(pg_temp.tid(1), pg_temp.did(1), pg_temp.rid(2), true) $$,
  '42501', null, '(7) Ana (jugadora de esa partida) no mueve al grupo');
select pg_temp.as_bruno();
select throws_ok($$ select public.dungeon_move_party(pg_temp.tid(2), pg_temp.did(1), pg_temp.rid(2), true) $$,
  '42501', null, '(7) Bruno tampoco');
select pg_temp.as_carla();
select throws_ok($$ select public.dungeon_move_party(pg_temp.tid(2), pg_temp.did(1), pg_temp.rid(2), true) $$,
  '42501', null, '(7) el GM de otro mundo tampoco');
select pg_temp.as_anon();
select throws_ok($$ select public.dungeon_move_party(pg_temp.tid(2), pg_temp.did(1), pg_temp.rid(2), true) $$,
  '42501', null, '(7) un anónimo no tiene permiso de ejecución');

select pg_temp.as_admin();
select is((select count(*)::int from public.dungeon_parties where playthrough_id = pg_temp.tid(1)), 2,
  '(7) y lo de Ana no cambió (Los Lobos siguen con sus 2 grupos)');
select is((select prosecdef from pg_proc where oid = 'public.dungeon_move_party(uuid, uuid, uuid, boolean)'::regprocedure), false,
  '(7) dungeon_move_party es security invoker (manda la RLS)');
select is((select count(*)::int from pg_proc where proname = 'dungeon_move_party' and pronamespace = 'public'::regnamespace), 1,
  '(7) y hay una sola');

select * from finish();
rollback;
