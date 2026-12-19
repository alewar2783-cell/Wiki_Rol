-- A1: visibilidad rápida. Prueba de EQUIVALENCIA entre las funciones nuevas (viewer_scope + scope_sees,
-- active_scope + scope_knows, get_world_tree, get_graph) y las reglas anteriores (can_see, known_by_active y
-- copias de los cuerpos viejos de get_world_tree / get_graph incluidas aquí como pg_temp.ref_*).
-- Actores: GM, GM «viendo como» Lyra, Ana (partida 1), Bruno (partida 1, otro personaje), Dani (otra
-- campaña y partida) y Carla (ajena al mundo). Audiencias all / gm / custom / private, páginas con
-- alcance de campaña y de partida, bloques, propiedades y enlaces manuales. Los conjuntos deben ser idénticos.
begin;
select plan(64);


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

-- ── Referencias: cuerpos anteriores a A1 ─────────────────────────────────
create function pg_temp.ref_world_tree(p_world_id uuid, p_as_participation uuid default null)
returns table (
  id uuid,
  visible_parent_id uuid,
  kind public.page_kind,
  title text,
  icon text,
  page_position text,
  known_by_active boolean,
  -- Solo para el GM (null para jugadores y en "ver como")
  visibility public.visibility_level,
  visible_to uuid[],
  collection_id uuid,       -- es una entrada de esta colección
  own_collection_id uuid    -- es la carpeta de esta colección
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.apply_view_as(p_world_id, p_as_participation);
  return query
  with recursive
  visible as (
    select p.*
    from public.pages p
    where p.world_id = p_world_id
      and p.deleted_at is null
      and p.kind not in ('item', 'ability')
      and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)
  ),
  -- Para cada página visible, subir por sus ancestros hasta encontrar uno visible
  climb as (
    select v.id as page_id, v.parent_id as ancestor_id, 1 as depth
    from visible v
    union all
    select c.page_id, p.parent_id, c.depth + 1
    from climb c
    join public.pages p on p.id = c.ancestor_id
    where c.ancestor_id is not null
      and not exists (select 1 from visible v2 where v2.id = c.ancestor_id)
      and c.depth < 64
  ),
  nearest as (
    select distinct on (c.page_id) c.page_id, c.ancestor_id
    from climb c
    where c.ancestor_id is null or exists (select 1 from visible v where v.id = c.ancestor_id)
    order by c.page_id, c.depth
  )
  select
    v.id,
    n.ancestor_id,
    v.kind,
    v.title,
    v.icon,
    v.position::text,
    public.known_by_active(v.world_id, v.campaign_id, v.playthrough_id,
                           v.eff_visibility, v.eff_visible_to, v.owner_user_id),
    case when public.acts_as_gm(p_world_id) then v.visibility end,
    case when public.acts_as_gm(p_world_id) then v.visible_to end,
    v.collection_id,
    c.id
  from visible v
  left join nearest n on n.page_id = v.id
  left join public.collections c on c.root_page_id = v.id
  order by v.position, v.title;
