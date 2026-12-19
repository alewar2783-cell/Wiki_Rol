-- pgTAP de anclas, tableros y «Vínculos»: permisos, visibilidad y canario de fuga.
--
-- Mundo A: GM, Ana (Lyra, Los Lobos) y Beto (Bren, Los Cuervos). Todo lo secreto lleva CANARIO en el
-- nombre o el texto: ninguna respuesta a un jugador puede contenerlo, ni su id.
-- Mundo B: otro GM.
begin;
select plan(58);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'beto@test.local', '{"full_name": "Beto"}'),
  ('44444444-4444-4444-4444-444444444444', 'gm2@test.local', '{"full_name": "GM2"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_anon() returns void language sql as $$
  select set_config('role', 'anon', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111') $$;
create function pg_temp.ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222') $$;
create function pg_temp.beto() returns void language sql as $$ select pg_temp.act_as('33333333-3333-3333-3333-333333333333') $$;
create function pg_temp.gm2() returns void language sql as $$ select pg_temp.act_as('44444444-4444-4444-4444-444444444444') $$;

create function pg_temp.w() returns uuid language sql as $$ select 'a0000000-0000-0000-0000-000000000000'::uuid $$;
create function pg_temp.pid(p_title text) returns uuid language sql security definer as $$
  select id from public.pages where title = p_title
    and world_id in ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000000');
$$;
create function pg_temp.bid(p_name text) returns uuid language sql security definer as $$
  select id from public.boards where name = p_name
    and world_id in ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000000');
$$;
create function pg_temp.mid(p_name text) returns uuid language sql security definer as $$
  select id from public.maps where name = p_name
    and world_id in ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000000');
$$;
create function pg_temp.did(p_name text) returns uuid language sql security definer as $$
  select id from public.dungeons where name = p_name
    and world_id in ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000000');
$$;
-- el nodo de un tablero por su tarjeta (título) o su nota
create function pg_temp.nid(p_board text, p_what text) returns uuid language sql security definer as $$
  select n.id from public.board_nodes n
  where n.board_id = pg_temp.bid(p_board)
    and (n.note = p_what or n.ref_page_id = pg_temp.pid(p_what) or n.ref_map_id = pg_temp.mid(p_what)
         or n.ref_dungeon_id = pg_temp.did(p_what) or n.ref_board_id = pg_temp.bid(p_what));
$$;
create function pg_temp.node(p_board text, p_column text, p_id uuid, p_vis text default null) returns void
language plpgsql as $$
begin
  execute format('insert into public.board_nodes (world_id, board_id, %I, x, y, visibility)
                  values ($1, $2, $3, 0, 0, $4::public.visibility_level)', p_column)
    using pg_temp.w(), pg_temp.bid(p_board), p_id, p_vis;
end;
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111'),
  ('b0000000-0000-0000-0000-000000000000', 'Otro', 'otro-test', '44444444-4444-4444-4444-444444444444');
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
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Bren', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');

insert into public.pages (world_id, title, kind, visibility, visible_to) values
  (pg_temp.w(), 'Aldric', 'page', 'all', '{}'),
  (pg_temp.w(), 'Brisa', 'page', 'all', '{}'),
  (pg_temp.w(), 'Cima', 'page', 'all', '{}'),
  (pg_temp.w(), 'Lobera', 'page', 'custom', '{d1000000-0000-0000-0000-000000000000}'),
  (pg_temp.w(), 'CANARIO-pagina', 'page', 'gm', '{}'),
  (pg_temp.w(), 'Borrada', 'page', 'all', '{}'),
  ('b0000000-0000-0000-0000-000000000000', 'Ajena', 'page', 'all', '{}');

insert into public.assets (id, world_id, storage_path, mime, size_bytes, width, height) values
  ('a5000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000',
   'a0000000-0000-0000-0000-000000000000/base.png', 'image/png', 100, 100, 100);
insert into public.maps (world_id, name, base_asset_id, width, height, visibility) values
  (pg_temp.w(), 'Mapa visible', 'a5000000-0000-0000-0000-000000000000', 100, 100, 'all'),
  (pg_temp.w(), 'CANARIO-mapa', 'a5000000-0000-0000-0000-000000000000', 100, 100, 'gm');
insert into public.dungeons (world_id, name) values
  (pg_temp.w(), 'CANARIO-mazmorra'), (pg_temp.w(), 'Cripta');
-- La Cripta tiene una sala revelada solo a Los Lobos
insert into public.dungeon_floors (id, world_id, dungeon_id, name, cols, rows) values
  ('aa000000-0000-0000-0000-000000000000', pg_temp.w(), pg_temp.did('Cripta'), 'Piso', 5, 5);
insert into public.dungeon_rooms (id, world_id, floor_id, x, y, w, h, name) values
  ('ab000000-0000-0000-0000-000000000000', pg_temp.w(), 'aa000000-0000-0000-0000-000000000000', 0, 0, 2, 2, 'Entrada');
insert into public.dungeon_room_states (world_id, playthrough_id, room_id, revealed) values
  (pg_temp.w(), 'd1000000-0000-0000-0000-000000000000', 'ab000000-0000-0000-0000-000000000000', true);

-- ── GM: crear tableros, tarjetas, conexiones y anclas ───────────────────
select pg_temp.gm();
select lives_ok($$ insert into public.boards (world_id, kind, name, visibility) values
  (pg_temp.w(), 'canvas', 'Intriga', 'all'), (pg_temp.w(), 'tree', 'CANARIO-tablero', 'gm'),
  (pg_temp.w(), 'canvas', 'Sorpresa', 'gm') $$, 'el GM crea tableros');
select pg_temp.as_admin();
select is((select eff_visibility::text from public.boards where name = 'CANARIO-tablero'), 'gm', 'nace oculto');
select pg_temp.gm();
select throws_ok($$ insert into public.boards (world_id, kind, name, template) values (pg_temp.w(), 'canvas', 'x', 'family') $$,
  '23514', null, 'un lienzo no tiene plantilla');

-- Intriga está revelado: lo que se agrega sin decir nada nace oculto, así que se pide 'all'
select pg_temp.node('Intriga', 'ref_page_id', pg_temp.pid('Aldric'), 'all');
select pg_temp.node('Intriga', 'ref_page_id', pg_temp.pid('Brisa'), 'all');
select pg_temp.node('Intriga', 'ref_page_id', pg_temp.pid('CANARIO-pagina'), 'all');
select pg_temp.node('Intriga', 'ref_page_id', pg_temp.pid('Lobera'), 'all');
select pg_temp.node('Intriga', 'ref_page_id', pg_temp.pid('Borrada'), 'all');
select pg_temp.node('Intriga', 'ref_map_id', pg_temp.mid('Mapa visible'), 'all');
select pg_temp.node('Intriga', 'ref_map_id', pg_temp.mid('CANARIO-mapa'), 'all');
select pg_temp.node('Intriga', 'ref_dungeon_id', pg_temp.did('CANARIO-mazmorra'), 'all');
select pg_temp.node('Intriga', 'ref_dungeon_id', pg_temp.did('Cripta'), 'all');
select pg_temp.node('Intriga', 'ref_board_id', pg_temp.bid('CANARIO-tablero'), 'all');
select pg_temp.node('Intriga', 'ref_page_id', pg_temp.pid('Cima'));
insert into public.board_nodes (world_id, board_id, note, x, y, visibility) values
  (pg_temp.w(), pg_temp.bid('Intriga'), 'Nota a la vista', 1, 1, 'all');
insert into public.board_nodes (world_id, board_id, note, x, y) values
  (pg_temp.w(), pg_temp.bid('Intriga'), 'CANARIO-nota', 1, 1);
select pg_temp.node('Sorpresa', 'ref_page_id', pg_temp.pid('Aldric'));

select pg_temp.as_admin();
select is((select eff_visibility::text from public.board_nodes where id = pg_temp.nid('Intriga', 'Cima')), 'gm',
  'en un tablero revelado, lo nuevo nace oculto');
select is((select eff_visibility::text from public.board_nodes where id = pg_temp.nid('Intriga', 'CANARIO-nota')), 'gm',
  'una nota nueva en un tablero revelado nace oculta');
select is((select eff_visibility::text from public.board_nodes where id = pg_temp.nid('Sorpresa', 'Aldric')), 'all',
  'en un tablero oculto, la tarjeta sigue al tablero');

select pg_temp.gm();
insert into public.board_edges (world_id, board_id, from_node_id, to_node_id, label, visibility) values
  (pg_temp.w(), pg_temp.bid('Intriga'), pg_temp.nid('Intriga', 'Aldric'), pg_temp.nid('Intriga', 'Brisa'), 'amigos', 'all'),
  (pg_temp.w(), pg_temp.bid('Intriga'), pg_temp.nid('Intriga', 'Aldric'), pg_temp.nid('Intriga', 'CANARIO-pagina'), 'CANARIO-punta', 'all'),
  (pg_temp.w(), pg_temp.bid('Intriga'), pg_temp.nid('Intriga', 'Aldric'), pg_temp.nid('Intriga', 'Lobera'), 'cubil', 'all');
insert into public.board_edges (world_id, board_id, from_node_id, to_node_id, label) values
  (pg_temp.w(), pg_temp.bid('Intriga'), pg_temp.nid('Intriga', 'Brisa'), pg_temp.nid('Intriga', 'Aldric'), 'CANARIO-arista');
select throws_ok($$ insert into public.board_edges (world_id, board_id, from_node_id, to_node_id) values
  (pg_temp.w(), pg_temp.bid('Intriga'), pg_temp.nid('Intriga', 'Aldric'), pg_temp.nid('Sorpresa', 'Aldric')) $$,
  '23503', null, 'no se conectan tarjetas de dos tableros');
select throws_ok($$ select pg_temp.node('Intriga', 'ref_page_id', pg_temp.pid('Ajena')) $$, '22023', null,
  'una página de otro mundo no entra');
select throws_ok($$ select pg_temp.node('Intriga', 'ref_map_id', gen_random_uuid()) $$, '22023', null,
  'un mapa inexistente no entra');
select throws_ok($$ select pg_temp.node('Intriga', 'ref_page_id', pg_temp.pid('Aldric')) $$, '23505', null,
  'una tarjeta, una vez por tablero');

insert into public.anchors (world_id, container_page_id, target_page_id, position, visibility) values
  (pg_temp.w(), pg_temp.pid('Aldric'), pg_temp.pid('Brisa'), 'a1', 'all'),
  (pg_temp.w(), pg_temp.pid('Aldric'), pg_temp.pid('CANARIO-pagina'), 'a2', 'all'),
  (pg_temp.w(), pg_temp.pid('Cima'), pg_temp.pid('Aldric'), 'a1', 'all'),
  (pg_temp.w(), pg_temp.pid('CANARIO-pagina'), pg_temp.pid('Aldric'), 'a1', 'all'),
  (pg_temp.w(), pg_temp.pid('Brisa'), pg_temp.pid('Aldric'), 'a1', 'gm');
insert into public.anchors (world_id, container_page_id, target_map_id, position, visibility) values
  (pg_temp.w(), pg_temp.pid('Aldric'), pg_temp.mid('CANARIO-mapa'), 'a3', 'all');
insert into public.anchors (world_id, container_page_id, target_dungeon_id, position, visibility) values
  (pg_temp.w(), pg_temp.pid('Aldric'), pg_temp.did('Cripta'), 'a0', 'all'),
  (pg_temp.w(), pg_temp.pid('Aldric'), pg_temp.did('CANARIO-mazmorra'), 'a4', 'all');
insert into public.anchors (world_id, container_page_id, target_page_id, position) values
  (pg_temp.w(), pg_temp.pid('Aldric'), pg_temp.pid('Cima'), 'a5');
select throws_ok($$ insert into public.anchors (world_id, container_page_id, target_page_id) values
  (pg_temp.w(), pg_temp.pid('Aldric'), pg_temp.pid('Ajena')) $$, '22023', null, 'no se ancla algo de otro mundo');

-- Conexiones manuales del grafo (para «Vínculos»)
select public.create_manual_link(pg_temp.w(), pg_temp.pid('Aldric'), pg_temp.pid('Brisa'), 'aliados', 'red', true, 'all');
select public.create_manual_link(pg_temp.w(), pg_temp.pid('Aldric'), pg_temp.pid('CANARIO-pagina'), 'CANARIO-lazo', 'red', true, 'all');

-- Una mención visible y una desde un bloque oculto
select pg_temp.as_admin();
insert into public.blocks (world_id, page_id, type, content, position, visibility) values
  (pg_temp.w(), pg_temp.pid('Cima'), 'paragraph',
   jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(jsonb_build_object('type', 'mention',
     'attrs', jsonb_build_object('page_id', pg_temp.pid('Aldric'))))), 'a0', 'all'),
  (pg_temp.w(), pg_temp.pid('Brisa'), 'paragraph',
   jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(jsonb_build_object('type', 'mention',
     'attrs', jsonb_build_object('page_id', pg_temp.pid('Aldric'))))), 'a0', 'gm');
