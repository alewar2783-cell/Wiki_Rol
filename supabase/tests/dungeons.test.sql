-- Tests pgTAP de Mazmorras (etapa 1): tablas dungeons / dungeon_floors / dungeon_rooms / dungeon_doors /
-- dungeon_pins, reglas de geometría que vigila la base, permisos (solo el GM) y replace_floor_content.
--
-- Mundo Eldoria con el GM, Ana (jugadora, miembro) y Bruno (de afuera, no es miembro). Todo se prueba con la
-- identidad real (rol authenticated), así que cuentan las políticas y los permisos.
begin;
select plan(98);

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
create function pg_temp.as_anon() returns void language sql as $$
  select set_config('role', 'anon', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;

-- ids legibles: mazmorras da…, pisos db…, salas dc…, puertas dd…, pines de…
create function pg_temp.did(p_n int) returns uuid language sql as $$ select ('da000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.fid(p_n int) returns uuid language sql as $$ select ('db000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.rid(p_n int) returns uuid language sql as $$ select ('dc000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.oid(p_n int) returns uuid language sql as $$ select ('dd000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.pid(p_n int) returns uuid language sql as $$ select ('de000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;

-- cuántas filas toca una sentencia (para probar que un jugador no cambia nada sin que dé error)
create function pg_temp.changed(p_sql text) returns int language plpgsql as $$
declare n int;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- mazmorras/pisos/salas/puertas/pines de este mundo que ve quien llama
create function pg_temp.seen() returns text language sql as $$
  select (select count(*) from public.dungeons where world_id = 'a0000000-0000-0000-0000-000000000000') || '/'
      || (select count(*) from public.dungeon_floors where world_id = 'a0000000-0000-0000-0000-000000000000') || '/'
      || (select count(*) from public.dungeon_rooms where world_id = 'a0000000-0000-0000-0000-000000000000') || '/'
      || (select count(*) from public.dungeon_doors where world_id = 'a0000000-0000-0000-0000-000000000000') || '/'
      || (select count(*) from public.dungeon_pins where world_id = 'a0000000-0000-0000-0000-000000000000');
$$;

-- ── Mundos y páginas ─────────────────────────────────────────────────────
insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-dungeons', '11111111-1111-1111-1111-111111111111'),
  ('a1000000-0000-0000-0000-000000000000', 'Otro', 'otro-dungeons', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');
insert into public.pages (id, world_id, title, visibility) values
  ('f9000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Cripta', 'all'),
  ('f9000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000000', 'Ajena', 'all'),
  ('f9000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', 'Trampa', 'all'),
  ('f9000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000000', 'Ruinas', 'all');

-- ── (1) El GM arma una mazmorra con dos pisos, dos salas, una puerta y un pin ──
select pg_temp.as_gm();
select lives_ok($$
  insert into public.dungeons (id, world_id, name) values
    (pg_temp.did(1), 'a0000000-0000-0000-0000-000000000000', 'Cripta'),
    (pg_temp.did(2), 'a0000000-0000-0000-0000-000000000000', 'Otra mazmorra');
  insert into public.dungeon_floors (id, world_id, dungeon_id, name, position, cols, rows) values
    (pg_temp.fid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 'Planta baja', 'a0', 10, 8),
    (pg_temp.fid(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 'Sótano', 'a1', 10, 8),
    (pg_temp.fid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 'Torre', 'a2', 10, 8),
    (pg_temp.fid(9), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(2), 'Otro piso', 'a0', 10, 8);
  insert into public.dungeon_rooms (id, world_id, floor_id, x, y, w, h, name, room_type) values
    (pg_temp.rid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 0, 0, 3, 3, 'Entrada', 'entrance'),
    (pg_temp.rid(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 3, 0, 3, 3, 'Sala', 'chamber');
  insert into public.dungeon_doors (id, world_id, floor_id, x, y, side) values
    (pg_temp.oid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 3, 1, 'w');
  insert into public.dungeon_pins (id, world_id, room_id, dx, dy, kind, label) values
    (pg_temp.pid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(1), 1, 1, 'enemy', 'Goblin');
$$, '(1) el GM crea mazmorras, pisos, salas, una puerta y un pin');
select is(pg_temp.seen(), '2/4/2/1/1', '(1) el GM los lee todos');

select pg_temp.as_admin();
select ok(exists (select 1 from public.audit_log where table_name = 'dungeon_rooms' and row_id = pg_temp.rid(1)::text),
  '(1) crear una sala queda en la auditoría');

-- ── (2) Ana (jugadora) y Bruno (de afuera) no ven ni tocan nada ──────────
select pg_temp.as_ana();
select is(pg_temp.seen(), '0/0/0/0/0', '(2) Ana lee 0 filas en las cinco tablas');
select throws_ok($$
  insert into public.dungeons (world_id, name) values ('a0000000-0000-0000-0000-000000000000', 'Mía')
$$, '42501', null, '(2) Ana no puede crear una mazmorra');
select throws_ok($$
  insert into public.dungeon_rooms (world_id, floor_id, x, y, w, h)
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.fid(2), 0, 0, 2, 2)
$$, '42501', null, '(2) Ana no puede crear una sala');
select is(pg_temp.changed($$update public.dungeons set name = 'x'$$), 0, '(2) el update de Ana no toca mazmorras');
select is(pg_temp.changed($$update public.dungeon_rooms set name = 'x'$$), 0, '(2) el update de Ana no toca salas');
select is(pg_temp.changed($$delete from public.dungeon_pins$$), 0, '(2) el delete de Ana no toca pines');
select is(pg_temp.changed($$delete from public.dungeon_floors$$), 0, '(2) el delete de Ana no toca pisos');

select pg_temp.as_bruno();
select is(pg_temp.seen(), '0/0/0/0/0', '(2) Bruno lee 0 filas en las cinco tablas');
select throws_ok($$
  insert into public.dungeons (world_id, name) values ('a0000000-0000-0000-0000-000000000000', 'Suya')
$$, '42501', null, '(2) Bruno no puede crear una mazmorra');
select is(pg_temp.changed($$update public.dungeon_doors set kind = 'locked'$$), 0, '(2) el update de Bruno no toca puertas');
select is(pg_temp.changed($$delete from public.dungeons$$), 0, '(2) el delete de Bruno no toca mazmorras');

select pg_temp.as_anon();
select throws_ok($$select count(*) from public.dungeons$$, '42501', null, '(2) un anónimo no puede leer mazmorras');

-- ── (3) Sala fuera de la grilla ──────────────────────────────────────────
select pg_temp.as_gm();
select throws_ok($$
  insert into public.dungeon_rooms (world_id, floor_id, x, y, w, h)
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 8, 0, 3, 2)
$$, '23514', null, '(3) x + w > cols falla');
select throws_ok($$
  insert into public.dungeon_rooms (world_id, floor_id, x, y, w, h)
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), -1, 0, 2, 2)
$$, '23514', null, '(3) x < 0 falla');
select throws_ok($$
  insert into public.dungeon_rooms (world_id, floor_id, x, y, w, h)
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 0, 7, 2, 2)
$$, '23514', null, '(3) y + h > rows falla');
select throws_ok($$update public.dungeon_rooms set x = 9 where id = pg_temp.rid(2)$$,
  '23514', null, '(3) mover una sala hacia afuera de la grilla falla');

-- ── (4) Superposición ────────────────────────────────────────────────────
select lives_ok($$
  insert into public.dungeon_rooms (id, world_id, floor_id, x, y, w, h, name) values
    (pg_temp.rid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 0, 3, 3, 2, 'Pegada abajo')
$$, '(4) una sala pegada a otra pasa');
select throws_ok($$
  insert into public.dungeon_rooms (world_id, floor_id, x, y, w, h)
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 2, 2, 2, 2)
$$, '23P01', null, '(4) dos salas superpuestas fallan');
select throws_ok($$update public.dungeon_rooms set y = 2 where id = pg_temp.rid(3)$$,
  '23P01', null, '(4) mover una sala encima de otra falla');
select lives_ok($$
  insert into public.dungeon_rooms (id, world_id, floor_id, x, y, w, h, name) values
    (pg_temp.rid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(2), 0, 0, 3, 3, 'Misma posición, otro piso')
$$, '(4) la misma posición en otro piso pasa');

-- ── (5) Puertas ──────────────────────────────────────────────────────────
select lives_ok($$
  insert into public.dungeon_rooms (id, world_id, floor_id, x, y, w, h, name) values
    (pg_temp.rid(5), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 3, 3, 3, 2, 'Cuarta');
  insert into public.dungeon_doors (id, world_id, floor_id, x, y, side, kind) values
    (pg_temp.oid(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 0, 3, 'n', 'normal'),
    (pg_temp.oid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 3, 3, 'n', 'secret'),
    (pg_temp.oid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 3, 4, 'w', 'locked');
$$, '(5) una puerta entre dos salas pegadas pasa (borde norte y borde oeste)');
select throws_ok($$
  insert into public.dungeon_doors (world_id, floor_id, x, y, side)
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 6, 1, 'w')
$$, '23514', null, '(5) una puerta con una casilla vacía a un lado falla');
select throws_ok($$
  insert into public.dungeon_doors (world_id, floor_id, x, y, side)
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 1, 1, 'w')
$$, '23514', null, '(5) una puerta con las dos casillas en la misma sala falla');
select throws_ok($$
  insert into public.dungeon_doors (world_id, floor_id, x, y, side)
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 0, 0, 'n')
$$, '23514', null, '(5) una puerta en el borde de la grilla falla');
select throws_ok($$
  insert into public.dungeon_doors (world_id, floor_id, x, y, side)
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 3, 1, 'w')
$$, '23505', null, '(5) una puerta repetida en el mismo borde falla');

