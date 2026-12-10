-- F11b (línea de tiempo): líneas de tiempo del mundo, sus carriles y sus eventos.
--
-- La LÍNEA es raíz de visibilidad (como un mapa); el EVENTO es combine(línea, evento) recortado por su
-- expansión. La línea nace «todos» y los eventos nacen ocultos: un jugador solo recibe una línea si ve
-- algún evento en ella, y un carril solo si ve algún evento en él (los carriles no tienen visibilidad).
--
-- Los jugadores NO leen estas tablas (así no reciben el id de una página oculta): leen con list_timelines
-- y get_timeline, que respetan «ver como». Solo el GM lee y escribe las tablas.

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------
create table public.timelines (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  calendar_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  position text not null default 'a0' collate "C",
  visibility public.visibility_level not null default 'all' check (visibility <> 'private'),
  visible_to uuid[] not null default '{}',
  eff_visibility public.visibility_level not null default 'gm',
  eff_visible_to uuid[] not null default '{}',
  eff_owner_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, world_id),
  -- "no action" (no "restrict"): al purgar el mundo se comprueba cuando la línea ya se fue
  foreign key (calendar_id, world_id) references public.calendars (id, world_id) on delete no action
);

create table public.timeline_lanes (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  timeline_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 60),
  color text not null check (color in ('plata', 'rojo', 'azul', 'verde', 'violeta', 'dorado')),
  position text not null default 'a0' collate "C",
  unique (id, timeline_id),
  foreign key (timeline_id, world_id) references public.timelines (id, world_id) on delete cascade
);

create table public.timeline_events (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  timeline_id uuid not null,
  lane_id uuid, -- opcional: de esa misma línea
  title text not null check (length(btrim(title)) between 1 and 120),
  summary text not null default '' check (char_length(summary) <= 500),
  page_id uuid,
  start_day bigint not null check (abs(start_day) <= 1000000000000),
  end_day bigint check (abs(end_day) <= 1000000000000),
  precision text not null check (precision in ('year', 'month', 'day')),
  expansion_id uuid,
  visibility public.visibility_level not null default 'gm' check (visibility <> 'private'),
  visible_to uuid[] not null default '{}',
  eff_visibility public.visibility_level not null default 'gm',
  eff_visible_to uuid[] not null default '{}',
  eff_owner_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_day >= start_day),
  foreign key (timeline_id, world_id) references public.timelines (id, world_id) on delete cascade,
  foreign key (lane_id, timeline_id) references public.timeline_lanes (id, timeline_id)
    on delete set null (lane_id),
  foreign key (page_id, world_id) references public.pages (id, world_id) on delete set null (page_id),
  foreign key (expansion_id, world_id) references public.expansions (id, world_id)
    on delete set null (expansion_id)
);

create index timelines_world_idx on public.timelines (world_id);
create index timelines_calendar_idx on public.timelines (calendar_id);
create index timelines_visible_to_idx on public.timelines using gin (visible_to);
create index timeline_lanes_timeline_idx on public.timeline_lanes (timeline_id, position);
create index timeline_events_timeline_idx on public.timeline_events (timeline_id, start_day);
create index timeline_events_lane_idx on public.timeline_events (lane_id) where lane_id is not null;
create index timeline_events_page_idx on public.timeline_events (page_id) where page_id is not null;
create index timeline_events_expansion_idx on public.timeline_events (expansion_id) where expansion_id is not null;
create index timeline_events_visible_to_idx on public.timeline_events using gin (visible_to);

create trigger timelines_set_updated_at before update on public.timelines
  for each row execute function public.set_updated_at();
create trigger timeline_events_set_updated_at before update on public.timeline_events
  for each row execute function public.set_updated_at();
create trigger timelines_audit after insert or update or delete on public.timelines
  for each row execute function public.audit_row();
create trigger timeline_lanes_audit after insert or update or delete on public.timeline_lanes
  for each row execute function public.audit_row();
create trigger timeline_events_audit after insert or update or delete on public.timeline_events
  for each row execute function public.audit_row();

