-- F11c (partidas en la línea de tiempo): un evento es historia común (playthrough_id nulo) o de UNA partida.
--
-- Un jugador recibe un evento común si lo ve por su visibilidad de siempre, y un evento de partida si además
-- participa en esa partida. Los eventos de una partida o campaña en la papelera no se entregan (ni al GM).
-- El inicio de cada campaña (campaigns.start_day) y el «hoy» de cada partida (playthroughs.current_day) ya
-- existían vacíos desde la F1: un jugador solo recibe los de sus campañas y partidas.
-- Los jugadores siguen sin leer las tablas: solo list_timelines, get_timeline y get_page_playthrough_events.

-- ---------------------------------------------------------------------------
-- Columnas
-- ---------------------------------------------------------------------------
alter table public.timeline_events add column playthrough_id uuid;
alter table public.timeline_events add column copy_group uuid;
alter table public.timeline_events add constraint timeline_events_playthrough_fk
  foreign key (playthrough_id, world_id) references public.playthroughs (id, world_id) on delete cascade;
create index timeline_events_playthrough_idx on public.timeline_events (playthrough_id) where playthrough_id is not null;
create index timeline_events_copy_group_idx on public.timeline_events (copy_group) where copy_group is not null;

-- El GM elige la partida al crear o editar (la RLS ya lo limita al GM del mundo); copy_group solo lo escriben
-- las funciones de abajo.
grant insert (playthrough_id) on public.timeline_events to authenticated;
grant update (playthrough_id) on public.timeline_events to authenticated;

-- ---------------------------------------------------------------------------
-- Alcance: ¿este evento le corresponde a quien llama?
-- ---------------------------------------------------------------------------
-- Común: siempre (su visibilidad se mira aparte). De partida: la partida y su campaña no están en la papelera
-- y, salvo para el GM, alguna participación de p_parts es de esa partida.
create function public.timeline_event_in_scope(p_playthrough_id uuid, p_parts uuid[], p_is_gm boolean)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_playthrough_id is null
    or exists (
      select 1
      from public.playthroughs pt
      join public.campaigns c on c.id = pt.campaign_id
      where pt.id = p_playthrough_id
        and pt.deleted_at is null
        and c.deleted_at is null
        and (p_is_gm or exists (select 1 from public.participations pa
                                where pa.playthrough_id = pt.id and pa.id = any (p_parts))));
$$;

