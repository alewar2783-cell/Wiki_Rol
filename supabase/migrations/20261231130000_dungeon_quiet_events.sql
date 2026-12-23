-- Mazmorras: que el jugador no se entere de más (T2 del ROADMAP).
--
-- 1. `get_player_dungeon` ya no distingue las salas de jefe y de tesoro: llegan como una sala común (`chamber`).
-- 2. Un aviso en vivo (`dungeon_events`) sale solo si cambió algo que los jugadores ven. Antes salía uno por cada
--    cambio del GM, también en una mazmorra entera oculta: delataba que existe y cuándo se la toca.
-- 3. Los avisos los lee solo quien participa HOY de la partida (y el GM). Antes, también quien ya no juega.
--
-- Cómo se sabe si cambió algo visible: por partida y mazmorra se guarda una huella (md5) de lo que devuelve la vista
-- de los jugadores. Después de cada cambio de estado se calcula otra vez y, si es la misma, no hay aviso. La huella
-- sale de la misma función que arma la vista, así que lo que se avisa y lo que se ve no pueden desencontrarse.
--
-- No toca `maps`, `map_fog` ni `map_fog_events`. La versión anterior de la aplicación funciona igual con esto puesto.
-- Volver atrás: volver a crear `get_player_dungeon` (20261128120000), `dungeon_state_notify` y sus seis disparadores
-- por fila (20261126120000 y 20261127120000) y la política `dungeon_events_select` (20261126120000), y borrar
-- `dungeon_player_marks` y las funciones nuevas. No se pierden datos.

-- ---------------------------------------------------------------------------
-- La vista de UN piso, sin comprobar quién llama (nadie la ejecuta desde afuera): `null` si no se ve ninguna casilla.
-- Es el cuerpo que tenía `get_player_dungeon`; la forma de cada lista está explicada en 20261128120000.
-- ---------------------------------------------------------------------------
create function public.dungeon_floor_player_view(p_playthrough_id uuid, p_floor_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_floor record;
  v_vis text;
  v_room_ids uuid[];
  v_party uuid;
begin
  select f.dungeon_id, f.cols, f.rows into v_floor from public.dungeon_floors f where f.id = p_floor_id;
  if not found then
    return null;
  end if;
  v_vis := public.dungeon_floor_visible(p_playthrough_id, p_floor_id);
  if strpos(coalesce(v_vis, ''), '1') = 0 then
    return null;
  end if;

  -- salas reveladas con alguna casilla visible (sin la descripción, las notas, el peligro ni las medidas)
  select coalesce(array_agg(r.id), '{}') into v_room_ids
  from public.dungeon_rooms r
  join public.dungeon_room_states s
    on s.room_id = r.id and s.playthrough_id = p_playthrough_id and s.revealed
  where r.floor_id = p_floor_id
    and exists (
      select 1
      from generate_series(0, r.h - 1) as yy, generate_series(0, r.w - 1) as xx
      where substr(v_vis, (r.y + yy) * v_floor.cols + r.x + xx + 1, 1) = '1');

  -- la sala del grupo: solo si es una de las salas que se ven en este piso
  select pa.room_id into v_party
  from public.dungeon_parties pa
  where pa.playthrough_id = p_playthrough_id and pa.dungeon_id = v_floor.dungeon_id;
  if v_party is not null and not (v_party = any (v_room_ids)) then
    v_party := null;
  end if;

  return jsonb_build_object(
    'cols', v_floor.cols,
    'rows', v_floor.rows,
    'visible', v_vis,
    'rooms', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', r.id, 'x', r.x, 'y', r.y, 'w', r.w, 'h', r.h, 'name', r.name,
               -- jefe y tesoro llegan como una sala común: el tipo es del GM
               'roomType', case when r.room_type in ('boss', 'treasure') then 'chamber' else r.room_type end,
               'light', r.light, 'readAloud', r.read_aloud)
             order by r.y, r.x, r.id), '[]'::jsonb)
      from public.dungeon_rooms r
      where r.id = any (v_room_ids)),
    'doors', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', d.id, 'x', d.x, 'y', d.y, 'side', d.side,
               'kind', case when d.kind = 'secret' then 'normal' else d.kind end,
               'open', coalesce(ds.state = 'open', false))
             order by d.y, d.x, d.side, d.id), '[]'::jsonb)
      from public.dungeon_doors d
      left join public.dungeon_door_states ds
        on ds.door_id = d.id and ds.playthrough_id = p_playthrough_id
      where d.floor_id = p_floor_id
        -- una puerta secreta no se ve hasta que el GM la revela o la abre
        and (d.kind <> 'secret' or ds.state is not null)
        -- y tiene que dar a una casilla visible (a cualquiera de sus dos lados)
        and (substr(v_vis, (d.y - (d.side = 'n')::int) * v_floor.cols + d.x - (d.side = 'w')::int + 1, 1) = '1'
             or substr(v_vis, d.y * v_floor.cols + d.x + 1, 1) = '1')),
    'pins', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', p.id,
               'x', case when p.dx is null then null else r.x + p.dx end,
               'y', case when p.dy is null then null else r.y + p.dy end,
               'pinType', p.kind, 'label', p.label, 'quantity', p.quantity,
               'resolved', coalesce(ps.resolved, false))
             order by r.y, r.x, p.id), '[]'::jsonb)
      from public.dungeon_pins p
      join public.dungeon_rooms r on r.id = p.room_id
      left join public.dungeon_pin_states ps
        on ps.pin_id = p.id and ps.playthrough_id = p_playthrough_id
      where r.floor_id = p_floor_id and p.player_visible
        and (case
               when p.dx is null then r.id = any (v_room_ids)
               else substr(v_vis, (r.y + p.dy) * v_floor.cols + r.x + p.dx + 1, 1) = '1'
             end)),
    'tokens', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', t.id, 'label', t.label, 'col', t.col, 'row', t."row",
               'colorIndex', coalesce(ci.idx, -1))
             order by t.created_at, t.id), '[]'::jsonb)
      from public.dungeon_tokens t
      left join (
        select pa.id, (row_number() over (order by pa.joined_at, pa.id) - 1)::int as idx
        from public.participations pa
        where pa.playthrough_id = p_playthrough_id and pa.status = 'active'
      ) ci on ci.id = t.participation_id
      where t.playthrough_id = p_playthrough_id and t.dungeon_id = v_floor.dungeon_id and t.floor_id = p_floor_id
        and substr(v_vis, t."row" * v_floor.cols + t.col + 1, 1) = '1'),
    'partyRoomId', v_party);