-- ── (6) Mover o borrar una sala borra las puertas que dejan de ser válidas ──
select lives_ok($$update public.dungeon_rooms set x = 5 where id = pg_temp.rid(2)$$,
  '(6) se puede mover una sala');
select is((select array_agg(id order by id) from public.dungeon_doors where floor_id = pg_temp.fid(1)),
  array[pg_temp.oid(2), pg_temp.oid(4)],
  '(6) mover la sala borró sus dos puertas (ya no tocan a su vecina) y dejó las otras');
select lives_ok($$delete from public.dungeon_rooms where id = pg_temp.rid(5)$$, '(6) se puede borrar una sala');
select is((select array_agg(id order by id) from public.dungeon_doors where floor_id = pg_temp.fid(1)),
  array[pg_temp.oid(2)], '(6) borrar la sala borró sus puertas y dejó las otras');

-- ── (7) Pines dentro de su sala ──────────────────────────────────────────
select lives_ok($$
  insert into public.dungeon_pins (id, world_id, room_id, dx, dy, kind, label) values
    (pg_temp.pid(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(4), 2, 2, 'trap', 'Trampa'),
    (pg_temp.pid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(4), 0, 0, 'loot', 'Cofre');
  insert into public.dungeon_pins (id, world_id, room_id, kind) values
    (pg_temp.pid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(4), 'note');
$$, '(7) pines con posición y sin posición pasan');
select throws_ok($$
  insert into public.dungeon_pins (world_id, room_id, dx, dy, kind)
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.rid(4), 3, 0, 'loot')
$$, '23514', null, '(7) un pin con dx >= w falla');
select throws_ok($$
  insert into public.dungeon_pins (world_id, room_id, dx, dy, kind)
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.rid(4), 0, 3, 'loot')
$$, '23514', null, '(7) un pin con dy >= h falla');
select throws_ok($$
  insert into public.dungeon_pins (world_id, room_id, dx, kind)
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.rid(4), 1, 'loot')
$$, '23514', null, '(7) un pin con dx sin dy falla');
select throws_ok($$update public.dungeon_pins set dx = 5 where id = pg_temp.pid(3)$$,
  '23514', null, '(7) mover un pin afuera de su sala falla');
