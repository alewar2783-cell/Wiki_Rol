-- Tests pgTAP de F10a: grafo de conexiones, mundo entero y grafo local (get_graph).
--
-- Mundo A (Eldoria), partida Los Lobos (Lyra de Ana, Tork de Bruno). Ana ve como Lyra.
--   Visibles para Ana: Aldric, Brisa, Cima, Dunas, Lobo, Dragon, Pista (+ huérfanas Sola, Eco, Bestiario).
--   Ocultas para Ana: Oculta (gm), Hidra (gm), Notas GM (gm), Solo Tork (solo Tork), Gnomo (expansión
--   sin activar); y fuera del grafo para todos: Papelera, Espada (item), Hechizo (ability), Diario.
-- Mundo B: cadena de 1 501 páginas para probar el tope del mundo entero.
-- Mundo C: una estrella (centro, 100 hijos, 500 nietos) para probar el tope del grafo local.
-- Mundo F: dos páginas con dos relaciones de la misma etiqueta.
begin;
select plan(76);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('55555555-5555-5555-5555-555555555555', 'carla@test.local', '{"full_name": "Carla"}');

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
create function pg_temp.para(p_text text, p_mention jsonb default null) returns jsonb language sql as $$
  select jsonb_build_object('rich', jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
    jsonb_build_object('type', 'paragraph', 'content',
      jsonb_build_array(jsonb_build_object('type', 'text', 'text', p_text))
      || case when p_mention is null then '[]'::jsonb else jsonb_build_array(p_mention) end))));
$$;
create function pg_temp.mention(p_page uuid) returns jsonb language sql as $$
  select jsonb_build_object('type', 'mention', 'attrs', jsonb_build_object('page_id', p_page));
$$;
-- id de una página del mundo A por su título
create function pg_temp.pid(p_title text) returns uuid language sql as $$
  select id from public.pages where world_id = 'a0000000-0000-0000-0000-000000000000' and title = p_title;
$$;
-- un bloque de «p_src» que menciona a «p_dst»
create function pg_temp.say(p_src text, p_dst text, p_vis public.visibility_level default 'all') returns void language sql as $$
  insert into public.blocks (world_id, page_id, type, content, position, visibility)
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.pid(p_src), 'paragraph',
          pg_temp.para('ver ', pg_temp.mention(pg_temp.pid(p_dst))), gen_random_uuid()::text, p_vis);
$$;
-- una propiedad de relación de Aldric hacia «p_dst»
create function pg_temp.rel(p_key text, p_label text, p_def_vis public.visibility_level,
                            p_val_vis public.visibility_level, p_dst text) returns void language sql as $$
  insert into public.property_definitions (id, world_id, page_id, key, label, type, visibility)
  values (md5('def' || p_key)::uuid, 'a0000000-0000-0000-0000-000000000000', pg_temp.pid('Aldric'),
          p_key, p_label, 'relation', p_def_vis);
  insert into public.page_property_values (world_id, page_id, property_id, value, visibility)
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.pid('Aldric'), md5('def' || p_key)::uuid,
          jsonb_build_object('page_ids', jsonb_build_array(pg_temp.pid(p_dst))), p_val_vis);
$$;

-- La respuesta de get_graph (mundo A por defecto)
create function pg_temp.g(p_participation uuid default null, p_cols uuid[] default null,
                          p_orphans boolean default false,
                          p_world uuid default 'a0000000-0000-0000-0000-000000000000') returns jsonb language sql as $$
  select public.get_graph(p_world, null, 1, p_cols, p_orphans, p_participation);
$$;
-- La respuesta de get_graph en modo local (centro y saltos)
create function pg_temp.gl(p_center uuid, p_hops integer default 1, p_participation uuid default null,
                           p_world uuid default 'a0000000-0000-0000-0000-000000000000',
                           p_cols uuid[] default null, p_orphans boolean default false) returns jsonb language sql as $$
  select public.get_graph(p_world, p_center, p_hops, p_cols, p_orphans, p_participation);
$$;
create function pg_temp.nodes(j jsonb) returns text language sql as $$
  select coalesce(string_agg(n ->> 'title', ',' order by n ->> 'title' collate "C"), '')
  from jsonb_array_elements(j -> 'nodes') n;
