-- F2.7b: "Ver como…" (ROLE-08). El GM ve el árbol y las páginas como los vería un personaje en
-- una partida ("Lyra · Los Lobos").
--
-- Cómo funciona: las RPC de lectura reciben p_as_participation; comprueban que quien llama es el
-- GM de ese mundo y lo anotan para esta transacción (wiki.view_as). can_see y known_by_active
-- leen esa nota SOLO si quien pregunta es el GM: un jugador que la escriba a mano no gana nada
-- (para él se ignora), y al GM solo le resta visibilidad.
--
-- Lo que ve el personaje elegido = lo que vería su jugador con TODOS sus personajes del mundo
-- (la frontera de seguridad, PERMISSIONS §3.4); el aviso "no lo sabe" se calcula con la
-- participación elegida.

-- ¿Estamos viendo este mundo como alguien? (participación validada, o null)
create function public.view_as_participation(p_world_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id
  from public.participations p
  where p.world_id = p_world_id
    and p.id = nullif(current_setting('wiki.view_as', true), '')::uuid
    and p_world_id = any (public.my_gm_world_ids());
$$;

-- El jugador detrás de esa participación (null si el personaje no tiene jugador)
create function public.view_as_user(p_world_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.player_user_id
  from public.participations p
  join public.characters c on c.id = p.character_id
  where p.id = public.view_as_participation(p_world_id);
$$;

-- Todas las participaciones que cuentan para lo que ve ese jugador en el mundo
create function public.view_as_parts(p_world_id uuid)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  with chosen as (
    select p.id, p.character_id, c.player_user_id
    from public.participations p
    join public.characters c on c.id = p.character_id
    where p.id = public.view_as_participation(p_world_id)
  )
  select coalesce(array_agg(distinct p.id), '{}')
  from public.participations p
  join public.characters c on c.id = p.character_id, chosen
  where p.world_id = p_world_id
    and (
      (chosen.player_user_id is not null and c.player_user_id = chosen.player_user_id)
      or (chosen.player_user_id is null and p.character_id = chosen.character_id)
    );
$$;

-- ¿Quien llama actúa como GM (y no está viendo como otro)?
create function public.acts_as_gm(p_world_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_world_id = any (public.my_gm_world_ids())
     and public.view_as_participation(p_world_id) is null;
$$;

-- Anota "ver como" para esta transacción (solo el GM del mundo; null = dejar de ver como)
create function public.apply_view_as(p_world_id uuid, p_participation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_participation_id is null then
    perform set_config('wiki.view_as', '', true);
    return;
  end if;
  if not (p_world_id = any (public.my_gm_world_ids()))
     or not exists (select 1 from public.participations
                    where id = p_participation_id and world_id = p_world_id) then
    raise exception 'Solo el GM puede ver como un personaje de su mundo' using errcode = '42501';
  end if;
  perform set_config('wiki.view_as', p_participation_id::text, true);
end;
$$;

-- can_see: igual que antes, salvo que el GM "viendo como" ve lo de esa persona
create or replace function public.can_see(
  p_world_id uuid,
  p_eff_visibility public.visibility_level,
  p_eff_visible_to uuid[],
  p_owner_user_id uuid
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case
    when p_world_id = any (public.my_gm_world_ids()) then
      public.view_as_participation(p_world_id) is null
      or p_eff_visibility = 'all'
      or (p_eff_visibility = 'custom' and p_eff_visible_to && public.view_as_parts(p_world_id))
      or (p_eff_visibility = 'private' and p_owner_user_id = public.view_as_user(p_world_id))
    else
      p_world_id = any (public.my_world_ids())
      and (
        p_eff_visibility = 'all'
        or (p_eff_visibility = 'custom' and p_eff_visible_to && public.my_participation_ids())
        or (p_eff_visibility = 'private' and p_owner_user_id = (select auth.uid()))
      )
  end;
$$;

-- known_by_active: viendo como, la participación activa es la elegida
create or replace function public.known_by_active(
  p_world_id uuid,
  p_campaign_id uuid,
  p_playthrough_id uuid,
  p_eff_visibility public.visibility_level,
  p_eff_visible_to uuid[],
  p_owner_user_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_active uuid;
  v_viewer uuid := (select auth.uid());
  v_active_playthrough uuid;
  v_active_campaign uuid;
begin
  if p_world_id = any (public.my_gm_world_ids()) then
    v_active := public.view_as_participation(p_world_id);
    if v_active is null then
      return true;
    end if;
    v_viewer := public.view_as_user(p_world_id);
  else
    v_active := public.my_active_participation(p_world_id);
    if v_active is null then
      return true;
    end if;
  end if;
  select p.playthrough_id, pt.campaign_id into v_active_playthrough, v_active_campaign
  from public.participations p join public.playthroughs pt on pt.id = p.playthrough_id
  where p.id = v_active;

  return (
      p_eff_visibility = 'all'
      or (p_eff_visibility = 'custom' and v_active = any (p_eff_visible_to))
      or (p_eff_visibility = 'private' and p_owner_user_id = v_viewer)
    )
    and (p_playthrough_id is null or p_playthrough_id = v_active_playthrough)
    and (p_campaign_id is null or p_campaign_id = v_active_campaign);
end;
$$;

-- ---------------------------------------------------------------------------
-- Las RPC de lectura aceptan "ver como" (se recrean con el parámetro nuevo)
-- ---------------------------------------------------------------------------
drop function public.get_world_tree(uuid);
create function public.get_world_tree(p_world_id uuid, p_as_participation uuid default null)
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
  visible_to uuid[]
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
    case when public.acts_as_gm(p_world_id) then v.visible_to end
  from visible v
  left join nearest n on n.page_id = v.id
  order by v.position, v.title;
end;
$$;

drop function public.get_page_view(uuid);
create function public.get_page_view(p_page_id uuid, p_as_participation uuid default null)
returns table (
  id uuid,
  world_id uuid,
  kind public.page_kind,
  title text,
  icon text,
  breadcrumbs jsonb,
  known_by_active boolean,
  visibility public.visibility_level,
  visible_to uuid[]
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page public.pages;
  v_crumbs jsonb := '[]';
  v_current uuid;
  v_ancestor public.pages;
  v_last_hidden boolean := false;
  v_gm boolean;
  v_depth integer := 0;
begin
  select * into v_page from public.pages p where p.id = p_page_id;
  if v_page.id is null then
    return;
  end if;
  perform public.apply_view_as(v_page.world_id, p_as_participation);
  v_gm := public.acts_as_gm(v_page.world_id);
  if (v_page.deleted_at is not null and not v_gm)
     or not public.can_see(v_page.world_id, v_page.eff_visibility, v_page.eff_visible_to, v_page.owner_user_id) then
    return;  -- no existe o no se puede ver: misma respuesta (F-20)
  end if;

  v_current := v_page.parent_id;
  while v_current is not null and v_depth < 64 loop
    select * into v_ancestor from public.pages p where p.id = v_current;
    exit when v_ancestor.id is null;
    if v_ancestor.deleted_at is null
       and public.can_see(v_ancestor.world_id, v_ancestor.eff_visibility, v_ancestor.eff_visible_to, v_ancestor.owner_user_id) then
      v_crumbs := jsonb_build_object('id', v_ancestor.id, 'title', v_ancestor.title) || v_crumbs;
      v_last_hidden := false;
    elsif not v_last_hidden then
      v_crumbs := jsonb_build_object('hidden', true) || v_crumbs;
      v_last_hidden := true;
    end if;
    v_current := v_ancestor.parent_id;
    v_depth := v_depth + 1;
  end loop;

  return query select
    v_page.id, v_page.world_id, v_page.kind, v_page.title, v_page.icon,
    v_crumbs,
    public.known_by_active(v_page.world_id, v_page.campaign_id, v_page.playthrough_id,
                           v_page.eff_visibility, v_page.eff_visible_to, v_page.owner_user_id),
    case when v_gm then v_page.visibility end,
    case when v_gm then v_page.visible_to end;
end;
$$;

drop function public.get_page_blocks(uuid);
create function public.get_page_blocks(p_page_id uuid, p_as_participation uuid default null)
returns table (
  id uuid,
  parent_block_id uuid,
  type text,
  content jsonb,
  props jsonb,
  block_position text,
  known_by_active boolean,
  -- solo para el GM (y no en "ver como"):
  visibility public.visibility_level,
  visible_to uuid[],
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page record;
  v_is_gm boolean;
begin
  select p.world_id, p.campaign_id, p.playthrough_id, p.eff_visibility, p.eff_visible_to,
         p.owner_user_id, p.deleted_at
  into v_page from public.pages p where p.id = p_page_id;
  if v_page.world_id is null then
    return;
  end if;
  perform public.apply_view_as(v_page.world_id, p_as_participation);
  v_is_gm := public.acts_as_gm(v_page.world_id);
  if not v_is_gm and (
       v_page.deleted_at is not null
       or not public.can_see(v_page.world_id, v_page.eff_visibility, v_page.eff_visible_to,
                             v_page.owner_user_id)) then
    return;
  end if;

  return query
  select b.id, b.parent_block_id, b.type, b.content, b.props, b.position::text,
         public.known_by_active(b.world_id, v_page.campaign_id, v_page.playthrough_id,
                                b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id),
         case when v_is_gm then b.visibility end,
         case when v_is_gm then b.visible_to end,
         b.updated_at
  from public.blocks b
  where b.page_id = p_page_id
    and b.deleted_at is null
    and (v_is_gm or public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to,
                                   b.eff_owner_user_id))
  order by b.position, b.id;
end;
$$;

drop function public.get_page_infobox(uuid);
create function public.get_page_infobox(p_page_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page record;
  v_is_gm boolean;
  v_images jsonb;
  v_properties jsonb;
begin
  select p.world_id, p.campaign_id, p.playthrough_id, p.eff_visibility, p.eff_visible_to,
         p.owner_user_id, p.deleted_at
  into v_page from public.pages p where p.id = p_page_id;
  if v_page.world_id is null then
    return null;
  end if;
  perform public.apply_view_as(v_page.world_id, p_as_participation);
  v_is_gm := public.acts_as_gm(v_page.world_id);
  if not v_is_gm and (
       v_page.deleted_at is not null
       or not public.can_see(v_page.world_id, v_page.eff_visibility, v_page.eff_visible_to,
                             v_page.owner_user_id)) then
    return null;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', i.id, 'label', i.label, 'asset_id', i.asset_id, 'caption', i.caption,
           'position', i.position,
           'known_by_active', public.known_by_active(i.world_id, v_page.campaign_id, v_page.playthrough_id,
                                                     i.eff_visibility, i.eff_visible_to, i.eff_owner_user_id),
           'visibility', case when v_is_gm then i.visibility end,
           'visible_to', case when v_is_gm then to_jsonb(i.visible_to) end
         ) order by i.position, i.id), '[]')
  into v_images
  from public.infobox_images i
  where i.page_id = p_page_id
    and (v_is_gm or public.can_see(i.world_id, i.eff_visibility, i.eff_visible_to, i.eff_owner_user_id));

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', d.id, 'key', d.key, 'label', d.label, 'type', d.type, 'config', d.config,
           'section', d.section, 'position', d.position,
           -- un valor oculto no viaja aunque su fila se vea
           'value', case when v.id is not null and (v_is_gm or public.can_see(
                           v.world_id, v.eff_visibility, v.eff_visible_to, v.eff_owner_user_id))
                         then v.value end,
           'known_by_active', public.known_by_active(d.world_id, v_page.campaign_id, v_page.playthrough_id,
                                                     d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id),
           'visibility', case when v_is_gm then d.visibility end,
           'visible_to', case when v_is_gm then to_jsonb(d.visible_to) end
         ) order by d.position, d.id), '[]')
  into v_properties
  from public.property_definitions d
  left join public.page_property_values v on v.property_id = d.id
  where d.page_id = p_page_id
    and (v_is_gm or public.can_see(d.world_id, d.eff_visibility, d.eff_visible_to, d.eff_owner_user_id));

  return jsonb_build_object('images', v_images, 'properties', v_properties);
end;
$$;

revoke execute on function public.view_as_participation(uuid), public.view_as_user(uuid),
  public.view_as_parts(uuid), public.acts_as_gm(uuid), public.apply_view_as(uuid, uuid),
  public.get_world_tree(uuid, uuid), public.get_page_view(uuid, uuid),
  public.get_page_blocks(uuid, uuid), public.get_page_infobox(uuid, uuid)
  from public, anon;
grant execute on function public.view_as_participation(uuid), public.view_as_user(uuid),
  public.view_as_parts(uuid), public.acts_as_gm(uuid), public.apply_view_as(uuid, uuid),
  public.get_world_tree(uuid, uuid), public.get_page_view(uuid, uuid),
  public.get_page_blocks(uuid, uuid), public.get_page_infobox(uuid, uuid)
  to authenticated;
