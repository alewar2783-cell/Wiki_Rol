-- Inventario: la página de bloques de un objeto. Se crea al escribir por primera vez, y ninguna
-- lista de la wiki la muestra: se llega solo desde el objeto.

create function public.ensure_item_page(p_item_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.sheet_items := public.sheet_item_lock(p_item_id);
  v_sheet record;
  v_page uuid;
begin
  perform public.sheet_item_assert_live(v_item);
  if v_item.page_id is not null then
    return v_item.page_id;
  end if;
  select s.participation_id, pa.playthrough_id into v_sheet
  from public.character_sheets s
  join public.participations pa on pa.id = s.participation_id
  where s.id = v_item.sheet_id;
  insert into public.pages (world_id, playthrough_id, kind, title, visibility, visible_to)
  values (v_item.world_id, v_sheet.playthrough_id, 'item', v_item.name, 'custom', array[v_sheet.participation_id])
  returning id into v_page;
  update public.sheet_items set page_id = v_page where id = p_item_id;
  return v_page;
end;
$$;

-- Otra página de objeto con los mismos bloques (los padres antes que sus hijos, para conocer ya su id nuevo)
create function public.copy_item_page(
  p_source_page uuid,
  p_world_id uuid,
  p_playthrough_id uuid,
  p_title text,
  p_visibility public.visibility_level,
  p_visible_to uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_page uuid;
  v_block record;
  v_new uuid;
  v_map jsonb := '{}';
begin
  insert into public.pages (world_id, playthrough_id, kind, title, visibility, visible_to)
  values (p_world_id, p_playthrough_id, 'item', p_title, p_visibility, p_visible_to)
  returning id into v_page;
  for v_block in
    with recursive tree as (
      select b.*, 0 as depth from public.blocks b
      where b.page_id = p_source_page and b.parent_block_id is null and b.deleted_at is null
      union all
      select b.*, t.depth + 1 from public.blocks b join tree t on b.parent_block_id = t.id
      where b.deleted_at is null
    )
    select * from tree order by depth, position, id
  loop
    v_new := gen_random_uuid();
    v_map := v_map || jsonb_build_object(v_block.id::text, v_new);
    insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, props,
                               position, visibility, visible_to)
    values (v_new, p_world_id, v_page, (v_map ->> v_block.parent_block_id::text)::uuid,
            v_block.type, v_block.content, v_block.props, v_block.position,
            v_block.visibility, v_block.visible_to);
  end loop;
  return v_page;
end;
$$;

-- La dueña escribe en la página de sus objetos, como en las notas de su ficha
create function public.is_my_item_page(p_page_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.sheet_items i
    join public.pages p on p.id = i.page_id
    join public.character_sheets s on s.id = i.sheet_id
    join public.participations pa on pa.id = s.participation_id
    join public.characters c on c.id = pa.character_id
    where i.page_id = p_page_id and p.kind = 'item' and p.deleted_at is null
      and i.deleted_at is null and i.pending_to_sheet_id is null
      and c.player_user_id = (select auth.uid()));
$$;

-- Sus bloques son siempre "como la página". Lo que el GM dejó oculto no se puede tocar a ciegas.
create policy blocks_write_item_page on public.blocks for all to authenticated
  using (public.is_my_item_page(page_id) and visibility = 'all'
         and public.can_see(world_id, eff_visibility, eff_visible_to, eff_owner_user_id))
  with check (public.is_my_item_page(page_id) and visibility = 'all' and visible_to = '{}');

-- El título sigue al nombre del objeto
create function public.sheet_items_sync_page()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.pages where id = old.page_id;
  else
    update public.pages set title = new.name where id = new.page_id;
  end if;
  return null;
end;
$$;
create trigger sheet_items_rename_page after update of name on public.sheet_items
  for each row when (old.name is distinct from new.name and new.page_id is not null)
  execute function public.sheet_items_sync_page();
create trigger sheet_items_delete_page after delete on public.sheet_items
  for each row when (old.page_id is not null)
  execute function public.sheet_items_sync_page();

revoke all on function public.copy_item_page(uuid, uuid, uuid, text, public.visibility_level, uuid[]),
  public.sheet_items_sync_page() from public, anon, authenticated;
revoke all on function public.ensure_item_page(uuid), public.is_my_item_page(uuid) from public, anon;
grant execute on function public.ensure_item_page(uuid), public.is_my_item_page(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Ninguna lista de la wiki muestra estas páginas
-- ---------------------------------------------------------------------------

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
begin
  perform public.apply_view_as(p_world_id, p_as_participation);
  return query
  with recursive
  visible as (
    select p.*
    from public.pages p
    where p.world_id = p_world_id
      and p.deleted_at is null
      and p.kind <> 'item'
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

create or replace function public.find_pages(p_world_id uuid, p_query text, p_limit integer default 8)
returns table (
  id uuid,
  title text,
  icon text,
  kind public.page_kind,
  matched_alias text,
  crumbs jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_nq text := public.normalize_text(trim(coalesce(p_query, '')));
  v_scope record := public.viewer_scope(p_world_id);
begin
  return query
  with found as (
    -- sin texto: todas (las más recientes primero); con texto: las que coinciden
    select p.id, p.title, p.icon, p.kind, p.updated_at,
           coalesce(h.score, 0) as score, h.matched_alias
    from public.pages p
    left join public.title_hits(p_world_id, v_nq) as h on h.page_id = p.id
    where p.world_id = p_world_id
      and p.deleted_at is null
      and p.kind <> 'item'
      and (v_nq = '' or h.page_id is not null)
      and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                            p.eff_visibility, p.eff_visible_to, p.owner_user_id)
  )
  select f.id, f.title, f.icon, f.kind, f.matched_alias, public.page_crumbs(f.id)
  from found f
  order by f.score desc, f.updated_at desc, f.title
  limit least(greatest(coalesce(p_limit, 8), 1), 50);
end;
$$;

create or replace function public.search_world(
  p_world_id uuid,
  p_query text,
  p_as_participation uuid default null,
  p_limit integer default 20
)
returns table (
  kind text,           -- 'page' | 'block' | 'property'
  page_id uuid,
  block_id uuid,
  title text,
  icon text,
  snippet text,
  crumbs jsonb,
  rank real
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_nq text := public.normalize_text(trim(coalesce(p_query, '')));
  v_q tsquery;
  v_scope record;
  v_headline constant text :=
    'StartSel="⟦", StopSel="⟧", MaxWords=24, MinWords=10, ShortWord=2, MaxFragments=1';
  -- Un texto corto se muestra entero (con lo encontrado resaltado), sin recortar sus bordes
  v_short constant integer := 180;
begin
  if v_nq = '' then
    return;
  end if;
  perform public.apply_view_as(p_world_id, p_as_participation);
  v_scope := public.viewer_scope(p_world_id);
  if not v_scope.member then
    return;
  end if;
  v_q := public.search_tsquery(p_query);
  if v_q is not null and numnode(v_q) = 0 then
    v_q := null;  -- solo palabras vacías ("de", "la"): se busca solo en los títulos
  end if;

  return query
  with
  visible_pages as materialized (
    select p.id, p.title, p.icon, p.aliases, p.collection_id
    from public.pages p
    where p.world_id = p_world_id
      and p.deleted_at is null
      and p.kind <> 'item'
      and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                            p.eff_visibility, p.eff_visible_to, p.owner_user_id)
  ),
  page_hits as (
    -- si fue por un alias, el "fragmento" es ese alias
    select 'page'::text as kind, h.page_id, null::uuid as block_id, h.matched_alias as text,
           (2 + h.score)::real as rank
    from public.title_hits(p_world_id, v_nq) as h
    join visible_pages vp on vp.id = h.page_id
  ),
  block_hits as (
    select 'block'::text, b.page_id, b.id, null::text, ts_rank(s.tsv, v_q)::real
    from public.block_search s
    join public.blocks b on b.id = s.block_id
    join visible_pages vp on vp.id = b.page_id
    where v_q is not null
      and s.world_id = p_world_id
      and s.tsv @@ v_q
      and b.deleted_at is null
      and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                            b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)
  ),
  -- Propiedades sueltas (se busca en el nombre y en el valor) y celdas de colección (solo en
  -- el valor: si no, buscar "nivel" devolvería todas las entradas del bestiario)
  property_rows as (
    select vp.id as page_id, d.label, pv.value_text,
           concat_ws(' ', d.label, pv.value_text) as match_text
    from visible_pages vp
    join public.property_definitions d on d.page_id = vp.id
    left join public.page_property_values v on v.property_id = d.id and v.page_id = vp.id
    cross join lateral (
      select case when v.id is not null
                       and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                                             v.eff_visibility, v.eff_visible_to, v.eff_owner_user_id)
                  then public.property_value_text(d.type, d.config, v.value) end as value_text
    ) as pv
    where v_q is not null
      and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                            d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id)
    union all
    select vp.id, d.label, public.property_value_text(d.type, d.config, v.value),
           public.property_value_text(d.type, d.config, v.value)
    from visible_pages vp
    join public.property_definitions d on d.collection_id = vp.collection_id
    join public.page_property_values v on v.property_id = d.id and v.page_id = vp.id
    where v_q is not null
      and vp.collection_id is not null
      and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                            d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id)
      and public.scope_sees(v_scope.sees_all, v_scope.member, v_scope.parts, v_scope.viewer,
                            v.eff_visibility, v.eff_visible_to, v.eff_owner_user_id)
  ),
  property_hits as (
    select 'property'::text, pr.page_id, null::uuid,
           concat_ws(': ', pr.label, pr.value_text),
           (0.5 + ts_rank(to_tsvector('public.wiki_es', coalesce(pr.match_text, '')), v_q))::real
    from property_rows pr
    where to_tsvector('public.wiki_es', coalesce(pr.match_text, '')) @@ v_q
  ),
  best as (
    select * from page_hits
    union all select * from block_hits
    union all select * from property_hits
    order by rank desc
    limit least(greatest(coalesce(p_limit, 20), 1), 50)
  )
  select h.kind, h.page_id, h.block_id, vp.title, vp.icon,
         case when h.kind = 'page' then t.text
              when char_length(t.text) <= v_short
                then ts_headline('public.wiki_es', t.text, v_q, 'StartSel="⟦", StopSel="⟧", HighlightAll=true')
              else ts_headline('public.wiki_es', t.text, v_q, v_headline)
         end,
         public.page_crumbs(h.page_id),
         h.rank
  from best h
  join visible_pages vp on vp.id = h.page_id
  left join public.blocks b on b.id = h.block_id
  -- el fragmento se arma con el texto que quien busca puede ver (menciones → título o ???)
  cross join lateral (
    select case when h.kind = 'block' then public.block_plain_text(b.content, b.world_id)
                else h.text end as text
  ) as t
  order by h.rank desc, vp.title;
