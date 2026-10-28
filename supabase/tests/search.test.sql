-- Tests pgTAP de F3.4: búsqueda global (search_world).
-- Ana juega con Lyra; Bruno con Tork. Páginas:
--   "Puerto Niebla" (todos, alias "El Puerto") dentro de "Carpeta oculta" (GM)
--   "Mapa" (todos): b1 dragón (todos), b2 dragón (oculto), b3 dragón (Tork), b4 menciona a
--      "Secreta" y dice "visita"; Infobox: "Raza: Dragona" (todos) y "Lealtad" con el valor oculto
--   "Secreta" (GM) con un dragón; "Borrador" (todos, en la papelera) con un dragón.
begin;
select plan(20);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'intruso@test.local', '{"full_name": "Intruso"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.rich(p_nodes jsonb) returns jsonb language sql as $$
  select jsonb_build_object('rich', jsonb_build_object('type', 'doc', 'content',
    jsonb_build_array(jsonb_build_object('type', 'paragraph', 'content', p_nodes))));
$$;
create function pg_temp.txt(p_text text) returns jsonb language sql as $$
  select pg_temp.rich(jsonb_build_array(jsonb_build_object('type', 'text', 'text', p_text)));
$$;
-- Los resultados como "tipo:título:bloque" ordenados, para comparar
create function pg_temp.hits(p_query text, p_as uuid default null) returns text language sql as $$
  select coalesce(string_agg(kind || ':' || title || coalesce(':' || right(block_id::text, 2), ''), ',' order by kind, title, block_id), '')
  from public.search_world('a0000000-0000-0000-0000-000000000000', p_query, p_as);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name)
  values ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name)
  values ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into public.pages (id, world_id, parent_id, title, kind, visibility, aliases) values
  ('b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', null, 'Carpeta oculta', 'folder', 'gm', '{}'),
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', null, 'Mapa', 'page', 'all', '{}'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', null, 'Secreta', 'page', 'gm', '{}'),
  ('b0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000000', null, 'Borrador', 'page', 'all', '{}');
insert into public.pages (id, world_id, parent_id, title, kind, visibility, aliases) values
  ('b0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000003', 'Puerto Niebla', 'page', 'all', '{El Puerto}');

select public.apply_block_ops('b0000000-0000-0000-0000-000000000001', jsonb_build_array(
  jsonb_build_object('op', 'insert', 'id', '00000000-0000-0000-0000-0000000000b1', 'type', 'paragraph', 'position', 'a0',
    'content', pg_temp.txt('El dragón duerme en la montaña del norte')),
  jsonb_build_object('op', 'insert', 'id', '00000000-0000-0000-0000-0000000000b2', 'type', 'paragraph', 'position', 'a1',
    'content', pg_temp.txt('El dragón es en realidad el rey')),
  jsonb_build_object('op', 'setVisibility', 'id', '00000000-0000-0000-0000-0000000000b2', 'visibility', 'gm', 'visible_to', '[]'::jsonb),
  jsonb_build_object('op', 'insert', 'id', '00000000-0000-0000-0000-0000000000b3', 'type', 'paragraph', 'position', 'a2',
    'content', pg_temp.txt('Tork robó un huevo de dragón')),
  jsonb_build_object('op', 'setVisibility', 'id', '00000000-0000-0000-0000-0000000000b3', 'visibility', 'custom',
    'visible_to', '["e2000000-0000-0000-0000-000000000000"]'::jsonb),
  jsonb_build_object('op', 'insert', 'id', '00000000-0000-0000-0000-0000000000b4', 'type', 'paragraph', 'position', 'a3',
    'content', pg_temp.rich(jsonb_build_array(
      jsonb_build_object('type', 'text', 'text', 'Hay que hacer una visita a '),
      jsonb_build_object('type', 'mention', 'attrs', jsonb_build_object('page_id', 'b0000000-0000-0000-0000-000000000002')))))
));
select public.apply_block_ops('b0000000-0000-0000-0000-000000000002', jsonb_build_array(
  jsonb_build_object('op', 'insert', 'id', '00000000-0000-0000-0000-0000000000c1', 'type', 'paragraph', 'position', 'a0',
    'content', pg_temp.txt('Un dragón guarda el secreto'))));
select public.apply_block_ops('b0000000-0000-0000-0000-000000000004', jsonb_build_array(
  jsonb_build_object('op', 'insert', 'id', '00000000-0000-0000-0000-0000000000d1', 'type', 'paragraph', 'position', 'a0',
    'content', pg_temp.txt('Borrador de un dragón'))));