comment on table public.timelines is
  'Líneas de tiempo del mundo (F11b). Raíz de visibilidad. Los jugadores leen solo con get_timeline.';

-- audit_row, igual que en 20261109120000, salvo que un evento no queda en el historial de la página enlazada: sus
-- cambios (y los recálculos de visibilidad) la marcarían «sin guardar» y compactar un punto podría borrarlos.
create or replace function public.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_row_id text;
  v_world uuid;
  v_page uuid;
  v_actor uuid := (select auth.uid());
  v_batch uuid;
  v_via text := 'web';
  v_header text;
  v_existing bigint;
  v_key text;
begin
  -- Clave de la fila
  if tg_nargs = 0 then
    v_row_id := v_row ->> 'id';
  else
    v_row_id := '';
    foreach v_key in array tg_argv loop
      v_row_id := v_row_id || case when v_row_id = '' then '' else ':' end || coalesce(v_row ->> v_key, '');
    end loop;
  end if;

  -- Mundo (las tablas de contenido tienen world_id; en worlds es su propio id)
  v_world := case
    when tg_table_name = 'worlds' then (v_row ->> 'id')::uuid
    else nullif(v_row ->> 'world_id', '')::uuid
  end;
  -- Página (para el historial de cada página)
  v_page := case
    when tg_table_name = 'pages' then (v_row ->> 'id')::uuid
    -- F11b: el enlace de un evento no es contenido de la página (no la deja «sin guardar»)
    when tg_table_name = 'timeline_events' then null
    else nullif(v_row ->> 'page_id', '')::uuid
  end;

  -- FP.3: al borrar un mundo de verdad, sus filas se van en cascada y el mundo ya no
  -- existe. Su historial se borra con él, así que no hay nada que anotar.
  if tg_op = 'DELETE' and v_world is not null
     and not exists (select 1 from public.worlds w where w.id = v_world) then
    return null;
  end if;

  -- Lote: solo se acepta si existe y es del mismo usuario (la cabecera se puede falsificar)
  v_header := nullif(current_setting('request.headers', true), '')::json ->> 'x-batch-id';
  if v_header is not null and v_header ~ '^[0-9a-f-]{36}$' then
    select b.id, b.via into v_batch, v_via
    from public.change_batches b
    where b.id = v_header::uuid and b.actor_user_id is not distinct from v_actor;
    v_via := coalesce(v_via, 'web');
  end if;

  -- AUDIT-08: dentro de un mismo lote, varios cambios seguidos a la misma fila
  -- se juntan en una sola entrada (primer "antes", último "después").
  if tg_op = 'UPDATE' and v_batch is not null then
    select a.id into v_existing
    from public.audit_log a
    where a.batch_id = v_batch and a.table_name = tg_table_name and a.row_id = v_row_id
      and a.op in ('insert', 'update')
    order by a.id desc
    limit 1;
    if v_existing is not null then
      update public.audit_log set new_row = v_new, at = now() where id = v_existing;
      return null;
    end if;
  end if;

  insert into public.audit_log
    (world_id, page_id, batch_id, actor_user_id, via, table_name, row_id, op, old_row, new_row)
  values
    (v_world, v_page, v_batch, v_actor, v_via, tg_table_name, v_row_id, lower(tg_op), v_old, v_new);
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Visibilidad efectiva
-- ---------------------------------------------------------------------------

-- Línea: raíz, como un mapa (sin expansión)
create function public.timelines_compute_visibility()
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
        using errcode = '23514';
    end if;
    new.eff_visibility := 'custom';
    new.eff_visible_to := public.expand_audiences(new.world_id, new.visible_to);
  else
    new.visible_to := '{}';
    new.eff_visibility := new.visibility;
    new.eff_visible_to := '{}';
  end if;
  new.eff_owner_user_id := null;
  return new;
end;
$$;

create trigger timelines_before_write_compute_visibility
  before insert or update of visibility, visible_to on public.timelines
  for each row execute function public.timelines_compute_visibility();

