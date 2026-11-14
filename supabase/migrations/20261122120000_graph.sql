-- F10a: grafo de conexiones (solo lectura), mundo entero.
--
-- get_graph arma en la base el grafo que quien mira puede ver: nodos (páginas), aristas
-- (menciones y relaciones) y colecciones. Todo se filtra aquí con can_see; al navegador solo
-- llega lo visible. Es security definer porque `links` no tiene políticas (nadie la lee
-- directo: diría qué páginas ocultas existen y quién las menciona).
--
-- Una página oculta NO se enmascara con «???» (F-05, PERM-03): ni como nodo ni como extremo de
-- una arista, porque un nodo «???» ya revela que existe y cuántas conexiones tiene. Lo oculto
-- no existe. Por la misma razón los conteos (degree, cantidad por colección, total_nodes)
-- cuentan solo lo visible, y un nodo de una colección cuya carpeta no se ve sale sin colección.
--
-- Nodos: páginas `page` o `folder` del mundo, fuera de la papelera, sin diario (espacio
-- personal) y visibles (la visibilidad efectiva ya cubre las expansiones inactivas, EXP-04).
-- Nunca `item` ni `ability`. Aristas: las mismas reglas que get_page_backlinks.
--
-- Más de 1 500 nodos (sin página central) ⇒ no se devuelve ningún nodo ni arista: solo
-- `truncated`, el total y las colecciones, para que la pantalla pida elegir una.
-- `p_center_page_id` y `p_hops` se aceptan y de momento se ignoran (grafo local: migración
-- siguiente).

-- La lectura del mundo entero recorre links por mundo
create index links_world_idx on public.links (world_id);

create function public.get_graph(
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

  with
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
  -- Con filtro de colecciones: solo las que se ven (pedir una oculta no da nada)
  vp as materialized (
    select a.*
    from vp_all a
    where p_collection_ids is null
       or (a.collection_id = any (p_collection_ids)
           and a.collection_id in (select id from cols))
  ),
  -- Aristas visibles entre páginas de vp, una por (origen, destino, tipo, etiqueta)
  ve as materialized (
    select x.kind, x.source, x.target, x.label,
           left(md5(x.kind || x.source::text || x.target::text || coalesce(x.label, '')), 16) as id
    from (
      select 'mention'::text as kind, l.source_page_id as source, l.target_page_id as target,
             null::text as label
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
      select 'relation'::text, l.source_page_id, l.target_page_id, d.label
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
  deg as (
    select e.id, count(*) as degree
    from (select source as id from ve union all select target from ve) e
    group by e.id
  ),
  -- Nodos: los que tienen alguna arista, o todos si se piden las huérfanas
  nd as materialized (
    select v.id, v.title, v.icon, v.kind, v.collection_id, coalesce(g.degree, 0) as degree
    from vp v
    left join deg g on g.id = v.id
    where p_include_orphans or g.degree > 0
  ),
  tot as (select count(*)::integer as total from nd)
  select jsonb_build_object(
    'nodes', case when (select total from tot) > 1500 then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', n.id, 'title', n.title, 'icon', n.icon, 'kind', n.kind,
               -- una colección cuya carpeta no se ve no existe para quien mira
               'collection_id', case when n.collection_id in (select id from cols) then n.collection_id end,
               'degree', n.degree) order by n.title, n.id)
      from nd n), '[]'::jsonb) end,
    'edges', case when (select total from tot) > 1500 then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', e.id, 'kind', e.kind, 'source', e.source, 'target', e.target, 'label', e.label)
             order by e.source, e.target, e.kind, e.label)
      from ve e), '[]'::jsonb) end,
    'collections', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', c.id, 'name', c.name,
               'count', (select count(*)::integer from vp_all a where a.collection_id = c.id))
             order by c.name, c.id)
      from cols c), '[]'::jsonb),
    'truncated', (select total from tot) > 1500,
    'trimmed', false,
    'total_nodes', (select total from tot))
  into v_result;

  return v_result;
end;
$$;

revoke execute on function public.get_graph(uuid, uuid, integer, uuid[], boolean, uuid) from public, anon;
grant execute on function public.get_graph(uuid, uuid, integer, uuid[], boolean, uuid) to authenticated;