update public.pages set deleted_at = now() where title = 'Borrada';

-- ── Jugadores: las tablas no se leen ni se escriben ─────────────────────
select pg_temp.ana();
select is((select count(*)::int from public.boards) + (select count(*)::int from public.anchors)
          + (select count(*)::int from public.board_nodes) + (select count(*)::int from public.board_edges), 0,
  'un jugador no lee ninguna fila');
select throws_ok($$ insert into public.boards (world_id, kind, name) values (pg_temp.w(), 'canvas', 'mio') $$,
  '42501', null, 'un jugador no crea tableros');
select throws_ok($$ insert into public.anchors (world_id, container_page_id, target_page_id) values
  (pg_temp.w(), pg_temp.pid('Aldric'), pg_temp.pid('CANARIO-pagina')) $$, '42501', null, 'ni ancla');
select throws_ok($$ insert into public.anchors (world_id, container_page_id, target_map_id) values
  (pg_temp.w(), pg_temp.pid('Aldric'), gen_random_uuid()) $$, '42501', null,
  'mismo error con algo inexistente: no se puede sondear');
select throws_ok($$ select pg_temp.node('Intriga', 'ref_page_id', pg_temp.pid('Aldric')) $$, '42501', null,
  'ni pone tarjetas');
select throws_ok($$ select public.move_board_nodes(pg_temp.bid('Intriga'), '[]') $$, '42501', null, 'ni mueve');
select throws_ok($$ select public.move_board_nodes(gen_random_uuid(), '[]') $$, '42501', null,
  'mover en un tablero inexistente: el mismo error');