select lives_ok($$update public.dungeon_rooms set w = 2, h = 2 where id = pg_temp.rid(4)$$,
  '(7) se puede achicar una sala con pines');
select is((select dx is null and dy is null from public.dungeon_pins where id = pg_temp.pid(2)), true,
  '(7) achicar la sala deja sin posición al pin que quedó afuera');
select is((select dx || ',' || dy from public.dungeon_pins where id = pg_temp.pid(3)), '0,0',
  '(7) y no toca al que sigue adentro');

-- ── (8) Escaleras y destinos ─────────────────────────────────────────────
select lives_ok($$
  insert into public.dungeon_pins (id, world_id, room_id, kind, target_floor_id) values
    (pg_temp.pid(5), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(4), 'stairs', pg_temp.fid(3));
  insert into public.dungeon_pins (id, world_id, room_id, kind, target_page_id) values
    (pg_temp.pid(6), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(4), 'note',
     'f9000000-0000-0000-0000-000000000003');
$$, '(8) una escalera a un piso de la misma mazmorra y una nota con página pasan');
select throws_ok($$
  insert into public.dungeon_pins (world_id, room_id, kind, target_floor_id)
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.rid(4), 'enemy', pg_temp.fid(3))
$$, '23514', null, '(8) target_floor_id con kind distinto de stairs falla');
select throws_ok($$
  insert into public.dungeon_pins (world_id, room_id, kind, target_floor_id)
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.rid(4), 'stairs', pg_temp.fid(9))
$$, '23514', null, '(8) una escalera hacia un piso de otra mazmorra falla');
select throws_ok($$update public.dungeon_pins set target_floor_id = pg_temp.fid(9) where id = pg_temp.pid(5)$$,
  '23514', null, '(8) cambiar el destino a un piso de otra mazmorra falla');
