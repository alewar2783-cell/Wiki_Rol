-- Borrar una audiencia nombrada en mapas, capas y pines no falla, no abre nada y no deja ids muertos.
begin;
select plan(28);

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
-- 'visibilidad {lista} {lista efectiva}' de un mapa
create function pg_temp.vis(p_name text) returns text language sql as $$
  select visibility::text || ' ' || visible_to::text || ' ' || eff_visible_to::text
  from public.maps where name = p_name;
$$;
-- filas de mapas con algún id que ya no existe
create function pg_temp.dead() returns int language sql as $$
  select ((select count(*) from public.maps where not public.audiences_belong_to_world(world_id, visible_to))
        + (select count(*) from public.map_layers where not public.audiences_belong_to_world(world_id, visible_to))
        + (select count(*) from public.map_pins where not public.audiences_belong_to_world(world_id, visible_to)))::int;
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'uno@test.local', '{"full_name": "Jugador Uno"}'),
  ('33333333-3333-3333-3333-333333333333', 'dos@test.local', '{"full_name": "Jugador Dos"}');
insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Mundo de prueba', 'prueba-mapas-ad', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Campaña 1'),
  ('c2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Campaña 2');
-- A y B tienen gente; C y D están vacías
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Partida A'),
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Partida B'),
  ('d3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Partida C'),
  ('d4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c2000000-0000-0000-0000-000000000000', 'Partida D');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Personaje 1', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Personaje 2', '33333333-3333-3333-3333-333333333333'),
  ('e3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Personaje 3', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');
insert into public.assets (id, world_id, storage_path, kind, mime, size_bytes, width, height) values
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/m1.webp', 'map', 'image/webp', 100, 100, 100),
  ('c0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/m2.webp', 'image', 'image/webp', 100, 100, 100);

insert into public.maps (id, world_id, name, base_asset_id, width, height, visibility, visible_to) values
  ('b1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'M1', 'c0000000-0000-0000-0000-000000000001', 100, 100, 'custom', '{d1000000-0000-0000-0000-000000000000,d2000000-0000-0000-0000-000000000000}'),
  ('b1000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'M2', 'c0000000-0000-0000-0000-000000000001', 100, 100, 'all', '{}'),
  ('b1000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', 'M3', 'c0000000-0000-0000-0000-000000000001', 100, 100, 'custom', '{d1000000-0000-0000-0000-000000000000}'),
  ('b1000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000000', 'M4', 'c0000000-0000-0000-0000-000000000001', 100, 100, 'custom', '{f1000000-0000-0000-0000-000000000000,e2000000-0000-0000-0000-000000000000}'),
  ('b1000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000000', 'M5', 'c0000000-0000-0000-0000-000000000001', 100, 100, 'custom', '{d3000000-0000-0000-0000-000000000000,d2000000-0000-0000-0000-000000000000}'),
  ('b1000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000000', 'M6', 'c0000000-0000-0000-0000-000000000001', 100, 100, 'custom', '{c1000000-0000-0000-0000-000000000000}'),
  ('b1000000-0000-0000-0000-000000000007', 'a0000000-0000-0000-0000-000000000000', 'M7', 'c0000000-0000-0000-0000-000000000001', 100, 100, 'custom', '{d4000000-0000-0000-0000-000000000000,c2000000-0000-0000-0000-000000000000}');
insert into public.map_layers (id, world_id, map_id, name, asset_id, visibility, visible_to) values
  ('b2000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000002', 'L1', 'c0000000-0000-0000-0000-000000000002', 'custom', '{d1000000-0000-0000-0000-000000000000,d2000000-0000-0000-0000-000000000000}'),
  ('b2000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000007', 'L2', 'c0000000-0000-0000-0000-000000000002', 'custom', '{d4000000-0000-0000-0000-000000000000}');
insert into public.map_pins (id, world_id, map_id, layer_id, x, y, label, visibility, visible_to) values
  ('b3000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000002', null, 10, 10, 'P1', 'custom', '{d1000000-0000-0000-0000-000000000000,d2000000-0000-0000-0000-000000000000}'),
  ('b3000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000002', 'b2000000-0000-0000-0000-000000000001', 20, 20, 'P2', 'custom', '{d1000000-0000-0000-0000-000000000000}'),
  ('b3000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000007', 'b2000000-0000-0000-0000-000000000002', 30, 30, 'P3', 'custom', '{d4000000-0000-0000-0000-000000000000}');
insert into public.map_fog (map_id, playthrough_id, world_id, cols, rows, cell, mask) values
  ('b1000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 1, 1, 100, 'AA==');

-- 1) Partida con gente: es el error original
-- (por el mismo camino que «Borrar para siempre»: la partida está en la papelera y la purga el GM)
update public.playthroughs set deleted_at = now() where id = 'd1000000-0000-0000-0000-000000000000';
select ok(not has_function_privilege('anon', 'public.prune_deleted_audience()', 'execute')
  and not has_function_privilege('authenticated', 'public.prune_deleted_audience()', 'execute'),
  'nadie puede llamar a la poda por su cuenta');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.purge_playthrough('d1000000-0000-0000-0000-000000000000') $$, '42501', null,
  'un jugador no puede purgar la partida');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.purge_playthrough('d1000000-0000-0000-0000-000000000000') $$,
  'el GM purga una partida nombrada en mapas, capas y pines sin error');
select pg_temp.as_admin();
select is((select visible_to from public.maps where name = 'M1'), '{d2000000-0000-0000-0000-000000000000}'::uuid[], 'el mapa conserva solo la otra partida');
select is((select visible_to from public.map_layers where name = 'L1'), '{d2000000-0000-0000-0000-000000000000}'::uuid[], 'la capa también');
select is((select visible_to from public.map_pins where label = 'P1'), '{d2000000-0000-0000-0000-000000000000}'::uuid[], 'el pin suelto también');
select is((select visibility::text || ' ' || eff_visible_to::text from public.map_pins where label = 'P2'), 'custom {}', 'un pin de capa que solo nombraba a la borrada queda para el GM');
select is(pg_temp.vis('M3'), 'custom {} {}', 'un mapa sin audiencias sigue custom: no se abre');
select is((select visible_to from public.maps where name = 'M4'), '{e2000000-0000-0000-0000-000000000000}'::uuid[], 'la participación arrastrada también sale de la lista');
select is((select count(*)::int from public.map_fog where playthrough_id = 'd2000000-0000-0000-0000-000000000000' and mask = 'AA=='), 1, 'la niebla de la otra partida queda igual');

-- 2) Qué ve cada jugador después
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select string_agg(name, ',' order by name) from public.maps where world_id = 'a0000000-0000-0000-0000-000000000000'), 'M2', 'quien jugaba en la borrada solo ve el mapa de todos');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is((select string_agg(name, ',' order by name) from public.maps where world_id = 'a0000000-0000-0000-0000-000000000000'), 'M1,M2,M4,M5,M6', 'el otro jugador ve lo mismo que antes, sin M3 ni M7');
select pg_temp.as_admin();

