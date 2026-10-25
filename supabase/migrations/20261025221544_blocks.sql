-- F2.1: bloques de contenido (ED-01, ADR-001) con visibilidad heredada (PERMISSIONS §3.5, LAY-07)
-- y escritura por operaciones en una transacción (ADR-003).
--
-- Cada bloque es una fila, así PostgreSQL puede esconder un bloque concreto.
-- Visibilidad efectiva = combine(bloque padre o página, la del propio bloque):
-- un hijo nunca es más visible que su padre.

create table public.blocks (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  page_id uuid not null,
  parent_block_id uuid,
  type text not null check (type ~ '^[a-z][a-z0-9_]{0,39}$'),
  content jsonb not null default '{}' check (jsonb_typeof(content) = 'object'),
  props jsonb not null default '{}' check (jsonb_typeof(props) = 'object'),
  position text not null default 'a0' collate "C",
  -- 'all' = "como su padre": los bloques nacen con la visibilidad de su página (que nace oculta)
  visibility public.visibility_level not null default 'all'
    check (visibility <> 'private'),
  visible_to uuid[] not null default '{}',
  eff_visibility public.visibility_level not null default 'gm',
  eff_visible_to uuid[] not null default '{}',
  eff_owner_user_id uuid,
  updated_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, page_id),
  check (parent_block_id is null or parent_block_id <> id),
  foreign key (page_id, world_id) references public.pages (id, world_id) on delete cascade,
  -- el bloque padre tiene que estar en la misma página
  foreign key (parent_block_id, page_id) references public.blocks (id, page_id) on delete cascade
);

create index blocks_page_idx on public.blocks (page_id, parent_block_id, position);
create index blocks_visible_to_idx on public.blocks using gin (visible_to);

comment on table public.blocks is
  'Bloques del lienzo de cada página (ED-01). Visibilidad efectiva heredada de bloque padre y página.';

create trigger blocks_before_update_set_updated_at before update on public.blocks
  for each row execute function public.set_updated_at();
create trigger blocks_audit after insert or update or delete on public.blocks
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- combine(padre, hijo) — PERMISSIONS §3.5. Los ids ya están expandidos a participaciones.
-- Un custom vacío se deja como custom vacío (solo lo ve el GM) para que se llene solo
-- cuando alguien se une a la partida.
-- ---------------------------------------------------------------------------
create function public.combine_visibility(
  p_parent_visibility public.visibility_level,
  p_parent_to uuid[],
  p_parent_owner uuid,
  p_child_visibility public.visibility_level,
  p_child_to uuid[],
  out visibility public.visibility_level,
  out visible_to uuid[],
  out owner_user_id uuid
)
language plpgsql
immutable
set search_path = ''
as $$
begin
  visible_to := '{}';
  owner_user_id := null;
  if p_parent_visibility = 'gm' or p_child_visibility = 'gm' then
    visibility := 'gm';
  elsif p_parent_visibility = 'private' then
    visibility := 'private';
    owner_user_id := p_parent_owner;
  elsif p_parent_visibility = 'all' then
    visibility := p_child_visibility;
    if p_child_visibility = 'custom' then
      visible_to := p_child_to;
    end if;
  elsif p_child_visibility = 'all' then  -- padre custom, hijo "como su padre"
    visibility := 'custom';
    visible_to := p_parent_to;
  else                                   -- custom ∩ custom
    visibility := 'custom';
    visible_to := coalesce(
      array(select unnest(p_parent_to) intersect select unnest(p_child_to)), '{}');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Visibilidad efectiva de un bloque
-- ---------------------------------------------------------------------------
create function public.blocks_compute_visibility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent record;
  v_child_to uuid[] := '{}';
  v_result record;
begin
  new.visible_to := coalesce(array(select distinct unnest(new.visible_to)), '{}');

  if new.visibility = 'custom' then
    if not public.audiences_belong_to_world(new.world_id, new.visible_to) then
      raise exception 'Las audiencias deben ser campañas, partidas o personajes de este mundo'
        using errcode = '23514';
    end if;
    v_child_to := public.expand_audiences(new.world_id, new.visible_to);
  else
    new.visible_to := '{}';
  end if;

  if new.parent_block_id is null then
    select p.eff_visibility as vis, p.eff_visible_to as vis_to, p.owner_user_id as owner
    into v_parent from public.pages p where p.id = new.page_id;
  else
    select b.eff_visibility as vis, b.eff_visible_to as vis_to, b.eff_owner_user_id as owner
    into v_parent from public.blocks b where b.id = new.parent_block_id;
  end if;

  select * into v_result
  from public.combine_visibility(v_parent.vis, v_parent.vis_to, v_parent.owner,
                                 new.visibility, v_child_to);
  new.eff_visibility := v_result.visibility;
  new.eff_visible_to := v_result.visible_to;
  new.eff_owner_user_id := v_result.owner_user_id;
  return new;
