-- F1.5 — Páginas y la infraestructura del Modo Secreto (PERMISSIONS §3–§4, DATA_MODEL §1 y §3.3)
--
-- Principio: "el secreto nunca viaja". Cada página tiene una visibilidad declarada
-- (visibility + visible_to) y una EFECTIVA calculada por trigger (eff_visibility + eff_visible_to,
-- con las audiencias expandidas a ids de participaciones). Las reglas solo leen la efectiva.
-- Las páginas NO heredan visibilidad de su carpeta (S-01) y todo nace oculto (R-06).

-- ---------------------------------------------------------------------------
-- Nivel de visibilidad
-- ---------------------------------------------------------------------------
create type public.visibility_level as enum ('gm', 'all', 'custom', 'private');
create type public.page_kind as enum ('page', 'folder');

-- ---------------------------------------------------------------------------
-- Páginas
-- ---------------------------------------------------------------------------
create table public.pages (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  -- Ámbito: lore común del mundo (ambos nulos), de una campaña o de una partida (HIER-10)
  campaign_id uuid,
  playthrough_id uuid,
  parent_id uuid,
  kind public.page_kind not null default 'page',
  title text not null check (char_length(title) between 1 and 200),
  icon text check (icon is null or char_length(icon) <= 16),
  position text not null default 'a0' collate "C",
  -- Visibilidad declarada (la elige el GM)
  visibility public.visibility_level not null default 'gm',
  visible_to uuid[] not null default '{}',
  -- Visibilidad efectiva (la calcula el trigger; nunca se escribe a mano)
  eff_visibility public.visibility_level not null default 'gm',
  eff_visible_to uuid[] not null default '{}',
  owner_user_id uuid references public.profiles (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, world_id),
  check (campaign_id is null or playthrough_id is null),
  check (parent_id is null or parent_id <> id),
  foreign key (parent_id, world_id) references public.pages (id, world_id) on delete cascade,
  foreign key (campaign_id, world_id) references public.campaigns (id, world_id) on delete cascade,
  foreign key (playthrough_id, world_id) references public.playthroughs (id, world_id) on delete cascade
);

create index pages_tree_idx on public.pages (world_id, parent_id, position);
create index pages_visible_to_idx on public.pages using gin (visible_to);
create index pages_eff_visible_to_idx on public.pages using gin (eff_visible_to);

create trigger pages_before_update_set_updated_at before update on public.pages
  for each row execute function public.set_updated_at();
create trigger pages_audit after insert or update or delete on public.pages
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- Audiencias → participaciones (PERMISSIONS §3.3)
-- ---------------------------------------------------------------------------
-- Una audiencia puede ser una campaña, una partida, un personaje o una participación.
-- Esta función devuelve TODAS las participaciones que abarcan, en ese mundo.
create function public.expand_audiences(p_world_id uuid, p_audiences uuid[])
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(distinct p.id), '{}')
  from public.participations p
  join public.playthroughs pt on pt.id = p.playthrough_id
  where p.world_id = p_world_id
    and (
      p.id = any (p_audiences)
      or p.playthrough_id = any (p_audiences)
      or p.character_id = any (p_audiences)
      or pt.campaign_id = any (p_audiences)
    );
$$;

