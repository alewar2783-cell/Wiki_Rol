-- Mazmorras, etapa 2 (T5 del ROADMAP).
--
-- 1. Descubrir pines por partida: `dungeon_pin_states.revealed`. Nulo = lo que dice el pin («Visible para jugadores»);
--    con valor, manda en esa partida. La casilla tiene que verse igual que antes.
-- 2. Trampas con tirada: dificultad, dados de la tirada y dados del daño, en el propio pin. Solo las lee el GM.
-- 3. Turnos con luz y encuentros: `dungeon_clocks`, una fila por partida y mazmorra. Solo del GM y sin avisos en vivo.
-- 4. Cambiar el tamaño de un piso ya no borra la niebla pintada: se recorta o se completa con casillas sin pintar.
--
-- No toca `maps`, `map_fog` ni `map_fog_events`. La versión anterior de la aplicación funciona igual con esto puesto.
-- Volver atrás: volver a crear `dungeon_floor_player_view` (20261231130000) y `dungeon_floors_after_resize`
-- (20261127120000), y borrar `dungeon_advance_turn`, `dungeon_clocks` y las cuatro columnas nuevas (se pierde lo que
-- tengan).

-- ---------------------------------------------------------------------------
-- 1. Pines por partida
-- ---------------------------------------------------------------------------
alter table public.dungeon_pin_states add column revealed boolean;
comment on column public.dungeon_pin_states.revealed is
  'Si los jugadores de esta partida ven el pin. Nulo: lo que diga dungeon_pins.player_visible.';

-- La de 20261231130000 con un solo cambio: qué pines se mandan.
create or replace function public.dungeon_floor_player_view(p_playthrough_id uuid, p_floor_id uuid)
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
      where r.floor_id = p_floor_id
        -- lo que el GM decidió en esta partida; si no decidió nada, lo que dice el pin
        and coalesce(ps.revealed, p.player_visible)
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

-- ---------------------------------------------------------------------------
-- 2. Trampas con tirada
-- ---------------------------------------------------------------------------
alter table public.dungeon_pins
  add column check_target integer check (check_target between 1 and 999),
  add column check_dice text not null default '' check (char_length(check_dice) <= 60),
  add column damage_dice text not null default '' check (char_length(damage_dice) <= 60),
  add constraint dungeon_pins_trap_only
    check (kind = 'trap' or (check_target is null and check_dice = '' and damage_dice = ''));
comment on column public.dungeon_pins.check_target is 'Solo una trampa: el total que hay que alcanzar. Nulo: no se tira.';
comment on column public.dungeon_pins.check_dice is 'Solo una trampa: con qué se tira. Vacío: 1d20.';
comment on column public.dungeon_pins.damage_dice is 'Solo una trampa: los dados del daño. Vacío: no hace daño.';

