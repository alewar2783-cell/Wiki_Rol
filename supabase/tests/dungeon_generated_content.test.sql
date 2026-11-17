-- Tests pgTAP de Mazmorras 1b (contenido generado): replace_floor_content con las claves nuevas por sala
-- (peligro, luz, medidas, textos y pines) y replace_room_content (el contenido de UNA sala).
--
-- Mundo Eldoria con el GM, Ana (jugadora, miembro) y Bruno (de afuera). Ana además es GM de su propio mundo
-- («Mundo de Ana»), que sirve de sala ajena para el GM. Todo se prueba con la identidad real (rol authenticated).
begin;
select plan(59);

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

-- ids legibles: mazmorras ea…, pisos eb…, salas ec…
create function pg_temp.did(p_n int) returns uuid language sql as $$ select ('ea000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.fid(p_n int) returns uuid language sql as $$ select ('eb000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.rid(p_n int) returns uuid language sql as $$ select ('ec000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;

-- un arreglo de n pines sin lugar fijo (para probar el tope de 40 por sala)
create function pg_temp.pins_json(p_n int) returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object('dx', null, 'dy', null, 'kind', 'loot', 'label', 'Pin ' || i,
                                               'quantity', 1, 'notes', '')), '[]'::jsonb)
  from generate_series(1, p_n) as i;
$$;

-- ── Mundos, mazmorras y salas ────────────────────────────────────────────
insert into public.worlds (id, name, slug, owner_id) values
  ('ae000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-dgen', '11111111-1111-1111-1111-111111111111'),
  ('ae100000-0000-0000-0000-000000000000', 'Mundo de Ana', 'ana-dgen', '22222222-2222-2222-2222-222222222222');
insert into public.world_members (world_id, user_id) values
  ('ae000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');

select pg_temp.as_gm();
select lives_ok($$
  insert into public.dungeons (id, world_id, name) values
    (pg_temp.did(1), 'ae000000-0000-0000-0000-000000000000', 'Cripta');
  insert into public.dungeon_floors (id, world_id, dungeon_id, name, position, cols, rows) values
    (pg_temp.fid(1), 'ae000000-0000-0000-0000-000000000000', pg_temp.did(1), 'Planta baja', 'a0', 10, 8);
  insert into public.dungeon_rooms (id, world_id, floor_id, x, y, w, h, name, room_type, gm_notes) values
    (pg_temp.rid(1), 'ae000000-0000-0000-0000-000000000000', pg_temp.fid(1), 0, 0, 3, 3, 'Entrada', 'entrance', 'Notas'),
    (pg_temp.rid(2), 'ae000000-0000-0000-0000-000000000000', pg_temp.fid(1), 5, 0, 2, 2, 'Cámara', 'chamber', '');
  insert into public.dungeon_pins (world_id, room_id, dx, dy, kind, label) values
    ('ae000000-0000-0000-0000-000000000000', pg_temp.rid(1), 1, 1, 'enemy', 'Viejo');
$$, '(0) el GM arma una mazmorra con dos salas y un pin');

-- la sala de otro mundo (el GM de Eldoria no es GM de ese mundo)
select pg_temp.as_admin();
insert into public.dungeons (id, world_id, name) values
  (pg_temp.did(2), 'ae100000-0000-0000-0000-000000000000', 'De Ana');
insert into public.dungeon_floors (id, world_id, dungeon_id, name, position, cols, rows) values
  (pg_temp.fid(2), 'ae100000-0000-0000-0000-000000000000', pg_temp.did(2), 'Piso', 'a0', 10, 8);
insert into public.dungeon_rooms (id, world_id, floor_id, x, y, w, h, name) values
  (pg_temp.rid(9), 'ae100000-0000-0000-0000-000000000000', pg_temp.fid(2), 0, 0, 3, 3, 'Ajena');