select lives_ok($$delete from public.dungeon_floors where id = pg_temp.fid(3)$$, '(8) se puede borrar el piso destino');
select is((select target_floor_id from public.dungeon_pins where id = pg_temp.pid(5)), null,
  '(8) borrar el piso destino deja target_floor_id nulo (el pin sigue)');
select lives_ok($$delete from public.pages where id = 'f9000000-0000-0000-0000-000000000003'$$,
  '(8) se puede borrar la página destino');
select is((select count(*) from public.dungeon_pins where id = pg_temp.pid(6) and target_page_id is null), 1::bigint,
  '(8) borrar la página destino deja target_page_id nulo (el pin sigue)');

-- ── (9) Límites ──────────────────────────────────────────────────────────
select lives_ok($$
  insert into public.dungeons (id, world_id, name) values
    (pg_temp.did(3), 'a0000000-0000-0000-0000-000000000000', 'Veinte pisos'),
    (pg_temp.did(4), 'a0000000-0000-0000-0000-000000000000', 'Límites');
  insert into public.dungeon_floors (world_id, dungeon_id, name, position, cols, rows)
  select 'a0000000-0000-0000-0000-000000000000', pg_temp.did(3), 'Piso ' || i, 'a' || lpad(i::text, 3, '0'), 5, 5
  from generate_series(1, 20) i;
$$, '(9) una mazmorra admite 20 pisos');
select throws_ok($$
  insert into public.dungeon_floors (world_id, dungeon_id, name, position, cols, rows)
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.did(3), 'Piso 21', 'b000', 5, 5)
$$, '23514', null, '(9) el piso 21 falla');

select lives_ok($$
  insert into public.dungeon_floors (id, world_id, dungeon_id, name, position, cols, rows) values
    (pg_temp.fid(10), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(4), 'Salas', 'a0', 60, 60),
    (pg_temp.fid(11), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(4), 'Puertas', 'a1', 60, 60),
    (pg_temp.fid(12), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(4), 'Pines', 'a2', 10, 8);
  insert into public.dungeon_rooms (world_id, floor_id, x, y, w, h)
  select 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(10), i % 60, i / 60, 1, 1
  from generate_series(0, 199) i;
$$, '(9) un piso admite 200 salas');
select throws_ok($$
  insert into public.dungeon_rooms (world_id, floor_id, x, y, w, h)
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.fid(10), 59, 59, 1, 1)
$$, '23514', null, '(9) la sala 201 falla');

-- diez tiras verticales de 1 × 60: nueve bordes de 60 casillas = 540 puertas posibles
select lives_ok($$
  insert into public.dungeon_rooms (world_id, floor_id, x, y, w, h)
  select 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(11), i, 0, 1, 60 from generate_series(0, 9) i;
  insert into public.dungeon_doors (world_id, floor_id, x, y, side)
  select 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(11), x, y, 'w'
  from generate_series(1, 9) x, generate_series(0, 59) y order by y, x limit 400;
$$, '(9) un piso admite 400 puertas');
select throws_ok($$
  insert into public.dungeon_doors (world_id, floor_id, x, y, side)
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.fid(11), 9, 59, 'w')
$$, '23514', null, '(9) la puerta 401 falla');

select lives_ok($$
  insert into public.dungeon_rooms (id, world_id, floor_id, x, y, w, h)
  values (pg_temp.rid(300), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(12), 0, 0, 3, 3);
  insert into public.dungeon_pins (world_id, room_id, dx, dy, kind)
  select 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(300), 0, 0, 'loot' from generate_series(1, 40);
$$, '(9) una sala admite 40 pines');
select throws_ok($$
  insert into public.dungeon_pins (world_id, room_id, kind)
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.rid(300), 'note')
$$, '23514', null, '(9) el pin 41 falla');

-- ── (10) Achicar la grilla no puede dejar salas afuera ───────────────────
select throws_ok($$update public.dungeon_floors set cols = 7 where id = pg_temp.fid(1)$$,
  '23514', null, '(10) achicar cols dejando una sala afuera falla');
