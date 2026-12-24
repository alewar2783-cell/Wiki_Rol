-- Atlas (M1): lo que alguien no ve no viaja, importar no abre nada, y borrar una audiencia tampoco.
begin;
select plan(27);

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111') $$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222') $$;
create function pg_temp.as_bruno() returns void language sql as $$ select pg_temp.act_as('33333333-3333-3333-3333-333333333333') $$;
create function pg_temp.atlas(p_map int, p_as uuid default null) returns jsonb language sql as $$
  select public.get_atlas('a0000000-0000-0000-0000-000000000000', ('b1000000-0000-0000-0000-00000000000' || p_map)::uuid, p_as);
$$;
-- nombres de los mapas y de las marcas que viajan, en orden
create function pg_temp.maps(p jsonb) returns text language sql as $$
  select string_agg(m ->> 'name', ',' order by m ->> 'name') from jsonb_array_elements(p -> 'maps') m;
$$;
create function pg_temp.marks(p jsonb) returns text language sql as $$
  select string_agg(distinct k ->> 'name', ',' order by k ->> 'name')
  from jsonb_array_elements(p -> 'maps') m, jsonb_array_elements(m -> 'marks') k;
$$;
create function pg_temp.roads(p jsonb) returns int language sql as $$
  select coalesce(sum(jsonb_array_length(m -> 'roads')), 0)::int from jsonb_array_elements(p -> 'maps') m;
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'carla@test.local', '{"full_name": "Carla"}');
insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-atlas', '11111111-1111-1111-1111-111111111111'),
  ('a2000000-0000-0000-0000-000000000000', 'Ajeno', 'ajeno-atlas', '44444444-4444-4444-4444-444444444444');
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
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');
insert into public.assets (id, world_id, storage_path, kind, mime, size_bytes, width, height) values
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/a1.webp', 'map', 'image/webp', 100, 100, 100);
insert into public.maps (id, world_id, name, base_asset_id, width, height, visibility) values
  ('b1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Mundo', 'c0000000-0000-0000-0000-000000000001', 100, 100, 'gm'),
  ('b1000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'Bosque', 'c0000000-0000-0000-0000-000000000001', 100, 100, 'gm'),
  ('b1000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', 'Suelto', 'c0000000-0000-0000-0000-000000000001', 100, 100, 'all');

create temp table payload (data jsonb);
grant select on payload to authenticated;
insert into payload values ('{
  "marks": [
    {"key": "p:v1", "kind": "place", "name": "Aldea"},
    {"key": "p:v2", "kind": "place", "name": "Torre"},
    {"key": "z:Bosque", "kind": "zone", "name": "Zona"},
    {"key": "i:mundo/i1", "kind": "island", "name": "Isla"}],
  "maps": [
    {"id": "b1000000-0000-0000-0000-000000000001", "key": "mundo", "hash": "h1", "drawing": {},
     "spots": [{"mark": "p:v1", "data": {"x": 1}}, {"mark": "p:v2", "data": {"x": 2}}, {"mark": "z:Bosque", "data": {}},
               {"mark": "i:mundo/i1", "data": {"hash": "hi"}, "asset": "c0000000-0000-0000-0000-000000000001"}],
     "roads": [{"from": "p:v1", "to": "p:v2", "via": []}]},
    {"id": "b1000000-0000-0000-0000-000000000002", "key": "bosque", "parent": "mundo", "mark": "z:Bosque",
     "x": 50, "y": 50, "scale": 2, "hash": "h2", "drawing": {},
     "spots": [{"mark": "p:v1", "data": {"x": 3}}], "roads": []}]}');

-- ── Quién importa ────────────────────────────────────────────────────────
select ok(not has_table_privilege('authenticated', 'public.atlas_marks', 'select')
  and not has_table_privilege('authenticated', 'public.atlas_spots', 'select')
  and not has_table_privilege('authenticated', 'public.atlas_maps', 'select')
  and not has_table_privilege('authenticated', 'public.atlas_roads', 'select'), 'las tablas no se leen directo');
select ok(not has_function_privilege('anon', 'public.get_atlas(uuid, uuid, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.import_atlas(uuid, jsonb)', 'execute'), 'sin sesión no hay atlas');
select pg_temp.as_ana();
select throws_ok($$ select public.import_atlas('a0000000-0000-0000-0000-000000000000', (select data from payload)) $$,
  '42501', null, 'una jugadora no importa');
select throws_ok($$ select public.atlas_import_state('a0000000-0000-0000-0000-000000000000') $$,
  '42501', null, 'ni ve qué hay importado');
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select throws_ok($$ select public.import_atlas('a2000000-0000-0000-0000-000000000000', (select data from payload)) $$,
  '23503', null, 'el GM de otro mundo no usa estos mapas en el suyo');

-- ── Lo ve el GM ──────────────────────────────────────────────────────────
select pg_temp.as_gm();
select lives_ok($$ select public.import_atlas('a0000000-0000-0000-0000-000000000000', (select data from payload)) $$,
  'el GM importa');
select is(pg_temp.maps(pg_temp.atlas(2)), 'Bosque,Mundo', 'desde el mapa de adentro, el GM recibe todo el atlas');
select is(pg_temp.atlas(2) ->> 'root', 'b1000000-0000-0000-0000-000000000001', 'que empieza en el mundo');
select is(pg_temp.marks(pg_temp.atlas(1)), 'Aldea,Isla,Torre,Zona', 'con todas las marcas');
select is(pg_temp.atlas(3), null, 'un mapa común no es del atlas');

-- ── Todo nace oculto ─────────────────────────────────────────────────────
select pg_temp.as_ana();
select is(pg_temp.atlas(1), null, 'con el mapa oculto, la jugadora no recibe nada');
select pg_temp.as_admin();
update public.maps set visibility = 'all' where name in ('Mundo', 'Bosque');
select pg_temp.as_ana();
select is(pg_temp.marks(pg_temp.atlas(1)), null, 'con el mapa a la vista, ninguna marca');
select is(pg_temp.maps(pg_temp.atlas(1)), 'Mundo', 'y el mapa de adentro no existe: su zona está oculta');
select is(pg_temp.atlas(2) -> 'maps' -> 0 -> 'parent', 'null'::jsonb, 'visto solo, no cuenta que cuelga de otro');

-- ── Descubrir para una partida ───────────────────────────────────────────
select pg_temp.as_admin();
update public.atlas_marks set visibility = 'custom', visible_to = '{d1000000-0000-0000-0000-000000000000}'
  where key in ('p:v1', 'z:Bosque', 'i:mundo/i1');
select pg_temp.as_ana();
select is(pg_temp.marks(pg_temp.atlas(1)), 'Aldea,Isla,Zona', 'Ana recibe lo de su partida, también la isla');
select is(pg_temp.roads(pg_temp.atlas(1)), 0, 'un camino con una punta oculta no viaja');
select is(pg_temp.maps(pg_temp.atlas(1)), 'Bosque,Mundo', 'y se abre el mapa de esa zona');
select ok(pg_temp.atlas(1)::text !~ 'Torre|"hash"', 'nada de lo oculto aparece en la respuesta');
select pg_temp.as_bruno();
select is(pg_temp.marks(pg_temp.atlas(1)), null, 'el jugador de otra partida no recibe nada de eso');
select pg_temp.as_gm();
select is(pg_temp.marks(pg_temp.atlas(1, 'f1000000-0000-0000-0000-000000000000')), 'Aldea,Isla,Zona', '«Ver como» Ana muestra lo de Ana');
select is(pg_temp.marks(pg_temp.atlas(1, 'f2000000-0000-0000-0000-000000000000')), null, 'y como Bruno, lo de Bruno');

-- ── Una página oculta no da su título ────────────────────────────────────
select pg_temp.as_admin();
insert into public.pages (id, world_id, title, visibility) values
  ('b9000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Secreta', 'gm');
update public.atlas_marks set page_id = 'b9000000-0000-0000-0000-000000000001' where key = 'p:v1';
select pg_temp.as_ana();
select is(pg_temp.marks(pg_temp.atlas(1)), '???,Isla,Zona', 'lugar visible con página oculta: «???»');

-- ── Volver a importar ────────────────────────────────────────────────────
select pg_temp.as_gm();
select public.import_atlas('a0000000-0000-0000-0000-000000000000',
  jsonb_set((select data from payload), '{marks,0,name}', '"Aldea nueva"'));
select pg_temp.as_admin();
select is((select name || ' ' || visibility::text || ' ' || (page_id is not null)::text from public.atlas_marks where key = 'p:v1'),
  'Aldea nueva custom true', 'cambia el nombre y conserva quién la ve y su página');
select is((select visibility::text from public.atlas_marks where key = 'p:v2'), 'gm', 'lo oculto sigue oculto');

-- ── Entrar a la partida, borrarla, y borrar el mapa ──────────────────────
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');
select ok((select eff_visible_to @> '{f3000000-0000-0000-0000-000000000000}' from public.atlas_marks where key = 'z:Bosque'),
  'quien entra a la partida ve lo que ella descubrió');
delete from public.playthroughs where id = 'd1000000-0000-0000-0000-000000000000';
select is((select visibility::text || visible_to::text || eff_visible_to::text from public.atlas_marks where key = 'z:Bosque'),
  'custom{}{}', 'borrar la partida no falla ni abre nada');
delete from public.maps where name = 'Bosque';
select is((select count(*)::int from public.atlas_maps), 1, 'borrar un mapa se lleva su parte del atlas');

select * from finish();
rollback;