$$;
-- «origen>destino:tipo[:etiqueta]» de cada arista, ordenadas; «?» si un extremo no es un nodo devuelto
create function pg_temp.edges(j jsonb) returns text language sql as $$
  select coalesce(string_agg(x.s, '|' order by x.s collate "C"), '')
  from (
    select coalesce(sn.title, '?') || '>' || coalesce(dn.title, '?') || ':' || (e ->> 'kind')
           || coalesce(':' || (e ->> 'label'), '') as s
    from jsonb_array_elements(j -> 'edges') e
    left join (select n ->> 'id' as id, n ->> 'title' as title from jsonb_array_elements(j -> 'nodes') n) sn
      on sn.id = e ->> 'source'
    left join (select n ->> 'id' as id, n ->> 'title' as title from jsonb_array_elements(j -> 'nodes') n) dn
      on dn.id = e ->> 'target'
  ) x;
$$;
create function pg_temp.edge_count(j jsonb, p_edge text) returns integer language sql as $$
  select count(*)::int from regexp_split_to_table(pg_temp.edges(j), '\|') s where s = p_edge;
$$;
create function pg_temp.degrees(j jsonb) returns text language sql as $$
  select coalesce(string_agg((n ->> 'title') || '=' || (n ->> 'degree'), ',' order by n ->> 'title' collate "C"), '')
  from jsonb_array_elements(j -> 'nodes') n;
$$;
create function pg_temp.cols(j jsonb) returns text language sql as $$
  select coalesce(string_agg((c ->> 'name') || ':' || (c ->> 'count'), ',' order by c ->> 'name' collate "C"), '')
  from jsonb_array_elements(j -> 'collections') c;
$$;
create function pg_temp.node_col(j jsonb, p_title text) returns text language sql as $$
  select n ->> 'collection_id' from jsonb_array_elements(j -> 'nodes') n where n ->> 'title' = p_title;
$$;

-- ── Mundo A ───────────────────────────────────────────────────────────────
insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111'),
  ('a1000000-0000-0000-0000-000000000000', 'Cadena', 'cadena-test', '11111111-1111-1111-1111-111111111111'),
  ('a2000000-0000-0000-0000-000000000000', 'Estrella', 'estrella-test', '11111111-1111-1111-1111-111111111111'),
  ('a3000000-0000-0000-0000-000000000000', 'Pares', 'pares-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333'),
  ('a1000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a2000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');
update public.world_members set active_participation_id = 'f1000000-0000-0000-0000-000000000000'
  where user_id = '22222222-2222-2222-2222-222222222222' and world_id = 'a0000000-0000-0000-0000-000000000000';
update public.world_members set active_participation_id = 'f2000000-0000-0000-0000-000000000000'
  where user_id = '33333333-3333-3333-3333-333333333333' and world_id = 'a0000000-0000-0000-0000-000000000000';

-- Una expansión que no está activa en ninguna partida
insert into public.expansions (id, world_id, name) values
  ('ee000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Magia oscura');

