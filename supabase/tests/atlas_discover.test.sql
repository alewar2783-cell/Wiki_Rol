-- Atlas (M2): solo el GM enlaza y descubre, el aviso en vivo llega solo a quien le cambió algo que ve, y la imagen de una
-- isla se abre solo si se ven la isla y su mapa.
begin;
select plan(37);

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
create function pg_temp.marks(p jsonb) returns text language sql as $$
  select string_agg(distinct k ->> 'name', ',' order by k ->> 'name')
  from jsonb_array_elements(p -> 'maps') m, jsonb_array_elements(m -> 'marks') k;
$$;
-- El id de una marca por su clave (como administrador, para no depender de los permisos)
create function pg_temp.mark(p_key text) returns uuid language sql security definer as $$
  select id from public.atlas_marks where key = p_key and world_id = 'a0000000-0000-0000-0000-000000000000';
$$;
-- A quién se avisó desde la última vez que se preguntó
create function pg_temp.told() returns text language plpgsql security definer as $$
declare v text;
begin
  select string_agg(p.name, ',' order by p.name) into v from (
    select distinct split_part(u.email, '@', 1) as name from public.atlas_events e join auth.users u on u.id = e.user_id) p;
  delete from public.atlas_events;
  return v;
end;
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'carla@test.local', '{"full_name": "Carla"}');
insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-atlas2', '11111111-1111-1111-1111-111111111111'),
  ('a2000000-0000-0000-0000-000000000000', 'Ajeno', 'ajeno-atlas2', '44444444-4444-4444-4444-444444444444');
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
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/a1.webp', 'map', 'image/webp', 100, 100, 100),
  ('c0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/a2.webp', 'map', 'image/webp', 100, 100, 100);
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
               {"mark": "i:mundo/i1", "data": {"hash": "hi"}, "asset": "c0000000-0000-0000-0000-000000000002"}],
     "roads": [{"from": "p:v1", "to": "p:v2", "via": []}]},
    {"id": "b1000000-0000-0000-0000-000000000002", "key": "bosque", "parent": "mundo", "mark": "z:Bosque",
     "x": 50, "y": 50, "scale": 2, "hash": "h2", "drawing": {},
     "spots": [{"mark": "p:v1", "data": {"x": 3}}], "roads": []}]}');

select pg_temp.as_gm();
select public.import_atlas('a0000000-0000-0000-0000-000000000000', (select data from payload));
select pg_temp.as_admin();
insert into public.pages (id, world_id, title, visibility) values
  ('b9000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Página de la aldea', 'gm');
insert into public.pages (id, world_id, title) values
  ('b9000000-0000-0000-0000-000000000002', 'a2000000-0000-0000-0000-000000000000', 'De otro mundo');

-- ── Quién cambia algo ────────────────────────────────────────────────────
select ok(not has_function_privilege('anon', 'public.set_atlas_mark_audience(uuid, public.visibility_level, uuid[])', 'execute')
  and not has_function_privilege('anon', 'public.link_atlas_mark(uuid, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.atlas_gm_info(uuid, uuid)', 'execute'), 'sin sesión no se cambia nada');
select ok(not has_function_privilege('authenticated', 'public.atlas_viewers(uuid, public.visibility_level, uuid[], uuid)', 'execute'),
  'nadie pregunta directo quién ve qué');
select pg_temp.as_ana();
select throws_ok($$ select public.set_atlas_mark_audience(pg_temp.mark('p:v1'), 'all') $$,
  '42501', 'Solo el GM cambia un atlas', 'una jugadora no descubre');
select throws_ok($$ select public.set_atlas_mark_audience('00000000-0000-4000-8000-000000000001', 'all') $$,
  '42501', 'Solo el GM cambia un atlas', 'y una marca que no existe responde igual que una oculta');
select throws_ok($$ select public.link_atlas_mark(pg_temp.mark('p:v1'), null) $$, '42501', null, 'ni enlaza');
select throws_ok($$ select public.atlas_gm_info('a0000000-0000-0000-0000-000000000000') $$, '42501', null, 'ni ve quién ve qué');
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select throws_ok($$ select public.set_atlas_mark_audience(pg_temp.mark('p:v1'), 'all') $$,
  '42501', null, 'el GM de otro mundo tampoco');
select pg_temp.as_gm();
select throws_ok($$ select public.link_atlas_mark(pg_temp.mark('p:v1'), 'b9000000-0000-0000-0000-000000000002') $$,
  '23503', null, 'una página de otro mundo no se enlaza');
select throws_ok($$ select public.set_atlas_mark_audience(pg_temp.mark('p:v1'), 'custom', '{a2000000-0000-0000-0000-000000000000}') $$,
  '23514', null, 'ni se muestra a alguien de otro mundo');