-- 3) Partida vacía: hoy no falla, pero deja un id muerto que después impide unirse a otra
select lives_ok($$ delete from public.playthroughs where id = 'd3000000-0000-0000-0000-000000000000' $$, 'borrar una partida sin participantes no falla');
select is((select visible_to from public.maps where name = 'M5'), '{d2000000-0000-0000-0000-000000000000}'::uuid[], 'y no deja su id en el mapa');
select lives_ok($$ insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e3000000-0000-0000-0000-000000000000') $$,
  'después alguien se puede unir a la otra partida');
select ok((select eff_visible_to @> '{f3000000-0000-0000-0000-000000000000}'::uuid[] from public.maps where name = 'M5'), 'y hereda el mapa de su grupo');

-- 4) Personaje y campaña
select lives_ok($$ delete from public.characters where id = 'e2000000-0000-0000-0000-000000000000' $$, 'borrar un personaje nombrado en un mapa no falla');
select is(pg_temp.vis('M4'), 'custom {} {}', 'el mapa queda solo para el GM');
select lives_ok($$ delete from public.campaigns where id = 'c1000000-0000-0000-0000-000000000000' $$, 'borrar una campaña con partidas nombradas no falla');
select is(pg_temp.vis('M6'), 'custom {} {}', 'el mapa de la campaña queda solo para el GM');