end;
$$;
create function pg_temp.ref_get_graph(
  p_world_id uuid,
  p_center_page_id uuid default null,
  p_hops integer default 1,
  p_collection_ids uuid[] default null,
  p_include_orphans boolean default false,
  p_as_participation uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
  -- Saltos efectivos: entre 1 y 3 (nulo cuenta como 1)
  v_hops integer := least(greatest(coalesce(p_hops, 1), 1), 3);
  v_manage boolean;
begin
  -- Quien no es miembro del mundo no recibe nada (misma respuesta que un mundo inexistente)
  if p_world_id is null or not (p_world_id = any (public.my_world_ids())) then
    return null;
  end if;

  -- «Ver como» solo funciona para el GM del mundo; si lo manda un jugador, se ignora
  if p_as_participation is not null and p_world_id = any (public.my_gm_world_ids()) then
    perform public.apply_view_as(p_world_id, p_as_participation);
  else
    perform public.apply_view_as(p_world_id, null);
  end if;

  v_manage := p_as_participation is null and p_world_id = any (public.my_gm_world_ids());

  with recursive
  -- Páginas visibles para quien mira (aún sin filtrar por colección)
  vp_all as materialized (
    select p.id, p.title, p.icon, p.kind::text as kind, p.collection_id
    from public.pages p
    where p.world_id = p_world_id
      and p.deleted_at is null
      and p.kind in ('page', 'folder')
      and p.journal_participation_id is null
      and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)
  ),
  -- Colecciones cuya carpeta raíz se ve (misma regla de nodo)
  cols as materialized (
    select c.id, rp.title as name
    from public.collections c
    join public.pages rp on rp.id = c.root_page_id
    where c.world_id = p_world_id
      and rp.deleted_at is null
      and rp.kind in ('page', 'folder')
      and rp.journal_participation_id is null
      and public.can_see(rp.world_id, rp.eff_visibility, rp.eff_visible_to, rp.owner_user_id)
  ),
  -- Con filtro de colecciones: solo las que se ven (pedir una oculta no da nada).
  -- Con página central el filtro se ignora.
  vp as materialized (
    select a.*
    from vp_all a
    where p_center_page_id is not null
       or p_collection_ids is null
       or (a.collection_id = any (p_collection_ids)
           and a.collection_id in (select id from cols))
  ),
  -- G-05: can_see es lo caro (≈ 2,4 ms por valor de propiedad), así que solo se evalúa sobre
  -- filas que ya pasaron los joins baratos y una vez por bloque / definición / valor distinto,
  -- no una vez por arista. Cada etapa es `materialized` para que el planificador no empuje el
  -- can_see por debajo de los joins.
  -- Candidatas baratas: enlaces cuyos dos extremos están en vp (aún sin chequear visibilidad)
  cand_m as materialized (
    select l.source_page_id as source, l.target_page_id as target, l.source_block_id
    from public.links l
    join vp s on s.id = l.source_page_id
    join vp t on t.id = l.target_page_id
    where l.world_id = p_world_id
      and l.kind = 'mention'
      and l.source_page_id <> l.target_page_id
  ),
  cand_r as materialized (
    select l.source_page_id as source, l.target_page_id as target, l.source_property_value_id
    from public.links l
    join vp s on s.id = l.source_page_id
    join vp t on t.id = l.target_page_id
    where l.world_id = p_world_id
      and l.kind = 'relation'
      and l.source_page_id <> l.target_page_id
  ),
  cand_x as materialized (
    select l.id as link_id, l.source_page_id as source, l.target_page_id as target, l.label, l.color,
           l.directed, l.visibility, l.visible_to,
           l.world_id, l.eff_visibility, l.eff_visible_to, l.eff_owner_user_id
    from public.links l
    join vp s on s.id = l.source_page_id
    join vp t on t.id = l.target_page_id
    where l.world_id = p_world_id
      and l.kind = 'manual'
      and l.source_page_id <> l.target_page_id
  ),
  -- Grafo local, paso 1: recorrido barato sobre las candidatas (sin visibilidad). Alcanza un
  -- superconjunto de lo que alcanzará el recorrido real, así que toda arista que el recorrido
  -- real toque tiene sus dos extremos aquí.
  ctr as (
    select v.id from vp v where v.id = p_center_page_id
  ),
  cand_e as materialized (
    select m.source, m.target from cand_m m
    where p_center_page_id is not null
    union
    select r.source, r.target from cand_r r
    where p_center_page_id is not null
    union
    select x.source, x.target from cand_x x
    where p_center_page_id is not null
  ),
  walk0(id, dist) as (
    select c.id, 0 from ctr c
    union
    select case when e.source = w.id then e.target else e.source end, w.dist + 1
    from walk0 w
    join cand_e e on e.source = w.id or e.target = w.id
    where w.dist < v_hops
  ),
  sup as materialized (
    select distinct w.id from walk0 w
  ),
  -- Candidatas que importan: todas en el mundo entero; en local, solo las que tocan el recorrido
  cm as materialized (
    select m.* from cand_m m
    where p_center_page_id is null
       or (m.source in (select id from sup) and m.target in (select id from sup))
  ),
  cr as materialized (
    select r.* from cand_r r
    where p_center_page_id is null
       or (r.source in (select id from sup) and r.target in (select id from sup))
  ),
  cx as materialized (
    select x.* from cand_x x
    where p_center_page_id is null
       or (x.source in (select id from sup) and x.target in (select id from sup))
  ),
  -- Manuales: la visibilidad efectiva de la fila (un chequeo por conexion candidata)
  mx as materialized (
    select x.* from cx x
    where public.can_see(x.world_id, x.eff_visibility, x.eff_visible_to, x.eff_owner_user_id)
  ),
  -- Menciones: el bloque origen vivo y visible (un chequeo por bloque distinto)
  mb0 as materialized (
    select b.id, b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id
    from public.blocks b
    where b.id in (select source_block_id from cm)
      and b.deleted_at is null
  ),
  mb as materialized (
    select x.id from mb0 x
    where public.can_see(x.world_id, x.eff_visibility, x.eff_visible_to, x.eff_owner_user_id)
  ),
  -- Relaciones: primero la definición (un chequeo por definición), luego el valor
  pv0 as materialized (
    select v.id, v.property_id, v.world_id, v.eff_visibility, v.eff_visible_to, v.eff_owner_user_id
    from public.page_property_values v
    where v.id in (select source_property_value_id from cr)
  ),
  pd0 as materialized (
    select d.id, d.label, d.world_id, d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id
    from public.property_definitions d
    where d.id in (select property_id from pv0)
  ),
  pd as materialized (
    select x.id, x.label from pd0 x
    where public.can_see(x.world_id, x.eff_visibility, x.eff_visible_to, x.eff_owner_user_id)
  ),
  pv1 as materialized (
    select v.id, v.world_id, v.eff_visibility, v.eff_visible_to, v.eff_owner_user_id,
           d.id as pdef, d.label
    from pv0 v
    join pd d on d.id = v.property_id
  ),
  pv as materialized (
    select x.id, x.pdef, x.label from pv1 x
    where public.can_see(x.world_id, x.eff_visibility, x.eff_visible_to, x.eff_owner_user_id)
  ),
  -- Aristas visibles entre páginas de vp. Una arista de mención es única por
  -- (origen, destino); una de relación, por (origen, destino, propiedad).
  ve as materialized (
    select x.kind, x.source, x.target, x.label, x.color, x.directed, x.link_id, x.visibility, x.visible_to,
           coalesce(x.eid, left(md5(x.kind || x.source::text || x.target::text || coalesce(x.label, '')
                    || coalesce(x.pdef::text, '')), 16)) as id
    from (
      select 'mention'::text as kind, m.source, m.target, null::text as label, null::uuid as pdef,
             null::text as color, false as directed, null::text as eid,
             null::bigint as link_id, null::public.visibility_level as visibility, null::uuid[] as visible_to
      from cm m
      join mb b on b.id = m.source_block_id
      union
      select 'relation'::text, r.source, r.target, v.label, v.pdef, null::text, true, null::text,
             null::bigint, null::public.visibility_level, null::uuid[]
      from cr r
      join pv v on v.id = r.source_property_value_id
      union
      select 'manual'::text, x.source, x.target, nullif(x.label, ''), null::uuid, x.color, x.directed,
             'm' || x.link_id::text, x.link_id, x.visibility, x.visible_to
      from mx x
    ) x
  ),
  -- Grafo local, paso 2: el recorrido real sobre las aristas visibles, sin dirección, con la
  -- distancia mínima en saltos
  walk(id, dist) as (
    select c.id, 0 from ctr c
    union
    select case when e.source = w.id then e.target else e.source end, w.dist + 1
    from walk w
    join ve e on e.source = w.id or e.target = w.id
    where w.dist < v_hops
  ),
  reach as (
    select w.id, min(w.dist) as dist from walk w group by w.id
  ),
  -- Tope local: los 500 más cercanos al centro (empate: título, luego id)
  kept as materialized (
    select r.id
    from reach r
    join vp v on v.id = r.id
    order by r.dist, v.title, v.id
    limit 500
  ),
  -- Aristas que se devuelven: todas las visibles; en modo local, solo entre nodos que quedan
  ve2 as (
    select e.*
    from ve e
    where p_center_page_id is null
       or (e.source in (select id from kept) and e.target in (select id from kept))
  ),
  deg as (
    select e.id, count(*) as degree
    from (select source as id from ve2 union all select target from ve2) e
    group by e.id
  ),
  -- Nodos. Mundo entero: los que tienen alguna arista, o todos si se piden las huérfanas.
  -- Modo local: los que quedaron tras el recorte (el centro siempre, tenga aristas o no).
  nd as materialized (
    select v.id, v.title, v.icon, v.kind, v.collection_id, coalesce(g.degree, 0) as degree
    from vp v
    left join deg g on g.id = v.id
    where case when p_center_page_id is null
               then p_include_orphans or g.degree > 0
               else v.id in (select id from kept) end
  ),
  -- Totales y avisos en un solo lugar. total_nodes: nodos del mundo entero, o alcanzados en
  -- local antes de recortar. truncated: mundo entero con más de 1 500. trimmed: local con más de 500.
  tot as (
    select case when p_center_page_id is null
                then (select count(*) from nd)
                else (select count(*) from reach) end::integer as total
  ),
  lim as (
    select t.total,
           (p_center_page_id is null and t.total > 1500) as truncated,
           (p_center_page_id is not null and t.total > 500) as trimmed
    from tot t
  )
  select jsonb_build_object(
    'nodes', case when (select truncated from lim) then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', n.id, 'title', n.title, 'icon', n.icon, 'kind', n.kind,
               -- una colección cuya carpeta no se ve no existe para quien mira
               'collection_id', case when n.collection_id in (select id from cols) then n.collection_id end,
               'degree', n.degree) order by n.title, n.id)
      from nd n), '[]'::jsonb) end,
    'edges', case when (select truncated from lim) then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', e.id, 'kind', e.kind, 'source', e.source, 'target', e.target, 'label', e.label,
               'color', e.color, 'directed', e.directed)
             || case when e.kind = 'manual' and v_manage
                     then jsonb_build_object('manage', jsonb_build_object(
                            'linkId', e.link_id, 'visibility', e.visibility, 'visibleTo', to_jsonb(e.visible_to)))
                     else '{}'::jsonb end
             order by e.source, e.target, e.kind, e.label, e.id)
      from ve2 e), '[]'::jsonb) end,
    -- Un centro que no se ve devuelve la misma respuesta vacía que uno inexistente
    'collections', case when p_center_page_id is not null and not exists (select 1 from ctr)
                        then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', c.id, 'name', c.name,
               'count', (select count(*)::integer from vp_all a where a.collection_id = c.id))
             order by c.name, c.id)
      from cols c), '[]'::jsonb) end,
    'truncated', (select truncated from lim),
    'trimmed', (select trimmed from lim),
    'total_nodes', (select total from lim))
    -- `positions` no va en la respuesta vacía de un centro que no se ve (misma forma que antes)
    || case when p_center_page_id is not null and not exists (select 1 from ctr) then '{}'::jsonb
       else jsonb_build_object('positions', case when (select truncated from lim) then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', gp.page_id, 'x', gp.x, 'y', gp.y) order by gp.page_id)
      from public.graph_positions gp
      where gp.world_id = p_world_id and gp.campaign_id is null
        and gp.page_id in (select id from nd)), '[]'::jsonb) end) end
  into v_result;

  return v_result;
