-- Tests pgTAP de F4.1: colecciones, columnas, celdas ocultas, relaciones y su lectura filtrada.
-- Mundo: Los Lobos (Lyra de Ana, Tork de Bruno). La carpeta "Bestiario" (todos) es una colección
-- con las entradas Lobo y Dragón (todos), Liche (solo GM) y Basilisco (solo Tork). Columnas:
-- Nivel, Tipo, Hábitat, "Debilidad CANARIO" (columna oculta), Aparece en (relación) y Guarida
-- (relación de una sola página). La celda Nivel del Dragón está oculta.
begin;
select plan(34);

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

select lives_ok($$
  insert into public.collections (id, world_id, root_page_id) values
    ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001'),
    ('c0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000002')
$$, 'El GM convierte carpetas en colecciones');

insert into public.pages (id, world_id, parent_id, collection_id, title, visibility, visible_to) values
  ('b0000000-0000-0000-0000-000000000021', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Lobo', 'all', '{}'),
  ('b0000000-0000-0000-0000-000000000022', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Dragón', 'all', '{}'),
  ('b0000000-0000-0000-0000-000000000023', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Liche', 'gm', '{}'),
  ('b0000000-0000-0000-0000-000000000024', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Basilisco', 'custom', '{e2000000-0000-0000-0000-000000000000}');

insert into public.property_definitions (id, world_id, collection_id, key, label, type, config, position, visibility) values
  ('90000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'nivel', 'Nivel', 'number', '{}', 'a0', 'all'),
  ('90000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'tipo', 'Tipo', 'select',
   '{"options": [{"id": "bestia", "label": "Bestia"}, {"id": "dragon", "label": "Dragón"}]}', 'a1', 'all'),
  ('90000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'habitat', 'Hábitat', 'multi_select',
   '{"options": [{"id": "bosque", "label": "Bosque"}, {"id": "montana", "label": "Montaña"}]}', 'a2', 'all'),
  ('90000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'debilidad', 'Debilidad CANARIO-col', 'text', '{}', 'a3', 'gm'),
  ('90000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'aparece_en', 'Aparece en', 'relation', '{}', 'a4', 'all'),
  ('90000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'guarida', 'Guarida', 'relation', '{"multiple": false}', 'a5', 'all'),
  ('90000000-0000-0000-0000-000000000007', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'presa', 'Presa', 'relation',
   '{"collection_id": "c0000000-0000-0000-0000-000000000001"}', 'a6', 'all');

-- ── Esquema ───────────────────────────────────────────────────────────
select throws_ok($$
  insert into public.property_definitions (world_id, collection_id, key, label, type)
  values ('a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'nivel', 'Nivel 2', 'number')
$$, '23505', null, 'La clave de una columna no se repite en la colección');

select throws_ok($$
  insert into public.property_definitions (world_id, page_id, collection_id, key, label, type)
  values ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000010',
          'c0000000-0000-0000-0000-000000000001', 'doble', 'Doble', 'number')
$$, '23514', null, 'Una propiedad es de una página O de una colección, no de las dos');

select throws_ok($$
  update public.pages set collection_id = 'c0000000-0000-0000-0000-000000000001'
  where id = 'b0000000-0000-0000-0000-000000000001'
$$, '23514', null, 'La carpeta de una colección no puede ser entrada de sí misma');

select throws_ok($$
  insert into public.page_property_values (world_id, page_id, property_id, value)
  values ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000010',
          '90000000-0000-0000-0000-000000000001', '{"number": 3}')
$$, '23514', null, 'Una celda solo existe en las entradas de su colección');

-- ── Celdas y relaciones ───────────────────────────────────────────────
insert into public.page_property_values (world_id, page_id, property_id, value, visibility) values
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000021', '90000000-0000-0000-0000-000000000001', '{"number": 2}', 'all'),
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000021', '90000000-0000-0000-0000-000000000002', '{"option_id": "bestia"}', 'all'),
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000021', '90000000-0000-0000-0000-000000000003', '{"option_ids": ["bosque", "montana"]}', 'all'),
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000021', '90000000-0000-0000-0000-000000000004', '{"text": "Fuego CANARIO-celda"}', 'all'),
  -- con repetidos, basura, otra página del mundo ajeno y ella misma: se limpia sola
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000021', '90000000-0000-0000-0000-000000000005',
   '{"page_ids": ["b0000000-0000-0000-0000-000000000010", "no-es-un-id", "b0000000-0000-0000-0000-000000000011",
                  "b0000000-0000-0000-0000-000000000010", "b9000000-0000-0000-0000-000000000001",
                  "b0000000-0000-0000-0000-000000000021"]}', 'all'),
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000021', '90000000-0000-0000-0000-000000000006',
   '{"page_ids": ["b0000000-0000-0000-0000-000000000011", "b0000000-0000-0000-0000-000000000010"]}', 'all'),
  -- "Presa" solo admite entradas del bestiario
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000021', '90000000-0000-0000-0000-000000000007',
   '{"page_ids": ["b0000000-0000-0000-0000-000000000010", "b0000000-0000-0000-0000-000000000022"]}', 'all'),
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000022', '90000000-0000-0000-0000-000000000001', '{"number": 20}', 'gm'),
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000022', '90000000-0000-0000-0000-000000000005',
   '{"page_ids": ["b0000000-0000-0000-0000-000000000010"]}', 'all'),
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000024', '90000000-0000-0000-0000-000000000001', '{"number": 9}', 'all');

select is(
  (select value from public.page_property_values
   where page_id = 'b0000000-0000-0000-0000-000000000021' and property_id = '90000000-0000-0000-0000-000000000005'),
  '{"page_ids": ["b0000000-0000-0000-0000-000000000010", "b0000000-0000-0000-0000-000000000011"]}'::jsonb,
  'Una relación guarda solo páginas de su mundo, sin repetir ni apuntarse a sí misma');
select is(
  (select value from public.page_property_values
   where page_id = 'b0000000-0000-0000-0000-000000000021' and property_id = '90000000-0000-0000-0000-000000000006'),
  '{"page_ids": ["b0000000-0000-0000-0000-000000000011"]}'::jsonb,
  'Una relación "de una sola página" se queda con la primera');
select is(
  (select value from public.page_property_values
   where page_id = 'b0000000-0000-0000-0000-000000000021' and property_id = '90000000-0000-0000-0000-000000000007'),
  '{"page_ids": ["b0000000-0000-0000-0000-000000000022"]}'::jsonb,
  'Una relación restringida a una colección solo admite sus entradas');
-- (links no la lee nadie directamente: se mira como administrador)
reset role;
select is(
  (select count(*)::int from public.links where kind = 'relation' and source_page_id = 'b0000000-0000-0000-0000-000000000021'),
  4, 'Cada página relacionada es un enlace (kind relation)');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');

-- ── Lectura del GM ────────────────────────────────────────────────────
select is(pg_temp.titles(), 'Basilisco,Dragón,Liche,Lobo', 'El GM ve todas las entradas');
select is(pg_temp.columns(), 'Aparece en,Debilidad CANARIO-col,Guarida,Hábitat,Nivel,Presa,Tipo', 'El GM ve todas las columnas');
select is(pg_temp.entry('Dragón') -> 'cell_visibility' ->> '90000000-0000-0000-0000-000000000001', 'gm',
  'El GM sabe qué celdas están ocultas');

-- ── Lectura de Ana (Lyra) ─────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.titles(), 'Dragón,Lobo', 'Ana solo recibe las entradas que ve');
select is(pg_temp.columns(), 'Aparece en,Guarida,Hábitat,Nivel,Presa,Tipo', 'Una columna oculta no llega ni con su nombre');
select ok(pg_temp.entries()::text not like '%CANARIO%', 'Nada oculto llega a Ana en la colección');
select ok(not (pg_temp.entry('Dragón') -> 'cells' ? '90000000-0000-0000-0000-000000000001'),
  'Una celda oculta llega como si estuviera vacía');
select is(pg_temp.entry('Lobo') -> 'cells' -> '90000000-0000-0000-0000-000000000005',
  '{"pages": [{"id": "b0000000-0000-0000-0000-000000000010", "title": "Bosque"}, {"hidden": true}]}'::jsonb,
  'Una relación con una página oculta llega como ??? (sin id ni título)');
select ok(pg_temp.entry('Lobo') ->> 'visibility' is null and pg_temp.entry('Lobo') ->> 'cell_visibility' is null,
  'Ana no recibe la visibilidad de entradas ni celdas');
select is(
  (select string_agg(p ->> 'label', ',' order by p ->> 'label')
   from jsonb_array_elements(public.get_page_infobox('b0000000-0000-0000-0000-000000000022') -> 'properties') as p
   where (p ->> 'collection')::boolean),
  'Aparece en,Guarida,Hábitat,Nivel,Presa,Tipo', 'Las columnas aparecen en la Infobox de cada entrada (sin la oculta)');
select is(
  (select p -> 'value' from jsonb_array_elements(public.get_page_infobox('b0000000-0000-0000-0000-000000000022') -> 'properties') as p
   where p ->> 'key' = 'nivel'),
  'null'::jsonb, 'En la Infobox, la celda oculta llega sin valor');
select is(pg_temp.backlinks('b0000000-0000-0000-0000-000000000010'), 'Dragón:Aparece en,Lobo:Aparece en',
  'Las relaciones salen en "Páginas que mencionan esto"');
select is(pg_temp.backlinks('b0000000-0000-0000-0000-000000000011'), '', 'De una página oculta no se sabe quién la enlaza');
select is(
  (select string_agg(title || ':' || snippet, ',') from public.search_world('a0000000-0000-0000-0000-000000000000', 'montaña')
   where kind = 'property'),
  'Lobo:Hábitat: Bosque, ⟦Montaña⟧', 'La búsqueda encuentra el nombre de una etiqueta en una celda');
select is(
  (select count(*)::int from public.search_world('a0000000-0000-0000-0000-000000000000', 'fuego')), 0,
  'La búsqueda no encuentra nada en una columna oculta');
select throws_ok($$
  insert into public.collections (world_id, root_page_id)
  values ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000010')
$$, '42501', null, 'Un jugador no crea colecciones');
select is((select count(*)::int from public.collections), 1, 'Ana no ve la colección de una carpeta oculta');

-- ── Bruno (Tork) ve el Basilisco ──────────────────────────────────────
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.titles(), 'Basilisco,Dragón,Lobo', 'Bruno ve también la entrada revelada a Tork');

