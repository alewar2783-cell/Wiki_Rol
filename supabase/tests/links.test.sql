-- Tests pgTAP de F3.1: menciones, enlaces (links), alias, selector de páginas y backlinks.
-- Mundo: Los Lobos (Lyra de Ana, Tork de Bruno). Páginas:
--   "Mapa" (todos) con bloques que mencionan a otras páginas, "Áldric III" (todos, alias
--   "Rey Aldric"), "Secreta" (solo GM) dentro de "Carpeta oculta" (GM), "Deuda" (Tork),
--   "Borrador" (todos, en la papelera) y "Otro mundo" en un mundo ajeno.
begin;
select plan(30);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'intruso@test.local', '{"full_name": "Intruso"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
-- Contenido de un bloque de texto con nodos inline
create function pg_temp.rich(p_nodes jsonb) returns jsonb language sql as $$
  select jsonb_build_object('rich', jsonb_build_object('type', 'doc', 'content',
    jsonb_build_array(jsonb_build_object('type', 'paragraph', 'content', p_nodes))));
$$;
create function pg_temp.mention(p_page uuid) returns jsonb language sql as $$
  select jsonb_build_object('type', 'mention', 'attrs', jsonb_build_object('page_id', p_page));
$$;
-- Los attrs de las menciones de un bloque tal como los devuelve get_page_blocks (sin la firma
-- "ref" de los ???, F6.2: se prueba en journal_privacy.test.sql)
create function pg_temp.mentions(p_block uuid, p_as uuid default null) returns text language sql as $$
  select string_agg((m - 'ref')::text, ' ' order by (m - 'ref')::text collate "C")
  from public.get_page_blocks('b0000000-0000-0000-0000-000000000001', p_as) b,
       jsonb_path_query(b.content, 'strict $.** ? (@.type == "mention").attrs') as m
  where b.id = p_block;
$$;
create function pg_temp.backlinks(p_page uuid, p_as uuid default null) returns text language sql as $$
  select coalesce(string_agg(source_title, ',' order by source_title, snippet), '')
  from public.get_page_backlinks(p_page, p_as);
$$;
create function pg_temp.found(p_query text) returns text language sql as $$
  select coalesce(string_agg(title, ',' order by title), '')
  from public.find_pages('a0000000-0000-0000-0000-000000000000', p_query, 20);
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
insert into public.pages (id, world_id, parent_id, title, kind, visibility, visible_to, aliases) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', null, 'Mapa', 'page', 'all', '{}', '{}'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', null, 'Áldric III', 'page', 'all', '{}',
   '{"  Rey   Aldric ", "rey aldric", "", "aldric iii"}'),
  ('b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', null, 'Carpeta oculta', 'folder', 'gm', '{}', '{}'),
  ('b0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000000', null, 'Deuda', 'page', 'custom', '{e2000000-0000-0000-0000-000000000000}', '{}'),
  ('b0000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000000', null, 'Borrador', 'page', 'all', '{}', '{}'),
  ('b0000000-0000-0000-0000-000000000007', 'a0000000-0000-0000-0000-000000000000', null, 'Diario oculto', 'page', 'gm', '{}', '{}'),
  ('b9000000-0000-0000-0000-000000000001', 'a9000000-0000-0000-0000-000000000000', null, 'Otro mundo', 'page', 'all', '{}', '{}');
