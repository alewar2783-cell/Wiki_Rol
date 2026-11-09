-- Tests pgTAP de F8b (Mapas): quién puede leer las imágenes de un mapa (can_read_asset), las expansiones,
-- las audiencias que cambian cuando alguien entra o sale de una partida, el tope del bucket y el
-- endurecimiento de los disparadores que leen otras tablas.
--
-- Mundo Eldoria con la campaña Norte y dos partidas: Los Lobos (Ana) y Los Cuervos (Bruno, miembro).
-- Carla es de afuera (no es miembro del mundo). El GM es dueño de Eldoria y de otro mundo («Otro»).
begin;
select plan(41);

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
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;

-- ids legibles: mapas b1…, capas b2…, pines b3…, archivos c0…
create function pg_temp.mid(p_n int) returns uuid language sql as $$ select ('b1000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.lid(p_n int) returns uuid language sql as $$ select ('b2000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.pid(p_n int) returns uuid language sql as $$ select ('b3000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.aid(p_n int) returns uuid language sql as $$ select ('c0000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.can(p_asset int) returns boolean language sql as $$ select public.can_read_asset(pg_temp.aid(p_asset)); $$;
-- (mapa, capas, pines) como texto, de un mapa
create function pg_temp.seen(p_map uuid) returns text language sql as $$
  select (select count(*) from public.maps where id = p_map) || '/'
      || (select count(*) from public.map_layers where map_id = p_map) || '/'
      || (select count(*) from public.map_pins where map_id = p_map);
$$;

-- ── Mundos, campaña, partidas y participaciones ──────────────────────────
insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-maps-assets', '11111111-1111-1111-1111-111111111111'),
  ('a1000000-0000-0000-0000-000000000000', 'Otro', 'otro-maps-assets', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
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
insert into public.expansions (id, world_id, name) values
  ('ee000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Mar Austral');

-- Archivos de Eldoria: 1 base del mapa visible · 2 base del mapa oculto · 3 capa visible · 4 capa oculta
-- · 6 base del mapa de la expansión · 7 capa de la expansión · 8 capa revelada a Los Lobos · 10 sin uso
-- Del otro mundo: 5 y 9 (los usará un mapa y una capa de Eldoria «a la fuerza»), 11 (medidas distintas)
insert into public.assets (id, world_id, storage_path, kind, mime, size_bytes, width, height) values
  (pg_temp.aid(1), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/n1.webp', 'map', 'image/webp', 100, 1000, 800),
  (pg_temp.aid(2), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/n2.webp', 'map', 'image/webp', 100, 1000, 800),
  (pg_temp.aid(3), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/n3.webp', 'image', 'image/webp', 100, 1000, 800),
  (pg_temp.aid(4), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/n4.webp', 'image', 'image/webp', 100, 1000, 800),
  (pg_temp.aid(5), 'a1000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000/n5.webp', 'map', 'image/webp', 100, 1000, 800),
  (pg_temp.aid(6), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/n6.webp', 'map', 'image/webp', 100, 1000, 800),
  (pg_temp.aid(7), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/n7.webp', 'image', 'image/webp', 100, 1000, 800),
  (pg_temp.aid(8), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/n8.webp', 'image', 'image/webp', 100, 1000, 800),
  (pg_temp.aid(9), 'a1000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000/n9.webp', 'image', 'image/webp', 100, 1000, 800),
  (pg_temp.aid(10), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/n10.webp', 'image', 'image/webp', 100, 1000, 800),
  (pg_temp.aid(11), 'a1000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000/n11.webp', 'map', 'image/webp', 100, 321, 123);

-- ── El GM arma los mapas ─────────────────────────────────────────────────
select pg_temp.as_gm();
insert into public.maps (id, world_id, name, base_asset_id, width, height, visibility) values
  (pg_temp.mid(1), 'a0000000-0000-0000-0000-000000000000', 'Visible', pg_temp.aid(1), 1000, 800, 'all'),
  (pg_temp.mid(2), 'a0000000-0000-0000-0000-000000000000', 'Oculto', pg_temp.aid(2), 1000, 800, 'gm');
insert into public.map_layers (id, world_id, map_id, name, asset_id, visibility) values
  (pg_temp.lid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.mid(1), 'Visible', pg_temp.aid(3), 'all'),
  (pg_temp.lid(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.mid(1), 'Oculta', pg_temp.aid(4), 'gm');
-- (el mapa de la expansión) todo en «todos»: lo único que lo esconde es que la expansión no esté activa
insert into public.maps (id, world_id, name, base_asset_id, width, height, visibility, expansion_id) values
  (pg_temp.mid(3), 'a0000000-0000-0000-0000-000000000000', 'Mar Austral', pg_temp.aid(6), 1000, 800, 'all',
   'ee000000-0000-0000-0000-000000000000');
insert into public.map_layers (id, world_id, map_id, name, asset_id, visibility) values
  (pg_temp.lid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.mid(3), 'Corrientes', pg_temp.aid(7), 'all');
insert into public.map_pins (id, world_id, map_id, layer_id, x, y, visibility) values
  (pg_temp.pid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.mid(3), pg_temp.lid(3), 10, 10, 'all');
-- (lo revelado a Los Lobos) una capa y un pin
insert into public.map_layers (id, world_id, map_id, name, asset_id, visibility, visible_to) values
  (pg_temp.lid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.mid(1), 'Solo Lobos', pg_temp.aid(8), 'custom',
   '{d1000000-0000-0000-0000-000000000000}');
insert into public.map_pins (id, world_id, map_id, layer_id, x, y, visibility, visible_to) values
  (pg_temp.pid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.mid(1), null, 300, 300, 'custom',
   '{d1000000-0000-0000-0000-000000000000}');

-- Un mapa del otro mundo (de 1000 × 800)
insert into public.maps (id, world_id, name, base_asset_id, width, height, visibility) values
  (pg_temp.mid(6), 'a1000000-0000-0000-0000-000000000000', 'Mapa ajeno', pg_temp.aid(5), 1000, 800, 'all');

-- (4) Un mapa y una capa de Eldoria que apuntan a un archivo del OTRO mundo. Las claves foráneas lo impiden,
-- así que se arma «a la fuerza» (réplica = sin claves ni disparadores): es la defensa en profundidad de
-- can_read_asset si alguna vez se coló una fila así.
select pg_temp.as_admin();
set local session_replication_role = replica;
insert into public.maps (id, world_id, name, base_asset_id, width, height, visibility, eff_visibility) values
  (pg_temp.mid(5), 'a0000000-0000-0000-0000-000000000000', 'Con archivo ajeno', pg_temp.aid(5), 1000, 800, 'all', 'all');
insert into public.map_layers (id, world_id, map_id, name, asset_id, visibility, eff_visibility) values
  (pg_temp.lid(5), 'a0000000-0000-0000-0000-000000000000', pg_temp.mid(5), 'Con archivo ajeno', pg_temp.aid(9), 'all', 'all');
set local session_replication_role = origin;

-- ── (1) a (3): Ana lee las imágenes de lo que ve ─────────────────────────
select pg_temp.as_ana();
select ok(pg_temp.can(1), '(1) Ana lee la imagen base de un mapa visible');
select ok(not pg_temp.can(2), '(2) y no la de un mapa solo del GM');
select ok(pg_temp.can(3), '(3) lee la imagen de una capa visible');
select ok(not pg_temp.can(4), '(3) y no la de una capa solo del GM en un mapa visible');
select ok(not pg_temp.can(10), 'un archivo que nadie usa tampoco');

-- ── (4) Un archivo de OTRO mundo no se abre por estar en un mapa visible ─
select ok(not pg_temp.can(5), '(4) no lee la imagen base de otro mundo aunque la use un mapa visible');
select ok(not pg_temp.can(9), '(4) ni la de una capa visible');

-- ── (5) Quien está afuera no lee nada; el GM lee todo lo de su mundo ─────
select pg_temp.as_carla();
select ok(not (pg_temp.can(1) or pg_temp.can(3) or pg_temp.can(6) or pg_temp.can(7) or pg_temp.can(8)),
  '(5) alguien de afuera no lee ninguna imagen de los mapas');
select pg_temp.as_gm();
select ok(pg_temp.can(1) and pg_temp.can(2) and pg_temp.can(3) and pg_temp.can(4) and pg_temp.can(6)
          and pg_temp.can(7) and pg_temp.can(8) and pg_temp.can(10),
  '(5) el GM lee todas las de su mundo');

-- ── Mapa cuya imagen cambia de visibilidad con el mapa ───────────────────
update public.maps set visibility = 'all' where id = pg_temp.mid(2);
select pg_temp.as_ana();
select ok(pg_temp.can(2), 'al mostrar el mapa, Ana lee su imagen base');
select pg_temp.as_gm();
update public.maps set visibility = 'gm' where id = pg_temp.mid(2);
select pg_temp.as_ana();
select ok(not pg_temp.can(2), 'y al ocultarlo, deja de leerla');
select pg_temp.as_gm();
update public.maps set visibility = 'gm' where id = pg_temp.mid(1);
select pg_temp.as_ana();
select ok(not pg_temp.can(1) and not pg_temp.can(3), 'si el GM oculta el mapa, tampoco lee la imagen de sus capas');
select pg_temp.as_gm();
update public.maps set visibility = 'all' where id = pg_temp.mid(1);

-- ── (6) Expansión: el mapa solo existe donde está activa ─────────────────
select pg_temp.as_ana();
select is(pg_temp.seen(pg_temp.mid(3)), '0/0/0', '(6) el mapa de una expansión sin activar no lo ve Ana, ni sus capas ni pines');
select ok(not pg_temp.can(6) and not pg_temp.can(7), '(6) ni lee sus imágenes');
select pg_temp.as_gm();
insert into public.campaign_expansions (campaign_id, expansion_id, world_id) values
  ('c1000000-0000-0000-0000-000000000000', 'ee000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000');
insert into public.playthrough_expansions (playthrough_id, expansion_id, world_id) values
  ('d1000000-0000-0000-0000-000000000000', 'ee000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000');
select pg_temp.as_ana();
select is(pg_temp.seen(pg_temp.mid(3)), '1/1/1', '(6) al activarla en su partida, Ana ve el mapa, su capa y su pin (todos)');
select ok(pg_temp.can(6) and pg_temp.can(7), '(6) y lee sus imágenes');
select pg_temp.as_bruno();
select is(pg_temp.seen(pg_temp.mid(3)), '0/0/0', '(6) Bruno (Los Cuervos, sin la expansión) no ve nada');
select ok(not pg_temp.can(6) and not pg_temp.can(7), '(6) ni lee sus imágenes');
select pg_temp.as_gm();
update public.playthrough_expansions set active = false where playthrough_id = 'd1000000-0000-0000-0000-000000000000';
select pg_temp.as_ana();
select is(pg_temp.seen(pg_temp.mid(3)), '0/0/0', '(6) al desactivarla, vuelve a no verlo');
select ok(not pg_temp.can(6) and not pg_temp.can(7), '(6) ni a leer sus imágenes');

-- ── (7) Entrar a una partida: lo revelado a esa partida aparece solo ─────
select pg_temp.as_ana();
select is((select count(*)::int from public.map_pins where id = pg_temp.pid(1)), 1, '(7) el pin revelado a Los Lobos lo ve Ana');
select ok(pg_temp.can(8), '(7) y lee la imagen de la capa revelada a Los Lobos');
select pg_temp.as_bruno();
select is((select count(*)::int from public.map_pins where id = pg_temp.pid(1)), 0, '(7) Bruno (Los Cuervos) no ve el pin');
select ok(not pg_temp.can(8), '(7) ni lee esa imagen');
-- Bruno entra a Los Lobos con otro personaje
select pg_temp.as_admin();
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e3000000-0000-0000-0000-000000000000');
select pg_temp.as_bruno();
select is((select count(*)::int from public.map_pins where id = pg_temp.pid(1)), 1,
  '(7) al entrar Bruno en Los Lobos ve el pin, sin que el GM toque nada');
select is((select count(*)::int from public.map_layers where id = pg_temp.lid(4)), 1, '(7) y la capa revelada a esa partida');
select ok(pg_temp.can(8), '(7) y lee su imagen');
select pg_temp.as_admin();
delete from public.participations where id = 'f3000000-0000-0000-0000-000000000000';
select pg_temp.as_bruno();
select is((select count(*)::int from public.map_pins where id = pg_temp.pid(1)), 0, '(7) al salir, deja de ver el pin');
select ok(not pg_temp.can(8), '(7) y de leer la imagen');

-- ── (8) El bucket admite hasta 30 MiB ────────────────────────────────────
select pg_temp.as_admin();
select is((select file_size_limit from storage.buckets where id = 'world-assets'), 31457280::bigint,
  '(8) el bucket world-assets tiene tope de 31457280 bytes (30 MiB)');

-- ── Endurecimiento: los disparadores no miran filas de otro mundo ────────
-- Un archivo de otro mundo con medidas distintas: falla por la clave foránea (23503) y el mensaje no deja
-- ver las medidas ajenas (antes, 23514 con ellas).
select pg_temp.as_gm();
select throws_ok($$
  insert into public.maps (world_id, name, base_asset_id, width, height)
  values ('a0000000-0000-0000-0000-000000000000', 'Mide otro mundo', 'c0000000-0000-0000-0000-000000000011', 999, 999)
$$, '23503', null, 'un mapa con la imagen de otro mundo falla por la clave foránea, sin revelar sus medidas');
select throws_ok($$
  update public.maps set base_asset_id = 'c0000000-0000-0000-0000-000000000011' where id = 'b1000000-0000-0000-0000-000000000001'
$$, '23503', null, 'ni se le puede cambiar la imagen base por una de otro mundo');
-- Un pin fuera de un mapa de otro mundo: lo mismo
select throws_ok($$
  insert into public.map_pins (world_id, map_id, x, y)
  values ('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000006', 5000, 5000)
$$, '23503', null, 'un pin que apunta a un mapa de otro mundo falla por la clave foránea, sin revelar sus medidas');
-- (y en el mapa propio el límite sigue valiendo)
select throws_ok($$
  insert into public.map_pins (world_id, map_id, x, y)
  values ('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', 5000, 5000)
$$, '23514', null, 'y en un mapa del mismo mundo, fuera de la imagen sigue fallando (23514)');
select throws_ok($$
  insert into public.maps (world_id, name, base_asset_id, width, height)
  values ('a0000000-0000-0000-0000-000000000000', 'Mide mal', 'c0000000-0000-0000-0000-000000000001', 999, 800)
$$, '23514', null, 'y con un archivo del mismo mundo, medidas distintas siguen fallando (23514)');
-- Un pin cuyo destino es un mapa de otro mundo
select throws_ok($$
  insert into public.map_pins (world_id, map_id, x, y, target_map_id)
  values ('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', 5, 5, 'b1000000-0000-0000-0000-000000000006')
$$, '23503', null, 'el destino de un pin tiene que ser un mapa de este mundo');

-- ── Ni el GM escribe la visibilidad efectiva (la calculan los disparadores) ──
select throws_ok($$ update public.maps set eff_visibility = 'all' where id = 'b1000000-0000-0000-0000-000000000002' $$,
  '42501', null, 'el GM no puede escribir eff_visibility de un mapa');
select throws_ok($$ update public.maps set eff_visible_to = '{}' where id = 'b1000000-0000-0000-0000-000000000002' $$,
  '42501', null, 'ni eff_visible_to');
select throws_ok($$ update public.map_layers set eff_visibility = 'all' where id = 'b2000000-0000-0000-0000-000000000002' $$,
  '42501', null, 'ni el de una capa');
select throws_ok($$ update public.map_pins set eff_visible_to = '{}' where id = 'b3000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'ni el de un pin');
select throws_ok($$
  insert into public.maps (world_id, name, base_asset_id, width, height, eff_visibility)
  values ('a0000000-0000-0000-0000-000000000000', 'Trampa', 'c0000000-0000-0000-0000-000000000001', 1000, 800, 'all')
$$, '42501', null, 'ni al crear un mapa');

select * from finish();
rollback;
