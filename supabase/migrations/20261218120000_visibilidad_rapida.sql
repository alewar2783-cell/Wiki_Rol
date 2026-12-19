-- A1: visibilidad rápida. get_world_tree y get_graph calculaban «quién pregunta» en cada fila
-- (can_see y known_by_active consultan world_members / participations por llamada): con 10 000
-- páginas, 6 s el árbol y timeout el grafo (docs/guias/F12e-rendimiento.md). Ahora se calcula una
-- sola vez por llamada (viewer_ctx) y la misma regla se aplica leyendo ese registro.
-- can_see y known_by_active NO cambian (RLS las sigue usando y son la vara de medir de la prueba
-- supabase/tests/visibilidad_rapida.test.sql). Mismas firmas y grants de las dos RPC.

create type public.viewer_ctx as (
  uid uuid,                  -- auth.uid()
  is_member boolean,         -- miembro del mundo
  is_gm boolean,             -- GM del mundo
  va_active boolean,         -- el GM está «viendo como» alguien
  va_user uuid,              -- usuario de esa persona (view_as_user)
  va_parts uuid[],           -- participaciones de esa persona (view_as_parts)
  my_parts uuid[],           -- mis participaciones
  known_user uuid,           -- «quién soy» para known_by_active (va_user si ve como, si no uid)
  active_part uuid,          -- participación activa efectiva (null = sin filtro «no sabe»)
  active_playthrough uuid,
  active_campaign uuid
);

-- DEFINER: lee world_members/participations/characters, que el rol que llama no puede leer; solo
-- devuelve datos de quien llama (auth.uid()). Llamar DESPUÉS de apply_view_as.
create function public.viewer_ctx(p_world_id uuid)
returns public.viewer_ctx
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c public.viewer_ctx;
  v_gms uuid[] := public.my_gm_world_ids();
  v_va uuid;
begin
  c.uid := (select auth.uid());
  c.is_gm := p_world_id = any (v_gms);
  c.is_member := p_world_id = any (public.my_world_ids());
  c.my_parts := public.my_participation_ids();
  if c.is_gm then
    v_va := public.view_as_participation(p_world_id);
    c.va_active := v_va is not null;
    c.va_user := public.view_as_user(p_world_id);
    c.va_parts := public.view_as_parts(p_world_id);
    c.active_part := v_va;
    c.known_user := c.va_user;
  else
    c.va_active := false;
    c.active_part := public.my_active_participation(p_world_id);
    c.known_user := c.uid;
  end if;
  if c.active_part is not null then
    select p.playthrough_id, pt.campaign_id into c.active_playthrough, c.active_campaign
    from public.participations p join public.playthroughs pt on pt.id = p.playthrough_id
    where p.id = c.active_part;
  end if;
  return c;
end;
$$;

-- Misma regla que can_see(), leyendo el registro. Sin SET ni SECURITY DEFINER a propósito:
-- así Postgres la expande dentro de la consulta (sin costo de llamada por fila).
-- Solo operadores de pg_catalog; los tipos van calificados.
create function public.can_see_ctx(
  c public.viewer_ctx,
  p_eff_visibility public.visibility_level,
  p_eff_visible_to uuid[],
  p_owner_user_id uuid
)
returns boolean
language sql
stable
as $$
  select case
    when c.is_gm then
      not c.va_active
      or p_eff_visibility = 'all'
      or (p_eff_visibility = 'custom' and p_eff_visible_to && c.va_parts)
      or (p_eff_visibility = 'private' and p_owner_user_id = c.va_user)
    else
      c.is_member
      and (
        p_eff_visibility = 'all'
        or (p_eff_visibility = 'custom' and p_eff_visible_to && c.my_parts)
        or (p_eff_visibility = 'private' and p_owner_user_id = c.uid)
      )
  end;
$$;