-- ── (1) replace_floor_content con las claves nuevas ──────────────────────
select pg_temp.as_gm();
select lives_ok($$
  select public.replace_floor_content(pg_temp.fid(1),
    '[{"x":0,"y":0,"w":3,"h":3,"name":"A","room_type":"boss","danger":"deadly","light":"dark",
       "length_text":"4,5 m","width_text":"4,5 m","height_text":"6 m",
       "read_aloud":"Se oye un latido.","description":"Una cripta mayor.",
       "pins":[{"dx":1,"dy":2,"kind":"enemy","label":"Señor","quantity":1,"notes":"El jefe"},
               {"dx":null,"dy":null,"kind":"loot","label":"Cofre","quantity":3,"notes":""}]},
      {"x":4,"y":0,"w":2,"h":2,"name":"B"}]'::jsonb,
    '[]'::jsonb)
$$, '(1) el GM reemplaza un piso con contenido generado');
select is((select danger || '/' || light from public.dungeon_rooms where floor_id = pg_temp.fid(1) and name = 'A'),
  'deadly/dark', '(1) guarda el peligro y la luz');
select is((select length_text || '|' || width_text || '|' || height_text
           from public.dungeon_rooms where floor_id = pg_temp.fid(1) and name = 'A'),
  '4,5 m|4,5 m|6 m', '(1) guarda las medidas');
select is((select read_aloud || '|' || description from public.dungeon_rooms where floor_id = pg_temp.fid(1) and name = 'A'),
  'Se oye un latido.|Una cripta mayor.', '(1) guarda el texto para leer y la descripción');
select is((select room_type from public.dungeon_rooms where floor_id = pg_temp.fid(1) and name = 'A'), 'boss',
  '(1) conserva el tipo de sala');
select is((select count(*) from public.dungeon_pins p join public.dungeon_rooms r on r.id = p.room_id
           where r.floor_id = pg_temp.fid(1) and r.name = 'A'), 2::bigint, '(1) crea los pines de la sala');
select is((select p.dx || ',' || p.dy || ',' || p.quantity || ',' || p.notes
           from public.dungeon_pins p join public.dungeon_rooms r on r.id = p.room_id
           where r.floor_id = pg_temp.fid(1) and p.label = 'Señor'), '1,2,1,El jefe',
  '(1) un pin con lugar guarda su posición, cantidad y notas');
select ok((select p.dx is null and p.dy is null and p.quantity = 3
           from public.dungeon_pins p join public.dungeon_rooms r on r.id = p.room_id
           where r.floor_id = pg_temp.fid(1) and p.label = 'Cofre'), '(1) un pin sin lugar fijo queda con dx y dy nulos');
select is((select danger || '/' || light || '/' || length_text || '/' || read_aloud || '/' || description
           from public.dungeon_rooms where floor_id = pg_temp.fid(1) and name = 'B'),
  'safe/dim///', '(1) una sala sin las claves nuevas queda con los valores de siempre');
select is((select count(*) from public.dungeon_pins p join public.dungeon_rooms r on r.id = p.room_id
           where r.floor_id = pg_temp.fid(1) and r.name = 'B'), 0::bigint, '(1) y sin pines');
select is((select count(*) from public.dungeon_pins where label = 'Viejo'), 0::bigint,
  '(1) los pines viejos se fueron con las salas viejas');

-- Con 40 pines pasa
select lives_ok($$
  select public.replace_floor_content(pg_temp.fid(1),
    jsonb_build_array(jsonb_build_object('x', 0, 'y', 0, 'w', 3, 'h', 3, 'name', 'Llena', 'pins', pg_temp.pins_json(40))),
    '[]'::jsonb)
$$, '(1) una sala con 40 pines pasa');
select is((select count(*) from public.dungeon_pins p join public.dungeon_rooms r on r.id = p.room_id
           where r.floor_id = pg_temp.fid(1)), 40::bigint, '(1) los 40 pines quedaron');

-- ── (2) replace_floor_content: valores inválidos no cambian nada ─────────
select lives_ok($$
  select public.replace_floor_content(pg_temp.fid(1),
    '[{"x":0,"y":0,"w":3,"h":3,"name":"Base","description":"Estable",
       "pins":[{"dx":0,"dy":0,"kind":"note","label":"Uno","quantity":1,"notes":""}]}]'::jsonb, '[]'::jsonb)
