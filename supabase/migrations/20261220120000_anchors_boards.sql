-- Rediseño, puntos 4 y 5: anclas y tableros (lienzo y árbol). Solo datos; las lecturas para quien
-- mira van en la migración siguiente.
--
-- Un contenedor REFERENCIA, no copia: borrar un ancla o un nodo nunca borra lo referenciado.
--
-- Seguridad: las cuatro tablas son SOLO del GM (lectura y escritura). Si un jugador pudiera leer
-- `board_nodes` vería la referencia a una página oculta. Los jugadores leen únicamente por las
-- funciones `security definer`, que filtran con la visibilidad de cada cosa.
--
-- `map_id` de anclas y nodos NO tiene clave foránea a propósito: una clave foránea a `maps` la
-- modifica (disparadores de integridad) y `maps` no se toca. La existencia se valida al insertar y
-- las lecturas omiten las referencias colgadas.
--
-- Visibilidad al crear sin indicarla: tableros y conexiones nacen 'gm'. Anclas y nodos siguen a su
-- contenedor ('all') si está oculto, y nacen 'gm' si el contenedor ya está revelado (agregar algo a
-- lo que los jugadores ya ven no lo publica solo).

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------
create table public.boards (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  kind text not null check (kind in ('canvas', 'tree')),
  name text not null check (length(btrim(name)) between 1 and 120),
  template text not null default 'blank'
    check (template in ('blank', 'family', 'organization', 'military', 'court')),
  -- Preparado para los lienzos de jugadores (punto 6). Hoy nadie lo escribe ni lo lee.
  owner_participation_id uuid,
  visibility public.visibility_level not null default 'gm' check (visibility <> 'private'),
  visible_to uuid[] not null default '{}',
  eff_visibility public.visibility_level not null default 'gm',
  eff_visible_to uuid[] not null default '{}',
  eff_owner_user_id uuid,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, world_id),
  check (kind = 'tree' or template = 'blank'),
  foreign key (owner_participation_id, world_id) references public.participations (id, world_id)
    on delete set null (owner_participation_id)
);

create table public.anchors (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  container_page_id uuid not null,
  target_page_id uuid,
  target_map_id uuid, -- sin clave foránea: ver arriba
  target_dungeon_id uuid,
  target_board_id uuid,
  position text not null default 'a0' collate "C", -- índice fraccionario
  -- null solo al insertar: lo completa el disparador
  visibility public.visibility_level check (visibility is not null and visibility <> 'private'),
  visible_to uuid[] not null default '{}',
  eff_visibility public.visibility_level not null default 'gm',
  eff_visible_to uuid[] not null default '{}',
  eff_owner_user_id uuid,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  check (num_nonnulls(target_page_id, target_map_id, target_dungeon_id, target_board_id) = 1),
  check (target_page_id is null or target_page_id <> container_page_id),
  foreign key (container_page_id, world_id) references public.pages (id, world_id) on delete cascade,
  foreign key (target_page_id, world_id) references public.pages (id, world_id) on delete cascade,
  foreign key (target_dungeon_id, world_id) references public.dungeons (id, world_id) on delete cascade,
  foreign key (target_board_id, world_id) references public.boards (id, world_id) on delete cascade,
  unique (container_page_id, target_page_id),
  unique (container_page_id, target_map_id),
  unique (container_page_id, target_dungeon_id),
  unique (container_page_id, target_board_id)
);