select throws_ok($$update public.dungeon_floors set rows = 4 where id = pg_temp.fid(1)$$,
  '23514', null, '(10) achicar rows dejando una sala afuera falla');
select is((select count(*) from public.dungeon_rooms where floor_id = pg_temp.fid(1)), 3::bigint,
  '(10) la falla no borró ninguna sala');
select lives_ok($$update public.dungeon_floors set cols = 8 where id = pg_temp.fid(1)$$,
  '(10) achicar la grilla sin dejar salas afuera pasa');

-- ── (11) replace_floor_content ───────────────────────────────────────────
select lives_ok($$
  select public.replace_floor_content(pg_temp.fid(1),
    '[{"x":0,"y":0,"w":2,"h":2,"name":"A","room_type":"boss"},{"x":2,"y":0,"w":2,"h":2,"name":"B"}]'::jsonb,
    '[{"x":2,"y":0,"side":"w","kind":"locked"}]'::jsonb)
$$, '(11) el GM reemplaza el contenido de un piso');
select is((select array_agg(name order by x) from public.dungeon_rooms where floor_id = pg_temp.fid(1)),
  array['A', 'B'], '(11) las salas nuevas reemplazaron a las viejas');
select is((select room_type from public.dungeon_rooms where floor_id = pg_temp.fid(1) and name = 'A'), 'boss',
  '(11) conserva el tipo de sala');
select is((select room_type from public.dungeon_rooms where floor_id = pg_temp.fid(1) and name = 'B'), 'chamber',
  '(11) el tipo de sala omitido es «chamber»');
select is((select kind from public.dungeon_doors where floor_id = pg_temp.fid(1)), 'locked',
  '(11) la puerta nueva reemplazó a las viejas');
select is((select count(*) from public.dungeon_pins p join public.dungeon_rooms r on r.id = p.room_id
           where r.floor_id = pg_temp.fid(1)), 0::bigint, '(11) los pines del piso se fueron con sus salas');
select is((select count(*) from public.dungeon_rooms where floor_id = pg_temp.fid(2)), 1::bigint,
  '(11) las salas de otro piso quedan intactas');
select is((select count(*) from public.dungeon_pins p join public.dungeon_rooms r on r.id = p.room_id
           where r.floor_id = pg_temp.fid(2)), 5::bigint, '(11) y sus pines también');
select throws_ok($$
  select public.replace_floor_content(pg_temp.fid(1),
    '[{"x":0,"y":0,"w":2,"h":2,"name":"X"},{"x":1,"y":1,"w":2,"h":2,"name":"Y"}]'::jsonb, '[]'::jsonb)
$$, '23P01', null, '(11) un lote con salas superpuestas falla');
select throws_ok($$
  select public.replace_floor_content(pg_temp.fid(1),
    '[{"x":0,"y":0,"w":2,"h":2,"name":"X"}]'::jsonb, '[{"x":1,"y":0,"side":"w"}]'::jsonb)
$$, '23514', null, '(11) un lote con una puerta inválida falla');
select throws_ok($$
  select public.replace_floor_content(pg_temp.fid(1),
    '[{"x":7,"y":0,"w":2,"h":2,"name":"X"}]'::jsonb, '[]'::jsonb)
$$, '23514', null, '(11) un lote con una sala fuera de la grilla falla');
select is((select array_agg(name order by x) from public.dungeon_rooms where floor_id = pg_temp.fid(1)),
  array['A', 'B'], '(11) atómico: tras las fallas el piso quedó como estaba (salas)');
select is((select count(*) from public.dungeon_doors where floor_id = pg_temp.fid(1)), 1::bigint,
  '(11) atómico: y las puertas también');

select pg_temp.as_ana();
select throws_ok($$select public.replace_floor_content(pg_temp.fid(1), '[]'::jsonb, '[]'::jsonb)$$,
  '42501', null, '(11) Ana no puede reemplazar el contenido de un piso');
select pg_temp.as_bruno();
select throws_ok($$select public.replace_floor_content(pg_temp.fid(1), '[]'::jsonb, '[]'::jsonb)$$,
  '42501', null, '(11) Bruno tampoco');
select pg_temp.as_gm();
select throws_ok($$select public.replace_floor_content('db000000-0000-0000-0000-00000000ffff', '[]'::jsonb, '[]'::jsonb)$$,
  '42501', null, '(11) un piso que no existe responde igual que uno ajeno');
select pg_temp.as_anon();
select throws_ok($$select public.replace_floor_content(pg_temp.fid(1), '[]'::jsonb, '[]'::jsonb)$$,
  '42501', null, '(11) un anónimo no puede ejecutar la función');