$$, '(2) se deja un piso conocido');
select throws_ok($$
  select public.replace_floor_content(pg_temp.fid(1),
    '[{"x":0,"y":0,"w":3,"h":3,"name":"X","danger":"x"}]'::jsonb, '[]'::jsonb)
$$, '23514', null, '(2) un peligro desconocido falla');
select throws_ok($$
  select public.replace_floor_content(pg_temp.fid(1),
    '[{"x":0,"y":0,"w":3,"h":3,"name":"X","light":"x"}]'::jsonb, '[]'::jsonb)
$$, '23514', null, '(2) una luz desconocida falla');
select throws_ok($$
  select public.replace_floor_content(pg_temp.fid(1),
    '[{"x":0,"y":0,"w":3,"h":3,"name":"X","length_text":"123456789012345678901"}]'::jsonb, '[]'::jsonb)
$$, '23514', null, '(2) una medida de más de 20 caracteres falla');
select throws_ok($$
  select public.replace_floor_content(pg_temp.fid(1),
    jsonb_build_array(jsonb_build_object('x', 0, 'y', 0, 'w', 3, 'h', 3, 'pins', pg_temp.pins_json(41))), '[]'::jsonb)
$$, '23514', null, '(2) una sala con 41 pines falla');
select throws_ok($$
  select public.replace_floor_content(pg_temp.fid(1),
    '[{"x":0,"y":0,"w":3,"h":3,"pins":[{"dx":null,"dy":null,"kind":"loot","label":"L","quantity":0,"notes":""}]}]'::jsonb,
    '[]'::jsonb)
$$, '23514', null, '(2) un pin de cantidad 0 falla');
select throws_ok($$
  select public.replace_floor_content(pg_temp.fid(1),
    '[{"x":0,"y":0,"w":3,"h":3,"pins":[{"dx":null,"dy":null,"kind":"loot","label":"L","quantity":1000,"notes":""}]}]'::jsonb,
    '[]'::jsonb)
$$, '23514', null, '(2) un pin de cantidad 1000 falla');
select throws_ok($$
  select public.replace_floor_content(pg_temp.fid(1),
    '[{"x":0,"y":0,"w":3,"h":3,"pins":[{"dx":3,"dy":0,"kind":"loot","label":"L","quantity":1,"notes":""}]}]'::jsonb,
    '[]'::jsonb)
$$, '23514', null, '(2) un pin fuera de su sala falla');
select throws_ok($$
  select public.replace_floor_content(pg_temp.fid(1),
    '[{"x":0,"y":0,"w":3,"h":3,"pins":[{"dx":1,"dy":null,"kind":"loot","label":"L","quantity":1,"notes":""}]}]'::jsonb,
    '[]'::jsonb)
$$, '23514', null, '(2) un pin con dx pero sin dy falla');
select throws_ok($$
  select public.replace_floor_content(pg_temp.fid(1),
    '[{"x":0,"y":0,"w":3,"h":3,"pins":[{"dx":null,"dy":null,"kind":"zzz","label":"L","quantity":1,"notes":""}]}]'::jsonb,
    '[]'::jsonb)
$$, '23514', null, '(2) un tipo de pin desconocido falla');
select is((select name || '/' || description from public.dungeon_rooms where floor_id = pg_temp.fid(1)), 'Base/Estable',
  '(2) atómico: tras las fallas el piso quedó como estaba (sala)');
select is((select count(*) from public.dungeon_pins p join public.dungeon_rooms r on r.id = p.room_id
           where r.floor_id = pg_temp.fid(1) and p.label = 'Uno'), 1::bigint, '(2) atómico: y el pin también');

-- ── (3) replace_floor_content: permisos ──────────────────────────────────
select pg_temp.as_ana();
select throws_ok($$
  select public.replace_floor_content(pg_temp.fid(1),
    '[{"x":0,"y":0,"w":2,"h":2,"description":"Intruso"}]'::jsonb, '[]'::jsonb)
$$, '42501', null, '(3) Ana no puede reemplazar un piso con contenido');
select pg_temp.as_bruno();
select throws_ok($$
  select public.replace_floor_content(pg_temp.fid(1),
    '[{"x":0,"y":0,"w":2,"h":2,"description":"Intruso"}]'::jsonb, '[]'::jsonb)
$$, '42501', null, '(3) Bruno tampoco');