end;
$$;

create or replace function public.get_page_backlinks(p_page_id uuid, p_as_participation uuid default null)
returns table (
  source_page_id uuid,
  source_title text,
  source_icon text,
  block_id uuid,
  snippet text,
  known_by_active boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page record;
begin
  select p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id, p.deleted_at
  into v_page from public.pages p where p.id = p_page_id;
  if v_page.world_id is null then
    return;
  end if;
  perform public.apply_view_as(v_page.world_id, p_as_participation);
  -- Si no ve la página, tampoco ve quién la menciona (misma respuesta que si no existiera)
  if not public.acts_as_gm(v_page.world_id) and (
       v_page.deleted_at is not null
       or not public.can_see(v_page.world_id, v_page.eff_visibility, v_page.eff_visible_to,
                             v_page.owner_user_id)) then
    return;
  end if;

  return query
  select x.source_page_id, x.source_title, x.source_icon, x.block_id, x.snippet, x.known_by_active
  from (
    select sp.id as source_page_id, sp.title as source_title, sp.icon as source_icon,
           b.id as block_id, left(public.block_plain_text(b.content, b.world_id), 300) as snippet,
           public.known_by_active(b.world_id, sp.campaign_id, sp.playthrough_id,
                                  b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id) as known_by_active,
           b.position as pos
    from public.links l
    join public.blocks b on b.id = l.source_block_id
    join public.pages sp on sp.id = l.source_page_id
    where l.target_page_id = p_page_id
      and l.kind = 'mention'
      and l.source_page_id <> p_page_id
      and b.deleted_at is null
      and sp.deleted_at is null
      and sp.kind <> 'item'
      and public.can_see(sp.world_id, sp.eff_visibility, sp.eff_visible_to, sp.owner_user_id)
      and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)
    union all
    select sp.id, sp.title, sp.icon, null::uuid, d.label,
           public.known_by_active(v.world_id, sp.campaign_id, sp.playthrough_id,
                                  v.eff_visibility, v.eff_visible_to, v.eff_owner_user_id),
           d.position
    from public.links l
    join public.page_property_values v on v.id = l.source_property_value_id
    join public.property_definitions d on d.id = v.property_id
    join public.pages sp on sp.id = l.source_page_id
    where l.target_page_id = p_page_id
      and l.kind = 'relation'
      and l.source_page_id <> p_page_id
      and sp.deleted_at is null
      and sp.kind <> 'item'
      and public.can_see(sp.world_id, sp.eff_visibility, sp.eff_visible_to, sp.owner_user_id)
      and public.can_see(d.world_id, d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id)
      and public.can_see(v.world_id, v.eff_visibility, v.eff_visible_to, v.eff_owner_user_id)
  ) as x
  order by x.source_title, x.source_page_id, x.block_id is null, x.pos;