end;
$$;

-- Lo mismo de antes (permisos, pisos y piso elegido), con la vista del piso de arriba.
create or replace function public.get_player_dungeon(p_dungeon_id uuid, p_playthrough_id uuid, p_floor_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_world uuid := public.dungeon_player_access(p_playthrough_id);
  v_dungeon record;
  v_each record;
  v_floors jsonb := '[]'::jsonb;
  v_floor_ids uuid[] := '{}';
  v_floor_id uuid;
begin
  -- una mazmorra de otro mundo, que no existe o sin nada visible: la misma respuesta (null)
  select d.id, d.name into v_dungeon
  from public.dungeons d
  where d.id = p_dungeon_id and d.world_id = v_world;
  if not found then
    return null;
  end if;

  -- los pisos con alguna casilla visible, en orden
  for v_each in
    select f.id, f.name, f.cols, f.rows, f.position
    from public.dungeon_floors f
    where f.dungeon_id = p_dungeon_id
    order by f.position collate "C", f.id
  loop
    if strpos(coalesce(public.dungeon_floor_visible(p_playthrough_id, v_each.id), ''), '1') > 0 then
      v_floors := v_floors || jsonb_build_array(jsonb_build_object(
        'id', v_each.id, 'name', v_each.name, 'cols', v_each.cols, 'rows', v_each.rows, 'position', v_each.position));
      v_floor_ids := v_floor_ids || v_each.id;
    end if;
  end loop;

  -- sin nada visible: null, pase lo que pase con el piso pedido (así un piso inválido no distingue una mazmorra de otra)
  if cardinality(v_floor_ids) = 0 then
    return null;
  end if;

  -- un piso pedido tiene que ser de esta mazmorra (uno de otra mazmorra, de otro mundo o inexistente: error igual)
  if p_floor_id is not null and not exists (
       select 1 from public.dungeon_floors f where f.id = p_floor_id and f.dungeon_id = p_dungeon_id) then
    raise exception 'Ese piso no es de esta mazmorra' using errcode = '22023';
  end if;

  -- el piso: el pedido (si tiene algo visible); si no, el del grupo (si su sala está revelada); si no, el primero
  if p_floor_id = any (v_floor_ids) then
    v_floor_id := p_floor_id;
  else
    select r.floor_id into v_floor_id
    from public.dungeon_parties pa
    join public.dungeon_rooms r on r.id = pa.room_id
    join public.dungeon_room_states s
      on s.room_id = r.id and s.playthrough_id = pa.playthrough_id and s.revealed
    where pa.playthrough_id = p_playthrough_id and pa.dungeon_id = p_dungeon_id
      and r.floor_id = any (v_floor_ids);
    if v_floor_id is null then
      v_floor_id := v_floor_ids[1];
    end if;
  end if;

  return jsonb_build_object(
    'dungeon', jsonb_build_object('id', v_dungeon.id, 'name', v_dungeon.name),
    'playthroughId', p_playthrough_id,
    'floors', v_floors,
    'floorId', v_floor_id) || public.dungeon_floor_player_view(p_playthrough_id, v_floor_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- La huella de lo que ven los jugadores, por partida y mazmorra
-- ---------------------------------------------------------------------------
create table public.dungeon_player_marks (
  playthrough_id uuid not null references public.playthroughs (id) on delete cascade,
  dungeon_id uuid not null references public.dungeons (id) on delete cascade,
  world_id uuid not null references public.worlds (id) on delete cascade,
  digest text, -- nulo: los jugadores no ven nada de esta mazmorra
  primary key (playthrough_id, dungeon_id)
);
create index dungeon_player_marks_dungeon_idx on public.dungeon_player_marks (dungeon_id);
create index dungeon_player_marks_world_idx on public.dungeon_player_marks (world_id);
-- registro interno: sin políticas ni permisos, no lo lee ni lo escribe nadie desde afuera (tampoco el GM)
alter table public.dungeon_player_marks enable row level security;
revoke all on public.dungeon_player_marks from anon, authenticated;

create function public.dungeon_player_digest(p_playthrough_id uuid, p_dungeon_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select md5(string_agg(v.floor_id::text || v.seen::text, '|' order by v.floor_id))
  from (
    select f.id as floor_id,
           case
             -- un filtro barato antes de armar la grilla (el mismo de `list_player_dungeons`)
             when exists (select 1 from public.dungeon_fog g
                          where g.playthrough_id = p_playthrough_id and g.floor_id = f.id
                            and strpos(g.cells, '1') > 0)
               or exists (select 1 from public.dungeon_rooms r
                          join public.dungeon_room_states s
                            on s.room_id = r.id and s.playthrough_id = p_playthrough_id and s.revealed
                          where r.floor_id = f.id)
             then public.dungeon_floor_player_view(p_playthrough_id, f.id)
           end as seen
    from public.dungeon_floors f
    where f.dungeon_id = p_dungeon_id
  ) v
  where v.seen is not null;
$$;

-- Avisa si lo que ven los jugadores ya no es lo de la última vez. Si la partida o la mazmorra se están borrando, no
-- crea nada (una clave foránea haría fallar el borrado).
create function public.dungeon_notify_if_seen(p_playthrough_id uuid, p_dungeon_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mark record;
  v_digest text;
begin
  if not exists (select 1 from public.playthroughs p where p.id = p_playthrough_id) then
    return;
  end if;
  insert into public.dungeon_player_marks (playthrough_id, dungeon_id, world_id)
  select p_playthrough_id, d.id, d.world_id from public.dungeons d where d.id = p_dungeon_id
  on conflict do nothing;
  -- la fila bloqueada pone en orden dos cambios a la vez: el segundo calcula con lo que dejó el primero
  select m.world_id, m.digest into v_mark
  from public.dungeon_player_marks m
  where m.playthrough_id = p_playthrough_id and m.dungeon_id = p_dungeon_id
  for update;
  if not found then
    return;
  end if;

  v_digest := public.dungeon_player_digest(p_playthrough_id, p_dungeon_id);
  if v_digest is not distinct from v_mark.digest then
    return;
  end if;
  update public.dungeon_player_marks m set digest = v_digest
  where m.playthrough_id = p_playthrough_id and m.dungeon_id = p_dungeon_id;
  insert into public.dungeon_events (world_id, dungeon_id, playthrough_id)
  values (v_mark.world_id, p_dungeon_id, p_playthrough_id);
  delete from public.dungeon_events where created_at < now() - interval '1 hour';
end;
$$;

-- ---------------------------------------------------------------------------
-- Los disparadores: una vez por instrucción (antes, por fila), así «Revelar piso» calcula y avisa una sola vez
-- ---------------------------------------------------------------------------
drop trigger dungeon_room_states_notify_changes on public.dungeon_room_states;
drop trigger dungeon_door_states_notify_changes on public.dungeon_door_states;
drop trigger dungeon_pin_states_notify_changes on public.dungeon_pin_states;
drop trigger dungeon_parties_notify_changes on public.dungeon_parties;
drop trigger dungeon_fog_notify_changes on public.dungeon_fog;
drop trigger dungeon_tokens_notify_changes on public.dungeon_tokens;

-- `changed` son las filas de la instrucción (las nuevas o, al borrar, las viejas).
create or replace function public.dungeon_state_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_each record;
begin
  for v_each in
    with rows as (
      select distinct (j ->> 'playthrough_id')::uuid as playthrough_id,
        case tg_table_name
          when 'dungeon_room_states' then (
            select f.dungeon_id from public.dungeon_rooms r
            join public.dungeon_floors f on f.id = r.floor_id
            where r.id = (j ->> 'room_id')::uuid)
          when 'dungeon_door_states' then (
            select f.dungeon_id from public.dungeon_doors d
            join public.dungeon_floors f on f.id = d.floor_id
            where d.id = (j ->> 'door_id')::uuid)
          when 'dungeon_pin_states' then (
            select f.dungeon_id from public.dungeon_pins p
            join public.dungeon_rooms r on r.id = p.room_id
            join public.dungeon_floors f on f.id = r.floor_id
            where p.id = (j ->> 'pin_id')::uuid)
          else (j ->> 'dungeon_id')::uuid
        end as dungeon_id
      from (select to_jsonb(c) as j from changed c) t
    )
    select r.playthrough_id, r.dungeon_id from rows r where r.dungeon_id is not null
    union
    -- la sala, la puerta o el pin ya no existe (borrado en cascada) y no se sabe de qué mazmorra era: se miran todas
    -- las de esa partida
    select m.playthrough_id, m.dungeon_id
    from rows r
    join public.dungeon_player_marks m on m.playthrough_id = r.playthrough_id
    where r.dungeon_id is null
    order by 1, 2
  loop
    perform public.dungeon_notify_if_seen(v_each.playthrough_id, v_each.dungeon_id);
  end loop;
  return null;
end;
$$;

do $$
declare
  v_table text;
begin
  foreach v_table in array array['dungeon_room_states', 'dungeon_door_states', 'dungeon_pin_states',
                                 'dungeon_parties', 'dungeon_fog', 'dungeon_tokens'] loop
    execute format('create trigger %I after insert on public.%I referencing new table as changed
      for each statement execute function public.dungeon_state_notify()', v_table || '_notify_insert', v_table);
    execute format('create trigger %I after update on public.%I referencing new table as changed
      for each statement execute function public.dungeon_state_notify()', v_table || '_notify_update', v_table);
    execute format('create trigger %I after delete on public.%I referencing old table as changed
      for each statement execute function public.dungeon_state_notify()', v_table || '_notify_delete', v_table);
  end loop;
end;
$$;

-- Borrar una mazmorra que los jugadores estaban viendo también avisa (su huella se va en cascada).
create function public.dungeon_player_marks_notify_deleted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.playthroughs p where p.id = old.playthrough_id) then
    insert into public.dungeon_events (world_id, dungeon_id, playthrough_id)
    values (old.world_id, old.dungeon_id, old.playthrough_id);
  end if;
  return null;
end;
$$;
create trigger dungeon_player_marks_after_delete
  after delete on public.dungeon_player_marks
  for each row when (old.digest is not null)
  execute function public.dungeon_player_marks_notify_deleted();

-- ---------------------------------------------------------------------------
-- Quién lee los avisos: quien participa hoy de la partida (las mismas condiciones que la vista) o el GM
-- ---------------------------------------------------------------------------
create function public.my_active_playthrough_ids()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(distinct pa.playthrough_id), '{}')
  from public.participations pa
  join public.characters c on c.id = pa.character_id
  join public.playthroughs pt on pt.id = pa.playthrough_id
  where c.player_user_id = (select auth.uid())
    and pa.status = 'active' and pt.deleted_at is null
    and pt.world_id = any (public.my_world_ids());
$$;

drop policy dungeon_events_select on public.dungeon_events;
create policy dungeon_events_select on public.dungeon_events for select to authenticated
  using (playthrough_id = any ((select public.my_active_playthrough_ids())::uuid[])
         or world_id = any ((select public.my_gm_world_ids())::uuid[]));

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------
revoke execute on function public.dungeon_floor_player_view(uuid, uuid), public.dungeon_player_digest(uuid, uuid),
  public.dungeon_notify_if_seen(uuid, uuid), public.dungeon_state_notify(),
  public.dungeon_player_marks_notify_deleted() from public, anon, authenticated;
revoke execute on function public.my_active_playthrough_ids() from public, anon;
grant execute on function public.my_active_playthrough_ids() to authenticated;

-- ---------------------------------------------------------------------------
-- Lo que ya hay: la huella de cada mazmorra con estado (para que el primer cambio oculto no avise), y fuera los avisos
-- viejos, que salieron con la regla anterior
-- ---------------------------------------------------------------------------
insert into public.dungeon_player_marks (playthrough_id, dungeon_id, world_id, digest)
select k.playthrough_id, d.id, d.world_id, public.dungeon_player_digest(k.playthrough_id, d.id)
from (
  select s.playthrough_id, f.dungeon_id
  from public.dungeon_room_states s
  join public.dungeon_rooms r on r.id = s.room_id
  join public.dungeon_floors f on f.id = r.floor_id
  union
  select g.playthrough_id, g.dungeon_id from public.dungeon_fog g
) k
join public.dungeons d on d.id = k.dungeon_id;
delete from public.dungeon_events;

comment on table public.dungeon_player_marks is
  'Huella de lo que ven los jugadores de una mazmorra en una partida: solo se avisa cuando cambia. Interna, sin acceso.';