-- ---------------------------------------------------------------------------
-- Escribir (solo el GM; estilo de errores de save_calendar)
-- ---------------------------------------------------------------------------
create function public.set_campaign_start(p_campaign_id uuid, p_day bigint)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_world uuid;
begin
  select c.world_id into v_world from public.campaigns c where c.id = p_campaign_id and c.deleted_at is null;
  if v_world is null then
    raise exception 'Esa campaña no existe' using errcode = '22023';
  end if;
  if not (v_world = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM marca el inicio de una campaña' using errcode = '42501';
  end if;
  if p_day is not null and abs(p_day) > 1000000000000 then
    raise exception 'Ese día está fuera de rango' using errcode = '23514';
  end if;
  update public.campaigns set start_day = p_day where id = p_campaign_id;
end;
$$;

create function public.set_playthrough_today(p_playthrough_id uuid, p_day bigint)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_world uuid;
begin
  select pt.world_id into v_world from public.playthroughs pt where pt.id = p_playthrough_id and pt.deleted_at is null;
  if v_world is null then
    raise exception 'Esa partida no existe' using errcode = '22023';
  end if;
  if not (v_world = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM mueve el hoy de una partida' using errcode = '42501';
  end if;
  if p_day is not null and abs(p_day) > 1000000000000 then
    raise exception 'Ese día está fuera de rango' using errcode = '23514';
  end if;
  update public.playthroughs set current_day = p_day where id = p_playthrough_id;
end;
$$;

-- Una copia por partida, todo o nada (es una sola función: si algo falla, no queda ninguna). El original y las
-- copias comparten copy_group. Cada copia después se edita sola. Los triggers recalculan la visibilidad efectiva
-- y el de límites cuenta las copias (2000 por línea).
create function public.copy_event_to_playthroughs(p_event_id uuid, p_playthrough_ids uuid[])
returns uuid[]
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_event public.timeline_events;
  v_ids uuid[] := coalesce(array(select distinct x from unnest(p_playthrough_ids) x where x is not null), '{}');
  v_group uuid;
  v_new uuid[] := '{}';
  v_pt uuid;
  v_id uuid;
begin
  select * into v_event from public.timeline_events e where e.id = p_event_id;
  if v_event.id is null then
    raise exception 'Ese evento no existe' using errcode = '22023';
  end if;
  if not (v_event.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM copia eventos' using errcode = '42501';
  end if;
  if cardinality(v_ids) = 0 then
    raise exception 'Elegí al menos una partida' using errcode = '22023';
  end if;
  if (select count(*) from public.playthroughs pt
      join public.campaigns c on c.id = pt.campaign_id
      where pt.id = any (v_ids) and pt.world_id = v_event.world_id
        and pt.deleted_at is null and c.deleted_at is null)
     <> cardinality(v_ids) then
    raise exception 'Esas partidas no son de este mundo' using errcode = '22023';
  end if;
  if v_event.playthrough_id = any (v_ids) then
    raise exception 'El evento ya es de una de esas partidas' using errcode = '22023';
  end if;

  v_group := coalesce(v_event.copy_group, gen_random_uuid());
  update public.timeline_events set copy_group = v_group where id = v_event.id;

  foreach v_pt in array v_ids loop
    insert into public.timeline_events
      (world_id, timeline_id, lane_id, title, summary, page_id, start_day, end_day, precision, expansion_id,
       visibility, visible_to, playthrough_id, copy_group)
    values
      (v_event.world_id, v_event.timeline_id, v_event.lane_id, v_event.title, v_event.summary, v_event.page_id,
       v_event.start_day, v_event.end_day, v_event.precision, v_event.expansion_id,
       v_event.visibility, v_event.visible_to, v_pt, v_group)
    returning id into v_id;
    v_new := v_new || v_id;
  end loop;
  return v_new;
end;
$$;

-- Pasa ESE evento a historia común (las otras copias no se tocan) y devuelve cuántas copias quedan.
create function public.make_event_common(p_event_id uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_event public.timeline_events;
  v_left integer := 0;
begin
  select * into v_event from public.timeline_events e where e.id = p_event_id;
  if v_event.id is null then
    raise exception 'Ese evento no existe' using errcode = '22023';
  end if;
  if not (v_event.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM convierte eventos en historia común' using errcode = '42501';
  end if;
  if v_event.copy_group is not null then
    select count(*)::int into v_left from public.timeline_events e
    where e.copy_group = v_event.copy_group and e.id <> v_event.id;
  end if;
  update public.timeline_events set playthrough_id = null, copy_group = null where id = v_event.id;
  return v_left;
end;
$$;

-- ---------------------------------------------------------------------------
-- Leer
-- ---------------------------------------------------------------------------
create or replace function public.list_timelines(p_world_id uuid, p_as_participation uuid default null)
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
                                             v_parts, v_user)
                    and public.timeline_event_in_scope(e.playthrough_id, v_parts, false))));
  return v_result;
end;
$$;

create or replace function public.get_timeline(p_timeline_id uuid, p_as_participation uuid default null)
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
  v_campaigns jsonb;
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
             'playthroughId', e.playthrough_id, 'playthroughName', pt.name,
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
                                           'expansionId', e.expansion_id, 'copyGroup', e.copy_group)
                   else '{}'::jsonb end
           order by e.start_day, e.created_at, e.title, e.id), '[]')
  into v_events
  from public.timeline_events e
  left join public.pages p on p.id = e.page_id
  left join public.playthroughs pt on pt.id = e.playthrough_id
  where e.timeline_id = p_timeline_id
    and public.timeline_event_in_scope(e.playthrough_id, v_parts, v_is_gm)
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

  -- campañas con su inicio y partidas con su «hoy»: el GM, todas; un jugador, solo en las que participa
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.id, 'name', c.name, 'startDay', c.start_day,
           'playthroughs', (
             select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'name', q.name, 'currentDay', q.current_day)
                                       order by q.name, q.id), '[]')
             from public.playthroughs q
             where q.campaign_id = c.id and q.deleted_at is null
               and (v_is_gm or exists (select 1 from public.participations pa
                                       where pa.playthrough_id = q.id and pa.id = any (v_parts)))))
         order by c.position, c.name, c.id), '[]')
  into v_campaigns
  from public.campaigns c
  where c.world_id = v_line.world_id and c.deleted_at is null
    and (v_is_gm or exists (select 1 from public.playthroughs q
                            join public.participations pa on pa.playthrough_id = q.id
                            where q.campaign_id = c.id and q.deleted_at is null and pa.id = any (v_parts)));

  return jsonb_build_object(
    'timeline', jsonb_build_object('id', v_line.id, 'name', v_line.name, 'description', v_line.description,
                                   'calendarId', v_line.calendar_id, 'position', v_line.position)
                || case when v_is_gm
                        then jsonb_build_object('visibility', v_line.visibility,
                                                'visibleTo', to_jsonb(v_line.visible_to))
                        else '{}'::jsonb end,
    'lanes', v_lanes,
    'events', v_events,
    'campaigns', v_campaigns);
end;
$$;

