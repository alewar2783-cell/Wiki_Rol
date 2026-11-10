-- Tests pgTAP de F8b (Mapas): tablas maps / map_layers / map_pins, visibilidad en cadena
-- (mapa → capa → pin, o mapa → pin si no tiene capa), permisos, reglas de la base y map_visibility_info.
--
-- Mundo Eldoria con la campaña Norte y dos partidas: Los Lobos (Ana) y Los Cuervos (Bruno).
-- Todo lo del GM nace oculto (R-06). Las comprobaciones de «lo que ve Ana» usan la identidad
-- real (rol authenticated), así que cuentan las políticas y los permisos por columna.
begin;
select plan(100);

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

-- ids legibles: mapas b1…, capas b2…, pines b3…, archivos c0…
create function pg_temp.mid(p_n int) returns uuid language sql as $$ select ('b1000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.lid(p_n int) returns uuid language sql as $$ select ('b2000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.pid(p_n int) returns uuid language sql as $$ select ('b3000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.aid(p_n int) returns uuid language sql as $$ select ('c0000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;

-- cuántas filas toca una sentencia (para probar que un jugador no cambia nada sin que dé error)
create function pg_temp.changed(p_sql text) returns int language plpgsql as $$
declare n int;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- cuántas filas de cada tabla ve quien llama (solo las de este mundo)
create function pg_temp.n_maps() returns int language sql as $$
  select count(*)::int from public.maps where world_id = 'a0000000-0000-0000-0000-000000000000'; $$;
create function pg_temp.n_layers() returns int language sql as $$
  select count(*)::int from public.map_layers where world_id = 'a0000000-0000-0000-0000-000000000000'; $$;
create function pg_temp.n_pins() returns int language sql as $$
  select count(*)::int from public.map_pins where world_id = 'a0000000-0000-0000-0000-000000000000'; $$;
-- (mapa, capas, pines) como texto, de un mapa
create function pg_temp.seen(p_map uuid) returns text language sql as $$
  select (select count(*) from public.maps where id = p_map) || '/'
      || (select count(*) from public.map_layers where map_id = p_map) || '/'
      || (select count(*) from public.map_pins where map_id = p_map);
$$;
-- visibilidad efectiva de una fila (solo se lee como admin: los jugadores y el GM no tienen la columna)
create function pg_temp.eff(p_table text, p_id uuid) returns text language plpgsql as $$
declare v text;
begin
  execute format('select eff_visibility || coalesce(''/'' || array_length(eff_visible_to, 1), '''') from public.%I where id = $1', p_table)
    into v using p_id;
  return v;
end;
$$;

-- ── Mundo, campaña, partidas y participaciones ───────────────────────────
insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-maps', '11111111-1111-1111-1111-111111111111'),
  ('a1000000-0000-0000-0000-000000000000', 'Otro', 'otro-maps', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte'),
  ('c9000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000', 'Ajena');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Cuervos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333'),
  ('e3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork II', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');

-- Archivos: 1 = imagen base de 1000×800 · 2 = imagen de capa · 3 = de OTRO mundo · 5 = sin medidas
insert into public.assets (id, world_id, storage_path, kind, mime, size_bytes, width, height) values
  (pg_temp.aid(1), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/m1.webp', 'map', 'image/webp', 100, 1000, 800),
  (pg_temp.aid(2), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/m2.webp', 'image', 'image/webp', 100, 1000, 800),
  (pg_temp.aid(3), 'a1000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000/m3.webp', 'map', 'image/webp', 100, 1000, 800),
  (pg_temp.aid(5), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/m5.webp', 'map', 'image/webp', 100, null, null);

insert into public.pages (id, world_id, title, visibility) values
  ('f9000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Reino', 'all'),
  ('f9000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000000', 'Ajena', 'all');
insert into public.expansions (id, world_id, name) values
  ('ee000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Mar Austral');

-- ── El GM arma un mapa con una capa y dos pines ──────────────────────────
select pg_temp.as_gm();
select lives_ok($$
  insert into public.maps (id, world_id, name, base_asset_id, width, height) values
    (pg_temp.mid(1), 'a0000000-0000-0000-0000-000000000000', 'Eldoria', pg_temp.aid(1), 1000, 800);
  insert into public.map_layers (id, world_id, map_id, name, asset_id) values
    (pg_temp.lid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.mid(1), 'Rutas', pg_temp.aid(2));
  insert into public.map_pins (id, world_id, map_id, layer_id, x, y, label) values
    (pg_temp.pid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.mid(1), pg_temp.lid(1), 100, 100, 'Torre'),
    (pg_temp.pid(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.mid(1), null, 200, 200, 'Posada');
$$, 'el GM crea un mapa con una capa y dos pines (uno sin capa)');
select is(pg_temp.seen(pg_temp.mid(1)), '1/1/2', 'el GM los ve todos');

select pg_temp.as_admin();
select is(pg_temp.eff('maps', pg_temp.mid(1)) || ',' || pg_temp.eff('map_layers', pg_temp.lid(1)) || ',' || pg_temp.eff('map_pins', pg_temp.pid(1)),
  'gm,gm,gm', 'todo nace oculto (visibilidad efectiva «gm»)');
select ok(exists (select 1 from public.audit_log where table_name = 'maps' and row_id = pg_temp.mid(1)::text),
  'crear un mapa queda en la auditoría');

-- ── (1) Un mapa recién creado: Ana no lo ve ──────────────────────────────
select pg_temp.as_ana();
select is(pg_temp.seen(pg_temp.mid(1)), '0/0/0', '(1) un mapa recién creado no lo ve Ana, ni sus capas ni sus pines');

-- ── (2) El GM lo pone «todos»: Ana ve el mapa, no sus capas ni pines (nacidos «gm») ──
select pg_temp.as_gm();
update public.maps set visibility = 'all' where id = pg_temp.mid(1);
select pg_temp.as_ana();
select is(pg_temp.seen(pg_temp.mid(1)), '1/0/0', '(2) Ana ve el mapa pero no sus capas ni pines ocultos');

-- ── (3) Capa «todos» visible; pin «todos» en esa capa, visible ───────────
select pg_temp.as_gm();
update public.map_layers set visibility = 'all' where id = pg_temp.lid(1);
select pg_temp.as_ana();
select is(pg_temp.seen(pg_temp.mid(1)), '1/1/0', '(3) la capa «todos» se ve; el pin sigue oculto');
select pg_temp.as_gm();
update public.map_pins set visibility = 'all' where id = pg_temp.pid(1);
select pg_temp.as_ana();
select is(pg_temp.seen(pg_temp.mid(1)), '1/1/1', '(3) el pin «todos» de una capa visible se ve');

-- ── (4) Cadena: capa «gm» en mapa «todos» → su pin «todos» NO lo ve Ana ──
select pg_temp.as_gm();
update public.map_layers set visibility = 'gm' where id = pg_temp.lid(1);
select pg_temp.as_ana();
select is(pg_temp.seen(pg_temp.mid(1)), '1/0/0', '(4) con la capa oculta, su pin «todos» tampoco se ve');
select pg_temp.as_admin();
select is(pg_temp.eff('map_pins', pg_temp.pid(1)), 'gm', '(4) y su visibilidad efectiva es «gm» (cascada capa → pin)');
select is((select visibility::text from public.map_pins where id = pg_temp.pid(1)), 'all',
  '(4) aunque lo que eligió el GM para el pin sigue siendo «todos»');
select pg_temp.as_gm();
update public.map_layers set visibility = 'all' where id = pg_temp.lid(1);
select pg_temp.as_ana();
select is(pg_temp.seen(pg_temp.mid(1)), '1/1/1', '(4) al volver a mostrar la capa, el pin vuelve (cascada de ida y vuelta)');

-- ── (5) Mapa «gm» con capa y pin «todos»: Ana no ve nada ────────────────
select pg_temp.as_gm();
update public.maps set visibility = 'gm' where id = pg_temp.mid(1);
select pg_temp.as_ana();
select is(pg_temp.seen(pg_temp.mid(1)), '0/0/0', '(5) con el mapa oculto no se ve nada, ni la capa ni el pin «todos»');
select pg_temp.as_admin();
select is(pg_temp.eff('map_layers', pg_temp.lid(1)) || ',' || pg_temp.eff('map_pins', pg_temp.pid(1)) || ',' || pg_temp.eff('map_pins', pg_temp.pid(2)),
  'gm,gm,gm', '(15) cambiar la visibilidad del mapa recalculó sus capas y pines (cascada)');

-- ── (6) Un pin sin capa hereda del mapa ──────────────────────────────────
select pg_temp.as_gm();
update public.map_pins set visibility = 'all' where id = pg_temp.pid(2);
select pg_temp.as_ana();
select is(pg_temp.seen(pg_temp.mid(1)), '0/0/0', '(6) pin «todos» sin capa en un mapa oculto: no se ve');
select pg_temp.as_gm();
update public.maps set visibility = 'all' where id = pg_temp.mid(1);
select pg_temp.as_ana();
select is(pg_temp.seen(pg_temp.mid(1)), '1/1/2', '(6) al mostrar el mapa, el pin sin capa se ve (hereda del mapa)');
select pg_temp.as_admin();
select is(pg_temp.eff('map_pins', pg_temp.pid(2)), 'all', '(6) su visibilidad efectiva sale del mapa');

-- ── (7) Pin «custom» revelado a la partida de Ana ────────────────────────
select pg_temp.as_gm();
insert into public.map_pins (id, world_id, map_id, layer_id, x, y, label) values
  (pg_temp.pid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.mid(1), null, 300, 300, 'Cueva');
update public.map_pins set visibility = 'custom', visible_to = '{d1000000-0000-0000-0000-000000000000}'
  where id = pg_temp.pid(3);
select pg_temp.as_ana();
select is((select count(*)::int from public.map_pins where id = pg_temp.pid(3)), 1, '(7) el pin revelado a Los Lobos lo ve Ana');
select pg_temp.as_bruno();
select is((select count(*)::int from public.map_pins where id = pg_temp.pid(3)), 0, '(7) Bruno (Los Cuervos) no lo ve');
select is((select count(*)::int from public.map_pins where id = pg_temp.pid(2)), 1, '(7) pero sí ve el pin «todos»');
-- Bruno entra a Los Lobos con otro personaje: lo revelado a esa partida se llena solo
select pg_temp.as_admin();
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e3000000-0000-0000-0000-000000000000');
select pg_temp.as_bruno();
select is((select count(*)::int from public.map_pins where id = pg_temp.pid(3)), 1, '(7) al entrar Bruno en Los Lobos, ve el pin revelado a esa partida');
select pg_temp.as_admin();
delete from public.participations where id = 'f3000000-0000-0000-0000-000000000000';
select pg_temp.as_bruno();
select is((select count(*)::int from public.map_pins where id = pg_temp.pid(3)), 0, '(7) y al salir, deja de verlo');

-- ── Mapa, capa y pin «custom»: la cadena también intersecta audiencias ───
select pg_temp.as_gm();
update public.maps set visibility = 'custom', visible_to = '{d1000000-0000-0000-0000-000000000000}'
  where id = pg_temp.mid(1);
select pg_temp.as_admin();
select is(pg_temp.eff('map_pins', pg_temp.pid(2)), 'custom/1',
  '(15) un mapa revelado a una partida recalcula el pin «todos» sin capa a esa partida');
select pg_temp.as_bruno();
select is(pg_temp.seen(pg_temp.mid(1)), '0/0/0', 'Bruno no ve un mapa revelado solo a Los Lobos');
select pg_temp.as_ana();
select is(pg_temp.seen(pg_temp.mid(1)), '1/1/3', 'Ana sí ve el mapa, la capa y los pines');
select pg_temp.as_gm();
update public.maps set visibility = 'all', visible_to = '{}' where id = pg_temp.mid(1);

-- ── (8) Los jugadores no escriben en ninguna de las tres tablas ──────────
select pg_temp.as_ana();
select throws_ok($$
  insert into public.maps (world_id, name, base_asset_id, width, height)
  values ('a0000000-0000-0000-0000-000000000000', 'Hack', 'c0000000-0000-0000-0000-000000000001', 1000, 800)
$$, '42501', null, '(8) Ana no puede crear un mapa');
select throws_ok($$
  insert into public.map_layers (world_id, map_id, name, asset_id)
  values ('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', 'Hack', 'c0000000-0000-0000-0000-000000000002')
$$, '42501', null, '(8) ni una capa');
select throws_ok($$
  insert into public.map_pins (world_id, map_id, x, y)
  values ('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', 1, 1)
$$, '42501', null, '(8) ni un pin');
select is(pg_temp.changed($$update public.maps set name = 'Hack' where world_id = 'a0000000-0000-0000-0000-000000000000'$$),
  0, '(8) Ana no puede actualizar mapas (0 filas)');
select is(pg_temp.changed($$update public.map_layers set name = 'Hack' where world_id = 'a0000000-0000-0000-0000-000000000000'$$),
  0, '(8) ni capas');
select is(pg_temp.changed($$update public.map_pins set label = 'Hack' where world_id = 'a0000000-0000-0000-0000-000000000000'$$),
  0, '(8) ni pines');
select is(pg_temp.changed($$delete from public.maps where world_id = 'a0000000-0000-0000-0000-000000000000'$$),
  0, '(8) Ana no puede borrar mapas');
select is(pg_temp.changed($$delete from public.map_layers where world_id = 'a0000000-0000-0000-0000-000000000000'$$),
  0, '(8) ni capas');
select is(pg_temp.changed($$delete from public.map_pins where world_id = 'a0000000-0000-0000-0000-000000000000'$$),
  0, '(8) ni pines');
select pg_temp.as_bruno();
select throws_ok($$
  insert into public.map_pins (world_id, map_id, x, y)
  values ('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', 1, 1)
$$, '42501', null, '(8) Bruno tampoco puede crear un pin');
select is(pg_temp.changed($$update public.maps set name = 'Hack' where world_id = 'a0000000-0000-0000-0000-000000000000'$$),
  0, '(8) ni actualizar un mapa');
select pg_temp.as_admin();
select is((select name from public.maps where id = pg_temp.mid(1)), 'Eldoria', '(8) el mapa sigue intacto');
select is((select count(*)::int from public.map_pins where map_id = pg_temp.mid(1)), 3, '(8) y los pines también');

-- Un jugador no lee las columnas de visibilidad (F-21)
select pg_temp.as_ana();
select throws_ok($$ select eff_visibility from public.maps $$, '42501', null, 'Ana no lee la visibilidad efectiva de los mapas');
select throws_ok($$ select visibility from public.map_layers $$, '42501', null, 'ni la visibilidad elegida de las capas');
select throws_ok($$ select visible_to from public.map_pins $$, '42501', null, 'ni a quién se reveló un pin');
select pg_temp.as_gm();
select throws_ok($$ select eff_visible_to from public.map_pins $$, '42501', null, 'ni el GM las lee con la tabla (las pide con map_visibility_info)');

-- Nadie cambia un pin o una capa de mapa
select throws_ok($$ update public.map_pins set map_id = 'b1000000-0000-0000-0000-000000000002' $$, '42501', null,
  'nadie puede pasar un pin a otro mapa');
select throws_ok($$ update public.map_layers set map_id = 'b1000000-0000-0000-0000-000000000002' $$, '42501', null,
  'ni una capa');

-- ── (9) El pin cae dentro de la imagen (1000 × 800) ──────────────────────
select throws_ok($$
  insert into public.map_pins (world_id, map_id, x, y) values ('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', -1, 10)
$$, '23514', null, '(9) x negativa: falla');
select throws_ok($$
  insert into public.map_pins (world_id, map_id, x, y) values ('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', 1001, 10)
$$, '23514', null, '(9) x mayor que el ancho: falla');
select throws_ok($$
  insert into public.map_pins (world_id, map_id, x, y) values ('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', 10, 801)
$$, '23514', null, '(9) y mayor que el alto: falla');
select throws_ok($$
  insert into public.map_pins (world_id, map_id, x, y) values ('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', 10, -0.5)
$$, '23514', null, '(9) y negativa: falla');
select lives_ok($$
  insert into public.map_pins (world_id, map_id, x, y) values ('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', 1000, 800)
$$, '(9) el borde exacto (esquina inferior derecha) sí vale');
select throws_ok($$
  update public.map_pins set x = 5000 where id = 'b3000000-0000-0000-0000-000000000001'
$$, '23514', null, '(9) mover un pin fuera de la imagen también falla');
select throws_ok($$
  update public.maps set width = 150, height = 800 where id = 'b1000000-0000-0000-0000-000000000001'
$$, '23514', null, '(9) achicar el mapa dejando pines afuera falla');

-- ── (10) Máximo 12 capas y 300 pines por mapa ────────────────────────────
-- (el mapa 2 usa una imagen sin medidas, así no choca con la regla de que las medidas coincidan)
insert into public.maps (id, world_id, name, base_asset_id, width, height) values
  (pg_temp.mid(2), 'a0000000-0000-0000-0000-000000000000', 'Límites', pg_temp.aid(5), 1000, 800);
select lives_ok($$
  insert into public.map_layers (world_id, map_id, name, asset_id)
  select 'a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000002', 'Capa ' || n, 'c0000000-0000-0000-0000-000000000002'
  from generate_series(1, 12) as n
$$, '(10) 12 capas caben');
select throws_ok($$
  insert into public.map_layers (world_id, map_id, name, asset_id)
  values ('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000002', 'Capa 13', 'c0000000-0000-0000-0000-000000000002')
$$, '23514', null, '(10) la capa 13 falla');
select lives_ok($$
  insert into public.map_pins (world_id, map_id, x, y)
  select 'a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000002', n, n from generate_series(1, 300) as n
$$, '(10) 300 pines caben');
select throws_ok($$
  insert into public.map_pins (world_id, map_id, x, y)
  values ('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000002', 1, 1)
$$, '23514', null, '(10) el pin 301 falla');
select is((select count(*)::int from public.map_layers where map_id = pg_temp.mid(2)), 12, '(10) quedaron 12 capas');
select is((select count(*)::int from public.map_pins where map_id = pg_temp.mid(2)), 300, '(10) y 300 pines');
select lives_ok($$
  insert into public.map_pins (world_id, map_id, x, y)
  values ('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', 5, 5)
$$, '(10) el tope es por mapa: otro mapa sigue aceptando pines');

-- ── (11) Un pin con la capa de OTRO mapa falla ───────────────────────────
select throws_ok($$
  insert into public.map_pins (world_id, map_id, layer_id, x, y)
  select 'a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', id, 5, 5
  from public.map_layers where map_id = 'b1000000-0000-0000-0000-000000000002' limit 1
$$, '23503', null, '(11) un pin con la capa de otro mapa falla');
select throws_ok($$
  update public.map_pins set layer_id = (select id from public.map_layers where map_id = 'b1000000-0000-0000-0000-000000000002' limit 1)
  where id = 'b3000000-0000-0000-0000-000000000001'
$$, '23503', null, '(11) y pasar un pin a la capa de otro mapa también');

-- ── (12) Un pin lleva a una página o a un mapa, no a los dos ─────────────
select throws_ok($$
  insert into public.map_pins (world_id, map_id, x, y, target_page_id, target_map_id)
  values ('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', 5, 5,
          'f9000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000002')
$$, '23514', null, '(12) target_page_id y target_map_id a la vez fallan');
select lives_ok($$
  insert into public.map_pins (id, world_id, map_id, x, y, target_page_id) values
    ('b3000000-0000-0000-0000-000000000010', 'a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', 6, 6, 'f9000000-0000-0000-0000-000000000001');
  insert into public.map_pins (id, world_id, map_id, x, y, target_map_id) values
    ('b3000000-0000-0000-0000-000000000011', 'a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', 7, 7, 'b1000000-0000-0000-0000-000000000002');
$$, '(12) uno solo de los dos destinos sí vale');

-- ── (13) map_visibility_info (solo GM) ───────────────────────────────────
select pg_temp.as_gm();
select is((select array_agg(k order by k) from jsonb_object_keys(public.map_visibility_info(pg_temp.mid(1))) as k),
  array['layers', 'map', 'pins'], '(13) el GM obtiene las tres secciones');
select is(public.map_visibility_info(pg_temp.mid(1)) -> 'map' ->> 'visibility', 'all', '(13) la visibilidad elegida del mapa');
select is(public.map_visibility_info(pg_temp.mid(1)) -> 'map' -> 'visibleTo', '[]'::jsonb, '(13) a quién se reveló el mapa');
select is(public.map_visibility_info(pg_temp.mid(1)) -> 'map' -> 'expansionId', 'null'::jsonb, '(13) y su expansión (ninguna)');
select is(public.map_visibility_info(pg_temp.mid(1)) -> 'layers' -> pg_temp.lid(1)::text ->> 'visibility', 'all', '(13) la visibilidad de una capa, por id');
select is(public.map_visibility_info(pg_temp.mid(1)) -> 'pins' -> pg_temp.pid(3)::text ->> 'visibility', 'custom', '(13) la visibilidad de un pin, por id');
select is(public.map_visibility_info(pg_temp.mid(1)) -> 'pins' -> pg_temp.pid(3)::text -> 'visibleTo',
  '["d1000000-0000-0000-0000-000000000000"]'::jsonb, '(13) y a quién se reveló');
select is((select count(*)::int from jsonb_object_keys(public.map_visibility_info(pg_temp.mid(1)) -> 'pins')), 7,
  '(13) trae todos los pines del mapa (y solo los de ese mapa)');
select pg_temp.as_ana();
select throws_ok($$ select public.map_visibility_info('b1000000-0000-0000-0000-000000000001') $$, '42501', null, '(13) Ana recibe 42501');
select pg_temp.as_bruno();
select throws_ok($$ select public.map_visibility_info('b1000000-0000-0000-0000-000000000001') $$, '42501', null, '(13) Bruno también');
select pg_temp.as_gm();
select throws_ok($$ select public.map_visibility_info('b1000000-0000-0000-0000-0000000000ff') $$, '42501', null,
  '(13) un mapa que no existe da lo mismo que uno ajeno (42501)');

-- ── (14) Tamaño de la imagen: entre 1 y 8000 ─────────────────────────────
select throws_ok($$
  insert into public.maps (world_id, name, base_asset_id, width, height)
  values ('a0000000-0000-0000-0000-000000000000', 'Cero', 'c0000000-0000-0000-0000-000000000005', 0, 100)
$$, '23514', null, '(14) ancho 0 falla');
select throws_ok($$
  insert into public.maps (world_id, name, base_asset_id, width, height)
  values ('a0000000-0000-0000-0000-000000000000', 'Cero', 'c0000000-0000-0000-0000-000000000005', 100, 0)
$$, '23514', null, '(14) alto 0 falla');
select throws_ok($$
  insert into public.maps (world_id, name, base_asset_id, width, height)
  values ('a0000000-0000-0000-0000-000000000000', 'Enorme', 'c0000000-0000-0000-0000-000000000005', 8001, 100)
$$, '23514', null, '(14) ancho 8001 falla');
select throws_ok($$
  insert into public.maps (world_id, name, base_asset_id, width, height)
  values ('a0000000-0000-0000-0000-000000000000', 'Enorme', 'c0000000-0000-0000-0000-000000000005', 100, 8001)
$$, '23514', null, '(14) alto 8001 falla');
select lives_ok($$
  insert into public.maps (world_id, name, base_asset_id, width, height)
  values ('a0000000-0000-0000-0000-000000000000', 'Justo', 'c0000000-0000-0000-0000-000000000005', 8000, 8000)
$$, '(14) 8000 × 8000 vale');
select throws_ok($$
  insert into public.maps (world_id, name, base_asset_id, width, height)
  values ('a0000000-0000-0000-0000-000000000000', 'Mide mal', 'c0000000-0000-0000-0000-000000000001', 999, 800)
$$, '23514', null, 'las medidas del mapa tienen que coincidir con las de su imagen');

-- Otras reglas de formato
select throws_ok($$
  insert into public.maps (world_id, name, base_asset_id, width, height)
  values ('a0000000-0000-0000-0000-000000000000', '   ', 'c0000000-0000-0000-0000-000000000005', 100, 100)
$$, '23514', null, 'el nombre del mapa no puede estar vacío');
select throws_ok($$
  insert into public.map_layers (world_id, map_id, name, asset_id, opacity)
  values ('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', 'Rara', 'c0000000-0000-0000-0000-000000000002', 1.5)
$$, '23514', null, 'la opacidad de una capa va de 0 a 1');
select throws_ok($$
  insert into public.map_pins (world_id, map_id, x, y, label)
  values ('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', 5, 5, repeat('x', 81))
$$, '23514', null, 'la etiqueta de un pin tiene hasta 80 caracteres');
select throws_ok($$
  insert into public.map_pins (world_id, map_id, x, y, icon)
  values ('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', 5, 5, 'dragon')
$$, '23514', null, 'el ícono del pin es uno de la lista');
select throws_ok($$
  insert into public.map_pins (world_id, map_id, x, y, color)
  values ('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', 5, 5, 'rosa')
$$, '23514', null, 'y el color, una clave de la paleta');

-- ── Todo es del mismo mundo ──────────────────────────────────────────────
select throws_ok($$
  insert into public.maps (world_id, name, base_asset_id, width, height)
  values ('a0000000-0000-0000-0000-000000000000', 'Ajeno', 'c0000000-0000-0000-0000-000000000003', 1000, 800)
$$, '23503', null, 'la imagen base tiene que ser de este mundo');
select throws_ok($$
  insert into public.map_layers (world_id, map_id, name, asset_id)
  values ('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', 'Ajena', 'c0000000-0000-0000-0000-000000000003')
$$, '23503', null, 'la imagen de una capa también');
select throws_ok($$
  insert into public.map_pins (world_id, map_id, x, y, target_page_id)
  values ('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', 5, 5, 'f9000000-0000-0000-0000-000000000002')
$$, '23503', null, 'el destino de un pin tiene que ser una página de este mundo');
select throws_ok($$
  update public.map_pins set visibility = 'custom', visible_to = '{c9000000-0000-0000-0000-000000000000}'
  where id = 'b3000000-0000-0000-0000-000000000001'
$$, '23514', null, 'no se puede revelar un pin a la campaña de otro mundo');
select throws_ok($$
  update public.maps set visibility = 'custom', visible_to = '{c9000000-0000-0000-0000-000000000000}'
  where id = 'b1000000-0000-0000-0000-000000000001'
$$, '23514', null, 'ni un mapa');

-- ── Expansiones: el mapa de una expansión solo existe donde está activa ──
insert into public.maps (id, world_id, name, base_asset_id, width, height, expansion_id, visibility) values
  (pg_temp.mid(3), 'a0000000-0000-0000-0000-000000000000', 'Mar Austral', pg_temp.aid(1), 1000, 800,
   'ee000000-0000-0000-0000-000000000000', 'all');
insert into public.map_layers (id, world_id, map_id, name, asset_id, visibility) values
  (pg_temp.lid(30), 'a0000000-0000-0000-0000-000000000000', pg_temp.mid(3), 'Corrientes', pg_temp.aid(2), 'all');
insert into public.map_pins (id, world_id, map_id, layer_id, x, y, visibility) values
  (pg_temp.pid(30), 'a0000000-0000-0000-0000-000000000000', pg_temp.mid(3), pg_temp.lid(30), 10, 10, 'all');
select pg_temp.as_ana();
select is(pg_temp.seen(pg_temp.mid(3)), '0/0/0', 'un mapa «todos» de una expansión sin activar no lo ve nadie');
select pg_temp.as_gm();
insert into public.campaign_expansions (campaign_id, expansion_id, world_id) values
  ('c1000000-0000-0000-0000-000000000000', 'ee000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000');
insert into public.playthrough_expansions (playthrough_id, expansion_id, world_id) values
  ('d1000000-0000-0000-0000-000000000000', 'ee000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000');
select pg_temp.as_ana();
select is(pg_temp.seen(pg_temp.mid(3)), '1/1/1', 'al activar la expansión en Los Lobos, Ana ve el mapa, su capa y su pin');
select pg_temp.as_bruno();
select is(pg_temp.seen(pg_temp.mid(3)), '0/0/0', 'Bruno (Los Cuervos, sin la expansión) no ve nada');
select pg_temp.as_gm();
update public.playthrough_expansions set active = false where playthrough_id = 'd1000000-0000-0000-0000-000000000000';
select pg_temp.as_ana();
select is(pg_temp.seen(pg_temp.mid(3)), '0/0/0', 'al desactivarla, el mapa vuelve a desaparecer (no se borra)');
select pg_temp.as_gm();
select is(public.map_visibility_info(pg_temp.mid(3)) -> 'map' ->> 'expansionId', 'ee000000-0000-0000-0000-000000000000',
  'el GM sigue viendo la expansión del mapa en map_visibility_info');

-- ── Borrados: las páginas quedan sueltas; las capas y los mapas arrastran lo suyo ──
select pg_temp.as_admin();
update public.maps set page_id = 'f9000000-0000-0000-0000-000000000001' where id = pg_temp.mid(1);
delete from public.pages where id = 'f9000000-0000-0000-0000-000000000001';
select is((select page_id from public.maps where id = pg_temp.mid(1)), null, 'si se borra la página asociada, el mapa queda sin página');
select is((select target_page_id from public.map_pins where id = pg_temp.pid(10)), null, 'y los pines que iban a esa página quedan sin destino');
delete from public.expansions where id = 'ee000000-0000-0000-0000-000000000000';
select is((select expansion_id from public.maps where id = pg_temp.mid(3)), null, 'si se borra la expansión, el mapa deja de ser de ella');
delete from public.map_layers where id = pg_temp.lid(1);
select is((select count(*)::int from public.map_pins where id = pg_temp.pid(1)), 0, 'borrar una capa borra sus pines');
select is((select count(*)::int from public.map_pins where id = pg_temp.pid(2)), 1, 'pero no los pines sin capa');
delete from public.maps where id = pg_temp.mid(2);
select is((select count(*)::int from public.map_layers where map_id = pg_temp.mid(2)) + (select count(*)::int from public.map_pins where map_id = pg_temp.mid(2)),
  0, 'borrar un mapa borra sus capas y pines');

select * from finish();
rollback;