insert into public.pages (world_id, title, kind, visibility, visible_to, deleted_at, expansion_id, journal_participation_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Aldric', 'page', 'all', '{}', null, null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Brisa', 'page', 'all', '{}', null, null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Cima', 'page', 'all', '{}', null, null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Dunas', 'page', 'all', '{}', null, null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Oculta', 'page', 'gm', '{}', null, null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Papelera', 'page', 'all', '{}', now(), null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Espada', 'item', 'all', '{}', null, null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Hechizo', 'ability', 'all', '{}', null, null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Diario', 'page', 'custom', '{e1000000-0000-0000-0000-000000000000}', null, null, 'f1000000-0000-0000-0000-000000000000'),
  ('a0000000-0000-0000-0000-000000000000', 'Sola', 'page', 'all', '{}', null, null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Eco', 'page', 'all', '{}', null, null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Gnomo', 'page', 'all', '{}', null, 'ee000000-0000-0000-0000-000000000001', null),
  ('a0000000-0000-0000-0000-000000000000', 'Solo Tork', 'page', 'custom', '{e2000000-0000-0000-0000-000000000000}', null, null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Bestiario', 'folder', 'all', '{}', null, null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Notas GM', 'folder', 'gm', '{}', null, null, null);
insert into public.collections (id, world_id, root_page_id) values
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', pg_temp.pid('Bestiario')),
  ('c0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', pg_temp.pid('Notas GM'));
insert into public.pages (world_id, parent_id, collection_id, title, kind, visibility) values
  ('a0000000-0000-0000-0000-000000000000', pg_temp.pid('Bestiario'), 'c0000000-0000-0000-0000-000000000001', 'Lobo', 'page', 'all'),
  ('a0000000-0000-0000-0000-000000000000', pg_temp.pid('Bestiario'), 'c0000000-0000-0000-0000-000000000001', 'Dragon', 'page', 'all'),
  ('a0000000-0000-0000-0000-000000000000', pg_temp.pid('Bestiario'), 'c0000000-0000-0000-0000-000000000001', 'Hidra', 'page', 'gm'),
  ('a0000000-0000-0000-0000-000000000000', pg_temp.pid('Notas GM'), 'c0000000-0000-0000-0000-000000000002', 'Pista', 'page', 'all');

-- Menciones
select pg_temp.say('Aldric', 'Brisa');
select pg_temp.say('Aldric', 'Brisa');                 -- dos bloques, misma página: una sola arista
select pg_temp.say('Aldric', 'Cima', 'gm');            -- bloque oculto
select pg_temp.say('Brisa', 'Cima');
select pg_temp.say('Aldric', 'Oculta');                -- hacia una página oculta
select pg_temp.say('Aldric', 'Papelera');
select pg_temp.say('Aldric', 'Espada');
select pg_temp.say('Aldric', 'Hechizo');
select pg_temp.say('Aldric', 'Diario');
select pg_temp.say('Aldric', 'Gnomo');
select pg_temp.say('Aldric', 'Solo Tork');
select pg_temp.say('Aldric', 'Lobo');
select pg_temp.say('Aldric', 'Pista');
select pg_temp.say('Lobo', 'Dragon');
select pg_temp.say('Eco', 'Eco');                      -- a sí misma
select pg_temp.say('Oculta', 'Sola');                  -- camino Aldric > Oculta > Sola: pasa por una página oculta
select pg_temp.say('Papelera', 'Brisa');               -- desde páginas que no son nodos
select pg_temp.say('Espada', 'Brisa');
select pg_temp.say('Diario', 'Brisa');
-- Relaciones de Aldric
select pg_temp.rel('aliado', 'Aliado', 'all', 'all', 'Dunas');
select pg_temp.rel('amigo', 'Amigo', 'all', 'all', 'Dunas');       -- otra propiedad, mismo par
select pg_temp.rel('rival', 'Rival', 'gm', 'all', 'Brisa');        -- columna oculta
select pg_temp.rel('secreto', 'Secreto', 'all', 'gm', 'Cima');     -- valor oculto
select pg_temp.rel('odia', 'Odia', 'all', 'all', 'Oculta');        -- destino oculto

-- ── Mundo B: una cadena de 1 501 páginas, las dos primeras en la colección «Chica» ─────
insert into public.pages (id, world_id, title, kind, visibility) values
  ('b0000000-0000-0000-0000-0000000000f1', 'a1000000-0000-0000-0000-000000000000', 'Chica', 'folder', 'all');
insert into public.collections (id, world_id, root_page_id) values
  ('c0000000-0000-0000-0000-0000000000b1', 'a1000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-0000000000f1');
insert into public.pages (id, world_id, title, kind, visibility, collection_id)
select md5('cadena' || n)::uuid, 'a1000000-0000-0000-0000-000000000000', 'Cadena ' || n, 'page', 'all',
       case when n <= 2 then 'c0000000-0000-0000-0000-0000000000b1'::uuid end
from generate_series(1, 1501) n;
insert into public.blocks (id, world_id, page_id, type, content, position, visibility)
select md5('bloque' || n)::uuid, 'a1000000-0000-0000-0000-000000000000', md5('cadena' || n)::uuid, 'paragraph',
       pg_temp.para('sigue ', pg_temp.mention(md5('cadena' || (n + 1))::uuid)), 'a0', 'all'
from generate_series(1, 1500) n;

-- ── Mundo C: estrella de 601 páginas (centro, 100 hijos, 500 nietos) ────────────────
insert into public.pages (id, world_id, title, kind, visibility) values
  ('b2000000-0000-0000-0000-000000000000', 'a2000000-0000-0000-0000-000000000000', 'Hub', 'page', 'all');
insert into public.pages (id, world_id, title, kind, visibility)
select md5('hijo' || n)::uuid, 'a2000000-0000-0000-0000-000000000000', 'Hijo ' || lpad(n::text, 3, '0'), 'page', 'all'
from generate_series(1, 100) n;
insert into public.pages (id, world_id, title, kind, visibility)
select md5('nieto' || n || '_' || k)::uuid, 'a2000000-0000-0000-0000-000000000000',
       'Nieto ' || lpad(n::text, 3, '0') || '-' || k, 'page', 'all'
from generate_series(1, 100) n, generate_series(1, 5) k;
insert into public.blocks (world_id, page_id, type, content, position, visibility)
select 'a2000000-0000-0000-0000-000000000000', 'b2000000-0000-0000-0000-000000000000', 'paragraph',
       pg_temp.para('hijo ', pg_temp.mention(md5('hijo' || n)::uuid)), 'a0', 'all'
from generate_series(1, 100) n;
insert into public.blocks (world_id, page_id, type, content, position, visibility)
select 'a2000000-0000-0000-0000-000000000000', md5('hijo' || n)::uuid, 'paragraph',
       pg_temp.para('nieto ', pg_temp.mention(md5('nieto' || n || '_' || k)::uuid)), 'a0', 'all'
from generate_series(1, 100) n, generate_series(1, 5) k;

-- ── Mundo F: dos propiedades de relación con la MISMA etiqueta entre el mismo par ────────
insert into public.pages (id, world_id, title, kind, visibility) values
  ('b3000000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000000', 'X', 'page', 'all'),
  ('b3000000-0000-0000-0000-000000000002', 'a3000000-0000-0000-0000-000000000000', 'Y', 'page', 'all');
insert into public.property_definitions (id, world_id, page_id, key, label, type, visibility)
select md5('par' || n)::uuid, 'a3000000-0000-0000-0000-000000000000', 'b3000000-0000-0000-0000-000000000001',
       'lazo' || n, 'Lazo', 'relation', 'all'
from generate_series(1, 2) n;
insert into public.page_property_values (world_id, page_id, property_id, value, visibility)
select 'a3000000-0000-0000-0000-000000000000', 'b3000000-0000-0000-0000-000000000001', md5('par' || n)::uuid,
       jsonb_build_object('page_ids', jsonb_build_array('b3000000-0000-0000-0000-000000000002'::uuid)), 'all'
from generate_series(1, 2) n;

-- Ids de páginas que Ana no puede leer (su fila no se ve): se guardan antes de cambiar de rol
create temp table ocultas as select pg_temp.pid('Oculta') as oculta, pg_temp.pid('Papelera') as papelera;
grant select on ocultas to authenticated;

-- ── Ana (Lyra) ────────────────────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
create temp table ana as select pg_temp.g() as j;
grant select on ana to authenticated;

select is(pg_temp.nodes((select j from ana)), 'Aldric,Brisa,Cima,Dragon,Dunas,Lobo,Pista',
  'Ana recibe solo las páginas que ve y que tienen conexiones');
select is(pg_temp.edges((select j from ana)),
  'Aldric>Brisa:mention|Aldric>Dunas:relation:Aliado|Aldric>Dunas:relation:Amigo|Aldric>Lobo:mention|Aldric>Pista:mention|Brisa>Cima:mention|Lobo>Dragon:mention',
  'y las aristas entre ellas: menciones y relaciones que ve, sin ninguna que toque algo oculto');
select ok(pg_temp.nodes((select j from ana)) not like '%Oculta%' and pg_temp.edges((select j from ana)) not like '%Oculta%'
          and (select j from ana)::text not like '%Oculta%',
  'una página oculta no llega ni como nodo ni como extremo de arista (ni con «???»)');
select ok((select j from ana)::text not like '%Papelera%', 'una página en la papelera no llega');
select ok((select j from ana)::text not like '%Espada%', 'una página de tipo item no llega');
select ok((select j from ana)::text not like '%Hechizo%', 'una página de tipo ability no llega');
select ok((select j from ana)::text not like '%Diario%', 'una página de diario no llega');
select ok((select j from ana)::text not like '%Gnomo%', 'una página de una expansión no activa en su partida no llega');
select ok((select j from ana)::text not like '%Solo Tork%', 'ni una revelada solo a otro personaje');
select ok(pg_temp.edges((select j from ana)) not like '%?%',
  'todo extremo de arista es un nodo devuelto');
select is(pg_temp.edge_count((select j from ana), 'Aldric>Cima:mention'), 0,
  'una mención en un bloque oculto no llega');
select is(pg_temp.edge_count((select j from ana), 'Aldric>Brisa:mention'), 1,
  'dos bloques que mencionan a la misma página son una sola arista');
select is(pg_temp.edges((select j from ana)) like '%Eco%', false,
  'una página que se menciona a sí misma no tiene arista');
select is((select e ->> 'label' from jsonb_array_elements((select j from ana) -> 'edges') e
           where e ->> 'kind' = 'relation' and e ->> 'label' = 'Aliado'), 'Aliado',
  'la relación visible llega con el nombre de la propiedad como etiqueta');
select is(pg_temp.edge_count((select j from ana), 'Aldric>Brisa:relation:Rival'), 0,
  'una relación de una columna oculta no llega');
select is(pg_temp.edge_count((select j from ana), 'Aldric>Cima:relation:Secreto'), 0,
  'una relación con el valor oculto no llega');
select is(pg_temp.edges((select j from ana)) like '%Odia%', false,
  'una relación hacia una página oculta no llega');
select is(pg_temp.edge_count((select j from ana), 'Aldric>Dunas:relation:Aliado')
          + pg_temp.edge_count((select j from ana), 'Aldric>Dunas:relation:Amigo'), 2,
  'dos propiedades de relación entre el mismo par son dos aristas');
select is(pg_temp.degrees((select j from ana)), 'Aldric=5,Brisa=2,Cima=1,Dragon=1,Dunas=2,Lobo=2,Pista=1',
  'degree cuenta las aristas devueltas (no las ocultas ni las de páginas que no son nodos)');
select is(length((select e ->> 'id' from jsonb_array_elements((select j from ana) -> 'edges') e limit 1)), 16,
  'cada arista tiene un id estable de 16 caracteres');
select is(((select j from ana) ->> 'truncated')::boolean, false, 'el mundo chico no se trunca');
select is(((select j from ana) ->> 'trimmed')::boolean, false, 'y no se recorta');
select is(((select j from ana) ->> 'total_nodes')::int, 7, 'total_nodes cuenta los nodos devueltos');

-- Huérfanas
select is(pg_temp.nodes(pg_temp.g(null, null, true)),
  'Aldric,Bestiario,Brisa,Cima,Dragon,Dunas,Eco,Lobo,Pista,Sola',
  'con p_include_orphans salen también las páginas visibles sin conexiones (y solo las visibles)');

-- Colecciones
select is(pg_temp.cols((select j from ana)), 'Bestiario:2',
  'collections trae solo las de carpeta visible, con la cantidad de páginas visibles');
select is(pg_temp.node_col((select j from ana), 'Lobo'), 'c0000000-0000-0000-0000-000000000001',
  'un nodo trae el id de su colección');
select ok(pg_temp.node_col((select j from ana), 'Pista') is null,
  'un nodo de una colección cuya carpeta no ve sale sin colección');
select is(pg_temp.nodes(pg_temp.g(null, array['c0000000-0000-0000-0000-000000000001']::uuid[])), 'Dragon,Lobo',
  'p_collection_ids deja solo los nodos de esa colección');
select is(pg_temp.edges(pg_temp.g(null, array['c0000000-0000-0000-0000-000000000001']::uuid[])), 'Lobo>Dragon:mention',
  'y las aristas entre ellos');
select is(pg_temp.degrees(pg_temp.g(null, array['c0000000-0000-0000-0000-000000000001']::uuid[])), 'Dragon=1,Lobo=1',
  'con el filtro, degree cuenta solo las aristas que quedan');

-- Un jugador que manda p_as_participation no cambia nada
select is(pg_temp.g('f2000000-0000-0000-0000-000000000000'), (select j from ana),
  'si un jugador manda p_as_participation recibe lo mismo que sin mandarlo');

-- ── Tope (mundo B) ────────────────────────────────────────────────────────
select is(pg_temp.g(null, null, false, 'a1000000-0000-0000-0000-000000000000') ->> 'truncated', 'true',
  'con más de 1 500 nodos la respuesta viene truncada');
select is((pg_temp.g(null, null, false, 'a1000000-0000-0000-0000-000000000000') ->> 'total_nodes')::int, 1501,
  'con el total de nodos');
select is(pg_temp.g(null, null, false, 'a1000000-0000-0000-0000-000000000000') -> 'nodes', '[]'::jsonb,
  'sin nodos');
select is(pg_temp.g(null, null, false, 'a1000000-0000-0000-0000-000000000000') -> 'edges', '[]'::jsonb,
  'ni aristas');
select is(pg_temp.cols(pg_temp.g(null, null, false, 'a1000000-0000-0000-0000-000000000000')), 'Chica:2',
  'pero sí la lista de colecciones con su cantidad');
select is(pg_temp.nodes(pg_temp.g(null, array['c0000000-0000-0000-0000-0000000000b1']::uuid[], false,
                                  'a1000000-0000-0000-0000-000000000000')), 'Cadena 1,Cadena 2',
  'eligiendo una colección chica sí recibe datos');

-- ── Grafo local (Ana) ─────────────────────────────────────────────────────
create temp table ana_local as select pg_temp.gl(pg_temp.pid('Aldric'), 3) as j;
grant select on ana_local to authenticated;

select is(pg_temp.nodes(pg_temp.gl(pg_temp.pid('Aldric'), 1)), 'Aldric,Brisa,Dunas,Lobo,Pista',
  'un salto desde Aldric: él y sus vecinos');
select is(pg_temp.edges(pg_temp.gl(pg_temp.pid('Aldric'), 1)),
  'Aldric>Brisa:mention|Aldric>Dunas:relation:Aliado|Aldric>Dunas:relation:Amigo|Aldric>Lobo:mention|Aldric>Pista:mention',
  'y las aristas visibles entre ellos');
select is(pg_temp.nodes(pg_temp.gl(pg_temp.pid('Aldric'), 2)), 'Aldric,Brisa,Cima,Dragon,Dunas,Lobo,Pista',
  'dos saltos suman los vecinos de los vecinos');
select is(pg_temp.nodes(pg_temp.gl(md5('cadena1')::uuid, 9, null, 'a1000000-0000-0000-0000-000000000000')),
  'Cadena 1,Cadena 2,Cadena 3,Cadena 4', 'p_hops = 9 se trata como 3');
select is(pg_temp.nodes(pg_temp.gl(md5('cadena1')::uuid, 0, null, 'a1000000-0000-0000-0000-000000000000')),
  'Cadena 1,Cadena 2', 'p_hops = 0 se trata como 1');
select is(pg_temp.nodes(pg_temp.gl(pg_temp.pid('Aldric'), 3)), 'Aldric,Brisa,Cima,Dragon,Dunas,Lobo,Pista',
  'un camino que pasa por una página oculta no cuenta: Ana no llega a Sola por Oculta');
select is(pg_temp.degrees(pg_temp.gl(pg_temp.pid('Aldric'), 1)), 'Aldric=5,Brisa=1,Dunas=2,Lobo=1,Pista=1',
  'en el grafo local degree cuenta las aristas devueltas');
select is((pg_temp.gl(pg_temp.pid('Aldric'), 1) ->> 'truncated') || (pg_temp.gl(pg_temp.pid('Aldric'), 1) ->> 'trimmed')
          || (pg_temp.gl(pg_temp.pid('Aldric'), 1) ->> 'total_nodes'), 'falsefalse5',
  'sin recorte: truncated y trimmed en falso, total_nodes = nodos alcanzados');
select is(pg_temp.nodes(pg_temp.gl(pg_temp.pid('Aldric'), 1, null, 'a0000000-0000-0000-0000-000000000000', null, true)),
  'Aldric,Brisa,Dunas,Lobo,Pista', 'con centro se ignora p_include_orphans');
select is(pg_temp.nodes(pg_temp.gl(pg_temp.pid('Aldric'), 1, null, 'a0000000-0000-0000-0000-000000000000',
          array['c0000000-0000-0000-0000-000000000001']::uuid[])),
  'Aldric,Brisa,Dunas,Lobo,Pista', 'y se ignora p_collection_ids');
select is(pg_temp.nodes(pg_temp.gl(pg_temp.pid('Sola'), 3)), 'Sola',
  'un centro sin aristas visibles devuelve solo el centro (su arista a Oculta no cuenta)');

select is(pg_temp.gl((select oculta from ocultas), 3),
  '{"nodes":[],"edges":[],"collections":[],"truncated":false,"trimmed":false,"total_nodes":0}'::jsonb,
  'un centro oculto para Ana devuelve un grafo vacío');
select is(pg_temp.gl((select papelera from ocultas), 3),
  '{"nodes":[],"edges":[],"collections":[],"truncated":false,"trimmed":false,"total_nodes":0}'::jsonb,
  'un centro borrado devuelve exactamente lo mismo');
select is(pg_temp.gl('99999999-9999-9999-9999-999999999999'::uuid, 3),
  '{"nodes":[],"edges":[],"collections":[],"truncated":false,"trimmed":false,"total_nodes":0}'::jsonb,
  'un centro inexistente, también');
select is(pg_temp.gl(md5('cadena1')::uuid, 3),
  '{"nodes":[],"edges":[],"collections":[],"truncated":false,"trimmed":false,"total_nodes":0}'::jsonb,
  'y un centro de otro mundo');

-- Tope local (mundo C): 601 nodos a tres saltos, se recortan a 500 por cercanía
create temp table estrella as select public.get_graph('a2000000-0000-0000-0000-000000000000',
  'b2000000-0000-0000-0000-000000000000', 3, null, false, null) as j;
grant select on estrella to authenticated;
select is(jsonb_array_length((select j from estrella) -> 'nodes'), 500, 'el grafo local se recorta a 500 nodos');
select is(((select j from estrella) ->> 'truncated') || ((select j from estrella) ->> 'trimmed')
          || ((select j from estrella) ->> 'total_nodes'), 'falsetrue601',
  'trimmed en verdadero, truncated en falso y total_nodes con lo alcanzado antes de recortar');
select is((select count(*)::int from jsonb_array_elements((select j from estrella) -> 'nodes') n
           where n ->> 'title' = 'Hub' or n ->> 'title' like 'Hijo %'), 101,
  'quedan el centro y todos los de distancia 1');
select is((select count(*)::int from jsonb_array_elements((select j from estrella) -> 'nodes') n
           where n ->> 'title' like 'Nieto %'), 399, 'y se completa con los más cercanos siguientes');
select ok(pg_temp.edges((select j from estrella)) not like '%?%',
  'tras recortar, toda arista une dos nodos devueltos');

-- Las páginas ocultas no cuentan para el tope del mundo entero (mundo B con dos páginas ocultas)
select pg_temp.as_admin();
update public.pages set visibility = 'gm' where id in (md5('cadena1500')::uuid, md5('cadena1501')::uuid);
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.g(null, null, false, 'a1000000-0000-0000-0000-000000000000') ->> 'truncated', 'false',
  'un mundo de más de 1 500 páginas donde Ana ve menos que el tope no se trunca');
