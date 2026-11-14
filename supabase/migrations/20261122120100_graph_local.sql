-- F10a: grafo local (por saltos) y tope local.
--
-- Reemplaza get_graph (misma firma que 20261122120000_graph.sql) conservando todo lo del mundo
-- entero y agregando la rama de página central:
--
-- · Con `p_center_page_id` no nulo se devuelve el vecindario a least(greatest(p_hops,1),3) saltos,
--   recorriendo SOLO las aristas visibles (las mismas del mundo entero) sin dirección. Un camino
--   que pasa por una página oculta no existe: la consulta recursiva trabaja sobre `ve`, que ya
--   no contiene nada oculto, así que el número de saltos no filtra que haya algo oculto (F-05).
--   `p_collection_ids` y `p_include_orphans` se ignoran; el centro siempre se incluye aunque no
--   tenga aristas. `truncated` es siempre falso en este modo.
-- · Tope local: 500 nodos, por cercanía al centro (empate: título, luego id). Si recorta,
--   `trimmed` es verdadero y `total_nodes` cuenta lo alcanzado antes de recortar. Las aristas
--   que quedan son las que unen dos nodos devueltos, y `degree` cuenta solo esas.
-- · Un centro oculto, borrado, inexistente o de otro mundo devuelve siempre exactamente la misma
--   respuesta vacía: no se distingue «no existe» de «no lo ves».
--
-- Además corrige dos cosas de la migración anterior:
-- · Una arista de relación se identifica por propiedad (origen, destino, tipo, definición de la
--   propiedad), no por etiqueta: dos propiedades con el mismo nombre hacia el mismo destino son
--   dos aristas (antes se fundían en una).
-- · El chequeo del tope de 1 500 estaba repetido tres veces; ahora sale de una sola columna.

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
  -- Aristas visibles entre páginas de vp. Una arista de mención es única por
  -- (origen, destino); una de relación, por (origen, destino, propiedad).
  ve as materialized (
    select x.kind, x.source, x.target, x.label,
           left(md5(x.kind || x.source::text || x.target::text || coalesce(x.label, '')
                    || coalesce(x.pdef::text, '')), 16) as id
    from (
      select 'mention'::text as kind, l.source_page_id as source, l.target_page_id as target,
             null::text as label, null::uuid as pdef
      from public.links l
      join public.blocks b on b.id = l.source_block_id
      join vp s on s.id = l.source_page_id
      join vp t on t.id = l.target_page_id
      where l.world_id = p_world_id
        and l.kind = 'mention'
        and l.source_page_id <> l.target_page_id
        and b.deleted_at is null
        and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)
      union
      select 'relation'::text, l.source_page_id, l.target_page_id, d.label, d.id
      from public.links l
      join public.page_property_values v on v.id = l.source_property_value_id
      join public.property_definitions d on d.id = v.property_id
      join vp s on s.id = l.source_page_id
      join vp t on t.id = l.target_page_id
      where l.world_id = p_world_id
        and l.kind = 'relation'
        and l.source_page_id <> l.target_page_id
        and public.can_see(d.world_id, d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id)
        and public.can_see(v.world_id, v.eff_visibility, v.eff_visible_to, v.eff_owner_user_id)
    ) x
  ),
  -- Grafo local: el centro (solo si se ve; vp es vp_all en este modo) y su vecindario sobre
  -- aristas visibles sin dirección, con la distancia mínima en saltos
  ctr as (
    select v.id from vp v where v.id = p_center_page_id
  ),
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
               'id', e.id, 'kind', e.kind, 'source', e.source, 'target', e.target, 'label', e.label)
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
  into v_result;

  return v_result;
end;
$$;

revoke execute on function public.get_graph(uuid, uuid, integer, uuid[], boolean, uuid) from public, anon;
grant execute on function public.get_graph(uuid, uuid, integer, uuid[], boolean, uuid) to authenticated;