insert into public.pages (id, world_id, parent_id, title, kind, visibility) values
  ('b0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000003', 'Secreta', 'page', 'gm'),
  ('b0000000-0000-0000-0000-000000000008', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000003', 'Revelada', 'page', 'all');

-- Bloques de "Mapa": m1 menciona a Áldric y a Secreta (para todos), m2 menciona a Áldric
-- (oculto), m3 a Áldric (solo Tork), m4 a una página de otro mundo
select public.apply_block_ops('b0000000-0000-0000-0000-000000000001', jsonb_build_array(
  jsonb_build_object('op', 'insert', 'id', '00000000-0000-0000-0000-0000000000a1', 'type', 'paragraph', 'position', 'a0',
    'content', pg_temp.rich(jsonb_build_array(
      jsonb_build_object('type', 'text', 'text', 'Gobierna '),
      -- el editor manda también el título: no se tiene que guardar
      jsonb_build_object('type', 'mention', 'attrs', jsonb_build_object(
        'page_id', 'b0000000-0000-0000-0000-000000000002', 'title', 'Áldric III', 'hidden', null)),
      jsonb_build_object('type', 'text', 'text', ' y esconde '),
      pg_temp.mention('b0000000-0000-0000-0000-000000000004')))),
  jsonb_build_object('op', 'insert', 'id', '00000000-0000-0000-0000-0000000000a2', 'type', 'paragraph', 'position', 'a1',
    'content', pg_temp.rich(jsonb_build_array(jsonb_build_object('type', 'text', 'text', 'Oculto de '),
                                             pg_temp.mention('b0000000-0000-0000-0000-000000000002')))),
  jsonb_build_object('op', 'setVisibility', 'id', '00000000-0000-0000-0000-0000000000a2', 'visibility', 'gm', 'visible_to', '[]'::jsonb),
  jsonb_build_object('op', 'insert', 'id', '00000000-0000-0000-0000-0000000000a3', 'type', 'paragraph', 'position', 'a2',
    'content', pg_temp.rich(jsonb_build_array(jsonb_build_object('type', 'text', 'text', 'Tork sabe de '),
                                             pg_temp.mention('b0000000-0000-0000-0000-000000000002')))),
  jsonb_build_object('op', 'setVisibility', 'id', '00000000-0000-0000-0000-0000000000a3', 'visibility', 'custom',
    'visible_to', '["e2000000-0000-0000-0000-000000000000"]'::jsonb),
  jsonb_build_object('op', 'insert', 'id', '00000000-0000-0000-0000-0000000000a4', 'type', 'paragraph', 'position', 'a3',
    'content', pg_temp.rich(jsonb_build_array(pg_temp.mention('b9000000-0000-0000-0000-000000000001'))))
));
-- Otras páginas que mencionan a Áldric: una oculta y una en la papelera
select public.apply_block_ops('b0000000-0000-0000-0000-000000000007', jsonb_build_array(
  jsonb_build_object('op', 'insert', 'id', '00000000-0000-0000-0000-0000000000b1', 'type', 'paragraph', 'position', 'a0',
    'content', pg_temp.rich(jsonb_build_array(pg_temp.mention('b0000000-0000-0000-0000-000000000002'))))));
select public.apply_block_ops('b0000000-0000-0000-0000-000000000006', jsonb_build_array(
  jsonb_build_object('op', 'insert', 'id', '00000000-0000-0000-0000-0000000000c1', 'type', 'paragraph', 'position', 'a0',
    'content', pg_temp.rich(jsonb_build_array(pg_temp.mention('b0000000-0000-0000-0000-000000000002'))))));
update public.pages set deleted_at = now() where id = 'b0000000-0000-0000-0000-000000000006';

-- ── El trigger mantiene links y la mención no guarda texto ───────────
reset role;
select is(
  (select count(*)::int from public.links where source_block_id = '00000000-0000-0000-0000-0000000000a1'),
  2, 'un bloque con dos menciones deja dos filas en links');
select is(
  (select content #> '{rich,content,0,content,1}' from public.blocks where id = '00000000-0000-0000-0000-0000000000a1'),
  '{"type": "mention", "attrs": {"page_id": "b0000000-0000-0000-0000-000000000002"}}'::jsonb,
  'la mención se guarda solo con el id de la página (el título que mandó el editor se descarta)');
select is(
  (select count(*)::int from public.links where source_block_id = '00000000-0000-0000-0000-0000000000a4'),
  0, 'una mención a una página de otro mundo no crea enlace');
select is(
  (select array_agg(aliases) from public.pages where id = 'b0000000-0000-0000-0000-000000000002'),
  array[array['Rey Aldric']],
  'los alias se limpian: sin espacios de más, sin vacíos, sin repetidos y sin repetir el título');

-- ── Lo que recibe el GM: el título actual ────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(pg_temp.mentions('00000000-0000-0000-0000-0000000000a1'),
  '{"title": "Secreta", "page_id": "b0000000-0000-0000-0000-000000000004"} {"title": "Áldric III", "page_id": "b0000000-0000-0000-0000-000000000002"}',
  'el GM recibe cada mención con el título de la página');
update public.pages set title = 'Aldric el Viejo' where id = 'b0000000-0000-0000-0000-000000000002';
select is(pg_temp.mentions('00000000-0000-0000-0000-0000000000a3'),
  '{"title": "Aldric el Viejo", "page_id": "b0000000-0000-0000-0000-000000000002"}',
  'si se renombra la página, la mención muestra el título nuevo (NAV-02)');
select is(pg_temp.mentions('00000000-0000-0000-0000-0000000000a4'), '{"hidden": true}',
  'una mención a otro mundo se ve como ??? incluso para el GM');

-- ── Lo que recibe Ana: ??? sin título ni id ──────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.mentions('00000000-0000-0000-0000-0000000000a1'),
  '{"hidden": true} {"title": "Aldric el Viejo", "page_id": "b0000000-0000-0000-0000-000000000002"}',
  'Ana ve el título de la página que puede ver y ??? en la oculta (NAV-08)');
select is(
  (select count(*)::int from public.get_page_blocks('b0000000-0000-0000-0000-000000000001') b
   where b.content::text like '%Secreta%' or b.content::text like '%b0000000-0000-0000-0000-000000000004%'),
  0, 'ni el título ni el id de la página oculta llegan a Ana');
select is(
  (select string_agg(id::text, ',' order by id) from public.get_page_blocks('b0000000-0000-0000-0000-000000000001')),
  '00000000-0000-0000-0000-0000000000a1,00000000-0000-0000-0000-0000000000a4',
  'Ana solo recibe los bloques que ve (los de las menciones ocultas no llegan)');
select throws_ok('select count(*) from public.links', '42501', null,
  'nadie puede leer la tabla links directamente');

-- ── Ver como Lyra = lo que ve Ana ────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(pg_temp.mentions('00000000-0000-0000-0000-0000000000a1', 'f1000000-0000-0000-0000-000000000000'),
  '{"hidden": true} {"title": "Aldric el Viejo", "page_id": "b0000000-0000-0000-0000-000000000002"}',
  'viendo como Lyra, el GM también ve ??? en la página oculta');

-- ── Backlinks (NAV-03) ───────────────────────────────────────────────
select is(pg_temp.backlinks('b0000000-0000-0000-0000-000000000002'), 'Diario oculto,Mapa,Mapa,Mapa',
  'el GM ve todos los backlinks de Áldric, menos el de la página en la papelera');
select is(
  (select snippet from public.get_page_backlinks('b0000000-0000-0000-0000-000000000002')
   where block_id = '00000000-0000-0000-0000-0000000000a1'),
  'Gobierna Aldric el Viejo y esconde Secreta', 'el fragmento lee cada mención con su título');
select is(pg_temp.backlinks('b0000000-0000-0000-0000-000000000002', 'f1000000-0000-0000-0000-000000000000'), 'Mapa',
  'viendo como Lyra, solo el backlink del bloque que ella ve');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.backlinks('b0000000-0000-0000-0000-000000000002'), 'Mapa',
  'Ana solo ve el backlink cuyo bloque puede ver (ni el oculto, ni el de Tork, ni la página oculta)');
