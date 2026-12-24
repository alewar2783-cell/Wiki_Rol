-- Atlas (M3): editar en la wiki. Solo el GM; a los jugadores no les llega nada de lo oculto ni de cómo se guarda; otra
-- pestaña y una importación no pisan nada en silencio; y borrar un mapa avisa a quien lo veía.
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
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-atlas3', '11111111-1111-1111-1111-111111111111'),
  ('a2000000-0000-0000-0000-000000000000', 'Ajeno', 'ajeno-atlas3', '44444444-4444-4444-4444-444444444444');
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

-- La revisión de un mapa y lo que hay en él (como administrador)
create function pg_temp.rev(p_map int) returns uuid language sql security definer as $$
  select revision from public.atlas_maps where map_id = ('b1000000-0000-0000-0000-00000000000' || p_map)::uuid;
$$;
create function pg_temp.spot(p_map int, p_key text) returns text language sql security definer as $$
  select o.data ->> 'x' from public.atlas_spots o
  where o.map_id = ('b1000000-0000-0000-0000-00000000000' || p_map)::uuid and o.mark_id = pg_temp.mark(p_key);
$$;
create function pg_temp.one(p_sql text) returns text language plpgsql security definer as $$
declare v text; begin execute p_sql into v; return v; end;
$$;
-- Guardar en un mapa lo que diga p_change, con la revisión que se le pase (o la de ahora)
create function pg_temp.save(p_map int, p_change jsonb, p_marks jsonb default '[]', p_base uuid default null, p_next uuid default gen_random_uuid())
returns jsonb language sql as $$
  select public.save_atlas_edit('a0000000-0000-0000-0000-000000000000', jsonb_build_object('marks', p_marks, 'maps', jsonb_build_array(
    jsonb_build_object('id', ('b1000000-0000-0000-0000-00000000000' || p_map)::uuid, 'next', p_next, 'spots', '[]'::jsonb, 'gone', '[]'::jsonb,
                       'bases', jsonb_build_array(coalesce(p_base, pg_temp.rev(p_map)))) || p_change)));
$$;
create function pg_temp.move(p_key text, p_x int) returns jsonb language sql as $$
  select jsonb_build_object('spots', jsonb_build_array(jsonb_build_object('mark', pg_temp.mark(p_key), 'data', jsonb_build_object('x', p_x))));
$$;