create table public.board_nodes (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  board_id uuid not null,
  ref_page_id uuid,
  ref_map_id uuid, -- sin clave foránea: ver arriba
  ref_dungeon_id uuid,
  ref_board_id uuid,
  note text check (note is null or char_length(note) between 1 and 2000),
  x double precision not null check (x between -100000 and 100000),
  y double precision not null check (y between -100000 and 100000),
  visibility public.visibility_level check (visibility is not null and visibility <> 'private'),
  visible_to uuid[] not null default '{}',
  eff_visibility public.visibility_level not null default 'gm',
  eff_visible_to uuid[] not null default '{}',
  eff_owner_user_id uuid,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (id, board_id),
  -- una tarjeta O una nota suelta
  check (num_nonnulls(ref_page_id, ref_map_id, ref_dungeon_id, ref_board_id, note) = 1),
  check (ref_board_id is null or ref_board_id <> board_id),
  foreign key (board_id, world_id) references public.boards (id, world_id) on delete cascade,
  foreign key (ref_page_id, world_id) references public.pages (id, world_id) on delete cascade,
  foreign key (ref_dungeon_id, world_id) references public.dungeons (id, world_id) on delete cascade,
  foreign key (ref_board_id, world_id) references public.boards (id, world_id) on delete cascade,
  -- cada tarjeta, una vez por tablero
  unique (board_id, ref_page_id),
  unique (board_id, ref_map_id),
  unique (board_id, ref_dungeon_id),
  unique (board_id, ref_board_id)
);

create table public.board_edges (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  board_id uuid not null,
  from_node_id uuid not null,
  to_node_id uuid not null,
  label text not null default '' check (char_length(label) <= 60),
  color text not null default 'gold' check (color in (
    'gold', 'red', 'green', 'blue', 'purple', 'white', 'black', 'gray')),
  directed boolean not null default false,
  -- Para el árbol de relaciones: el vínculo de la plantilla («hijo», «pareja»…) y la punta en ambos
  -- extremos. Son datos de dibujo, no de seguridad: la visibilidad sigue siendo la de la conexión.
  type text check (type is null or char_length(type) between 1 and 30),
  both_ways boolean not null default false check (not both_ways or directed),
  visibility public.visibility_level not null default 'gm' check (visibility <> 'private'),
  visible_to uuid[] not null default '{}',
  eff_visibility public.visibility_level not null default 'gm',
  eff_visible_to uuid[] not null default '{}',
  eff_owner_user_id uuid,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  check (from_node_id <> to_node_id),
  foreign key (board_id, world_id) references public.boards (id, world_id) on delete cascade,
  -- las dos puntas son de ESTE tablero
  foreign key (from_node_id, board_id) references public.board_nodes (id, board_id) on delete cascade,
  foreign key (to_node_id, board_id) references public.board_nodes (id, board_id) on delete cascade
);

create index boards_world_idx on public.boards (world_id);
create index boards_visible_to_idx on public.boards using gin (visible_to);
create index anchors_world_idx on public.anchors (world_id);
create index anchors_container_idx on public.anchors (container_page_id, position);
create index anchors_target_page_idx on public.anchors (target_page_id) where target_page_id is not null;
create index anchors_visible_to_idx on public.anchors using gin (visible_to);
create index board_nodes_world_idx on public.board_nodes (world_id);
create index board_nodes_board_idx on public.board_nodes (board_id);
create index board_nodes_ref_page_idx on public.board_nodes (ref_page_id) where ref_page_id is not null;
create index board_nodes_visible_to_idx on public.board_nodes using gin (visible_to);
create index board_edges_world_idx on public.board_edges (world_id);
create index board_edges_board_idx on public.board_edges (board_id);
create index board_edges_from_idx on public.board_edges (from_node_id);
create index board_edges_to_idx on public.board_edges (to_node_id);
create index board_edges_visible_to_idx on public.board_edges using gin (visible_to);

create trigger boards_set_updated_at before update on public.boards
  for each row execute function public.set_updated_at();
create trigger boards_audit after insert or update or delete on public.boards
  for each row execute function public.audit_row();
create trigger anchors_audit after insert or update or delete on public.anchors
  for each row execute function public.audit_row();
create trigger board_nodes_audit after insert or update or delete on public.board_nodes
  for each row execute function public.audit_row();