select is((pg_temp.g(null, null, false, 'a1000000-0000-0000-0000-000000000000') ->> 'total_nodes')::int, 1499,
  'con el total de lo que ve');
select is(jsonb_array_length(pg_temp.g(null, null, false, 'a1000000-0000-0000-0000-000000000000') -> 'nodes'), 1499,
  'y recibe sus nodos');

-- ── El GM ─────────────────────────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(pg_temp.nodes(pg_temp.g()), 'Aldric,Brisa,Cima,Dragon,Dunas,Gnomo,Lobo,Oculta,Pista,Sola,Solo Tork',
  'el GM recibe todas las páginas con conexiones (menos papelera, item, ability y diarios)');
select is(pg_temp.edges(pg_temp.g()),
  'Aldric>Brisa:mention|Aldric>Brisa:relation:Rival|Aldric>Cima:mention|Aldric>Cima:relation:Secreto|Aldric>Dunas:relation:Aliado|Aldric>Dunas:relation:Amigo|Aldric>Gnomo:mention|Aldric>Lobo:mention|Aldric>Oculta:mention|Aldric>Oculta:relation:Odia|Aldric>Pista:mention|Aldric>Solo Tork:mention|Brisa>Cima:mention|Lobo>Dragon:mention|Oculta>Sola:mention',
  'y todas las aristas visibles para él, incluidas las de bloques, columnas y valores ocultos');