-- ¿Todos los ids de audiencia son de ese mundo? (evita revelar a gente de otro mundo)
create function public.audiences_belong_to_world(p_world_id uuid, p_audiences uuid[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from unnest(p_audiences) as a(id)
    where not exists (select 1 from public.campaigns c where c.id = a.id and c.world_id = p_world_id)
      and not exists (select 1 from public.playthroughs pt where pt.id = a.id and pt.world_id = p_world_id)
      and not exists (select 1 from public.characters ch where ch.id = a.id and ch.world_id = p_world_id)
      and not exists (select 1 from public.participations p where p.id = a.id and p.world_id = p_world_id)
  );
$$;

-- ---------------------------------------------------------------------------
-- Cálculo de la visibilidad efectiva de una página
-- ---------------------------------------------------------------------------
create function public.pages_compute_visibility()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.visible_to := coalesce(array(select distinct unnest(new.visible_to)), '{}');

  if new.visibility = 'custom' then
    if not public.audiences_belong_to_world(new.world_id, new.visible_to) then
      raise exception 'Las audiencias deben ser campañas, partidas o personajes de este mundo'
        using errcode = '23514';
    end if;
    new.eff_visibility := 'custom';
    -- Puede quedar vacía (nadie salvo el GM) y llenarse cuando alguien se una a esa partida
    new.eff_visible_to := public.expand_audiences(new.world_id, new.visible_to);
  else
    new.visible_to := '{}';
    new.eff_visibility := new.visibility;
    new.eff_visible_to := '{}';
  end if;
  return new;
end;
$$;

create trigger pages_before_write_compute_visibility
  before insert or update of visibility, visible_to on public.pages
  for each row execute function public.pages_compute_visibility();

-- Cuando alguien entra o sale de una partida, se recalcula lo revelado a su partida,
-- campaña o personaje: así hereda lo que su grupo "ya sabía" (PERMISSIONS §3.3).
create function public.refresh_audience_expansion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.participations := coalesce(new, old);
  v_campaign uuid;
begin
  select campaign_id into v_campaign from public.playthroughs where id = v_row.playthrough_id;

  update public.pages
  set visible_to = visible_to  -- dispara pages_compute_visibility
  where world_id = v_row.world_id
    and visibility = 'custom'
    and visible_to && array[v_row.id, v_row.playthrough_id, v_row.character_id, v_campaign];
  return null;
end;
$$;

create trigger participations_after_change_refresh_audiences
  after insert or delete on public.participations
  for each row execute function public.refresh_audience_expansion();

-- ---------------------------------------------------------------------------
-- ¿Puede el usuario actual ver un objeto? (PERMISSIONS §3.7)
-- Una sola definición, usada por las reglas RLS y por las RPC.
-- ---------------------------------------------------------------------------
create function public.can_see(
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
  select
    p_world_id = any (public.my_gm_world_ids())
    or (
      p_world_id = any (public.my_world_ids())
      and (
        p_eff_visibility = 'all'
        or (p_eff_visibility = 'custom' and p_eff_visible_to && public.my_participation_ids())
        or (p_eff_visibility = 'private' and p_owner_user_id = (select auth.uid()))
      )
    );
$$;

-- La participación activa del usuario en un mundo (R-02)
create function public.my_active_participation(p_world_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select active_participation_id from public.world_members
  where world_id = p_world_id and user_id = (select auth.uid());
$$;

-- "¡El personaje no sabe esto!" (PERMISSIONS §3.8): true si la participación activa conoce el objeto.
-- Para el GM y para quien no tiene participación activa, siempre true.
create function public.known_by_active(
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
  v_active_playthrough uuid;
  v_active_campaign uuid;
begin
  if p_world_id = any (public.my_gm_world_ids()) then
    return true;
  end if;
  v_active := public.my_active_participation(p_world_id);
  if v_active is null then
    return true;
  end if;
  select p.playthrough_id, pt.campaign_id into v_active_playthrough, v_active_campaign
  from public.participations p join public.playthroughs pt on pt.id = p.playthrough_id
  where p.id = v_active;

  return (
      p_eff_visibility = 'all'
      or (p_eff_visibility = 'custom' and v_active = any (p_eff_visible_to))
      or (p_eff_visibility = 'private' and p_owner_user_id = (select auth.uid()))
    )
    and (p_playthrough_id is null or p_playthrough_id = v_active_playthrough)
    and (p_campaign_id is null or p_campaign_id = v_active_campaign);
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS y permisos por columna
-- ---------------------------------------------------------------------------
alter table public.pages enable row level security;

create policy pages_select on public.pages for select to authenticated
  using (
    world_id = any ((select public.my_gm_world_ids())::uuid[])
    or (
      deleted_at is null
      and world_id = any ((select public.my_world_ids())::uuid[])
      and (
        eff_visibility = 'all'
        or (eff_visibility = 'custom' and eff_visible_to && (select public.my_participation_ids())::uuid[])
        or (eff_visibility = 'private' and owner_user_id = (select auth.uid()))
      )
    )
  );

-- Solo el GM crea, edita y borra páginas del mundo (R-04). Los diarios de jugador llegan en F6.
create policy pages_write_gm on public.pages for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

-- F-21: las columnas de visibilidad NO se pueden leer directamente (revelarían quién más
-- conoce un secreto). El GM las obtiene por las RPC de abajo.
revoke all on public.pages from anon, authenticated;
grant select (id, world_id, campaign_id, playthrough_id, parent_id, kind, title, icon, position,
              created_at, updated_at)
  on public.pages to authenticated;
grant insert (id, world_id, campaign_id, playthrough_id, parent_id, kind, title, icon, position,
              visibility, visible_to, owner_user_id)
  on public.pages to authenticated;
grant update (campaign_id, playthrough_id, parent_id, kind, title, icon, position,
              visibility, visible_to, deleted_at)
  on public.pages to authenticated;
grant delete on public.pages to authenticated;

-- ---------------------------------------------------------------------------
-- Árbol del mundo (TREE-03, PERMISSIONS §4)
-- ---------------------------------------------------------------------------
-- DEFINER para poder calcular known_by_active y visible_parent_id; filtra con can_see,
-- la misma regla que RLS. Nunca devuelve el parent_id real ni las audiencias a un jugador.
create function public.get_world_tree(p_world_id uuid)
returns table (
  id uuid,
  visible_parent_id uuid,
  kind public.page_kind,
  title text,
  icon text,
  page_position text,
  known_by_active boolean,
  -- Solo para el GM (null para jugadores)
  visibility public.visibility_level,
  visible_to uuid[]
)
language sql
stable
security definer
set search_path = ''
as $$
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
  ),
  is_gm as (select p_world_id = any (public.my_gm_world_ids()) as gm)
  select
    v.id,
    n.ancestor_id,
    v.kind,
    v.title,
    v.icon,
    v.position::text,
    public.known_by_active(v.world_id, v.campaign_id, v.playthrough_id,
                           v.eff_visibility, v.eff_visible_to, v.owner_user_id),
    case when (select gm from is_gm) then v.visibility end,
    case when (select gm from is_gm) then v.visible_to end
  from visible v
  left join nearest n on n.page_id = v.id
  order by v.position, v.title;
$$;

-- ---------------------------------------------------------------------------
-- Una página con su ruta (breadcrumbs) — PERMISSIONS §4, F-04, F-22
-- ---------------------------------------------------------------------------
-- Los ancestros ocultos se devuelven como {"hidden": true} sin id ni título, y varios
-- seguidos se juntan en uno solo ("???").
create function public.get_page_view(p_page_id uuid)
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
  if v_page.id is null
     or (v_page.deleted_at is not null and not (v_page.world_id = any (public.my_gm_world_ids())))
     or not public.can_see(v_page.world_id, v_page.eff_visibility, v_page.eff_visible_to, v_page.owner_user_id) then
    return;  -- no existe o no se puede ver: misma respuesta (F-20)
  end if;

  v_gm := v_page.world_id = any (public.my_gm_world_ids());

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

revoke execute on function public.get_world_tree(uuid), public.get_page_view(uuid),
  public.can_see(uuid, public.visibility_level, uuid[], uuid),
  public.known_by_active(uuid, uuid, uuid, public.visibility_level, uuid[], uuid),
  public.my_active_participation(uuid), public.expand_audiences(uuid, uuid[]),
  public.audiences_belong_to_world(uuid, uuid[])
  from anon;