with u as (update public.boards set visibility = 'all' returning 1)
select is((select count(*)::int from u), 0, 'un jugador no cambia nada');
select pg_temp.as_anon();
select throws_ok($$ select public.list_boards(pg_temp.w()) $$, '42501', null, 'anon no lista');
select throws_ok($$ select public.get_page_links(pg_temp.w(), gen_random_uuid()) $$, '42501', null, 'anon no lee vínculos');
select pg_temp.ana();
select throws_ok($$ select * from public.cards_visible(pg_temp.w(), true, true, '{}', null, '{}', '{}', '{}', '{}') $$,
  '42501', null, 'la función interna no se llama desde afuera');

-- ── Canario: nada secreto en ninguna respuesta de un jugador ─────────────
create temp table out (who text, what text, body jsonb);
grant all on out to authenticated;
select pg_temp.ana();
insert into out values
  ('ana', 'list', public.list_boards(pg_temp.w())),
  ('ana', 'board', public.get_board(pg_temp.w(), pg_temp.bid('Intriga'))),
  ('ana', 'anchors', public.get_page_anchors(pg_temp.w(), pg_temp.pid('Aldric'))),
  ('ana', 'links', public.get_page_links(pg_temp.w(), pg_temp.pid('Aldric')));
select pg_temp.beto();
insert into out values
  ('beto', 'board', public.get_board(pg_temp.w(), pg_temp.bid('Intriga'))),
  ('beto', 'anchors', public.get_page_anchors(pg_temp.w(), pg_temp.pid('Aldric'))),
  ('beto', 'links', public.get_page_links(pg_temp.w(), pg_temp.pid('Aldric')));