-- ── (4) replace_room_content ─────────────────────────────────────────────
select pg_temp.as_gm();
select is((select prosecdef from pg_proc where proname = 'replace_room_content'), false,
  '(4) replace_room_content es security invoker');
select is((select prosecdef from pg_proc where proname = 'replace_floor_content'), false,
  '(4) replace_floor_content sigue siendo security invoker');
select lives_ok($$
  update public.dungeon_rooms set gm_notes = 'Mis notas', name = 'Mi sala', room_type = 'other', x = 1, y = 1, w = 4, h = 3
  where id = (select id from public.dungeon_rooms where floor_id = pg_temp.fid(1) limit 1)
$$, '(4) el GM prepara una sala con nombre, notas y rectángulo propios');
select lives_ok($$
  select public.replace_room_content(
    (select id from public.dungeon_rooms where floor_id = pg_temp.fid(1)),
    '{"danger":"high","light":"lit","length_text":"6 m","width_text":"4,5 m","height_text":"3 m",
      "read_aloud":"Hay eco.","description":"Una sala nueva.",
      "pins":[{"dx":3,"dy":2,"kind":"trap","label":"Placa","quantity":1,"notes":"Cuidado"},
              {"dx":null,"dy":null,"kind":"npc","label":"Ermitaño","quantity":1,"notes":""}]}'::jsonb)
$$, '(4) el GM reemplaza el contenido de una sala');
select is((select danger || '/' || light || '/' || length_text || '/' || width_text || '/' || height_text
           from public.dungeon_rooms where floor_id = pg_temp.fid(1)),
  'high/lit/6 m/4,5 m/3 m', '(4) cambia peligro, luz y medidas');
select is((select read_aloud || '|' || description from public.dungeon_rooms where floor_id = pg_temp.fid(1)),
  'Hay eco.|Una sala nueva.', '(4) cambia el texto para leer y la descripción');
select is((select name || '/' || room_type || '/' || gm_notes || '/' || x || ',' || y || ',' || w || ',' || h
           from public.dungeon_rooms where floor_id = pg_temp.fid(1)),
  'Mi sala/other/Mis notas/1,1,4,3', '(4) no toca el nombre, el tipo, las notas del GM ni el rectángulo');
select is((select string_agg(label, ',' order by label) from public.dungeon_pins
           where room_id = (select id from public.dungeon_rooms where floor_id = pg_temp.fid(1))),
  'Ermitaño,Placa', '(4) los pines viejos se reemplazaron por los nuevos');
select is((select dx || ',' || dy from public.dungeon_pins where label = 'Placa'), '3,2',
  '(4) el pin nuevo guarda su posición');

-- claves ausentes: los campos que no vienen se quedan como estaban; sin «pins» no se tocan los pines
select lives_ok($$
  select public.replace_room_content(
    (select id from public.dungeon_rooms where floor_id = pg_temp.fid(1)), '{"danger":"low"}'::jsonb)
$$, '(4) un contenido parcial pasa');
select is((select danger || '/' || light || '/' || description from public.dungeon_rooms where floor_id = pg_temp.fid(1)),
  'low/lit/Una sala nueva.', '(4) lo que no vino quedó como estaba');
select is((select count(*) from public.dungeon_pins
           where room_id = (select id from public.dungeon_rooms where floor_id = pg_temp.fid(1))), 2::bigint,
  '(4) sin la clave «pins» los pines no se tocan');

-- pins vacío: borra todos
select lives_ok($$
  select public.replace_room_content(
    (select id from public.dungeon_rooms where floor_id = pg_temp.fid(1)), '{"pins":[]}'::jsonb)
$$, '(4) con «pins» vacío pasa');
select is((select count(*) from public.dungeon_pins
           where room_id = (select id from public.dungeon_rooms where floor_id = pg_temp.fid(1))), 0::bigint,
  '(4) «pins» vacío deja la sala sin pines');

-- 40 pines pasan
select lives_ok($$
  select public.replace_room_content(
    (select id from public.dungeon_rooms where floor_id = pg_temp.fid(1)),
    jsonb_build_object('pins', pg_temp.pins_json(40)))
$$, '(4) 40 pines pasan');