-- Misma regla que known_by_active(), leyendo el registro («¡El personaje no sabe esto!»).
create function public.known_by_active_ctx(
  c public.viewer_ctx,
  p_campaign_id uuid,
  p_playthrough_id uuid,
  p_eff_visibility public.visibility_level,
  p_eff_visible_to uuid[],
  p_owner_user_id uuid
)
returns boolean
language sql
stable
as $$
  select c.active_part is null
    or (
      (
        p_eff_visibility = 'all'
        or (p_eff_visibility = 'custom' and c.active_part = any (p_eff_visible_to))
        or (p_eff_visibility = 'private' and p_owner_user_id = c.known_user)
      )
      and (p_playthrough_id is null or p_playthrough_id = c.active_playthrough)
      and (p_campaign_id is null or p_campaign_id = c.active_campaign)
    );
$$;

revoke execute on function public.viewer_ctx(uuid), public.can_see_ctx(public.viewer_ctx, public.visibility_level, uuid[], uuid),
  public.known_by_active_ctx(public.viewer_ctx, uuid, uuid, public.visibility_level, uuid[], uuid) from public, anon;
grant execute on function public.viewer_ctx(uuid), public.can_see_ctx(public.viewer_ctx, public.visibility_level, uuid[], uuid),
  public.known_by_active_ctx(public.viewer_ctx, uuid, uuid, public.visibility_level, uuid[], uuid) to authenticated;

create or replace function public.get_world_tree(p_world_id uuid, p_as_participation uuid default null)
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
declare
  v_ctx public.viewer_ctx;
begin
  perform public.apply_view_as(p_world_id, p_as_participation);
  v_ctx := public.viewer_ctx(p_world_id);
  return query
  with recursive
  visible as (
    select p.*
    from public.pages p
    where p.world_id = p_world_id
      and p.deleted_at is null
      and p.kind not in ('item', 'ability')
      and public.can_see_ctx(v_ctx, p.eff_visibility, p.eff_visible_to, p.owner_user_id)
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
    public.known_by_active_ctx(v_ctx, v.campaign_id, v.playthrough_id,
                               v.eff_visibility, v.eff_visible_to, v.owner_user_id),
    case when (v_ctx.is_gm and not v_ctx.va_active) then v.visibility end,
    case when (v_ctx.is_gm and not v_ctx.va_active) then v.visible_to end,
    v.collection_id,
    c.id
  from visible v
  left join nearest n on n.page_id = v.id
  left join public.collections c on c.root_page_id = v.id
  order by v.position, v.title;
end;
$$;

create or replace function public.get_graph(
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
  v_ctx public.viewer_ctx;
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

  v_ctx := public.viewer_ctx(p_world_id);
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
      and public.can_see_ctx(v_ctx, p.eff_visibility, p.eff_visible_to, p.owner_user_id)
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
      and public.can_see_ctx(v_ctx, rp.eff_visibility, rp.eff_visible_to, rp.owner_user_id)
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
    where public.can_see_ctx(v_ctx, x.eff_visibility, x.eff_visible_to, x.eff_owner_user_id)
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
    where public.can_see_ctx(v_ctx, x.eff_visibility, x.eff_visible_to, x.eff_owner_user_id)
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
    where public.can_see_ctx(v_ctx, x.eff_visibility, x.eff_visible_to, x.eff_owner_user_id)
  ),
  pv1 as materialized (
    select v.id, v.world_id, v.eff_visibility, v.eff_visible_to, v.eff_owner_user_id,
           d.id as pdef, d.label
    from pv0 v
    join pd d on d.id = v.property_id
  ),
  pv as materialized (
    select x.id, x.pdef, x.label from pv1 x
    where public.can_see_ctx(v_ctx, x.eff_visibility, x.eff_visible_to, x.eff_owner_user_id)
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

revoke execute on function public.get_graph(uuid, uuid, integer, uuid[], boolean, uuid) from public, anon;
grant execute on function public.get_graph(uuid, uuid, integer, uuid[], boolean, uuid) to authenticated;
