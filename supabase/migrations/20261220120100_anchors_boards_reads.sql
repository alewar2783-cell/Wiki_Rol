-- Rediseño, puntos 4 y 5: lecturas de anclas, tableros y «Vínculos».
--
-- Única puerta de los jugadores. Todo se filtra acá: un nodo, ancla, conexión o nombre de algo que
-- quien mira no ve no sale, y no se devuelve ningún contador ni posición de orden.
-- Sin permiso, inexistente y de otro mundo responden igual (null).

-- ---------------------------------------------------------------------------
-- De estas tarjetas, cuáles ve quien mira (interna; nadie la ejecuta desde afuera)
-- ---------------------------------------------------------------------------
create function public.cards_visible(
  p_world_id uuid,
  p_sees_all boolean, p_member boolean, p_parts uuid[], p_viewer uuid,
  p_pages uuid[], p_maps uuid[], p_dungeons uuid[], p_boards uuid[]
)
returns table (card_type text, card_id uuid, title text, card jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return query
  select 'page'::text, p.id, p.title,
         jsonb_build_object('type', 'page', 'id', p.id, 'title', p.title, 'icon', p.icon,
                            'pageKind', p.kind)
  from public.pages p
  where p.id = any (p_pages) and p.world_id = p_world_id
    and p.deleted_at is null and p.journal_participation_id is null
    and public.scope_sees(p_sees_all, p_member, p_parts, p_viewer,
                          p.eff_visibility, p.eff_visible_to, p.owner_user_id);

  return query
  select 'map'::text, m.id, m.name, jsonb_build_object('type', 'map', 'id', m.id, 'title', m.name)
  from public.maps m
  where m.id = any (p_maps) and m.world_id = p_world_id
    and public.scope_sees(p_sees_all, p_member, p_parts, p_viewer,
                          m.eff_visibility, m.eff_visible_to, m.eff_owner_user_id);

  return query
  select 'board'::text, b.id, b.name,
         jsonb_build_object('type', 'board', 'id', b.id, 'title', b.name, 'boardKind', b.kind)
  from public.boards b
  where b.id = any (p_boards) and b.world_id = p_world_id and b.deleted_at is null
    and public.scope_sees(p_sees_all, p_member, p_parts, p_viewer,
                          b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id);

  -- Mazmorras: el jugador no tiene visibilidad por mazmorra; «ve» la que tiene algo mostrado en
  -- alguna de sus partidas (la misma regla que la pantalla de mazmorras).
  if coalesce(cardinality(p_dungeons), 0) = 0 then
    return;
  end if;
  if p_sees_all then
    return query
    select 'dungeon'::text, d.id, d.name,
           jsonb_build_object('type', 'dungeon', 'id', d.id, 'title', d.name)
    from public.dungeons d
    where d.id = any (p_dungeons) and d.world_id = p_world_id;
  elsif p_member then
    return query
    select distinct 'dungeon'::text, l.id, l.name,
           jsonb_build_object('type', 'dungeon', 'id', l.id, 'title', l.name)
    from (
      select distinct pa.playthrough_id
      from public.participations pa
      join public.playthroughs pt on pt.id = pa.playthrough_id and pt.deleted_at is null
      where pa.world_id = p_world_id and pa.id = any (p_parts) and pa.status = 'active'
    ) mine
    cross join lateral public.list_player_dungeons(mine.playthrough_id) as l
    where l.id = any (p_dungeons);
  end if;
end;
$$;

revoke execute on function public.cards_visible(uuid, boolean, boolean, uuid[], uuid, uuid[], uuid[], uuid[], uuid[])
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tableros
-- ---------------------------------------------------------------------------
create function public.list_boards(p_world_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s record;
begin
  if p_world_id is null or not coalesce(p_world_id = any (public.my_world_ids()), false) then
    return null;
  end if;
  -- «Ver como» solo vale para el GM; si lo manda un jugador, se ignora
  perform public.apply_view_as(p_world_id,
    case when p_world_id = any (public.my_gm_world_ids()) then p_as_participation end);
  s := public.viewer_scope(p_world_id);

  return (
    select coalesce(jsonb_agg(
             jsonb_build_object('id', b.id, 'kind', b.kind, 'name', b.name, 'template', b.template)
             || case when s.sees_all then jsonb_build_object('manage', jsonb_build_object(
                       'visibility', b.visibility, 'visibleTo', to_jsonb(b.visible_to)))
                     else '{}'::jsonb end
             order by b.name, b.id), '[]'::jsonb)
    from public.boards b
    where b.world_id = p_world_id and b.deleted_at is null
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                            b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id));
end;
$$;

create function public.get_board(p_world_id uuid, p_board_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s record;
  v_board public.boards;
  v_result jsonb;
begin
  if p_world_id is null or not coalesce(p_world_id = any (public.my_world_ids()), false) then
    return null;
  end if;
  perform public.apply_view_as(p_world_id,
    case when p_world_id = any (public.my_gm_world_ids()) then p_as_participation end);
  s := public.viewer_scope(p_world_id);

  select * into v_board from public.boards b
  where b.id = p_board_id and b.world_id = p_world_id and b.deleted_at is null
    and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                          b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id);
  if v_board.id is null then
    return null;
  end if;

  with
  n as materialized (
    select x.* from public.board_nodes x
    where x.board_id = v_board.id
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                            x.eff_visibility, x.eff_visible_to, x.eff_owner_user_id)
  ),
  c as materialized (
    select * from public.cards_visible(p_world_id, s.sees_all, s.member, s.parts, s.viewer,
      array(select ref_page_id from n where ref_page_id is not null),
      array(select ref_map_id from n where ref_map_id is not null),
      array(select ref_dungeon_id from n where ref_dungeon_id is not null),
      array(select ref_board_id from n where ref_board_id is not null))
  ),
  vn as materialized (
    select n.id, n.x, n.y, n.note, n.visibility, n.visible_to, n.created_at, c.card
    from n
    left join c on c.card_id = coalesce(n.ref_page_id, n.ref_map_id, n.ref_dungeon_id, n.ref_board_id)
    where n.note is not null or c.card_id is not null
  ),
  ve as (
    select e.*
    from public.board_edges e
    join vn a on a.id = e.from_node_id
    join vn z on z.id = e.to_node_id
    where e.board_id = v_board.id
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                            e.eff_visibility, e.eff_visible_to, e.eff_owner_user_id)
  )
  select jsonb_build_object(
    'board', jsonb_build_object('id', v_board.id, 'kind', v_board.kind, 'name', v_board.name,
                                'template', v_board.template)
      || case when s.sees_all then jsonb_build_object('manage', jsonb_build_object(
                'visibility', v_board.visibility, 'visibleTo', to_jsonb(v_board.visible_to)))
              else '{}'::jsonb end,
    'nodes', (
      select coalesce(jsonb_agg(
               jsonb_build_object('id', vn.id, 'x', vn.x, 'y', vn.y, 'card', vn.card, 'note', vn.note)
               || case when s.sees_all then jsonb_build_object('manage', jsonb_build_object(
                         'visibility', vn.visibility, 'visibleTo', to_jsonb(vn.visible_to)))
                       else '{}'::jsonb end
               order by vn.created_at, vn.id), '[]'::jsonb)
      from vn),
    'edges', (
      select coalesce(jsonb_agg(
               jsonb_build_object('id', ve.id, 'source', ve.from_node_id, 'target', ve.to_node_id,
                                  'label', ve.label, 'color', ve.color, 'directed', ve.directed,
                                  'type', ve.type, 'bothWays', ve.both_ways)
               || case when s.sees_all then jsonb_build_object('manage', jsonb_build_object(
                         'visibility', ve.visibility, 'visibleTo', to_jsonb(ve.visible_to)))
                       else '{}'::jsonb end
               order by ve.created_at, ve.id), '[]'::jsonb)
      from ve))
  into v_result;

  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Anclas de una página