select pg_temp.as_admin();

select is((select count(*)::int from out where body::text like '%CANARIO%'), 0, 'canario: ningún nombre ni texto secreto');
select is((select count(*)::int from out o where exists (
    select 1 from (
      select pg_temp.pid('CANARIO-pagina') as id union all select pg_temp.pid('Borrada')
      union all select pg_temp.mid('CANARIO-mapa') union all select pg_temp.did('CANARIO-mazmorra')
      union all select pg_temp.bid('CANARIO-tablero') union all select pg_temp.bid('Sorpresa')
      union all select pg_temp.nid('Intriga', 'CANARIO-pagina') union all select pg_temp.nid('Intriga', 'CANARIO-nota')
      union all select pg_temp.nid('Intriga', 'Cima')
    ) s where strpos(o.body::text, s.id::text) > 0)), 0, 'canario: ningún id secreto');

select is((select array(select b->>'name' from jsonb_array_elements(body) b)::text from out where who = 'ana' and what = 'list'),
  '{Intriga}', 'Ana solo lista el tablero revelado');
select ok((select not (body->'board') ? 'manage' and not (body->'nodes'->0) ? 'manage' from out where who = 'ana' and what = 'board'),
  'sin datos de gestión para jugadores');

create function pg_temp.titles(p_who text) returns text language sql as $$
  select string_agg(coalesce(n->'card'->>'title', n->>'note'), ',' order by coalesce(n->'card'->>'title', n->>'note'))
  from out, jsonb_array_elements(body->'nodes') n where who = p_who and what = 'board';