end;
$$;

create or replace function public.list_trash(p_world_id uuid)
returns table (
  id uuid,
  kind public.page_kind,
  title text,
  deleted_at timestamptz,
  purge_at timestamptz,
  inner_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    p.kind,
    p.title,
    p.deleted_at,
    p.deleted_at + interval '30 days',
    (
      with recursive tree as (
        select c.id from public.pages c where c.parent_id = p.id and c.deleted_at = p.deleted_at
        union all
        select c.id from public.pages c join tree t on c.parent_id = t.id
        where c.deleted_at = p.deleted_at
      )
      select count(*) from tree
    )
  from public.pages p
  where p.world_id = p_world_id
    and p_world_id = any (public.my_gm_world_ids())
    and p.deleted_at is not null
    and p.kind <> 'item'
    and not exists (
      select 1 from public.pages q where q.id = p.parent_id and q.deleted_at = p.deleted_at
    )
    and not exists (
      select 1 from public.campaigns c where c.world_id = p.world_id and c.deleted_at = p.deleted_at
    )
    and not exists (
      select 1 from public.playthroughs t where t.world_id = p.world_id and t.deleted_at = p.deleted_at
    )
  order by p.deleted_at desc, p.title;
$$;

create or replace function public.get_page_preview(p_page_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page public.pages;
  v_summary text;
begin
  select * into v_page from public.pages p where p.id = p_page_id;
  if v_page.id is null or v_page.kind = 'item' then
    return null;
  end if;
  perform public.apply_view_as(v_page.world_id, p_as_participation);
  if not public.acts_as_gm(v_page.world_id) and (
       v_page.deleted_at is not null
       or not public.can_see(v_page.world_id, v_page.eff_visibility, v_page.eff_visible_to,
                             v_page.owner_user_id)) then
    return null;
  end if;

  -- El primer bloque de texto con algo escrito (primero los de arriba del todo)
  select t.text into v_summary
  from public.blocks b,
       lateral (select public.block_plain_text(b.content, b.world_id) as text) as t
  where b.page_id = p_page_id
    and b.deleted_at is null
    and b.type in ('paragraph', 'heading_1', 'heading_2', 'heading_3', 'quote', 'bulleted_item',
                   'numbered_item', 'todo_item', 'callout')
    and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)
    and btrim(t.text) <> ''
  order by b.parent_block_id is not null, b.position, b.id
  limit 1;

  return jsonb_build_object(
    'id', v_page.id,
    'title', v_page.title,
    'icon', v_page.icon,
    'kind', v_page.kind,
    'crumbs', public.page_crumbs(v_page.id),
    'summary', left(v_summary, 280),
    'known_by_active', public.known_by_active(v_page.world_id, v_page.campaign_id, v_page.playthrough_id,
                                              v_page.eff_visibility, v_page.eff_visible_to,
                                              v_page.owner_user_id));
end;
$$;