-- Evento: combine(línea, propia) y después, recortado por su expansión
create function public.timeline_events_compute_visibility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent record;
  v_child_to uuid[] := '{}';
  v_result record;
  v_limited record;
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

  select t.eff_visibility as vis, t.eff_visible_to as vis_to, t.eff_owner_user_id as owner
  into v_parent from public.timelines t where t.id = new.timeline_id;

  select * into v_result
  from public.combine_visibility(v_parent.vis, v_parent.vis_to, v_parent.owner,
                                 new.visibility, v_child_to);
  new.eff_visibility := v_result.visibility;
  new.eff_visible_to := v_result.visible_to;
  new.eff_owner_user_id := v_result.owner_user_id;

  -- el contenido de una expansión solo existe donde está activa (EXP-02)
  if new.expansion_id is not null then
    select * into v_limited
    from public.limit_to_expansion(new.expansion_id, new.eff_visibility, new.eff_visible_to);
    new.eff_visibility := v_limited.eff_visibility;
    new.eff_visible_to := v_limited.eff_visible_to;
  end if;
  return new;
end;
$$;

create trigger timeline_events_before_write_compute_visibility
  before insert or update of visibility, visible_to, expansion_id, timeline_id on public.timeline_events
  for each row execute function public.timeline_events_compute_visibility();

create function public.timelines_cascade_visibility()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.timeline_events set visibility = visibility where timeline_id = new.id;
  return null;
end;
$$;

create trigger timelines_after_update_cascade
  after update on public.timelines
  for each row
  when (old.eff_visibility is distinct from new.eff_visibility
        or old.eff_visible_to is distinct from new.eff_visible_to
        or old.eff_owner_user_id is distinct from new.eff_owner_user_id)
  execute function public.timelines_cascade_visibility();

-- Alguien entra o sale de una partida: re-expandir lo revelado a su partida, campaña o personaje
create function public.refresh_timelines_audience_expansion()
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
  update public.timelines set visible_to = visible_to
    where world_id = v_row.world_id and visibility = 'custom' and visible_to && v_keys;
  update public.timeline_events set visible_to = visible_to
    where world_id = v_row.world_id and visibility = 'custom' and visible_to && v_keys;
  return null;
end;
$$;

create trigger participations_after_change_refresh_timelines
  after insert or delete on public.participations
  for each row execute function public.refresh_timelines_audience_expansion();

-- Activar o desactivar una expansión recalcula también sus eventos
create or replace function public.refresh_expansion(p_expansion_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.pages set visibility = visibility where expansion_id = p_expansion_id;
  update public.property_definitions set visibility = visibility where expansion_id = p_expansion_id;
  update public.maps set visibility = visibility where expansion_id = p_expansion_id;
  update public.timeline_events set visibility = visibility where expansion_id = p_expansion_id;
$$;

-- ---------------------------------------------------------------------------
-- Límites (se bloquea la fila padre: dos altas a la vez no se cuelan)
-- ---------------------------------------------------------------------------
create function public.timelines_check_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.worlds w where w.id = new.world_id for no key update;
  if (select count(*) from public.timelines t where t.world_id = new.world_id) >= 20 then
    raise exception 'Un mundo tiene como máximo 20 líneas de tiempo' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger timelines_before_insert_check_limit
  before insert on public.timelines
  for each row execute function public.timelines_check_limit();

create function public.timeline_lanes_check_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.timelines t where t.id = new.timeline_id for no key update;
  if (select count(*) from public.timeline_lanes l where l.timeline_id = new.timeline_id) >= 30 then
    raise exception 'Una línea de tiempo tiene como máximo 30 carriles' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger timeline_lanes_before_insert_check_limit
  before insert on public.timeline_lanes
  for each row execute function public.timeline_lanes_check_limit();

create function public.timeline_events_check_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.timelines t where t.id = new.timeline_id for no key update;
  if (select count(*) from public.timeline_events e where e.timeline_id = new.timeline_id) >= 2000 then
    raise exception 'Una línea de tiempo tiene como máximo 2000 eventos' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger timeline_events_before_insert_check_limit
  before insert on public.timeline_events
  for each row execute function public.timeline_events_check_limit();

-- ── Un calendario usado por una línea de tiempo tampoco se borra ──
create or replace function public.calendars_check_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.worlds w where w.id = old.world_id)
     and (exists (select 1 from public.property_definitions d
                  where d.world_id = old.world_id and d.config ->> 'calendar_id' = old.id::text)
          or exists (select 1 from public.templates t
                     where t.world_id = old.world_id and strpos(t.infobox::text, old.id::text) > 0)
          or exists (select 1 from public.timelines tl where tl.calendar_id = old.id)) then
    raise exception 'Ese calendario está en uso en alguna propiedad, plantilla o línea de tiempo'
      using errcode = '23503';
  end if;
  return old;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS y permisos: solo el GM del mundo lee y escribe las tablas