-- ---------------------------------------------------------------------------
create function public.get_page_anchors(
  p_world_id uuid, p_page_id uuid, p_as_participation uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s record;
begin
  if p_world_id is null or not coalesce(p_world_id = any (public.my_world_ids()), false) then
    return null;
  end if;
  perform public.apply_view_as(p_world_id,
    case when p_world_id = any (public.my_gm_world_ids()) then p_as_participation end);
  s := public.viewer_scope(p_world_id);

  if not exists (
    select 1 from public.pages p
    where p.id = p_page_id and p.world_id = p_world_id and p.deleted_at is null
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                            p.eff_visibility, p.eff_visible_to, p.owner_user_id)) then
    return null;
  end if;

  return (
    with
    a as materialized (
      select x.* from public.anchors x
      where x.container_page_id = p_page_id
        and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                              x.eff_visibility, x.eff_visible_to, x.eff_owner_user_id)
    ),
    c as materialized (
      select * from public.cards_visible(p_world_id, s.sees_all, s.member, s.parts, s.viewer,
        array(select target_page_id from a where target_page_id is not null),
        array(select target_map_id from a where target_map_id is not null),
        array(select target_dungeon_id from a where target_dungeon_id is not null),
        array(select target_board_id from a where target_board_id is not null))
    )
    select coalesce(jsonb_agg(
             jsonb_build_object('id', a.id, 'card', c.card)
             || case when s.sees_all then jsonb_build_object('manage', jsonb_build_object(
                       'visibility', a.visibility, 'visibleTo', to_jsonb(a.visible_to),
                       'createdBy', a.created_by))
                     else '{}'::jsonb end
             order by a.position, a.created_at, a.id), '[]'::jsonb)
    from a
    join c on c.card_id = coalesce(a.target_page_id, a.target_map_id, a.target_dungeon_id,
                                   a.target_board_id));