select pg_temp.as_gm();

-- ── (12) Borrar la mazmorra borra todo en cascada ────────────────────────
select lives_ok($$delete from public.dungeons where id = pg_temp.did(1)$$, '(12) el GM borra la mazmorra');
select is((select count(*) from public.dungeon_floors where dungeon_id = pg_temp.did(1)), 0::bigint,
  '(12) se fueron sus pisos');
select is((select count(*) from public.dungeon_rooms where floor_id in (pg_temp.fid(1), pg_temp.fid(2))), 0::bigint,
  '(12) se fueron sus salas');
select is((select count(*) from public.dungeon_doors where floor_id in (pg_temp.fid(1), pg_temp.fid(2))), 0::bigint,
  '(12) se fueron sus puertas');
select is((select count(*) from public.dungeon_pins where room_id in (pg_temp.rid(1), pg_temp.rid(4))), 0::bigint,
  '(12) se fueron sus pines');
select is((select count(*) from public.dungeon_floors where id = pg_temp.fid(9)), 1::bigint,
  '(12) la otra mazmorra queda intacta');

-- ── (13) La página asociada es del mismo mundo ───────────────────────────
select throws_ok($$
  insert into public.dungeons (world_id, name, page_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Mal', 'f9000000-0000-0000-0000-000000000002')
$$, '23503', null, '(13) page_id de otro mundo falla');
select lives_ok($$
  insert into public.dungeons (id, world_id, name, page_id)
  values (pg_temp.did(5), 'a0000000-0000-0000-0000-000000000000', 'Con página', 'f9000000-0000-0000-0000-000000000004')
$$, '(13) page_id del mismo mundo pasa');
select lives_ok($$delete from public.pages where id = 'f9000000-0000-0000-0000-000000000004'$$,
  '(13) se puede borrar la página asociada');
select is((select page_id from public.dungeons where id = pg_temp.did(5)), null,
  '(13) borrar la página deja page_id nulo (la mazmorra sigue)');

-- ── (14) Las columnas padre no cambian (no se mueve una fila a otro padre) ──
select lives_ok($$
  insert into public.dungeon_rooms (id, world_id, floor_id, x, y, w, h)
  values (pg_temp.rid(400), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(9), 0, 0, 2, 2)
$$, '(14) una sala en el piso de la otra mazmorra');
select throws_ok($$update public.dungeon_floors set dungeon_id = pg_temp.did(5) where id = pg_temp.fid(9)$$,
  '23514', null, '(14) un piso no cambia de mazmorra');
select throws_ok($$update public.dungeon_rooms set floor_id = pg_temp.fid(10) where id = pg_temp.rid(400)$$,
  '23514', null, '(14) una sala no cambia de piso');
select throws_ok($$update public.dungeon_doors set floor_id = pg_temp.fid(10) where floor_id = pg_temp.fid(11)$$,
  '23514', null, '(14) una puerta no cambia de piso');
select throws_ok($$update public.dungeon_pins set room_id = pg_temp.rid(400) where room_id = pg_temp.rid(300)$$,
  '23514', null, '(14) un pin no cambia de sala');
select throws_ok($$update public.dungeons set world_id = 'a1000000-0000-0000-0000-000000000000' where id = pg_temp.did(5)$$,
  '23514', null, '(14) una mazmorra no cambia de mundo');
select throws_ok($$update public.dungeon_floors set world_id = 'a1000000-0000-0000-0000-000000000000' where id = pg_temp.fid(9)$$,
  '23514', null, '(14) un piso no cambia de mundo');
select throws_ok($$update public.dungeon_rooms set world_id = 'a1000000-0000-0000-0000-000000000000' where id = pg_temp.rid(400)$$,
  '23514', null, '(14) una sala no cambia de mundo');
select throws_ok($$update public.dungeon_doors set world_id = 'a1000000-0000-0000-0000-000000000000' where floor_id = pg_temp.fid(11)$$,
  '23514', null, '(14) una puerta no cambia de mundo');
select throws_ok($$update public.dungeon_pins set world_id = 'a1000000-0000-0000-0000-000000000000' where room_id = pg_temp.rid(300)$$,
  '23514', null, '(14) un pin no cambia de mundo');
select throws_ok($$select public.dungeon_door_is_valid(pg_temp.fid(11), 1, 0, 'w')$$,
  '42501', null, '(14) un usuario no puede ejecutar a mano una función auxiliar');

select * from finish();
rollback;