create trigger board_edges_audit after insert or update or delete on public.board_edges
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- Al insertar: quién escribe, a qué apunta, topes y visibilidad por defecto
-- ---------------------------------------------------------------------------
-- DEFINER: valida contra tablas con RLS. El control de GM va PRIMERO (la política `with check` se
-- evalúa después de los disparadores): así nadie sondea qué existe por el mensaje de error.
-- Sin sesión (seed, migraciones) no se exige.
create function public.require_world_gm(p_world_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null
     and not coalesce(p_world_id = any (public.my_gm_world_ids()), false) then
    raise exception 'Solo el GM del mundo puede hacer esto' using errcode = '42501';
  end if;
end;
$$;

-- ¿La tarjeta (una sola de las cuatro) es de este mundo, se puede referenciar y existe?
create function public.card_exists(
  p_world_id uuid, p_page_id uuid, p_map_id uuid, p_dungeon_id uuid, p_board_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_page_id is not null then exists (
      select 1 from public.pages p where p.id = p_page_id and p.world_id = p_world_id
        and p.deleted_at is null and p.journal_participation_id is null)
    when p_map_id is not null then exists (
      select 1 from public.maps m where m.id = p_map_id and m.world_id = p_world_id)
    when p_dungeon_id is not null then exists (
      select 1 from public.dungeons d where d.id = p_dungeon_id and d.world_id = p_world_id)
    when p_board_id is not null then exists (
      select 1 from public.boards b where b.id = p_board_id and b.world_id = p_world_id
        and b.deleted_at is null)
    else false
  end;
$$;

create function public.boards_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_world_gm(new.world_id);
  perform pg_advisory_xact_lock(hashtextextended('boards:' || new.world_id::text, 0));
  if (select count(*) from public.boards b where b.world_id = new.world_id) >= 500 then
    raise exception 'Un mundo admite hasta 500 tableros' using errcode = '54000';
  end if;
  return new;
end;
$$;

create function public.anchors_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_container public.visibility_level;
begin
  perform public.require_world_gm(new.world_id);
  select p.eff_visibility into v_container from public.pages p
    where p.id = new.container_page_id and p.world_id = new.world_id
      and p.deleted_at is null and p.journal_participation_id is null;
  if v_container is null or not public.card_exists(new.world_id, new.target_page_id,
       new.target_map_id, new.target_dungeon_id, new.target_board_id) then
    raise exception 'Eso no se puede anclar acá' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('anchors:' || new.container_page_id::text, 0));
  if (select count(*) from public.anchors a where a.container_page_id = new.container_page_id) >= 100 then
    raise exception 'Una página admite hasta 100 anclas' using errcode = '54000';
  end if;
  if new.visibility is null then
    new.visibility := case when v_container = 'gm' then 'all' else 'gm' end;
  end if;
  return new;
end;
$$;

create function public.board_nodes_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_board public.visibility_level;
begin
  perform public.require_world_gm(new.world_id);
  select b.eff_visibility into v_board from public.boards b
    where b.id = new.board_id and b.world_id = new.world_id and b.deleted_at is null;
  if v_board is null or (new.note is null and not public.card_exists(new.world_id, new.ref_page_id,
       new.ref_map_id, new.ref_dungeon_id, new.ref_board_id)) then
    raise exception 'Eso no se puede poner en este tablero' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('board:' || new.board_id::text, 0));
  if (select count(*) from public.board_nodes n where n.board_id = new.board_id) >= 500 then
    raise exception 'Un tablero admite hasta 500 tarjetas y notas' using errcode = '54000';
  end if;
  if new.visibility is null then
    new.visibility := case when v_board = 'gm' then 'all' else 'gm' end;
  end if;
  return new;
end;
$$;

create function public.board_edges_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_world_gm(new.world_id);
  perform pg_advisory_xact_lock(hashtextextended('board:' || new.board_id::text, 0));
  if (select count(*) from public.board_edges e where e.board_id = new.board_id) >= 1000 then
    raise exception 'Un tablero admite hasta 1000 conexiones' using errcode = '54000';
  end if;
  return new;
