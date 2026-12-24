-- Atlas (M2): enlazar un lugar con su página, elegir quién lo ve y avisar en vivo. Plan: docs/PLAN-MAPAS.md.
--
--   * Solo el GM cambia una marca, y solo con estas funciones: las tablas del atlas siguen sin leerse ni escribirse directo.
--   * El aviso en vivo no trae datos: ni qué mapa, ni qué lugar. Le llega solo a quien le cambió algo que ve o veía; tocar
--     algo oculto, o mostrarlo a otra partida, no avisa.
--
-- Solo agrega. No cambia `maps` ni `map_fog` (ni columnas, ni permisos, ni disparadores), ni `can_read_asset`, ni ninguna
-- función existente. La versión anterior de la aplicación funciona igual con esto puesto. Volver atrás: borrar el
-- disparador `atlas_marks_after_update_announce`, las seis funciones y la tabla `atlas_events`.

-- ---------------------------------------------------------------------------
-- El aviso
-- ---------------------------------------------------------------------------
create table public.atlas_events (
  id bigint generated always as identity primary key,
  world_id uuid not null,
  user_id uuid not null, -- a quién le cambió algo
  created_at timestamptz not null default now()
);
create index atlas_events_created_idx on public.atlas_events (created_at);
comment on table public.atlas_events is
  'Avisos de que cambió lo que alguien ve en el atlas, solo para el tiempo real. Sin datos; se borran a la hora.';

alter table public.atlas_events enable row level security;
revoke all on public.atlas_events from anon, authenticated;
grant select on public.atlas_events to authenticated;
create policy atlas_events_select on public.atlas_events for select to authenticated
  using (user_id = (select auth.uid()) and world_id = any ((select public.my_world_ids())::uuid[]));
create policy no_ai on public.atlas_events as restrictive for all to authenticated
  using ((select not public.is_ai_request())) with check ((select not public.is_ai_request()));
alter publication supabase_realtime add table public.atlas_events;

-- Qué jugadores ven algo con esa visibilidad efectiva (la misma regla que scope_sees, para todos a la vez).
-- DEFINER: la usan las funciones de abajo; nadie la llama directo.
create function public.atlas_viewers(
  p_world_id uuid, p_visibility public.visibility_level, p_visible_to uuid[], p_owner uuid default null
)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id from public.world_members m
  where m.world_id = p_world_id and m.role <> 'gm'
    and (p_visibility = 'all'
      or (p_visibility = 'private' and p_owner = m.user_id)
      or (p_visibility = 'custom' and exists (
        select 1 from public.participations p join public.characters c on c.id = p.character_id
        where c.player_user_id = m.user_id and p.id = any (p_visible_to))));
$$;

-- DEFINER: la llama un disparador y tiene que alcanzar a todos los jugadores del mundo.
create function public.atlas_marks_announce()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Si solo cambió quién la ve, quien la veía y la sigue viendo no se entera de que se mostró a otros
  v_only_audience boolean := new.page_id is not distinct from old.page_id and new.name = old.name;
begin
  insert into public.atlas_events (world_id, user_id)
  select new.world_id, u.id
  from (
    select coalesce(a.id, b.id) as id
    from public.atlas_viewers(new.world_id, old.eff_visibility, old.eff_visible_to) as a(id)
    full join public.atlas_viewers(new.world_id, new.eff_visibility, new.eff_visible_to) as b(id) on b.id = a.id
    where not v_only_audience or a.id is null or b.id is null
  ) u
  -- y solo si ve algún mapa donde está
  where exists (
    select 1 from public.atlas_spots o join public.maps m on m.id = o.map_id
    where o.mark_id = new.id
      and u.id in (select public.atlas_viewers(m.world_id, m.eff_visibility, m.eff_visible_to, m.eff_owner_user_id)));
  delete from public.atlas_events where created_at < now() - interval '1 hour';
  return null;
end;
$$;
-- (una isla todavía no le llega a ningún jugador: avisar sería contar que existe)
create trigger atlas_marks_after_update_announce
  after update on public.atlas_marks
  for each row
  when (new.kind <> 'island'
    and (old.eff_visibility, old.eff_visible_to, old.page_id, old.name)
        is distinct from (new.eff_visibility, new.eff_visible_to, new.page_id, new.name))
  execute function public.atlas_marks_announce();