-- El archivo de siempre, con algo más dicho del primer mapa
create function pg_temp.file(p_extra jsonb) returns jsonb language sql as $$
  select jsonb_set(data, '{maps,0}', (data #> '{maps,0}') || p_extra) from payload;
$$;

-- La aldea, descubierta para Ana; el mundo lo ven los dos
select pg_temp.as_gm();
select public.set_atlas_mark_audience(pg_temp.mark('p:v1'), 'custom', '{d1000000-0000-0000-0000-000000000000}');
select pg_temp.as_admin();
update public.maps set visibility = 'all' where name = 'Mundo';
select pg_temp.told();

-- ── Quién edita ──────────────────────────────────────────────────────────
select ok(not has_table_privilege('authenticated', 'public.atlas_versions', 'select')
  and not has_function_privilege('authenticated', 'public.atlas_keep_version(uuid, text)', 'execute')
  and not has_function_privilege('authenticated', 'public.atlas_drop_loose_marks(uuid)', 'execute'), 'las versiones no se leen ni se escriben directo');
select ok(not has_function_privilege('anon', 'public.open_atlas_editor(uuid, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.save_atlas_edit(uuid, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.get_atlas_versions(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.restore_atlas_version(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.delete_atlas_map(uuid)', 'execute'), 'sin sesión no se edita');
select pg_temp.as_ana();
select throws_ok($$ select public.open_atlas_editor('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'una jugadora no abre el editor');
select throws_ok($$ select pg_temp.save(1, pg_temp.move('p:v1', 9)) $$, '42501', null, 'ni guarda');
select throws_ok($$ select public.get_atlas_versions('b1000000-0000-0000-0000-000000000001') $$, '42501', null, 'ni ve las versiones');
select throws_ok($$ select public.get_atlas_versions('b1000000-0000-0000-0000-000000000099') $$, '42501', null,
  'y un mapa que no existe responde igual');
select is(public.delete_atlas_map('b1000000-0000-0000-0000-000000000001'), false, 'ni borra un mapa');
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select throws_ok($$ select pg_temp.save(1, pg_temp.move('p:v1', 9)) $$, '42501', null, 'el GM de otro mundo tampoco guarda');
select is(public.save_atlas_edit('a2000000-0000-0000-0000-000000000000', jsonb_build_object('marks', '[]'::jsonb, 'maps', jsonb_build_array(
    jsonb_build_object('id', 'b1000000-0000-0000-0000-000000000001', 'bases', jsonb_build_array(pg_temp.rev(1)), 'next', gen_random_uuid(),
                       'spots', '[]'::jsonb, 'gone', '[]'::jsonb, 'drawing', '{"pisado": 1}'::jsonb)))) -> 'conflicts' ->> 0,
  'b1000000-0000-0000-0000-000000000001', 'ni desde su propio mundo');

-- ── Guardar ──────────────────────────────────────────────────────────────
select pg_temp.as_admin();
create temp table seen (who text, atlas jsonb);
grant all on seen to authenticated;
create temp table revs as select pg_temp.rev(1) as first;
grant select on revs to authenticated;
select pg_temp.as_bruno();
insert into seen values ('bruno', pg_temp.atlas(1));
select pg_temp.as_gm();
select is(public.open_atlas_editor('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001')
            -> 'revisions' ->> 'b1000000-0000-0000-0000-000000000001', pg_temp.rev(1)::text, 'el editor recibe la revisión de cada mapa');
select is(pg_temp.save(1, pg_temp.move('p:v2', 77), p_next => 'aaaaaaaa-0000-4000-8000-0000000000f1') -> 'conflicts', '[]'::jsonb, 'el GM guarda');
select is(pg_temp.spot(1, 'p:v2') || ' ' || pg_temp.spot(1, 'p:v1'), '77 1', 'cambia lo que se movió y nada más');
select is(pg_temp.told(), null, 'mover algo no avisa a nadie');
select is(pg_temp.save(1, pg_temp.move('p:v2', 5), p_base => (select first from revs)) -> 'conflicts' ->> 0,
  'b1000000-0000-0000-0000-000000000001', 'con una revisión vieja no guarda, y dice qué mapa cambió');
select is(pg_temp.spot(1, 'p:v2'), '77', 'y no pisa nada');
select is(pg_temp.save(1, jsonb_build_object('bases', jsonb_build_array((select first from revs), 'aaaaaaaa-0000-4000-8000-0000000000f1')))
  -> 'conflicts', '[]'::jsonb, 'quien no recibió la respuesta reconoce su propio guardado');

-- ── Lo nuevo nace oculto, y nada de esto llega a un jugador ──────────────
select pg_temp.save(1, '{"spots": [{"mark": "ffffffff-0000-4000-8000-000000000001", "data": {"x": 40}}]}',
  '[{"id": "ffffffff-0000-4000-8000-000000000001", "kind": "place", "name": "Guarida"}]');
select is(pg_temp.one($$ select visibility::text from public.atlas_marks where name = 'Guarida' $$), 'gm', 'un lugar nuevo nace oculto');
select is(pg_temp.told(), null, 'y no avisa');
select pg_temp.as_bruno();
select is(pg_temp.atlas(1), (select atlas from seen), 'después de todo eso, Bruno recibe exactamente lo mismo');
select ok(pg_temp.atlas(1)::text !~ 'revision|edited|version|Guarida', 'sin revisiones ni versiones');
select pg_temp.as_gm();
select pg_temp.save(1, '{}', jsonb_build_array(jsonb_build_object('id', pg_temp.mark('p:v2'), 'kind', 'place', 'name', 'Torre rota', 'rename', true)));
select is(pg_temp.told(), null, 'cambiar el nombre de algo oculto no avisa');
select pg_temp.save(1, '{}', jsonb_build_array(jsonb_build_object('id', pg_temp.mark('p:v1'), 'kind', 'place', 'name', 'Aldea vieja', 'rename', true)));
select is(pg_temp.told(), 'ana', 'el de algo a la vista, solo a quien lo ve');

-- ── Quitar ───────────────────────────────────────────────────────────────
select throws_ok($$ select pg_temp.save(1, jsonb_build_object('gone', jsonb_build_array(pg_temp.mark('z:Bosque')))) $$,
  '23514', null, 'lo que tiene un mapa adentro no se quita');
select pg_temp.save(1, jsonb_build_object('gone', jsonb_build_array(pg_temp.mark('p:v1')), 'roads', '[]'::jsonb));
select pg_temp.as_ana();
select is(pg_temp.marks(pg_temp.atlas(1)), null, 'lo quitado deja de viajar');
select pg_temp.as_gm();
select pg_temp.save(1, pg_temp.move('p:v1', 1), jsonb_build_array(jsonb_build_object('id', pg_temp.mark('p:v1'), 'kind', 'place', 'name', 'Otra')));
select pg_temp.as_ana();
select is(pg_temp.marks(pg_temp.atlas(1)), 'Aldea vieja', 'y al deshacer vuelve con su nombre y para quien lo veía');

-- ── Versiones ────────────────────────────────────────────────────────────
select pg_temp.as_gm();
select is(jsonb_array_length(public.get_atlas_versions('b1000000-0000-0000-0000-000000000001')), 1,
  'editar seguido deja una sola versión: la de antes de empezar');
select public.restore_atlas_version((public.get_atlas_versions('b1000000-0000-0000-0000-000000000001') -> 0 ->> 'id')::uuid);
select is(pg_temp.spot(1, 'p:v2') || ' ' || coalesce(pg_temp.one($$ select count(*) from public.atlas_roads $$), ''), '2 1',
  'volver a una versión trae las posiciones y los caminos de antes');
select is(public.get_atlas_versions('b1000000-0000-0000-0000-000000000001') -> 0 ->> 'reason', 'restore', 'y guarda cómo estaba');

-- ── Volver a importar ────────────────────────────────────────────────────
select pg_temp.save(1, pg_temp.move('p:v2', 88));
select is(public.atlas_import_state('a0000000-0000-0000-0000-000000000000') #>> '{maps,0,edited}'
          || (public.atlas_import_state('a0000000-0000-0000-0000-000000000000') #>> '{maps,1,edited}') in ('truefalse', 'falsetrue'),
  true, 'el importador sabe qué mapas se editaron');
select throws_ok($$ select public.import_atlas('a0000000-0000-0000-0000-000000000000', (select data from payload)) $$, '55000', null,
  'un mapa editado no se pisa sin decirlo');
select public.import_atlas('a0000000-0000-0000-0000-000000000000', pg_temp.file('{"keep": true, "hash": "h9"}'));
select is(pg_temp.spot(1, 'p:v2') || pg_temp.one($$ select ground_hash from public.atlas_maps where key = 'mundo' $$)
          || pg_temp.one($$ select name from public.atlas_marks where key = 'p:v2' $$), '88h9Torre rota',
  'conservar deja los lugares y los nombres, y toma el suelo nuevo');
select throws_ok($$ select public.import_atlas('a0000000-0000-0000-0000-000000000000', pg_temp.file(jsonb_build_object('base', (select first from revs)))) $$,
  '55000', null, 'reemplazar exige haber visto lo último');
select public.import_atlas('a0000000-0000-0000-0000-000000000000', pg_temp.file(jsonb_build_object('base', pg_temp.rev(1))));
select is(pg_temp.spot(1, 'p:v2') || (public.get_atlas_versions('b1000000-0000-0000-0000-000000000001') -> 0 ->> 'reason'), '2import',
  'reemplazar trae lo del archivo y guarda antes una versión');
select is(pg_temp.one($$ select visibility::text from public.atlas_marks where key = 'p:v1' $$), 'custom', 'lo descubierto sigue descubierto');
select pg_temp.told();

-- ── Borrar un mapa ───────────────────────────────────────────────────────
select is(public.delete_atlas_map('b1000000-0000-0000-0000-000000000003'), false, 'un mapa común sigue por el camino de siempre');
select public.delete_atlas_map('b1000000-0000-0000-0000-000000000002');
select is(pg_temp.told(), null, 'borrar un mapa oculto no avisa');
select public.delete_atlas_map('b1000000-0000-0000-0000-000000000001');
select is(pg_temp.told() || pg_temp.one($$ select count(*) from public.maps where name = 'Mundo' $$), 'ana,bruno0',
  'borrar uno a la vista avisa a quienes lo veían');

select * from finish();
rollback;