-- 5) Limpieza única: se fabrica el resto antiguo apagando la poda y se corre el SQL de la migración
alter table public.playthroughs disable trigger playthroughs_before_delete_prune_audience;
delete from public.playthroughs where id = 'd4000000-0000-0000-0000-000000000000';
alter table public.playthroughs enable trigger playthroughs_before_delete_prune_audience;
select is(pg_temp.dead(), 3, 'control: quedan tres filas con un id muerto');
select lives_ok($$
  update public.map_pins t
  set visible_to = array(select a.id from unnest(t.visible_to) as a(id) where public.audiences_belong_to_world(t.world_id, array[a.id]))
  where t.visibility = 'custom' and not public.audiences_belong_to_world(t.world_id, t.visible_to);
  update public.map_layers t
  set visible_to = array(select a.id from unnest(t.visible_to) as a(id) where public.audiences_belong_to_world(t.world_id, array[a.id]))
  where t.visibility = 'custom' and not public.audiences_belong_to_world(t.world_id, t.visible_to);
  update public.maps t
  set visible_to = array(select a.id from unnest(t.visible_to) as a(id) where public.audiences_belong_to_world(t.world_id, array[a.id]))
  where t.visibility = 'custom' and not public.audiences_belong_to_world(t.world_id, t.visible_to);
$$, 'la limpieza corre sin error');
select is(pg_temp.dead(), 0, 'no queda ningún id muerto');
select is((select visible_to from public.maps where name = 'M7'), '{c2000000-0000-0000-0000-000000000000}'::uuid[], 'la audiencia que sí existe se conserva');

-- 6) El mundo entero
select lives_ok($$ delete from public.worlds where id = 'a0000000-0000-0000-0000-000000000000' $$, 'borrar el mundo con mapas custom no falla');
select is((select count(*)::int from public.maps where world_id = 'a0000000-0000-0000-0000-000000000000'), 0, 'y se lleva sus mapas');

-- 7) Mundos con algo que nombra dos audiencias suyas: la poda no toca filas de un mundo que ya no está
insert into public.worlds (id, name, slug, owner_id) values
  ('a1000000-0000-0000-0000-000000000000', 'Mundo con mapa', 'prueba-mapas-ad-m', '11111111-1111-1111-1111-111111111111'),
  ('a2000000-0000-0000-0000-000000000000', 'Mundo con página', 'prueba-mapas-ad-p', '11111111-1111-1111-1111-111111111111');
insert into public.campaigns (id, world_id, name) values
  ('c3000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000', 'Campaña 3'),
  ('c4000000-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000000', 'Campaña 4');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d5000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000', 'c3000000-0000-0000-0000-000000000000', 'Partida E'),
  ('d6000000-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000000', 'c4000000-0000-0000-0000-000000000000', 'Partida F');
insert into public.assets (id, world_id, storage_path, kind, mime, size_bytes, width, height) values
  ('c0000000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000/m3.webp', 'map', 'image/webp', 100, 100, 100);
insert into public.maps (world_id, name, base_asset_id, width, height, visibility, visible_to) values
  ('a1000000-0000-0000-0000-000000000000', 'M8', 'c0000000-0000-0000-0000-000000000003', 100, 100, 'custom', '{c3000000-0000-0000-0000-000000000000,d5000000-0000-0000-0000-000000000000}');
insert into public.pages (world_id, title, visibility, visible_to) values
  ('a2000000-0000-0000-0000-000000000000', 'Página 1', 'custom', '{c4000000-0000-0000-0000-000000000000,d6000000-0000-0000-0000-000000000000}');
select lives_ok($$ delete from public.worlds where id = 'a1000000-0000-0000-0000-000000000000' $$, 'borrar un mundo con un mapa que nombra dos audiencias no falla');
select lives_ok($$ delete from public.worlds where id = 'a2000000-0000-0000-0000-000000000000' $$, 'borrar un mundo con una página que nombra dos audiencias no falla');

select * from finish();
rollback;