end;
$$;

create trigger blocks_before_write_compute_visibility
  before insert or update of visibility, visible_to, parent_block_id on public.blocks
  for each row execute function public.blocks_compute_visibility();

-- Si cambia la visibilidad efectiva de un bloque, se recalculan sus hijos (en cascada)
create function public.blocks_cascade_visibility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.blocks set visibility = visibility where parent_block_id = new.id;
  return null;
end;
$$;

create trigger blocks_after_update_cascade_visibility
  after update on public.blocks
  for each row
  when (old.eff_visibility is distinct from new.eff_visibility
        or old.eff_visible_to is distinct from new.eff_visible_to
        or old.eff_owner_user_id is distinct from new.eff_owner_user_id)
  execute function public.blocks_cascade_visibility();

-- Si cambia la visibilidad efectiva de una página, se recalculan sus bloques de primer nivel
create function public.pages_cascade_visibility_to_blocks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.blocks set visibility = visibility
  where page_id = new.id and parent_block_id is null;
  return null;
end;
$$;

create trigger pages_after_update_cascade_to_blocks
  after update on public.pages
  for each row
  when (old.eff_visibility is distinct from new.eff_visibility
        or old.eff_visible_to is distinct from new.eff_visible_to
        or old.owner_user_id is distinct from new.owner_user_id)
  execute function public.pages_cascade_visibility_to_blocks();

-- Alguien entra o sale de una partida: se re-expanden los bloques revelados a su partida,
-- campaña o personaje (lo heredado de la página ya se recalcula por la cascada de páginas)
create function public.refresh_block_audience_expansion()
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
  update public.blocks
  set visible_to = visible_to
  where world_id = v_row.world_id
    and visibility = 'custom'
    and visible_to && array[v_row.id, v_row.playthrough_id, v_row.character_id, v_campaign];
  return null;
end;
$$;

create trigger participations_after_change_refresh_blocks
  after insert or delete on public.participations
  for each row execute function public.refresh_block_audience_expansion();

-- Mover: el nuevo padre no puede ser el propio bloque ni uno de sus descendientes
create function public.blocks_check_parent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.parent_block_id is not null and exists (
    with recursive up as (
      select b.id, b.parent_block_id from public.blocks b where b.id = new.parent_block_id
      union all
      select b.id, b.parent_block_id from public.blocks b join up on b.id = up.parent_block_id
    )
    select 1 from up where up.id = new.id
  ) then
    raise exception 'a block cannot be moved inside itself' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger blocks_check_parent
  before update of parent_block_id on public.blocks
  for each row
  when (new.parent_block_id is distinct from old.parent_block_id)
  execute function public.blocks_check_parent();

-- ---------------------------------------------------------------------------
-- RLS y permisos por columna
-- ---------------------------------------------------------------------------
alter table public.blocks enable row level security;

-- ¿La página está fuera de la papelera? (deleted_at de pages no es legible por la app)
create function public.page_is_live(p_page_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.pages where id = p_page_id and deleted_at is null);
$$;

create policy blocks_select on public.blocks for select to authenticated
  using (
    world_id = any ((select public.my_gm_world_ids())::uuid[])
    or (
      deleted_at is null
      and world_id = any ((select public.my_world_ids())::uuid[])
      -- la visibilidad efectiva ya incluye la de la página (herencia)
      and public.can_see(world_id, eff_visibility, eff_visible_to, eff_owner_user_id)
      and public.page_is_live(page_id)
    )
  );

-- Solo el GM escribe en las páginas del mundo (R-04); los diarios y fichas llegan en F5/F6
create policy blocks_write_gm on public.blocks for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

revoke all on public.blocks from anon, authenticated;
-- deleted_at es legible porque apply_block_ops filtra por ella; un jugador nunca recibe
-- bloques borrados (RLS), así que no revela nada
grant select (id, world_id, page_id, parent_block_id, type, content, props, position,
              created_at, updated_at, deleted_at)
  on public.blocks to authenticated;