-- ── Descubrir ────────────────────────────────────────────────────────────
select public.set_atlas_mark_audience(pg_temp.mark('p:v1'), 'custom', '{d1000000-0000-0000-0000-000000000000}');
select is(pg_temp.told(), null, 'con el mapa oculto, descubrir un lugar no avisa a nadie');
select pg_temp.as_admin();
update public.maps set visibility = 'custom', visible_to = '{d1000000-0000-0000-0000-000000000000}' where name = 'Mundo';
select is(pg_temp.told(), 'ana', 'mostrar el mapa a una partida le avisa a ella');
update public.maps set visible_to = visible_to || '{d2000000-0000-0000-0000-000000000000}'::uuid[] where name = 'Mundo';
select is(pg_temp.told(), 'bruno', 'y mostrarlo a otra no le avisa a quien ya lo veía');
update public.maps set visibility = 'all', name = 'Mundo' where name = 'Mundo';
select is(pg_temp.told(), null, 'si los ve la misma gente, no hay aviso');
update public.maps set visibility = 'gm' where name = 'Suelto';
select is(pg_temp.told(), null, 'un mapa que no es del atlas no avisa');
select pg_temp.as_ana();
select is(pg_temp.marks(pg_temp.atlas(1)), 'Aldea', 'Ana ve el lugar descubierto para su partida');
select pg_temp.as_bruno();
select is(pg_temp.marks(pg_temp.atlas(1)), null, 'Bruno, de otra partida, no');
select pg_temp.as_gm();
select public.set_atlas_mark_audience(pg_temp.mark('p:v2'), 'custom', '{d1000000-0000-0000-0000-000000000000}');
select is(pg_temp.told(), 'ana', 'el aviso le llega solo a la partida que lo descubrió');
select public.set_atlas_mark_audience(pg_temp.mark('p:v2'), 'custom',
  '{d1000000-0000-0000-0000-000000000000,d2000000-0000-0000-0000-000000000000}');
select is(pg_temp.told(), 'bruno', 'quien ya lo veía no se entera de que se mostró a otros');
select public.set_atlas_mark_audience(pg_temp.mark('p:v2'), 'gm');
select is(pg_temp.told(), 'ana,bruno', 'volver a ocultarlo avisa a quienes lo veían');

-- ── Islas ────────────────────────────────────────────────────────────────
create function pg_temp.reads_island() returns boolean language sql as $$
  select public.can_read_asset('c0000000-0000-0000-0000-000000000002');
$$;
select pg_temp.as_ana();
select ok(not pg_temp.reads_island(), 'la imagen de una isla oculta no se abre, ni sabiendo su id');
select pg_temp.as_gm();
select ok(pg_temp.reads_island(), 'el GM sí');
select public.set_atlas_mark_audience(pg_temp.mark('i:mundo/i1'), 'custom', '{d1000000-0000-0000-0000-000000000000}');
select is(pg_temp.told(), 'ana', 'descubrir una isla avisa a esa partida');
select pg_temp.as_ana();
select is(pg_temp.marks(pg_temp.atlas(1)), 'Aldea,Isla', 'Ana recibe la isla');
select ok(pg_temp.reads_island(), 'y abre su imagen');
select pg_temp.as_bruno();
select ok(not pg_temp.reads_island() and pg_temp.atlas(1)::text !~ 'Isla|c0000000-0000-0000-0000-000000000002',
  'Bruno, de otra partida, ni la recibe ni abre su imagen');
select pg_temp.as_admin();
update public.maps set visibility = 'gm' where name = 'Mundo';
select is(pg_temp.told(), 'ana,bruno', 'ocultar el mapa entero avisa a quienes lo veían');
select pg_temp.as_ana();
select ok(not pg_temp.reads_island() and pg_temp.atlas(1) is null, 'con el mapa oculto, tampoco se abre la isla descubierta');
select pg_temp.as_admin();
update public.maps set visibility = 'all' where name = 'Mundo';
select pg_temp.as_gm();
select public.set_atlas_mark_audience(pg_temp.mark('i:mundo/i1'), 'gm');
select pg_temp.told();

-- ── Lo que ve el GM para decidir ─────────────────────────────────────────
create function pg_temp.info(p_playthrough uuid) returns jsonb language sql as $$
  select public.atlas_gm_info('a0000000-0000-0000-0000-000000000000', p_playthrough);
$$;
select is(pg_temp.info('d1000000-0000-0000-0000-000000000000') -> 'marks' -> pg_temp.mark('p:v1')::text ->> 'seen', 'true',
  'la partida que lo descubrió lo ve');
select is(pg_temp.info('d2000000-0000-0000-0000-000000000000') -> 'marks' -> pg_temp.mark('p:v1')::text ->> 'seen', 'false',
  'la otra no');
select is(pg_temp.info('d1000000-0000-0000-0000-000000000000') -> 'maps' -> 'b1000000-0000-0000-0000-000000000002' ->> 'seen',
  'false', 'el mapa de adentro sigue oculto');

-- ── Enlazar ──────────────────────────────────────────────────────────────
select public.link_atlas_mark(pg_temp.mark('p:v2'), 'b9000000-0000-0000-0000-000000000001');
select is(pg_temp.told(), null, 'enlazar un lugar oculto no avisa');
select public.link_atlas_mark(pg_temp.mark('p:v1'), 'b9000000-0000-0000-0000-000000000001');
select is(pg_temp.told(), 'ana', 'enlazar uno a la vista avisa a quien lo ve');
select is(pg_temp.info('d1000000-0000-0000-0000-000000000000') -> 'marks' -> pg_temp.mark('p:v1')::text ->> 'pageSeen', 'false',
  'el GM sabe que la página está oculta');
select pg_temp.as_ana();
select is(pg_temp.marks(pg_temp.atlas(1)), '???', 'y Ana no recibe su título');
select pg_temp.as_gm();
select public.link_atlas_mark(pg_temp.mark('p:v1'), null);
select pg_temp.as_ana();
select is(pg_temp.marks(pg_temp.atlas(1)), 'Aldea', 'sin página vuelve a verse su nombre');

-- ── Los avisos ───────────────────────────────────────────────────────────
select is((select count(*)::int from public.atlas_events), 1, 'cada quien lee los suyos');
select pg_temp.as_bruno();
select is((select count(*)::int from public.atlas_events), 0, 'y los de otra persona no existen');

select * from finish();
rollback;