-- «En tu partida…»: los eventos de partida con esa página enlazada. Un jugador recibe los de sus partidas; el GM
-- sin «ver como», los de todas (con el nombre de la partida). Si la página no se ve, nada.
create function public.get_page_playthrough_events(p_page_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_page public.pages;
  v_is_gm boolean;
  v_parts uuid[] := '{}';
  v_user uuid;
  v_result jsonb;
begin
  select * into v_page from public.pages p where p.id = p_page_id;
  if v_page.id is null then
    return '[]';
  end if;
  perform public.apply_view_as(v_page.world_id, p_as_participation);
  if not (v_page.world_id = any (public.my_world_ids())) or v_page.deleted_at is not null then
    return '[]';
  end if;
  v_is_gm := public.acts_as_gm(v_page.world_id);
  if not v_is_gm then
    if v_page.world_id = any (public.my_gm_world_ids()) then -- el GM «viendo como»
      v_parts := public.view_as_parts(v_page.world_id);
      v_user := public.view_as_user(v_page.world_id);
    else
      v_parts := public.my_participation_ids();
      v_user := (select auth.uid());
    end if;
    if not public.timeline_sees(v_page.eff_visibility, v_page.eff_visible_to, v_page.owner_user_id,
                                v_parts, v_user) then
      return '[]';
    end if;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', e.id, 'timelineId', e.timeline_id, 'calendarId', t.calendar_id, 'title', e.title,
           'summary', e.summary, 'startDay', e.start_day, 'endDay', e.end_day, 'precision', e.precision,
           'playthroughId', e.playthrough_id, 'playthroughName', pt.name)
         order by e.start_day, e.created_at, e.title, e.id), '[]')
  into v_result
  from public.timeline_events e
  join public.timelines t on t.id = e.timeline_id
  join public.playthroughs pt on pt.id = e.playthrough_id
  where e.page_id = p_page_id
    and e.world_id = v_page.world_id
    and public.timeline_event_in_scope(e.playthrough_id, v_parts, v_is_gm)
    and (v_is_gm or (public.timeline_sees(t.eff_visibility, t.eff_visible_to, t.eff_owner_user_id, v_parts, v_user)
                     and public.timeline_sees(e.eff_visibility, e.eff_visible_to, e.eff_owner_user_id,
                                              v_parts, v_user)));
  return v_result;
end;
$$;

revoke all on function public.timeline_event_in_scope(uuid, uuid[], boolean) from public, anon, authenticated;
revoke all on function public.set_campaign_start(uuid, bigint), public.set_playthrough_today(uuid, bigint),
  public.copy_event_to_playthroughs(uuid, uuid[]), public.make_event_common(uuid),
  public.get_page_playthrough_events(uuid, uuid) from public, anon;
grant execute on function public.set_campaign_start(uuid, bigint), public.set_playthrough_today(uuid, bigint),
  public.copy_event_to_playthroughs(uuid, uuid[]), public.make_event_common(uuid),
  public.get_page_playthrough_events(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Escrituras directas del GM: la partida de un evento tiene que estar viva, y cambiarla rompe el grupo de copias
-- ---------------------------------------------------------------------------
create function public.timeline_events_check_playthrough()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.playthrough_id is not null
     and (tg_op = 'INSERT' or new.playthrough_id is distinct from old.playthrough_id)
     and not exists (select 1 from public.playthroughs pt
                     join public.campaigns c on c.id = pt.campaign_id
                     where pt.id = new.playthrough_id and pt.deleted_at is null and c.deleted_at is null) then
    raise exception 'Esa partida no está disponible' using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' and new.playthrough_id is distinct from old.playthrough_id then
    new.copy_group := null;
  end if;
  return new;
end;
$$;
create trigger timeline_events_before_write_check_playthrough
  before insert or update of playthrough_id on public.timeline_events
  for each row execute function public.timeline_events_check_playthrough();
revoke all on function public.timeline_events_check_playthrough() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- player_event (pedidos desde un evento): un evento de otra partida es «no existe»
-- ---------------------------------------------------------------------------
create or replace function public.player_event(p_event_id uuid)
returns public.timeline_events
language sql
stable
security definer
set search_path = ''
as $$
  select e
  from public.timeline_events e
  join public.timelines t on t.id = e.timeline_id
  cross join (select public.my_participation_ids()::uuid[] as parts, (select auth.uid()) as usr) me
  where e.id = p_event_id
    and e.world_id = any (public.my_world_ids())
    and public.timeline_sees(t.eff_visibility, t.eff_visible_to, t.eff_owner_user_id, me.parts, me.usr)
    and public.timeline_sees(e.eff_visibility, e.eff_visible_to, e.eff_owner_user_id, me.parts, me.usr)
    and public.timeline_event_in_scope(e.playthrough_id, me.parts, false);
$$;

-- ---------------------------------------------------------------------------
-- Secreto: nadie lee start_day ni current_day directo (la RLS es por fila, no por columna). El GM los lee con
-- get_timeline (campaigns); el jugador, solo los de sus campañas y partidas, también por ahí.
-- ---------------------------------------------------------------------------
-- La lista de columnas es una foto: toda columna futura (ADD COLUMN) de campaigns o playthroughs necesita su propio `grant select (col)`.
revoke select on public.campaigns, public.playthroughs from public, anon, authenticated;
grant select (id, world_id, name, description, status, position, created_at, updated_at, deleted_at)
  on public.campaigns to authenticated;
grant select (id, world_id, campaign_id, name, status, created_at, updated_at, sessions_folder_id,
              sheets_folder_id, deleted_at)
  on public.playthroughs to authenticated;