select is(pg_temp.nodes(pg_temp.g(null, null, true)),
  'Aldric,Bestiario,Brisa,Cima,Dragon,Dunas,Eco,Gnomo,Hidra,Lobo,Notas GM,Oculta,Pista,Sola,Solo Tork',
  'con huérfanas, el GM ve también las ocultas sin conexiones, pero no la papelera ni item/ability/diario');
select is(pg_temp.cols(pg_temp.g()), 'Bestiario:3,Notas GM:1', 'el GM ve las dos colecciones, con todas sus páginas');
select is(pg_temp.node_col(pg_temp.g(), 'Pista'), 'c0000000-0000-0000-0000-000000000002',
  'y el nodo de la colección oculta para Ana trae su colección');

-- Ver como
select is(pg_temp.g('f1000000-0000-0000-0000-000000000000'), (select j from ana),
  'el GM viendo como Lyra recibe exactamente lo mismo que Ana');
select is(pg_temp.nodes(pg_temp.g('f2000000-0000-0000-0000-000000000000')),
  'Aldric,Brisa,Cima,Dragon,Dunas,Lobo,Pista,Solo Tork',
  'viendo como Tork recibe además lo que solo Tork ve');

-- Grafo local (GM)
select is(pg_temp.nodes(pg_temp.gl(pg_temp.pid('Aldric'), 3)),
  'Aldric,Brisa,Cima,Dragon,Dunas,Gnomo,Lobo,Oculta,Pista,Sola,Solo Tork',
  'el GM sí cruza la página oculta: a tres saltos de Aldric llega a Sola');