$$;
create function pg_temp.labels(p_who text) returns text language sql as $$
  select string_agg(e->>'label', ',' order by e->>'label')
  from out, jsonb_array_elements(body->'edges') e where who = p_who and what = 'board';
$$;
select is(pg_temp.titles('ana'), 'Aldric,Brisa,Cripta,Lobera,Mapa visible,Nota a la vista',
  'Ana: lo que ve (con la mazmorra de su partida y la página de su grupo)');
select is(pg_temp.titles('beto'), 'Aldric,Brisa,Mapa visible,Nota a la vista',
  'Beto: ni la página de Los Lobos ni la mazmorra mostrada a ellos');
select is(pg_temp.labels('ana'), 'amigos,cubil', 'conexiones: solo con las dos puntas y la conexión visibles');
select is(pg_temp.labels('beto'), 'amigos', 'Beto no recibe la conexión hacia algo que no ve');

select is((select string_agg(a->'card'->>'title', ',') from out, jsonb_array_elements(body) a where who = 'ana' and what = 'anchors'),
  'Cripta,Brisa', 'anclas de Ana, en orden y sin las ocultas');
select is((select string_agg(a->'card'->>'title', ',') from out, jsonb_array_elements(body) a where who = 'beto' and what = 'anchors'),
  'Brisa', 'anclas de Beto');
select ok((select not (body->0) ? 'position' and not (body->0) ? 'manage' from out where who = 'ana' and what = 'anchors'),
  'sin posición ni gestión');

select is((select string_agg((l->>'reason') || ':' || (l->'card'->>'title'), ','
                             order by (l->>'reason') || ':' || (l->'card'->>'title'))
           from out, jsonb_array_elements(body) l where who = 'ana' and what = 'links'),
  'anchored_here:Brisa,anchored_here:Cripta,anchored_in:Cima,board:Intriga,connection:Brisa,mentioned_by:Cima',
  'Vínculos de Ana: cada uno con su motivo, sin lo oculto');

-- ── Error idéntico: oculto, inexistente y de otro mundo ──────────────────
select pg_temp.ana();
select ok(public.get_board(pg_temp.w(), pg_temp.bid('Sorpresa')) is null, 'tablero oculto: null');
select ok(public.get_board(pg_temp.w(), gen_random_uuid()) is null, 'inexistente: null');
select ok(public.get_board('b0000000-0000-0000-0000-000000000000', pg_temp.bid('Intriga')) is null, 'otro mundo: null');
select ok(public.get_page_links(pg_temp.w(), pg_temp.pid('CANARIO-pagina')) is null, 'vínculos de una oculta: null');
select ok(public.get_page_links(pg_temp.w(), pg_temp.pid('Ajena')) is null, 'vínculos de otro mundo: null');
select ok(public.get_page_anchors(pg_temp.w(), pg_temp.pid('CANARIO-pagina')) is null, 'anclas de una oculta: null');
select pg_temp.gm2();
select ok(public.list_boards(pg_temp.w()) is null, 'un GM de otro mundo no lista');
select ok(public.get_board(pg_temp.w(), pg_temp.bid('Intriga')) is null, 'ni lee');