select is(
  (select snippet from public.get_page_backlinks('b0000000-0000-0000-0000-000000000002')),
  'Gobierna Aldric el Viejo y esconde ???', 'en el fragmento de Ana, la página oculta es ???');
select is(pg_temp.backlinks('b0000000-0000-0000-0000-000000000004'), '',
  'Ana no recibe los backlinks de una página que no ve');

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.backlinks('b0000000-0000-0000-0000-000000000002'), 'Mapa,Mapa',
  'Bruno ve además el backlink del bloque revelado a Tork');

-- Borrar el bloque quita el backlink; restaurarlo lo devuelve
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.apply_block_ops('b0000000-0000-0000-0000-000000000001',
  '[{"op":"delete","id":"00000000-0000-0000-0000-0000000000a3"}]');
select is(pg_temp.backlinks('b0000000-0000-0000-0000-000000000002'), 'Diario oculto,Mapa,Mapa',
  'un bloque borrado deja de contar como backlink');
-- Quitar la mención del texto borra el enlace
select public.apply_block_ops('b0000000-0000-0000-0000-000000000001', jsonb_build_array(
  jsonb_build_object('op', 'update', 'id', '00000000-0000-0000-0000-0000000000a1',
    'content', pg_temp.rich('[{"type":"text","text":"Sin menciones"}]'::jsonb))));
reset role;
select is(
  (select count(*)::int from public.links where source_block_id = '00000000-0000-0000-0000-0000000000a1'),
  0, 'al quitar las menciones del texto, sus enlaces desaparecen');

-- ── Selector de páginas (find_pages) ─────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(pg_temp.found('secr'), 'Secreta', 'el GM encuentra páginas ocultas');
select is(pg_temp.found('rey'), 'Aldric el Viejo', 'se encuentra una página por su alias (NAV-04)');
select is(
  (select matched_alias from public.find_pages('a0000000-0000-0000-0000-000000000000', 'rey', 5)),
  'Rey Aldric', 'y se dice qué alias coincidió');
select is(pg_temp.found('ALDRIC'), 'Aldric el Viejo', 'sin importar mayúsculas ni tildes');
select is(pg_temp.found('aldirc'), 'Aldric el Viejo', 'tolera erratas');
select is(pg_temp.found('borra'), '', 'las páginas de la papelera no salen');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.found('secr'), '', 'Ana no encuentra la página oculta: su título nunca le llega');
select is(
  (select crumbs from public.find_pages('a0000000-0000-0000-0000-000000000000', 'revelada', 5)),
  '[{"hidden": true}]'::jsonb, 'la ruta de una página revelada dentro de una carpeta oculta muestra ???');

select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is(pg_temp.found(''), '', 'quien no es del mundo no encuentra nada');

select * from finish();
rollback;