select is(pg_temp.edges(pg_temp.gl(pg_temp.pid('Oculta'), 1)),
  'Aldric>Oculta:mention|Aldric>Oculta:relation:Odia|Oculta>Sola:mention',
  'el GM puede centrar el grafo en una página oculta');
select is(pg_temp.edge_count(pg_temp.g(null, null, false, 'a3000000-0000-0000-0000-000000000000'), 'X>Y:relation:Lazo'), 2,
  'dos propiedades de relación de la misma etiqueta hacia el mismo destino son dos aristas');
select is((select count(distinct e ->> 'id')::int
           from jsonb_array_elements(pg_temp.g(null, null, false, 'a3000000-0000-0000-0000-000000000000') -> 'edges') e), 2,
  'con ids distintos');
select is(pg_temp.g(null, null, false, 'a1000000-0000-0000-0000-000000000000') ->> 'truncated', 'true',
  'el GM, que ve las 1 501 páginas, sí recibe el mundo B truncado');
select is(pg_temp.gl(pg_temp.pid('Aldric'), 3, 'f1000000-0000-0000-0000-000000000000'), (select j from ana_local),
  'el GM viendo como Lyra recibe en el grafo local exactamente lo mismo que Ana');
select is(pg_temp.nodes(pg_temp.gl(pg_temp.pid('Aldric'), 1, 'f2000000-0000-0000-0000-000000000000')),
  'Aldric,Brisa,Dunas,Lobo,Pista,Solo Tork', 'viendo como Tork, el grafo local incluye lo que solo Tork ve');

-- ── Permisos ──────────────────────────────────────────────────────────────
select pg_temp.as_anon();
select throws_ok($$ select public.get_graph('a0000000-0000-0000-0000-000000000000') $$, '42501', null,
  'anon no puede pedir el grafo');
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select is(pg_temp.g(), null::jsonb, 'quien no es miembro del mundo recibe null');

select * from finish();
rollback;