-- ── «Ver como…» ──────────────────────────────────────────────────────────
select pg_temp.gm();
select ok(public.get_board(pg_temp.w(), pg_temp.bid('Intriga'))::text like '%CANARIO-nota%', 'el GM ve todo');
select ok((public.get_board(pg_temp.w(), pg_temp.bid('Intriga'))->'board') ? 'manage', 'con datos de gestión');
select is(public.get_board(pg_temp.w(), pg_temp.bid('Intriga'), 'f2000000-0000-0000-0000-000000000000'),
          (select body from out where who = 'beto' and what = 'board'),
          '«Ver como» Bren: exactamente lo que recibe Beto');
select is(public.get_page_links(pg_temp.w(), pg_temp.pid('Aldric'), 'f1000000-0000-0000-0000-000000000000'),
          (select body from out where who = 'ana' and what = 'links'), '«Ver como» Lyra: los vínculos de Ana');
select pg_temp.ana();
select is(public.get_board(pg_temp.w(), pg_temp.bid('Intriga'), 'f2000000-0000-0000-0000-000000000000'),
          (select body from out where who = 'ana' and what = 'board'), 'a un jugador «Ver como» se le ignora');

-- ── Árbol: vínculo y puntas ──────────────────────────────────────────────
select pg_temp.gm();
select throws_ok($$ update public.board_edges set both_ways = true where label = 'amigos' $$, '23514', null,
  'ambas puntas exigen que haya punta');
update public.board_edges set directed = true, both_ways = true, type = 'hijo' where label = 'amigos';
select is((select (e->>'type') || ',' || (e->>'bothWays') from jsonb_array_elements(
  public.get_board(pg_temp.w(), pg_temp.bid('Intriga'))->'edges') e where e->>'label' = 'amigos'),
  'hijo,true', 'la conexión guarda su vínculo y sus puntas');

-- ── Mover, papelera, borrar sin perder lo referenciado ───────────────────
select pg_temp.gm();
select is(public.move_board_nodes(pg_temp.bid('Intriga'),
  jsonb_build_array(jsonb_build_object('id', pg_temp.nid('Intriga', 'Aldric'), 'x', 10, 'y', 20),
                    jsonb_build_object('id', pg_temp.nid('Sorpresa', 'Aldric'), 'x', 99, 'y', 99))), 1,
  'mueve en lote solo las tarjetas de ese tablero');
delete from public.board_nodes where id = pg_temp.nid('Intriga', 'Brisa');
delete from public.anchors where container_page_id = pg_temp.pid('Aldric') and target_page_id = pg_temp.pid('Brisa');
select pg_temp.as_admin();
select ok(pg_temp.pid('Brisa') is not null, 'quitar un nodo o un ancla no borra la página');
select is((select count(*)::int from public.board_edges where label = 'amigos'), 0, 'sus conexiones se van con el nodo');
update public.boards set deleted_at = now() where name = 'Intriga';
select pg_temp.ana();
select ok(public.get_board(pg_temp.w(), pg_temp.bid('Intriga')) is null, 'un tablero en la papelera no existe');
select is(public.list_boards(pg_temp.w()), '[]'::jsonb, 'ni se lista');
select ok(not public.get_page_links(pg_temp.w(), pg_temp.pid('Aldric'))::text like '%Intriga%', 'ni aparece en vínculos');

-- ── Audiencias ───────────────────────────────────────────────────────────
select pg_temp.gm();
update public.boards set visibility = 'custom', visible_to = '{d2000000-0000-0000-0000-000000000000}' where name = 'Sorpresa';
select pg_temp.beto();
select ok(public.get_board(pg_temp.w(), pg_temp.bid('Sorpresa')) is not null, 'revelado a una partida: la ve');
select pg_temp.ana();
select ok(public.get_board(pg_temp.w(), pg_temp.bid('Sorpresa')) is null, 'la otra partida no');
select pg_temp.as_admin();
delete from public.playthroughs where id = 'd2000000-0000-0000-0000-000000000000';
select is((select cardinality(visible_to) + cardinality(eff_visible_to) from public.boards where name = 'Sorpresa'), 0,
  'borrar la audiencia la saca de la lista sin abrir nada');

select * from finish();
rollback;