-- ── El intruso no recibe nada ─────────────────────────────────────────
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is(pg_temp.entries(), null, 'Alguien de fuera del mundo no recibe la colección');

-- ── "Ver como…" y cambios de visibilidad ──────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(pg_temp.titles('f1000000-0000-0000-0000-000000000000'), 'Dragón,Lobo', 'El GM viendo como Lyra ve lo de Ana');
select ok(pg_temp.entries('f1000000-0000-0000-0000-000000000000')::text not like '%CANARIO%',
  'Viendo como Lyra tampoco llega lo oculto');

-- ocultar la celda de relación del Dragón quita su backlink
update public.page_property_values set visibility = 'gm'
where page_id = 'b0000000-0000-0000-0000-000000000022' and property_id = '90000000-0000-0000-0000-000000000005';
-- revelar la columna Hábitat solo a Tork
update public.property_definitions set visibility = 'custom', visible_to = '{e2000000-0000-0000-0000-000000000000}'
where id = '90000000-0000-0000-0000-000000000003';
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.backlinks('b0000000-0000-0000-0000-000000000010'), 'Lobo:Aparece en',
  'Una relación en una celda oculta no sale en los backlinks');
select ok(pg_temp.columns() not like '%Hábitat%', 'Al ocultar una columna, deja de llegar');

-- Ocultar una entrada oculta también sus celdas
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.pages set visibility = 'custom', visible_to = '{e2000000-0000-0000-0000-000000000000}'
where id = 'b0000000-0000-0000-0000-000000000021';
reset role;
select is(
  (select eff_visibility::text from public.page_property_values
   where page_id = 'b0000000-0000-0000-0000-000000000021' and property_id = '90000000-0000-0000-0000-000000000001'),
  'custom', 'Las celdas siguen a la entrada cuando cambia quién la ve');

-- Sacar una página de la colección borra sus celdas
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.pages set collection_id = null where id = 'b0000000-0000-0000-0000-000000000022';
reset role;
select is(
  (select count(*)::int from public.page_property_values where page_id = 'b0000000-0000-0000-0000-000000000022'),
  0, 'Al salir de la colección, la página pierde sus celdas');

select * from finish();
rollback;