end;
$$;

-- Visibilidad efectiva de las cuatro tablas. No cuelgan de nada: que además se vea el contenedor y
-- las dos puntas lo exigen las funciones de lectura.
create function public.board_items_compute_visibility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.visible_to := coalesce(array(select distinct unnest(new.visible_to)), '{}');
  if new.visibility = 'custom' then
    if not public.audiences_belong_to_world(new.world_id, new.visible_to) then
      raise exception 'Las audiencias deben ser campañas, partidas o personajes de este mundo'
        using errcode = '22023';
    end if;
    new.eff_visible_to := public.expand_audiences(new.world_id, new.visible_to);
  else
    new.visible_to := '{}';
    new.eff_visible_to := '{}';
  end if;
  new.eff_visibility := coalesce(new.visibility, 'gm');
  new.eff_owner_user_id := null;
  return new;
end;
$$;

-- Los disparadores del mismo momento corren por orden alfabético: `_a_` antes que `_b_`.
create trigger boards_a_before_insert before insert on public.boards
  for each row execute function public.boards_before_insert();
create trigger anchors_a_before_insert before insert on public.anchors
  for each row execute function public.anchors_before_insert();
create trigger board_nodes_a_before_insert before insert on public.board_nodes
  for each row execute function public.board_nodes_before_insert();
create trigger board_edges_a_before_insert before insert on public.board_edges
  for each row execute function public.board_edges_before_insert();

create trigger boards_b_compute_visibility before insert or update of visibility, visible_to on public.boards
  for each row execute function public.board_items_compute_visibility();
create trigger anchors_b_compute_visibility before insert or update of visibility, visible_to on public.anchors
  for each row execute function public.board_items_compute_visibility();
create trigger board_nodes_b_compute_visibility before insert or update of visibility, visible_to on public.board_nodes
  for each row execute function public.board_items_compute_visibility();
create trigger board_edges_b_compute_visibility before insert or update of visibility, visible_to on public.board_edges
  for each row execute function public.board_items_compute_visibility();

-- ---------------------------------------------------------------------------
-- Audiencias: alguien entra o sale de una partida, o se borra una audiencia
-- ---------------------------------------------------------------------------
create function public.refresh_boards_audience_expansion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.participations := coalesce(new, old);
  v_campaign uuid;
  v_keys uuid[];
begin
  select campaign_id into v_campaign from public.playthroughs where id = v_row.playthrough_id;
  v_keys := array[v_row.id, v_row.playthrough_id, v_row.character_id, v_campaign];
  update public.boards set visible_to = visible_to
    where world_id = v_row.world_id and visibility = 'custom' and visible_to && v_keys;
  update public.anchors set visible_to = visible_to
    where world_id = v_row.world_id and visibility = 'custom' and visible_to && v_keys;
  update public.board_nodes set visible_to = visible_to
    where world_id = v_row.world_id and visibility = 'custom' and visible_to && v_keys;
  update public.board_edges set visible_to = visible_to
    where world_id = v_row.world_id and visibility = 'custom' and visible_to && v_keys;
  return null;
end;
$$;

create trigger participations_after_change_refresh_boards
  after insert or delete on public.participations
  for each row execute function public.refresh_boards_audience_expansion();

-- Igual que en 20261216120000, más las cuatro tablas nuevas
create or replace function public.prune_deleted_audience()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.pages set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.blocks set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.property_definitions set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.page_property_values set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.infobox_images set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.links set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.timelines set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.timeline_events set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.boards set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.anchors set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.board_nodes set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.board_edges set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  return old;
end;
$$;

-- Igual que en 20261109120000, más los tableros en la papelera
create or replace function public.purge_expired_trash()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit timestamptz := now() - interval '30 days';
  v_count integer := 0;
  v_step integer;