grant insert (id, world_id, page_id, parent_block_id, type, content, props, position,
              visibility, visible_to)
  on public.blocks to authenticated;
grant update (parent_block_id, type, content, props, position, visibility, visible_to,
              deleted_at, updated_by)
  on public.blocks to authenticated;

-- ---------------------------------------------------------------------------
-- Lectura: los bloques de una página que el usuario puede ver
-- ---------------------------------------------------------------------------
create function public.get_page_blocks(p_page_id uuid)
returns table (
  id uuid,
  parent_block_id uuid,
  type text,
  content jsonb,
  props jsonb,
  block_position text,
  known_by_active boolean,
  -- solo para el GM:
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
  v_is_gm := v_page.world_id = any (public.my_gm_world_ids());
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

-- ---------------------------------------------------------------------------
-- Escritura: lista de operaciones en UNA transacción (ADR-003). SECURITY INVOKER: RLS decide.
--   {"op":"insert","id","parent_id","type","content","props","position"}
--   {"op":"update","id","type"?,"content"?,"props"?}
--   {"op":"move","id","parent_id","position"}
--   {"op":"delete","id"}            → a la papelera, con todo lo que tiene dentro
--   {"op":"setVisibility","id","visibility","visible_to"}
-- Si una operación no encuentra su bloque en esta página, falla todo (nada a medias).
-- ---------------------------------------------------------------------------
create function public.apply_block_ops(p_page_id uuid, p_ops jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_world uuid;
  v_op jsonb;
  v_id uuid;
  v_count integer;
begin
  if jsonb_typeof(p_ops) <> 'array' then
    raise exception 'ops must be an array' using errcode = '22023';
  end if;
  select world_id into v_world from public.pages where id = p_page_id;
  if v_world is null then
    raise exception 'page not found' using errcode = 'P0002';
  end if;

  for v_op in select * from jsonb_array_elements(p_ops) loop
    v_id := (v_op ->> 'id')::uuid;
    case v_op ->> 'op'
      when 'insert' then
        insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, props, position)
        values (
          v_id, v_world, p_page_id, (v_op ->> 'parent_id')::uuid, v_op ->> 'type',
          coalesce(v_op -> 'content', '{}'), coalesce(v_op -> 'props', '{}'),
          coalesce(v_op ->> 'position', 'a0')
        );
        v_count := 1;
      when 'update' then
        update public.blocks
        set type = coalesce(v_op ->> 'type', type),
            content = coalesce(v_op -> 'content', content),
            props = coalesce(v_op -> 'props', props),
            updated_by = (select auth.uid())
        where id = v_id and page_id = p_page_id and deleted_at is null;
        get diagnostics v_count = row_count;
      when 'move' then
        update public.blocks
        set parent_block_id = (v_op ->> 'parent_id')::uuid,
            position = v_op ->> 'position',
            updated_by = (select auth.uid())
        where id = v_id and page_id = p_page_id and deleted_at is null;
        get diagnostics v_count = row_count;
      when 'delete' then
        with recursive tree as (
          select b.id from public.blocks b
          where b.id = v_id and b.page_id = p_page_id and b.deleted_at is null
          union all
          select b.id from public.blocks b join tree t on b.parent_block_id = t.id
          where b.deleted_at is null
        )
        update public.blocks set deleted_at = now(), updated_by = (select auth.uid())
        where id in (select tree.id from tree);
        get diagnostics v_count = row_count;
      when 'setVisibility' then
        update public.blocks
        set visibility = (v_op ->> 'visibility')::public.visibility_level,
            visible_to = coalesce(
              array(select jsonb_array_elements_text(v_op -> 'visible_to'))::uuid[], '{}'),
            updated_by = (select auth.uid())
        where id = v_id and page_id = p_page_id and deleted_at is null;
        get diagnostics v_count = row_count;
      else
        raise exception 'unknown op %', v_op ->> 'op' using errcode = '22023';
    end case;

    if v_count = 0 then
      raise exception 'block % not found on this page', v_id using errcode = 'P0002';
    end if;
  end loop;
end;
$$;

revoke execute on function public.get_page_blocks(uuid), public.apply_block_ops(uuid, jsonb)
  from public, anon;
grant execute on function public.get_page_blocks(uuid), public.apply_block_ops(uuid, jsonb)
  to authenticated;