-- El GM acaba de mostrar un mapa del atlas: avisa a quienes ahora lo ven. Es aparte porque `maps` no lleva disparador.
-- DEFINER: las tablas no se leen directo.
create function public.announce_atlas_map(p_map_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_map record;
begin
  select m.world_id, m.eff_visibility, m.eff_visible_to, m.eff_owner_user_id into v_map
  from public.atlas_maps a join public.maps m on m.id = a.map_id
  where a.map_id = p_map_id;
  if v_map.world_id is null or not coalesce(v_map.world_id = any (public.my_gm_world_ids()), false) then
    raise exception 'Solo el GM cambia un atlas' using errcode = '42501';
  end if;
  insert into public.atlas_events (world_id, user_id)
  select v_map.world_id, u.id
  from public.atlas_viewers(v_map.world_id, v_map.eff_visibility, v_map.eff_visible_to, v_map.eff_owner_user_id) as u(id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Lo que el GM necesita para decidir (nada de esto llega a un jugador)
-- ---------------------------------------------------------------------------
-- ¿Lo ven todos los personajes de una partida? Sin personajes todavía, cuenta a quién se le mostró.
create function public.atlas_reaches(
  p_parts uuid[], p_scopes uuid[], p_eff_visibility public.visibility_level, p_eff_visible_to uuid[], p_visible_to uuid[]
)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_eff_visibility = 'all'
    or (p_eff_visibility = 'custom' and case when cardinality(p_parts) > 0 then p_parts <@ p_eff_visible_to
                                             else p_scopes && p_visible_to end);
$$;

-- Quién ve cada marca y cada mapa del atlas, y si ya los ve la partida que se está jugando (`seen`).
-- DEFINER: las tablas no se leen directo.
create function public.atlas_gm_info(p_world_id uuid, p_playthrough_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_parts uuid[];
  v_scopes uuid[];
begin
  if p_world_id is null or not coalesce(p_world_id = any (public.my_gm_world_ids()), false) then
    raise exception 'Solo el GM ve quién ve un atlas' using errcode = '42501';
  end if;
  select coalesce(array_agg(p.id), '{}') into v_parts
  from public.participations p where p.playthrough_id = p_playthrough_id and p.world_id = p_world_id;
  select array[t.id, t.campaign_id] into v_scopes
  from public.playthroughs t where t.id = p_playthrough_id and t.world_id = p_world_id;
  v_scopes := coalesce(v_scopes, '{}');

  return jsonb_build_object(
    'marks', (
      select coalesce(jsonb_object_agg(k.id, jsonb_build_object(
        'visibility', k.visibility, 'visibleTo', to_jsonb(k.visible_to),
        'seen', public.atlas_reaches(v_parts, v_scopes, k.eff_visibility, k.eff_visible_to, k.visible_to),
        -- null: sin página (o está en la papelera)
        'pageSeen', case when p.id is not null then
          public.atlas_reaches(v_parts, v_scopes, p.eff_visibility, p.eff_visible_to, p.visible_to) end)), '{}'::jsonb)
      from public.atlas_marks k
      left join public.pages p on p.id = k.page_id and p.deleted_at is null
      where k.world_id = p_world_id),
    'maps', (
      select coalesce(jsonb_object_agg(a.map_id, jsonb_build_object(
        'mark', a.mark_id, 'visibility', m.visibility, 'visibleTo', to_jsonb(m.visible_to),
        'seen', public.atlas_reaches(v_parts, v_scopes, m.eff_visibility, m.eff_visible_to, m.visible_to))), '{}'::jsonb)
      from public.atlas_maps a join public.maps m on m.id = a.map_id
      where a.world_id = p_world_id));
end;
$$;

-- ---------------------------------------------------------------------------
-- Cambiar una marca (solo el GM). Una que no existe responde igual que una ajena.
-- ---------------------------------------------------------------------------
-- DEFINER: las tablas no se escriben directo. Que las audiencias sean del mundo lo comprueba el disparador de la M1.
create function public.set_atlas_mark_audience(
  p_mark_id uuid, p_visibility public.visibility_level, p_visible_to uuid[] default '{}'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.atlas_marks set visibility = p_visibility, visible_to = coalesce(p_visible_to, '{}')
  where id = p_mark_id and world_id = any (public.my_gm_world_ids());
  if not found then
    raise exception 'Solo el GM cambia un atlas' using errcode = '42501';
  end if;
end;
$$;

-- Sin página (null) vuelve a mostrar su nombre. Una página de otro mundo la rechaza la clave foránea compuesta.
-- DEFINER: las tablas no se escriben directo.
create function public.link_atlas_mark(p_mark_id uuid, p_page_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.atlas_marks set page_id = p_page_id
  where id = p_mark_id and world_id = any (public.my_gm_world_ids());
  if not found then
    raise exception 'Solo el GM cambia un atlas' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function
  public.atlas_viewers(uuid, public.visibility_level, uuid[], uuid),
  public.atlas_marks_announce(),
  public.atlas_reaches(uuid[], uuid[], public.visibility_level, uuid[], uuid[]) from public, anon, authenticated;
revoke execute on function
  public.announce_atlas_map(uuid),
  public.atlas_gm_info(uuid, uuid),
  public.set_atlas_mark_audience(uuid, public.visibility_level, uuid[]),
  public.link_atlas_mark(uuid, uuid) from public, anon;
grant execute on function
  public.announce_atlas_map(uuid),
  public.atlas_gm_info(uuid, uuid),
  public.set_atlas_mark_audience(uuid, public.visibility_level, uuid[]),
  public.link_atlas_mark(uuid, uuid) to authenticated;
