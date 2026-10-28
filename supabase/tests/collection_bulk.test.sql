-- Tests pgTAP de F4.2: cambios en bloque desde la tabla (set_cell_values, set_pages_visibility).
-- Mundo: Los Lobos (Lyra de Ana, Tork de Bruno). La carpeta "Bestiario" (todos) es una colección
-- con las entradas Lobo y Dragón (todos), Liche (solo GM) y Basilisco (solo Tork). Columnas:
-- Nivel, Tipo, Hábitat, "Debilidad CANARIO" (columna oculta), Aparece en (relación) y Guarida
-- (relación de una sola página). La celda Nivel del Dragón está oculta.
begin;
select plan(7);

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
  ('b0000000-0000-0000-0000-000000000021', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Lobo', 'gm'),
  ('b0000000-0000-0000-0000-000000000022', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Dragón', 'gm'),
  ('b0000000-0000-0000-0000-000000000023', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Grifo', 'all');
insert into public.property_definitions (id, world_id, collection_id, key, label, type, position) values
  ('90000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'nivel', 'Nivel', 'number', 'a0');
insert into public.page_property_values (world_id, page_id, property_id, value) values
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000021', '90000000-0000-0000-0000-000000000001', '{"number": 1}');

select is(
  public.set_cell_values('90000000-0000-0000-0000-000000000001',
    '{b0000000-0000-0000-0000-000000000021,b0000000-0000-0000-0000-000000000022}', '{"number": 5}'),
  2, 'El GM pone el mismo valor en varias entradas (cambia uno y crea el otro)');
select is(
  (select string_agg(value ->> 'number', ',') from public.page_property_values
   where property_id = '90000000-0000-0000-0000-000000000001'),
  '5,5', 'Las dos celdas quedan con el valor nuevo');
select is(
  public.set_pages_visibility('{b0000000-0000-0000-0000-000000000021,b0000000-0000-0000-0000-000000000022}', 'all'),
  2, 'El GM revela varias entradas a la vez');
select throws_ok($$
  select public.set_pages_visibility('{b0000000-0000-0000-0000-000000000021}', 'custom')
$$, '22023', null, 'En bloque solo se revela a todos o se oculta');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(
  public.set_pages_visibility('{b0000000-0000-0000-0000-000000000021}', 'gm'),
  0, 'Un jugador no puede ocultar ni revelar páginas (no cambia nada)');
select throws_ok($$
  select public.set_cell_values('90000000-0000-0000-0000-000000000001',
    '{b0000000-0000-0000-0000-000000000023}', '{"number": 9}')
$$, '42501', null, 'Un jugador no puede crear celdas');
select is(
  public.set_cell_values('90000000-0000-0000-0000-000000000001',
    '{b0000000-0000-0000-0000-000000000021}', '{"number": 9}'),
  0, 'Un jugador no puede cambiar celdas (no cambia nada)');

select * from finish();
rollback;