end;
$$;

-- ── Fixture extra: otra campaña/partida, privadas y alcance ─────────────────
insert into auth.users (id, email, raw_user_meta_data) values
  ('66666666-6666-6666-6666-666666666666', 'dani@test.local', '{"full_name": "Dani"}');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '66666666-6666-6666-6666-666666666666');
insert into public.campaigns (id, world_id, name) values
  ('c2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Sur');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c2000000-0000-0000-0000-000000000000', 'Las Águilas');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Nube', '66666666-6666-6666-6666-666666666666');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e3000000-0000-0000-0000-000000000000');
update public.world_members set active_participation_id = 'f3000000-0000-0000-0000-000000000000'
  where user_id = '66666666-6666-6666-6666-666666666666' and world_id = 'a0000000-0000-0000-0000-000000000000';

insert into public.pages (world_id, title, kind, visibility, visible_to, owner_user_id, playthrough_id, campaign_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Solo Lobos', 'page', 'all', '{}', null, 'd1000000-0000-0000-0000-000000000000', null),
  ('a0000000-0000-0000-0000-000000000000', 'Solo Águilas', 'page', 'all', '{}', null, 'd2000000-0000-0000-0000-000000000000', null),
  ('a0000000-0000-0000-0000-000000000000', 'Camp Norte', 'page', 'all', '{}', null, null, 'c1000000-0000-0000-0000-000000000000'),
  ('a0000000-0000-0000-0000-000000000000', 'Camp Sur', 'page', 'all', '{}', null, null, 'c2000000-0000-0000-0000-000000000000'),
  ('a0000000-0000-0000-0000-000000000000', 'Privada Ana', 'page', 'private', '{}', '22222222-2222-2222-2222-222222222222', null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Privada Dani', 'page', 'private', '{}', '66666666-6666-6666-6666-666666666666', null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Para Lyra y Nube', 'page', 'custom',
     '{e1000000-0000-0000-0000-000000000000,e3000000-0000-0000-0000-000000000000}', null, null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Para Lyra', 'page', 'custom', '{f1000000-0000-0000-0000-000000000000}', null, null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Para Nube', 'page', 'custom', '{f3000000-0000-0000-0000-000000000000}', null, null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Hija de Oculta', 'page', 'all', '{}', null, null, null);
update public.pages set parent_id = pg_temp.pid('Oculta') where title = 'Hija de Oculta';
select pg_temp.say('Aldric', 'Solo Lobos');
select pg_temp.say('Aldric', 'Solo Águilas');
select pg_temp.say('Aldric', 'Camp Sur');
select pg_temp.say('Aldric', 'Privada Ana');
select pg_temp.say('Aldric', 'Para Lyra');
select pg_temp.say('Brisa', 'Para Nube');
select pg_temp.say('Camp Norte', 'Hija de Oculta');
select pg_temp.rel('lealtad', 'Lealtad', 'all', 'all', 'Solo Águilas');

-- ── Auxiliares de comparación ─────────────────────────────────────────────
-- Actúa como «p_user»; si p_part no es null, es el GM «viendo como» esa participación
create function pg_temp.actor(p_user uuid, p_part uuid default null) returns void language plpgsql as $f$
begin
  perform pg_temp.act_as(p_user);
  perform public.apply_view_as('a0000000-0000-0000-0000-000000000000', p_part);
end;
$f$;
-- Filas cuyo can_see / scope_sees difieren (en páginas, bloques, definiciones, valores y enlaces)
create function pg_temp.dif_see() returns integer language sql security definer set search_path = '' as $f$
  with k as (select * from public.viewer_scope('a0000000-0000-0000-0000-000000000000')),
  r as (
    select world_id, eff_visibility, eff_visible_to, owner_user_id as o from public.pages
    union all select world_id, eff_visibility, eff_visible_to, eff_owner_user_id from public.blocks
    union all select world_id, eff_visibility, eff_visible_to, eff_owner_user_id from public.property_definitions
    union all select world_id, eff_visibility, eff_visible_to, eff_owner_user_id from public.page_property_values
    union all select world_id, eff_visibility, eff_visible_to, eff_owner_user_id from public.links
  )
  select count(*)::int from r, k
  where r.world_id = 'a0000000-0000-0000-0000-000000000000'
    and public.can_see(r.world_id, r.eff_visibility, r.eff_visible_to, r.o)
        is distinct from public.scope_sees(k.sees_all, k.member, k.parts, k.viewer, r.eff_visibility, r.eff_visible_to, r.o);
$f$;
create function pg_temp.dif_known() returns integer language sql security definer set search_path = '' as $f$
  with k as (select * from public.viewer_scope('a0000000-0000-0000-0000-000000000000')),
  a as (select * from public.active_scope('a0000000-0000-0000-0000-000000000000'))
  select count(*)::int from public.pages p, k, a
  where p.world_id = 'a0000000-0000-0000-0000-000000000000'
    and public.known_by_active(p.world_id, p.campaign_id, p.playthrough_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)
        is distinct from public.scope_knows(a.part, a.playthrough, a.campaign, k.viewer, p.campaign_id, p.playthrough_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id);
$f$;
-- Filas que están en una versión del árbol y no en la otra (0 = idénticas)
create function pg_temp.dif_tree(p_part uuid default null) returns integer language sql as $f$
  select (select count(*) from (select * from pg_temp.ref_world_tree('a0000000-0000-0000-0000-000000000000', p_part)
                                except all select * from public.get_world_tree('a0000000-0000-0000-0000-000000000000', p_part)) a)::int
       + (select count(*) from (select * from public.get_world_tree('a0000000-0000-0000-0000-000000000000', p_part)
                                except all select * from pg_temp.ref_world_tree('a0000000-0000-0000-0000-000000000000', p_part)) b)::int;
$f$;
create function pg_temp.tree_n(p_part uuid default null) returns integer language sql as $f$
  select count(*)::int from public.get_world_tree('a0000000-0000-0000-0000-000000000000', p_part);
$f$;
create function pg_temp.tree_has(p_title text, p_part uuid default null) returns boolean language sql as $f$
  select exists (select 1 from public.get_world_tree('a0000000-0000-0000-0000-000000000000', p_part) t where t.title = p_title);
$f$;
create function pg_temp.tree_known(p_title text) returns boolean language sql as $f$
  select coalesce((select t.known_by_active from public.get_world_tree('a0000000-0000-0000-0000-000000000000') t where t.title = p_title), false);
$f$;
create function pg_temp.same_graph(p_center text, p_hops integer, p_orphans boolean, p_part uuid default null)
returns boolean language sql as $f$
  select pg_temp.ref_get_graph('a0000000-0000-0000-0000-000000000000', case when p_center is null then null else pg_temp.pid(p_center) end,
                               p_hops, null, p_orphans, p_part)
         is not distinct from
         public.get_graph('a0000000-0000-0000-0000-000000000000', case when p_center is null then null else pg_temp.pid(p_center) end,
                          p_hops, null, p_orphans, p_part);
$f$;

-- ── GM ──
select pg_temp.actor('11111111-1111-1111-1111-111111111111', null);
select is(pg_temp.dif_see(), 0, 'GM: can_see y scope_sees coinciden en todas las filas');
select is(pg_temp.dif_known(), 0, 'GM: known_by_active y scope_knows coinciden');
select is(pg_temp.dif_tree(null), 0, 'GM: get_world_tree idéntico al anterior');
select ok(pg_temp.same_graph(null, 1, false, null), 'GM: get_graph idéntico (centro None, saltos 1, huérfanas False)');
select ok(pg_temp.same_graph(null, 1, true, null), 'GM: get_graph idéntico (centro None, saltos 1, huérfanas True)');
select ok(pg_temp.same_graph('Aldric', 1, false, null), 'GM: get_graph idéntico (centro Aldric, saltos 1, huérfanas False)');
select ok(pg_temp.same_graph('Aldric', 3, false, null), 'GM: get_graph idéntico (centro Aldric, saltos 3, huérfanas False)');
select ok(pg_temp.same_graph('Brisa', 2, true, null), 'GM: get_graph idéntico (centro Brisa, saltos 2, huérfanas True)');
-- ── GM viendo como Lyra ──
select pg_temp.actor('11111111-1111-1111-1111-111111111111', 'f1000000-0000-0000-0000-000000000000');
select is(pg_temp.dif_see(), 0, 'GM viendo como Lyra: can_see y scope_sees coinciden en todas las filas');
select is(pg_temp.dif_known(), 0, 'GM viendo como Lyra: known_by_active y scope_knows coinciden');
select is(pg_temp.dif_tree('f1000000-0000-0000-0000-000000000000'), 0, 'GM viendo como Lyra: get_world_tree idéntico al anterior');
select ok(pg_temp.same_graph(null, 1, false, 'f1000000-0000-0000-0000-000000000000'), 'GM viendo como Lyra: get_graph idéntico (centro None, saltos 1, huérfanas False)');
select ok(pg_temp.same_graph(null, 1, true, 'f1000000-0000-0000-0000-000000000000'), 'GM viendo como Lyra: get_graph idéntico (centro None, saltos 1, huérfanas True)');
select ok(pg_temp.same_graph('Aldric', 1, false, 'f1000000-0000-0000-0000-000000000000'), 'GM viendo como Lyra: get_graph idéntico (centro Aldric, saltos 1, huérfanas False)');
select ok(pg_temp.same_graph('Aldric', 3, false, 'f1000000-0000-0000-0000-000000000000'), 'GM viendo como Lyra: get_graph idéntico (centro Aldric, saltos 3, huérfanas False)');
select ok(pg_temp.same_graph('Brisa', 2, true, 'f1000000-0000-0000-0000-000000000000'), 'GM viendo como Lyra: get_graph idéntico (centro Brisa, saltos 2, huérfanas True)');
-- ── GM viendo como Nube ──
select pg_temp.actor('11111111-1111-1111-1111-111111111111', 'f3000000-0000-0000-0000-000000000000');
select is(pg_temp.dif_see(), 0, 'GM viendo como Nube: can_see y scope_sees coinciden en todas las filas');
select is(pg_temp.dif_known(), 0, 'GM viendo como Nube: known_by_active y scope_knows coinciden');
select is(pg_temp.dif_tree('f3000000-0000-0000-0000-000000000000'), 0, 'GM viendo como Nube: get_world_tree idéntico al anterior');
select ok(pg_temp.same_graph(null, 1, false, 'f3000000-0000-0000-0000-000000000000'), 'GM viendo como Nube: get_graph idéntico (centro None, saltos 1, huérfanas False)');
select ok(pg_temp.same_graph(null, 1, true, 'f3000000-0000-0000-0000-000000000000'), 'GM viendo como Nube: get_graph idéntico (centro None, saltos 1, huérfanas True)');
select ok(pg_temp.same_graph('Aldric', 1, false, 'f3000000-0000-0000-0000-000000000000'), 'GM viendo como Nube: get_graph idéntico (centro Aldric, saltos 1, huérfanas False)');
select ok(pg_temp.same_graph('Aldric', 3, false, 'f3000000-0000-0000-0000-000000000000'), 'GM viendo como Nube: get_graph idéntico (centro Aldric, saltos 3, huérfanas False)');
select ok(pg_temp.same_graph('Brisa', 2, true, 'f3000000-0000-0000-0000-000000000000'), 'GM viendo como Nube: get_graph idéntico (centro Brisa, saltos 2, huérfanas True)');
-- ── Ana ──
select pg_temp.actor('22222222-2222-2222-2222-222222222222', null);
select is(pg_temp.dif_see(), 0, 'Ana: can_see y scope_sees coinciden en todas las filas');
select is(pg_temp.dif_known(), 0, 'Ana: known_by_active y scope_knows coinciden');
select is(pg_temp.dif_tree(null), 0, 'Ana: get_world_tree idéntico al anterior');
select ok(pg_temp.same_graph(null, 1, false, null), 'Ana: get_graph idéntico (centro None, saltos 1, huérfanas False)');
select ok(pg_temp.same_graph(null, 1, true, null), 'Ana: get_graph idéntico (centro None, saltos 1, huérfanas True)');
select ok(pg_temp.same_graph('Aldric', 1, false, null), 'Ana: get_graph idéntico (centro Aldric, saltos 1, huérfanas False)');
select ok(pg_temp.same_graph('Aldric', 3, false, null), 'Ana: get_graph idéntico (centro Aldric, saltos 3, huérfanas False)');
select ok(pg_temp.same_graph('Brisa', 2, true, null), 'Ana: get_graph idéntico (centro Brisa, saltos 2, huérfanas True)');
-- ── Bruno ──
select pg_temp.actor('33333333-3333-3333-3333-333333333333', null);
select is(pg_temp.dif_see(), 0, 'Bruno: can_see y scope_sees coinciden en todas las filas');
select is(pg_temp.dif_known(), 0, 'Bruno: known_by_active y scope_knows coinciden');
select is(pg_temp.dif_tree(null), 0, 'Bruno: get_world_tree idéntico al anterior');
select ok(pg_temp.same_graph(null, 1, false, null), 'Bruno: get_graph idéntico (centro None, saltos 1, huérfanas False)');
select ok(pg_temp.same_graph(null, 1, true, null), 'Bruno: get_graph idéntico (centro None, saltos 1, huérfanas True)');
select ok(pg_temp.same_graph('Aldric', 1, false, null), 'Bruno: get_graph idéntico (centro Aldric, saltos 1, huérfanas False)');
select ok(pg_temp.same_graph('Aldric', 3, false, null), 'Bruno: get_graph idéntico (centro Aldric, saltos 3, huérfanas False)');
select ok(pg_temp.same_graph('Brisa', 2, true, null), 'Bruno: get_graph idéntico (centro Brisa, saltos 2, huérfanas True)');
-- ── Dani (otra campaña) ──
select pg_temp.actor('66666666-6666-6666-6666-666666666666', null);
select is(pg_temp.dif_see(), 0, 'Dani (otra campaña): can_see y scope_sees coinciden en todas las filas');
select is(pg_temp.dif_known(), 0, 'Dani (otra campaña): known_by_active y scope_knows coinciden');
select is(pg_temp.dif_tree(null), 0, 'Dani (otra campaña): get_world_tree idéntico al anterior');
select ok(pg_temp.same_graph(null, 1, false, null), 'Dani (otra campaña): get_graph idéntico (centro None, saltos 1, huérfanas False)');
select ok(pg_temp.same_graph(null, 1, true, null), 'Dani (otra campaña): get_graph idéntico (centro None, saltos 1, huérfanas True)');
select ok(pg_temp.same_graph('Aldric', 1, false, null), 'Dani (otra campaña): get_graph idéntico (centro Aldric, saltos 1, huérfanas False)');
select ok(pg_temp.same_graph('Aldric', 3, false, null), 'Dani (otra campaña): get_graph idéntico (centro Aldric, saltos 3, huérfanas False)');
select ok(pg_temp.same_graph('Brisa', 2, true, null), 'Dani (otra campaña): get_graph idéntico (centro Brisa, saltos 2, huérfanas True)');
-- ── Carla (ajena) ──
select pg_temp.actor('55555555-5555-5555-5555-555555555555', null);
select is(pg_temp.dif_see(), 0, 'Carla (ajena): can_see y scope_sees coinciden en todas las filas');
select is(pg_temp.dif_known(), 0, 'Carla (ajena): known_by_active y scope_knows coinciden');
select is(pg_temp.dif_tree(null), 0, 'Carla (ajena): get_world_tree idéntico al anterior');
select ok(pg_temp.same_graph(null, 1, false, null), 'Carla (ajena): get_graph idéntico (centro None, saltos 1, huérfanas False)');
select ok(pg_temp.same_graph(null, 1, true, null), 'Carla (ajena): get_graph idéntico (centro None, saltos 1, huérfanas True)');
select ok(pg_temp.same_graph('Aldric', 1, false, null), 'Carla (ajena): get_graph idéntico (centro Aldric, saltos 1, huérfanas False)');
select ok(pg_temp.same_graph('Aldric', 3, false, null), 'Carla (ajena): get_graph idéntico (centro Aldric, saltos 3, huérfanas False)');
select ok(pg_temp.same_graph('Brisa', 2, true, null), 'Carla (ajena): get_graph idéntico (centro Brisa, saltos 2, huérfanas True)');

-- ── El fixture realmente separa a los actores ──
select pg_temp.actor('22222222-2222-2222-2222-222222222222');
select ok(pg_temp.tree_has('Solo Lobos') and pg_temp.tree_has('Camp Norte') and pg_temp.tree_has('Privada Ana')
          and pg_temp.tree_has('Para Lyra'), 'Ana ve lo suyo');
select ok(not pg_temp.tree_has('Privada Dani') and not pg_temp.tree_has('Oculta') and not pg_temp.tree_has('Para Nube'),
          'Ana no ve lo privado ajeno, lo del GM ni lo dirigido a otro');
select ok(pg_temp.tree_known('Solo Lobos') and not pg_temp.tree_known('Solo Águilas') and not pg_temp.tree_known('Camp Sur'),
          'Ana: lo de otra partida o campaña figura como «no sabe»');
select pg_temp.actor('66666666-6666-6666-6666-666666666666');
select ok(pg_temp.tree_has('Solo Águilas') and pg_temp.tree_has('Camp Sur') and pg_temp.tree_has('Privada Dani')
          and pg_temp.tree_has('Para Nube'), 'Dani ve lo suyo');
select ok(not pg_temp.tree_has('Privada Ana') and not pg_temp.tree_has('Para Lyra') and not pg_temp.tree_known('Solo Lobos'),
          'Dani no ve lo privado ajeno y lo de la otra partida figura como «no sabe»');
select pg_temp.actor('55555555-5555-5555-5555-555555555555');
select is(pg_temp.tree_n(), 0, 'Carla (ajena) recibe un árbol vacío');
select pg_temp.actor('11111111-1111-1111-1111-111111111111');
select ok(pg_temp.tree_has('Oculta') and pg_temp.tree_has('Privada Ana') and pg_temp.tree_has('Solo Águilas'), 'el GM ve todo');
select pg_temp.actor('11111111-1111-1111-1111-111111111111', 'f1000000-0000-0000-0000-000000000000');
select ok(not pg_temp.tree_has('Oculta', 'f1000000-0000-0000-0000-000000000000')
          and pg_temp.tree_has('Privada Ana', 'f1000000-0000-0000-0000-000000000000'), 'el GM viendo como Lyra ve lo de Lyra');

select * from finish();
rollback;