-- ── (5) replace_room_content: valores inválidos no cambian nada ──────────
select lives_ok($$
  select public.replace_room_content(
    (select id from public.dungeon_rooms where floor_id = pg_temp.fid(1)),
    '{"description":"Estable","pins":[{"dx":0,"dy":0,"kind":"note","label":"Uno","quantity":1,"notes":""}]}'::jsonb)
$$, '(5) se deja una sala conocida');
select throws_ok($$
  select public.replace_room_content(
    (select id from public.dungeon_rooms where floor_id = pg_temp.fid(1)), '{"description":"Rota","danger":"x"}'::jsonb)
$$, '23514', null, '(5) un peligro desconocido falla');
select throws_ok($$
  select public.replace_room_content(
    (select id from public.dungeon_rooms where floor_id = pg_temp.fid(1)), '{"description":"Rota","light":"x"}'::jsonb)
$$, '23514', null, '(5) una luz desconocida falla');
select throws_ok($$
  select public.replace_room_content(
    (select id from public.dungeon_rooms where floor_id = pg_temp.fid(1)),
    jsonb_build_object('description', 'Rota', 'pins', pg_temp.pins_json(41)))
$$, '23514', null, '(5) 41 pines fallan');
select throws_ok($$
  select public.replace_room_content(
    (select id from public.dungeon_rooms where floor_id = pg_temp.fid(1)),
    '{"description":"Rota","pins":[{"dx":null,"dy":null,"kind":"loot","label":"L","quantity":0,"notes":""}]}'::jsonb)
$$, '23514', null, '(5) un pin de cantidad 0 falla');
select throws_ok($$
  select public.replace_room_content(
    (select id from public.dungeon_rooms where floor_id = pg_temp.fid(1)),
    '{"description":"Rota","pins":[{"dx":4,"dy":0,"kind":"loot","label":"L","quantity":1,"notes":""}]}'::jsonb)
$$, '23514', null, '(5) un pin fuera de la sala falla (la sala mide 4 de ancho)');
select is((select description from public.dungeon_rooms where floor_id = pg_temp.fid(1)), 'Estable',
  '(5) atómico: la descripción quedó como estaba');
select is((select string_agg(label, ',') from public.dungeon_pins
           where room_id = (select id from public.dungeon_rooms where floor_id = pg_temp.fid(1))), 'Uno',
  '(5) atómico: y los pines también');

-- ── (6) replace_room_content: permisos ───────────────────────────────────
select throws_ok($$select public.replace_room_content(pg_temp.rid(9), '{"description":"Ajeno"}'::jsonb)$$,
  '42501', null, '(6) el GM no puede tocar una sala de un mundo ajeno');
select throws_ok($$select public.replace_room_content('ec000000-0000-0000-0000-00000000ffff', '{}'::jsonb)$$,
  '42501', null, '(6) una sala que no existe responde igual que una ajena');

select pg_temp.as_ana();
select throws_ok($$
  select public.replace_room_content((select id from public.dungeon_rooms where id <> pg_temp.rid(9) limit 1), '{"description":"Intruso"}'::jsonb)
$$, '42501', null, '(6) Ana (jugadora) no puede reemplazar el contenido de una sala');
select throws_ok($$select public.replace_room_content(
  (select r.id from public.dungeon_rooms r where r.floor_id = pg_temp.fid(1) limit 1), '{}'::jsonb)$$,
  '42501', null, '(6) Ana tampoco la encuentra: no ve la sala');
select pg_temp.as_bruno();
select throws_ok($$select public.replace_room_content('ec000000-0000-0000-0000-000000000001', '{}'::jsonb)$$,
  '42501', null, '(6) Bruno tampoco');
select pg_temp.as_anon();
select throws_ok($$select public.replace_room_content('ec000000-0000-0000-0000-000000000001', '{}'::jsonb)$$,
  '42501', null, '(6) un anónimo no puede ejecutar la función');

select pg_temp.as_admin();
select is((select description from public.dungeon_rooms where id = pg_temp.rid(9)), '',
  '(6) la sala ajena quedó intacta');
select is((select count(*) from public.dungeon_rooms where floor_id = pg_temp.fid(1) and description = 'Intruso'), 0::bigint,
  '(6) ningún intento no autorizado cambió nada');

select * from finish();
rollback;