update public.pages set deleted_at = now() where id = 'b0000000-0000-0000-0000-000000000004';

insert into public.property_definitions (id, world_id, page_id, key, label, type, position) values
  ('e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'raza', 'Raza', 'text', 'a0'),
  ('e0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'lealtad', 'Lealtad', 'text', 'a1');
insert into public.page_property_values (world_id, page_id, property_id, value, visibility) values
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', '{"text": "Dragona"}', 'all'),
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000002', '{"text": "Traidora al dragón"}', 'gm');

-- ── GM ───────────────────────────────────────────────────────────────
select is(pg_temp.hits('dragon'),
  'block:Mapa:b1,block:Mapa:b2,block:Mapa:b3,block:Secreta:c1,property:Mapa,property:Mapa',
  'el GM encuentra todos los bloques y propiedades con "dragón" (menos la papelera)');
select is(pg_temp.hits('DRAGÓN'), pg_temp.hits('dragon'), 'sin importar tildes ni mayúsculas');
select is(pg_temp.hits('drag'), pg_temp.hits('dragon'), 'mientras se escribe, cada palabra cuenta como prefijo');
select is(pg_temp.hits('secreta'), 'block:Secreta:c1,page:Secreta',
  'el GM encuentra la página oculta por su título (y "secreto" en su texto)');
select is(pg_temp.hits('traidora'), 'property:Mapa', 'y el valor oculto de una propiedad');
select is(pg_temp.hits('dragon', 'f1000000-0000-0000-0000-000000000000'), 'block:Mapa:b1,property:Mapa',
  'viendo como Lyra, el GM encuentra lo mismo que Ana');

-- ── Ana ──────────────────────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.hits('dragon'), 'block:Mapa:b1,property:Mapa',
  'Ana solo encuentra lo que ve: ni el bloque oculto, ni el de Tork, ni la página oculta, ni el valor oculto');
select is(
  (select snippet from public.search_world('a0000000-0000-0000-0000-000000000000', 'dragon') where kind = 'block'),
  'El ⟦dragón⟧ duerme en la montaña del norte', 'el fragmento marca lo encontrado entre ⟦ ⟧');
select is(
  (select snippet from public.search_world('a0000000-0000-0000-0000-000000000000', 'dragon') where kind = 'property'),
  'Raza: ⟦Dragona⟧', 'en una propiedad, el fragmento es "nombre: valor"');
select is(pg_temp.hits('secreta'), '', 'Ana no encuentra la página oculta por su título');
select is(pg_temp.hits('traidora'), '', 'ni el texto de un valor oculto');
select is(
  (select snippet from public.search_world('a0000000-0000-0000-0000-000000000000', 'visita')),
  'Hay que hacer una ⟦visita⟧ a ???', 'en el fragmento, la mención a una página oculta es ???');
select is(pg_temp.hits('el puerto'), 'page:Puerto Niebla', 'se encuentra una página por su alias');
select is(
  (select snippet || ' | ' || crumbs::text from public.search_world('a0000000-0000-0000-0000-000000000000', 'el puerto')),
  'El Puerto | [{"hidden": true}]', 'con el alias que coincidió y la carpeta oculta de su ruta como ???');
select is(pg_temp.hits('borrador'), '', 'lo que está en la papelera no sale');
select is(pg_temp.hits('  '), '', 'sin texto no hay resultados');
select throws_ok('select count(*) from public.block_search', '42501', null,
  'nadie puede leer el índice de búsqueda directamente');

-- ── Bruno e intruso ──────────────────────────────────────────────────
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.hits('dragon'), 'block:Mapa:b1,block:Mapa:b3,property:Mapa', 'Bruno encuentra además lo de Tork');
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is(pg_temp.hits('dragon'), '', 'quien no es del mundo no encuentra nada');

-- ── El índice sigue al contenido ─────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.apply_block_ops('b0000000-0000-0000-0000-000000000001', jsonb_build_array(
  jsonb_build_object('op', 'update', 'id', '00000000-0000-0000-0000-0000000000b1', 'content', pg_temp.txt('Un gato negro'))));
select is(pg_temp.hits('gato'), 'block:Mapa:b1', 'al cambiar el texto de un bloque, la búsqueda lo encuentra por lo nuevo');

select * from finish();
rollback;
