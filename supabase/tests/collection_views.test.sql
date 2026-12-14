-- Tests pgTAP de F4.3: vistas guardadas (su configuración llega recortada) y portada de la galería.
-- Mundo: Los Lobos (Lyra de Ana, Tork de Bruno). La carpeta "Bestiario" (todos) es una colección
-- con las entradas Lobo y Dragón (todos), Liche (solo GM) y Basilisco (solo Tork). Columnas:
-- Nivel, Tipo, Hábitat, "Debilidad CANARIO" (columna oculta), Aparece en (relación) y Guarida
-- (relación de una sola página). La celda Nivel del Dragón está oculta.
begin;
select plan(13);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'intruso@test.local', '{"full_name": "Intruso"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.entries(p_as uuid default null) returns jsonb language sql as $$
  select public.get_collection_entries('c0000000-0000-0000-0000-000000000001', p_as);
$$;
-- Títulos de las entradas y nombres de las columnas que llegan
create function pg_temp.titles(p_as uuid default null) returns text language sql as $$
  select coalesce(string_agg(e ->> 'title', ',' order by e ->> 'title'), '')
  from jsonb_array_elements(pg_temp.entries(p_as) -> 'entries') as e;
$$;
create function pg_temp.columns(p_as uuid default null) returns text language sql as $$
  select coalesce(string_agg(c ->> 'label', ',' order by c ->> 'label'), '')
  from jsonb_array_elements(pg_temp.entries(p_as) -> 'columns') as c;
$$;
create function pg_temp.entry(p_title text, p_as uuid default null) returns jsonb language sql as $$
  select e from jsonb_array_elements(pg_temp.entries(p_as) -> 'entries') as e where e ->> 'title' = p_title;