-- ---------------------------------------------------------------------------
alter table public.timelines enable row level security;
alter table public.timeline_lanes enable row level security;
alter table public.timeline_events enable row level security;

create policy timelines_gm on public.timelines for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy timeline_lanes_gm on public.timeline_lanes for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy timeline_events_gm on public.timeline_events for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

revoke all on public.timelines, public.timeline_lanes, public.timeline_events from public, anon, authenticated;
grant select, delete on public.timelines, public.timeline_lanes, public.timeline_events to authenticated;

grant insert (id, world_id, calendar_id, name, description, position, visibility, visible_to)
  on public.timelines to authenticated;
grant update (calendar_id, name, description, position, visibility, visible_to)
  on public.timelines to authenticated;
grant insert (id, world_id, timeline_id, name, color, position) on public.timeline_lanes to authenticated;
grant update (name, color, position) on public.timeline_lanes to authenticated;
grant insert (id, world_id, timeline_id, lane_id, title, summary, page_id, start_day, end_day, precision,
              expansion_id, visibility, visible_to)
  on public.timeline_events to authenticated;
grant update (lane_id, title, summary, page_id, start_day, end_day, precision, expansion_id, visibility, visible_to)
  on public.timeline_events to authenticated;

-- ---------------------------------------------------------------------------
-- Leer
-- ---------------------------------------------------------------------------

-- can_see para quien NO actúa como GM, con sus participaciones ya calculadas: así se calculan una vez por
-- consulta y no una vez por fila (can_see, con 2000 eventos, tarda segundos).
create function public.timeline_sees(
  p_visibility public.visibility_level,
  p_visible_to uuid[],
  p_owner uuid,
  p_parts uuid[],
  p_user uuid
)
returns boolean
language sql
immutable
as $$
  select p_visibility = 'all'
    or (p_visibility = 'custom' and p_visible_to && p_parts)
    or coalesce(p_visibility = 'private' and p_owner = p_user, false);
$$;