-- ---------------------------------------------------------------------------
-- 3. Turnos, luz y encuentros
-- ---------------------------------------------------------------------------
create table public.dungeon_clocks (
  playthrough_id uuid not null,
  dungeon_id uuid not null,
  world_id uuid not null references public.worlds (id) on delete cascade,
  turn integer not null default 0 check (turn between 0 and 9999),
  light_left integer check (light_left between 0 and 999), -- nulo: la luz no se cuenta
  encounter_every integer not null default 0 check (encounter_every between 0 and 99), -- 0: nunca se tira
  encounter_die integer not null default 6 check (encounter_die between 1 and 100), -- hay encuentro con un 1
  encounters text not null default '' check (char_length(encounters) <= 2000), -- uno por renglón
  last_roll integer, -- lo que salió en el último turno; nulo: no tocaba tirar
  last_encounter text check (char_length(last_encounter) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (playthrough_id, dungeon_id),
  foreign key (playthrough_id, world_id) references public.playthroughs (id, world_id) on delete cascade,
  foreign key (dungeon_id, world_id) references public.dungeons (id, world_id) on delete cascade
);
create index dungeon_clocks_dungeon_idx on public.dungeon_clocks (dungeon_id);
create index dungeon_clocks_world_idx on public.dungeon_clocks (world_id);
comment on table public.dungeon_clocks is
  'Turnos, luz y encuentros de una mazmorra en una partida. Solo el GM; los jugadores no reciben ni un aviso.';

create trigger dungeon_clocks_set_updated_at before update on public.dungeon_clocks
  for each row execute function public.set_updated_at();
create trigger dungeon_clocks_audit after insert or update or delete on public.dungeon_clocks
  for each row execute function public.audit_row('playthrough_id', 'dungeon_id');
create trigger dungeon_clocks_before_update_immutable
  before update of world_id, playthrough_id, dungeon_id on public.dungeon_clocks
  for each row execute function public.dungeon_forbid_column_change('world_id', 'playthrough_id', 'dungeon_id');

alter table public.dungeon_clocks enable row level security;
create policy dungeon_clocks_gm on public.dungeon_clocks for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
revoke all on public.dungeon_clocks from anon, authenticated;
grant select, insert, update, delete on public.dungeon_clocks to authenticated;

-- Pasa un turno: gasta luz y, si toca, tira el dado de encuentros y elige un renglón de la lista. `security invoker`:
-- mandan las políticas; además se exige ser GM, con el mismo error para una mazmorra ajena que para una que no existe.
create function public.dungeon_advance_turn(p_playthrough_id uuid, p_dungeon_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_world uuid;
  v_clock record;
  v_turn integer;
  v_roll integer;
  v_encounter text;
begin
  select d.world_id into v_world from public.dungeons d where d.id = p_dungeon_id;
  if v_world is null or not (v_world = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM puede pasar los turnos de su mundo' using errcode = '42501';
  end if;
  insert into public.dungeon_clocks (playthrough_id, dungeon_id, world_id)
  values (p_playthrough_id, p_dungeon_id, v_world)
  on conflict do nothing;
  select * into v_clock from public.dungeon_clocks c
  where c.playthrough_id = p_playthrough_id and c.dungeon_id = p_dungeon_id
  for update;

  v_turn := v_clock.turn + 1;
  if v_clock.encounter_every > 0 and v_turn % v_clock.encounter_every = 0 then
    v_roll := 1 + floor(random() * v_clock.encounter_die)::integer;
    if v_roll = 1 then
      select left(btrim(line), 200) into v_encounter
      from regexp_split_to_table(v_clock.encounters, E'\r?\n') as line
      where btrim(line) <> ''
      order by random() limit 1;
    end if;
  end if;
  update public.dungeon_clocks c
  set turn = v_turn,
      -- (`greatest` ignora los nulos: sin el `case`, una luz que no se cuenta pasaría a 0)
      light_left = case when c.light_left is not null then greatest(c.light_left - 1, 0) end,
      last_roll = v_roll, last_encounter = v_encounter
  where c.playthrough_id = p_playthrough_id and c.dungeon_id = p_dungeon_id;
end;
$$;
revoke execute on function public.dungeon_advance_turn(uuid, uuid) from public, anon;
grant execute on function public.dungeon_advance_turn(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Cambiar el tamaño de un piso conserva la niebla (el disparador es el de 20261127120000)
-- ---------------------------------------------------------------------------
create or replace function public.dungeon_floors_after_resize()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.dungeon_fog g
  set cols = new.cols, rows = new.rows,
      cells = (
        select string_agg(
          rpad(case when y < g.rows then substr(g.cells, y * g.cols + 1, least(g.cols, new.cols)) else '' end,
               new.cols, '0'), '' order by y)
        from generate_series(0, new.rows - 1) as y)
  where g.floor_id = new.id;
  delete from public.dungeon_tokens t where t.floor_id = new.id and (t.col >= new.cols or t."row" >= new.rows);
  return null;
end;
$$;