$$;
create function pg_temp.backlinks(p_page uuid) returns text language sql as $$
  select coalesce(string_agg(source_title || ':' || snippet, ',' order by source_title, snippet), '')
  from public.get_page_backlinks(p_page);
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111'),
  ('a9000000-0000-0000-0000-000000000000', 'Ajeno', 'ajeno-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name)
  values ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'), -- Lyra
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'); -- Tork

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into public.pages (id, world_id, title, kind, visibility, visible_to) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Bestiario', 'folder', 'all', '{}'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'Notas del GM', 'folder', 'gm', '{}'),
  ('b0000000-0000-0000-0000-000000000010', 'a0000000-0000-0000-0000-000000000000', 'Bosque', 'page', 'all', '{}'),
  ('b0000000-0000-0000-0000-000000000011', 'a0000000-0000-0000-0000-000000000000', 'Guarida secreta', 'page', 'gm', '{}'),
  ('b9000000-0000-0000-0000-000000000001', 'a9000000-0000-0000-0000-000000000000', 'Otro mundo', 'page', 'all', '{}');

insert into public.collections (id, world_id, root_page_id) values
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001');
insert into public.pages (id, world_id, parent_id, collection_id, title, visibility) values
  ('b0000000-0000-0000-0000-000000000021', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Lobo', 'all');
insert into public.property_definitions (id, world_id, collection_id, key, label, type, position, visibility) values
  ('90000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'nivel', 'Nivel', 'number', 'a0', 'all'),
  ('90000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'debilidad', 'Debilidad', 'text', 'a1', 'gm');
-- Portada: la primera pestaña oculta, la segunda visible
insert into public.assets (id, world_id, storage_path, mime, size_bytes) values
  ('a5000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/oculta.webp', 'image/webp', 10),
  ('a5000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/visible.webp', 'image/webp', 10);
insert into public.infobox_images (world_id, page_id, label, asset_id, position, visibility) values
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000021', 'Secreta', 'a5000000-0000-0000-0000-000000000001', 'a0', 'gm'),
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000021', 'Normal', 'a5000000-0000-0000-0000-000000000002', 'a1', 'all');

select lives_ok($$
  insert into public.collection_views (id, world_id, collection_id, name, kind, config) values
    ('77000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001',
     'Débiles al fuego', 'gallery',
     '{"filter": {"columnId": "90000000-0000-0000-0000-000000000004", "value": "fuego CANARIO-filtro"},
       "sort": {"by": "90000000-0000-0000-0000-000000000004", "dir": "asc"},
       "groupBy": "90000000-0000-0000-0000-000000000004",
       "hidden": ["90000000-0000-0000-0000-000000000004", "90000000-0000-0000-0000-000000000001"],
       "cardColumns": ["90000000-0000-0000-0000-000000000004", "90000000-0000-0000-0000-000000000001"],
       "widths": {"title": 300, "90000000-0000-0000-0000-000000000004": 120},
       "cardSize": "l", "otra": "CANARIO-extra"}')
$$, 'El GM guarda una vista');
select is(
  (public.get_collection_entries('c0000000-0000-0000-0000-000000000001') -> 'views' -> 0 -> 'config' -> 'filter' ->> 'value'),
  'fuego CANARIO-filtro', 'El GM recibe la configuración completa');
select is(
  public.get_collection_entries('c0000000-0000-0000-0000-000000000001') -> 'entries' -> 0 ->> 'cover',
  'a5000000-0000-0000-0000-000000000001', 'El GM ve como portada la primera pestaña (aunque esté oculta)');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(
  public.get_collection_entries('c0000000-0000-0000-0000-000000000001') -> 'views' -> 0 -> 'config',
  '{"hidden": ["90000000-0000-0000-0000-000000000001"], "widths": {"title": 300},
    "cardSize": "l", "cardColumns": ["90000000-0000-0000-0000-000000000001"]}'::jsonb,
  'A Ana le llega la vista sin nada de la columna oculta (ni el filtro, ni el orden, ni la agrupación)');
select ok(public.get_collection_entries('c0000000-0000-0000-0000-000000000001')::text not like '%CANARIO%',
  'Nada de la vista oculta llega a Ana');
select is(
  public.get_collection_entries('c0000000-0000-0000-0000-000000000001') -> 'entries' -> 0 ->> 'cover',
  'a5000000-0000-0000-0000-000000000002', 'La portada de Ana es la primera pestaña que puede ver');
select is((select name from public.collection_views), 'Débiles al fuego', 'Ana ve el nombre de las vistas');
select throws_ok($$ select config from public.collection_views $$, '42501', null,
  'Ana no puede leer la configuración directamente');
select throws_ok($$
  insert into public.collection_views (world_id, collection_id, name)
  values ('a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'Mía')
$$, '42501', null, 'Un jugador no crea vistas');

-- F11b (DB-09): la vista «Línea de tiempo» guarda qué columna «Fecha» usa
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into public.property_definitions (id, world_id, collection_id, key, label, type, position, visibility) values
  ('90000000-0000-0000-0000-000000000007', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'avistado', 'Avistado', 'date', 'a2', 'all'),
  ('90000000-0000-0000-0000-000000000008', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'muerte', 'Muerte', 'date', 'a3', 'gm');
select lives_ok($$
  insert into public.collection_views (id, world_id, collection_id, name, kind, config, position) values
    ('77000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001',
     'Avistamientos', 'timeline', '{"dateColumn": "90000000-0000-0000-0000-000000000007"}', 'b0'),
    ('77000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001',
     'Muertes', 'timeline', '{"dateColumn": "90000000-0000-0000-0000-000000000008"}', 'b1')
$$, 'El GM guarda vistas de línea de tiempo');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(
  public.get_collection_entries('c0000000-0000-0000-0000-000000000001') -> 'views' -> 1 -> 'config',
  '{"dateColumn": "90000000-0000-0000-0000-000000000007"}'::jsonb,
  'Ana recibe la columna de fecha que puede ver');
select is(
  public.get_collection_entries('c0000000-0000-0000-0000-000000000001') -> 'views' -> 2 -> 'config',
  '{}'::jsonb,
  'Ana no recibe la columna de fecha oculta');

select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is((select count(*)::int from public.collection_views), 0, 'Alguien de fuera no ve las vistas');

select * from finish();
rollback;