begin
  delete from public.worlds where deleted_at < v_limit;
  get diagnostics v_step = row_count;
  v_count := v_count + v_step;

  delete from public.campaigns where deleted_at < v_limit;
  get diagnostics v_step = row_count;
  v_count := v_count + v_step;

  delete from public.playthroughs where deleted_at < v_limit;
  get diagnostics v_step = row_count;
  v_count := v_count + v_step;

  delete from public.boards where deleted_at < v_limit;
  get diagnostics v_step = row_count;
  v_count := v_count + v_step;

  delete from public.pages p
  where p.deleted_at < v_limit
    and not exists (
      select 1 from public.pages q where q.id = p.parent_id and q.deleted_at = p.deleted_at
    );
  get diagnostics v_step = row_count;
  return v_count + v_step;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS y permisos: todo solo del GM
-- ---------------------------------------------------------------------------
alter table public.boards enable row level security;
alter table public.anchors enable row level security;
alter table public.board_nodes enable row level security;
alter table public.board_edges enable row level security;

create policy boards_gm on public.boards for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy anchors_gm on public.anchors for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy board_nodes_gm on public.board_nodes for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy board_edges_gm on public.board_edges for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

revoke all on public.boards, public.anchors, public.board_nodes, public.board_edges
  from anon, authenticated;

grant select, delete on public.boards, public.anchors, public.board_nodes, public.board_edges
  to authenticated;

grant insert (id, world_id, kind, name, template, visibility, visible_to) on public.boards to authenticated;
grant update (name, template, visibility, visible_to, deleted_at) on public.boards to authenticated;

grant insert (id, world_id, container_page_id, target_page_id, target_map_id, target_dungeon_id,
              target_board_id, position, visibility, visible_to)
  on public.anchors to authenticated;
grant update (position, visibility, visible_to) on public.anchors to authenticated;

grant insert (id, world_id, board_id, ref_page_id, ref_map_id, ref_dungeon_id, ref_board_id, note,
              x, y, visibility, visible_to)
  on public.board_nodes to authenticated;
grant update (note, x, y, visibility, visible_to) on public.board_nodes to authenticated;

grant insert (id, world_id, board_id, from_node_id, to_node_id, label, color, directed, type,
              both_ways, visibility, visible_to)
  on public.board_edges to authenticated;
grant update (from_node_id, to_node_id, label, color, directed, type, both_ways, visibility,
              visible_to)
  on public.board_edges to authenticated;

revoke execute on function public.require_world_gm(uuid), public.card_exists(uuid, uuid, uuid, uuid, uuid),
  public.boards_before_insert(), public.anchors_before_insert(), public.board_nodes_before_insert(),
  public.board_edges_before_insert(), public.board_items_compute_visibility(),
  public.refresh_boards_audience_expansion()
  from public, anon, authenticated;

comment on table public.boards is 'Tableros (lienzo o árbol). Solo el GM lee las tablas; el resto, por get_board.';
comment on table public.anchors is 'Tarjetas ancladas a una página. Referencian, no copian.';

-- ---------------------------------------------------------------------------
-- Mover varios nodos a la vez
-- ---------------------------------------------------------------------------
-- `security invoker`: manda la RLS. Un tablero ajeno responde igual que uno inexistente.
create function public.move_board_nodes(p_board_id uuid, p_nodes jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not exists (select 1 from public.boards b where b.id = p_board_id and b.deleted_at is null) then
    raise exception 'Solo el GM del mundo puede mover tarjetas' using errcode = '42501';
  end if;
  update public.board_nodes n
    set x = m.x, y = m.y
    from jsonb_to_recordset(p_nodes) as m(id uuid, x double precision, y double precision)
    where n.id = m.id and n.board_id = p_board_id;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.move_board_nodes(uuid, jsonb) from public, anon;
grant execute on function public.move_board_nodes(uuid, jsonb) to authenticated;