end;
$$;

-- ---------------------------------------------------------------------------
-- «Vínculos» de una página
-- ---------------------------------------------------------------------------
-- Motivos (`reason`): mentioned_by, mentions, relation_in, relation_out, connection,
-- anchored_here, anchored_in, board. Las reglas de menciones y relaciones son las de
-- get_page_backlinks; las de conexiones manuales, las de get_graph.
create function public.get_page_links(
  p_world_id uuid, p_page_id uuid, p_as_participation uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s record;
  v_result jsonb;
begin
  if p_world_id is null or not coalesce(p_world_id = any (public.my_world_ids()), false) then
    return null;
  end if;
  perform public.apply_view_as(p_world_id,
    case when p_world_id = any (public.my_gm_world_ids()) then p_as_participation end);
  s := public.viewer_scope(p_world_id);

  if not exists (
    select 1 from public.pages p
    where p.id = p_page_id and p.world_id = p_world_id and p.deleted_at is null
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                            p.eff_visibility, p.eff_visible_to, p.owner_user_id)) then
    return null;
  end if;

  with
  -- Páginas del otro extremo que quien mira ve
  vis as not materialized (
    select p.id, p.title, p.icon, p.kind
    from public.pages p
    where p.world_id = p_world_id and p.deleted_at is null and p.id <> p_page_id
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                            p.eff_visibility, p.eff_visible_to, p.owner_user_id)
  ),
  raw as (
    -- menciones que entran y salen: el bloque de origen vivo y visible
    select case when l.target_page_id = p_page_id then 'mentioned_by' else 'mentions' end as reason,
           v.id as page_id, null::text as label, null::text as color, null::boolean as directed,
           null::text as direction
    from public.links l
    join public.blocks b on b.id = l.source_block_id and b.deleted_at is null
    join vis v on v.id = case when l.target_page_id = p_page_id then l.source_page_id
                              else l.target_page_id end
    where l.world_id = p_world_id and l.kind = 'mention'
      and (l.source_page_id = p_page_id or l.target_page_id = p_page_id)
      and (l.target_page_id <> p_page_id or v.kind not in ('item', 'ability'))
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                            b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)
    union all
    -- relaciones (propiedades): definición y valor visibles
    select case when l.target_page_id = p_page_id then 'relation_in' else 'relation_out' end,
           v.id, d.label, null, null, null
    from public.links l
    join public.page_property_values pv on pv.id = l.source_property_value_id
    join public.property_definitions d on d.id = pv.property_id
    join vis v on v.id = case when l.target_page_id = p_page_id then l.source_page_id
                              else l.target_page_id end
    where l.world_id = p_world_id and l.kind = 'relation'
      and (l.source_page_id = p_page_id or l.target_page_id = p_page_id)
      and (l.target_page_id <> p_page_id or v.kind not in ('item', 'ability'))
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                            d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id)
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                            pv.eff_visibility, pv.eff_visible_to, pv.eff_owner_user_id)
    union all
    -- conexiones manuales del grafo
    select 'connection', v.id, nullif(l.label, ''), l.color, l.directed,
           case when l.source_page_id = p_page_id then 'out' else 'in' end
    from public.links l
    join vis v on v.id = case when l.target_page_id = p_page_id then l.source_page_id
                              else l.target_page_id end
    where l.world_id = p_world_id and l.kind = 'manual'
      and (l.source_page_id = p_page_id or l.target_page_id = p_page_id)
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                            l.eff_visibility, l.eff_visible_to, l.eff_owner_user_id)
    union all
    -- páginas donde esta está anclada
    select 'anchored_in', v.id, null, null, null, null
    from public.anchors a
    join vis v on v.id = a.container_page_id
    where a.target_page_id = p_page_id
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                            a.eff_visibility, a.eff_visible_to, a.eff_owner_user_id)
  ),
  here as materialized (
    select a.* from public.anchors a
    where a.container_page_id = p_page_id
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                            a.eff_visibility, a.eff_visible_to, a.eff_owner_user_id)
  ),
  on_boards as materialized (
    select n.board_id from public.board_nodes n
    where n.ref_page_id = p_page_id
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                            n.eff_visibility, n.eff_visible_to, n.eff_owner_user_id)
  ),
  c as materialized (
    select * from public.cards_visible(p_world_id, s.sees_all, s.member, s.parts, s.viewer,
      array(select target_page_id from here where target_page_id is not null),
      array(select target_map_id from here where target_map_id is not null),
      array(select target_dungeon_id from here where target_dungeon_id is not null),
      array(select target_board_id from here where target_board_id is not null
            union select board_id from on_boards))
  ),
  allrows as (
    select distinct r.reason, v.title,
           jsonb_build_object('type', 'page', 'id', v.id, 'title', v.title, 'icon', v.icon,
                              'pageKind', v.kind) as card,
           v.id as card_id, r.label, r.color, r.directed, r.direction
    from raw r
    join vis v on v.id = r.page_id
    union all
    select 'anchored_here', c.title, c.card, c.card_id, null, null, null, null
    from here h
    join c on c.card_id = coalesce(h.target_page_id, h.target_map_id, h.target_dungeon_id,
                                   h.target_board_id)
    union all
    select 'board', c.title, c.card, c.card_id, null, null, null, null
    from c
    where c.card_type = 'board' and c.card_id in (select board_id from on_boards)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'reason', x.reason, 'card', x.card, 'label', x.label, 'color', x.color,
           'directed', x.directed, 'direction', x.direction)
           order by x.reason, x.title, x.card_id, x.label), '[]'::jsonb)
  into v_result
  from allrows x;

  return v_result;
end;
$$;

revoke execute on function public.list_boards(uuid, uuid), public.get_board(uuid, uuid, uuid),
  public.get_page_anchors(uuid, uuid, uuid), public.get_page_links(uuid, uuid, uuid)
  from public, anon;
grant execute on function public.list_boards(uuid, uuid), public.get_board(uuid, uuid, uuid),
  public.get_page_anchors(uuid, uuid, uuid), public.get_page_links(uuid, uuid, uuid)
  to authenticated;
