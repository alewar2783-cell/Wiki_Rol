-- Tests pgTAP de F4.4: plantillas (guardar una página como plantilla e instanciarla).
-- Mundo: Los Lobos (Lyra de Ana, Tork de Bruno). La carpeta "Bestiario" (todos) es una colección
-- con las entradas Lobo y Dragón (todos), Liche (solo GM) y Basilisco (solo Tork). Columnas:
-- Nivel, Tipo, Hábitat, "Debilidad CANARIO" (columna oculta), Aparece en (relación) y Guarida
-- (relación de una sola página). La celda Nivel del Dragón está oculta.
begin;
select plan(24);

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

-- "Criatura base": un panel oculto con un párrafo dentro, un párrafo para todos, una propiedad
-- suelta con valor oculto y una pestaña de imagen. Es una entrada del Bestiario (Nivel = 3).
insert into public.collections (id, world_id, root_page_id) values
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001');
insert into public.property_definitions (id, world_id, collection_id, key, label, type, position) values
  ('90000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'nivel', 'Nivel', 'number', 'a0');
insert into public.pages (id, world_id, parent_id, collection_id, title, icon, visibility) values
  ('b0000000-0000-0000-0000-000000000030', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Criatura base', '🐾', 'all');
insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, position, visibility) values
  ('00000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000030', null, 'panel', '{"title": "Secretos"}', 'a0', 'gm'),
  ('00000000-0000-0000-0000-0000000000a3', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000030', null, 'paragraph', '{}', 'a1', 'custom');
update public.blocks set visible_to = '{e2000000-0000-0000-0000-000000000000}' where id = '00000000-0000-0000-0000-0000000000a3';
insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, position, visibility) values
  ('00000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000030', '00000000-0000-0000-0000-0000000000a1', 'paragraph', '{}', 'a0', 'all');
insert into public.property_definitions (id, world_id, page_id, key, label, type, position) values
  ('90000000-0000-0000-0000-000000000010', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000030', 'debilidad', 'Debilidad', 'text', 'a0');
insert into public.page_property_values (world_id, page_id, property_id, value, visibility) values
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000030', '90000000-0000-0000-0000-000000000010', '{"text": "Fuego"}', 'gm'),
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000030', '90000000-0000-0000-0000-000000000001', '{"number": 3}', 'all');
insert into public.infobox_images (world_id, page_id, label, position) values
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000030', 'Adulto', 'a0');

select lives_ok($$ select public.save_page_as_template('b0000000-0000-0000-0000-000000000030', 'Criatura') $$,
  'El GM guarda una página como plantilla');
select is((select count(*)::int from public.templates where name = 'Criatura'), 1, 'La plantilla existe');
select lives_ok($$ select public.save_page_as_template('b0000000-0000-0000-0000-000000000030', 'Criatura') $$,
  'Guardarla otra vez con el mismo nombre la reemplaza');
select is((select count(*)::int from public.templates), 1, 'No se duplica');

-- Nueva entrada del Bestiario desde la plantilla
create temporary table made as
select public.create_page_from_template(
  (select id from public.templates where name = 'Criatura'), 'Lobo nuevo', null,
  'c0000000-0000-0000-0000-000000000001', 'a5') as id;
grant select on made to authenticated;

reset role;
select is(
  (select row(p.title, p.icon, p.parent_id, p.collection_id)::text from public.pages p join made on made.id = p.id),
  row('Lobo nuevo', '🐾', 'b0000000-0000-0000-0000-000000000001'::uuid, 'c0000000-0000-0000-0000-000000000001'::uuid)::text,
  'La página nueva es una entrada de la colección, en su carpeta y con el ícono de la plantilla');
select is((select eff_visibility::text from public.pages p join made on made.id = p.id), 'gm',
  'La página nueva nace oculta');
select is(
  (select string_agg(b.type || ':' || b.visibility || ':' || (b.parent_block_id is not null), ',' order by b.position, b.type)
   from public.blocks b join made on made.id = b.page_id),
  'panel:gm:false,paragraph:all:true,paragraph:custom:false',
  'Copia los bloques con su visibilidad y su anidación');
select ok(
  (select bool_and(b.id not in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2',
                                '00000000-0000-0000-0000-0000000000a3'))
   from public.blocks b join made on made.id = b.page_id),
  'Los bloques copiados tienen ids nuevos');
select is(
  (select b.visible_to from public.blocks b join made on made.id = b.page_id where b.visibility = 'custom'),
  '{e2000000-0000-0000-0000-000000000000}'::uuid[], 'Lo revelado a Tork sigue revelado a Tork');
select is(
  (select v.value ->> 'text' || ':' || v.visibility from public.page_property_values v
   join public.property_definitions d on d.id = v.property_id join made on made.id = v.page_id
   where d.key = 'debilidad'),
  'Fuego:gm', 'Copia las propiedades con su valor por defecto (y su visibilidad)');
select is(
  (select v.value ->> 'number' from public.page_property_values v join made on made.id = v.page_id
   where v.property_id = '90000000-0000-0000-0000-000000000001'),
  '3', 'Copia el valor de las columnas de la colección');
select is(
  (select string_agg(i.label || ':' || coalesce(i.asset_id::text, 'vacía'), ',') from public.infobox_images i
   join made on made.id = i.page_id),
  'Adulto:vacía', 'Copia las pestañas de imagen, vacías');

-- Independiente: cambiar la página original y volver a guardar la plantilla no cambia la copia
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.pages set icon = '🐉' where id = 'b0000000-0000-0000-0000-000000000030';
select public.save_page_as_template('b0000000-0000-0000-0000-000000000030', 'Criatura');
select is((select p.icon from public.pages p join made on made.id = p.id), '🐾',
  'Cambiar la plantilla no cambia las páginas ya creadas');

select is(
  (select p.collection_id from public.pages p
   where p.id = public.create_page_from_template((select id from public.templates where name = 'Criatura'),
                                                 'Suelta', 'b0000000-0000-0000-0000-000000000010')),
  null, 'Fuera de una colección, la página nueva no es entrada de ninguna');

-- Plantilla por defecto de la colección
select lives_ok($$
  update public.collections set default_template_id = (select id from public.templates where name = 'Criatura')
  where id = 'c0000000-0000-0000-0000-000000000001'
$$, 'El GM elige la plantilla por defecto de una colección');
select is(public.get_default_template_id('c0000000-0000-0000-0000-000000000001'),
  (select id from public.templates where name = 'Criatura'), 'y la lee');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.templates), 0, 'Un jugador no ve las plantillas');
select is((select count(*)::int from public.collections where id = 'c0000000-0000-0000-0000-000000000001'), 1,
  'Un jugador ve la colección');
select throws_ok($$ select default_template_id from public.collections $$, '42501', null,
  'pero no puede leer cuál es su plantilla habitual');
select throws_ok($$ select id from public.collections where default_template_id is not null $$, '42501', null,
  'ni preguntar si tiene una');
select is(public.get_default_template_id('c0000000-0000-0000-0000-000000000001'), null,
  'La función le responde lo mismo que si no tuviera');
update public.collections set default_template_id = null where id = 'c0000000-0000-0000-0000-000000000001';
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select isnt(public.get_default_template_id('c0000000-0000-0000-0000-000000000001'), null, 'Tampoco puede cambiarla');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.save_page_as_template('b0000000-0000-0000-0000-000000000010', 'Mía') $$,
  '42501', null, 'Un jugador no guarda plantillas');
select throws_ok($$
  select public.create_page_from_template((select id from public.templates limit 1), 'X')
$$, '42501', null, 'Un jugador no crea páginas desde plantillas');

select * from finish();
rollback;