create function public.list_timelines(p_world_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_is_gm boolean;
  v_parts uuid[] := '{}';
  v_user uuid;
  v_result jsonb;
begin
  perform public.apply_view_as(p_world_id, p_as_participation);
  if p_world_id is null or not (p_world_id = any (public.my_world_ids())) then
    return '[]';
  end if;
  v_is_gm := public.acts_as_gm(p_world_id);
  if not v_is_gm then
    if p_world_id = any (public.my_gm_world_ids()) then -- el GM «viendo como»
      v_parts := public.view_as_parts(p_world_id);
      v_user := public.view_as_user(p_world_id);
    else
      v_parts := public.my_participation_ids();
      v_user := (select auth.uid());
    end if;
  end if;

  select coalesce(jsonb_agg(
           jsonb_build_object('id', t.id, 'name', t.name, 'description', t.description,
                              'calendarId', t.calendar_id, 'position', t.position)
           || case when v_is_gm
                   then jsonb_build_object('visibility', t.visibility, 'visibleTo', to_jsonb(t.visible_to))
                   else '{}'::jsonb end
           order by t.position, t.name, t.id), '[]')
  into v_result
  from public.timelines t
  where t.world_id = p_world_id
    and (v_is_gm or (
      public.timeline_sees(t.eff_visibility, t.eff_visible_to, t.eff_owner_user_id, v_parts, v_user)
      and exists (select 1 from public.timeline_events e
                  where e.timeline_id = t.id
                    and public.timeline_sees(e.eff_visibility, e.eff_visible_to, e.eff_owner_user_id,
                                             v_parts, v_user))));
  return v_result;
end;
$$;

create function public.get_timeline(p_timeline_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_line public.timelines;
  v_is_gm boolean;
  v_parts uuid[] := '{}';
  v_user uuid;
  v_events jsonb;
  v_lanes jsonb;
begin
  select * into v_line from public.timelines t where t.id = p_timeline_id;
  if v_line.id is null then
    return null;
  end if;
  perform public.apply_view_as(v_line.world_id, p_as_participation);
  if not (v_line.world_id = any (public.my_world_ids())) then
    return null;
  end if;
  v_is_gm := public.acts_as_gm(v_line.world_id);
  if not v_is_gm then
    if v_line.world_id = any (public.my_gm_world_ids()) then -- el GM «viendo como»
      v_parts := public.view_as_parts(v_line.world_id);
      v_user := public.view_as_user(v_line.world_id);
    else
      v_parts := public.my_participation_ids();
      v_user := (select auth.uid());
    end if;
    if not public.timeline_sees(v_line.eff_visibility, v_line.eff_visible_to, v_line.eff_owner_user_id,
                                v_parts, v_user) then
      return null;
    end if;
  end if;

  select coalesce(jsonb_agg(
           jsonb_build_object(
             'id', e.id, 'laneId', e.lane_id, 'title', e.title, 'summary', e.summary,
             'startDay', e.start_day, 'endDay', e.end_day, 'precision', e.precision,
             -- de una página que no se ve no viajan ni el id ni el título
             'page', case
               when p.id is null or p.deleted_at is not null then null
               when v_is_gm or public.timeline_sees(p.eff_visibility, p.eff_visible_to, p.owner_user_id,
                                                    v_parts, v_user)
                 then jsonb_build_object('id', p.id, 'title', p.title, 'icon', p.icon)
               else jsonb_build_object('hidden', true)
             end)
           || case when v_is_gm
                   then jsonb_build_object('visibility', e.visibility, 'visibleTo', to_jsonb(e.visible_to),
                                           'expansionId', e.expansion_id)
                   else '{}'::jsonb end
           order by e.start_day, e.created_at, e.title, e.id), '[]')
  into v_events
  from public.timeline_events e
  left join public.pages p on p.id = e.page_id
  where e.timeline_id = p_timeline_id
    and (v_is_gm or public.timeline_sees(e.eff_visibility, e.eff_visible_to, e.eff_owner_user_id,
                                         v_parts, v_user));

  -- un jugador solo recibe una línea si ve algún evento en ella
  if not v_is_gm and v_events = '[]'::jsonb then
    return null;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'color', l.color,
                                               'position', l.position)
           order by l.position, l.name, l.id), '[]')
  into v_lanes
  from public.timeline_lanes l
  where l.timeline_id = p_timeline_id
    and (v_is_gm or l.id in (select (x ->> 'laneId')::uuid from jsonb_array_elements(v_events) x));

  return jsonb_build_object(
    'timeline', jsonb_build_object('id', v_line.id, 'name', v_line.name, 'description', v_line.description,
                                   'calendarId', v_line.calendar_id, 'position', v_line.position)
                || case when v_is_gm
                        then jsonb_build_object('visibility', v_line.visibility,
                                                'visibleTo', to_jsonb(v_line.visible_to))
                        else '{}'::jsonb end,
    'lanes', v_lanes,
    'events', v_events);
end;
$$;

revoke all on function public.timelines_compute_visibility(), public.timeline_events_compute_visibility(),
  public.timelines_cascade_visibility(), public.refresh_timelines_audience_expansion(),
  public.timelines_check_limit(), public.timeline_lanes_check_limit(), public.timeline_events_check_limit(),
  public.timeline_sees(public.visibility_level, uuid[], uuid, uuid[], uuid)
  from public, anon, authenticated;
revoke all on function public.list_timelines(uuid, uuid), public.get_timeline(uuid, uuid) from public, anon;
grant execute on function public.list_timelines(uuid, uuid), public.get_timeline(uuid, uuid) to authenticated;
