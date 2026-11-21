-- Mazmorras 2a: el estado de una mazmorra POR PARTIDA (qué salas se revelaron o se visitaron, qué puertas se abrieron,
-- qué pines se resolvieron y dónde está el grupo), más los avisos del tiempo real y qué pines ven los jugadores.
--
-- Esto SOLO agrega objetos de mazmorras: no toca `maps`, `map_fog` ni `map_fog_events`. Las tablas de la etapa 1 solo
-- ganan lo imprescindible: la columna `dungeon_pins.player_visible` y una restricción `unique (id, world_id)` en
-- puertas y pines (para que el estado se ate a ellos con la clave compuesta que lleva el mundo).
--
-- Las cuatro tablas de estado son SOLO del GM (leen y escriben él; los jugadores no ven ninguna fila: en la etapa 3 leerán
-- una función que recorta). Cada fila lleva el mundo y se ata con claves compuestas a su partida y a su sala, puerta o pin,
-- así que una partida de otro mundo, o un pin de otro mundo, no encajan. Borrar la partida, la sala, la puerta o el pin
-- borra su estado. `dungeon_events` son avisos sin datos para el tiempo real (como `map_fog_events`): los crea un
-- disparador de las cuatro tablas y los leen el GM y quienes juegan en esa partida.

-- ---------------------------------------------------------------------------
-- Cambios mínimos a la etapa 1
-- ---------------------------------------------------------------------------
alter table public.dungeon_pins add column player_visible boolean not null default false;
comment on column public.dungeon_pins.player_visible is
  'El GM decide qué pines ven los jugadores (etapa 3). Falso por defecto.';

alter table public.dungeon_doors add constraint dungeon_doors_id_world_key unique (id, world_id);
alter table public.dungeon_pins add constraint dungeon_pins_id_world_key unique (id, world_id);

-- ---------------------------------------------------------------------------
-- Tablas de estado
-- ---------------------------------------------------------------------------
-- «Visitada» no exige «revelada»: el GM puede haber pasado por una sala sin mostrarla.
create table public.dungeon_room_states (
  playthrough_id uuid not null,
  room_id uuid not null,
  world_id uuid not null references public.worlds (id) on delete cascade,
  revealed boolean not null default false,
  visited boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (playthrough_id, room_id),
  foreign key (playthrough_id, world_id) references public.playthroughs (id, world_id) on delete cascade,
  foreign key (room_id, world_id) references public.dungeon_rooms (id, world_id) on delete cascade
);

-- Sin fila = oculta si la puerta es secreta, visible si no lo es.
create table public.dungeon_door_states (
  playthrough_id uuid not null,
  door_id uuid not null,
  world_id uuid not null references public.worlds (id) on delete cascade,
  state text not null check (state in ('revealed', 'open')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (playthrough_id, door_id),
  foreign key (playthrough_id, world_id) references public.playthroughs (id, world_id) on delete cascade,
  foreign key (door_id, world_id) references public.dungeon_doors (id, world_id) on delete cascade
);

create table public.dungeon_pin_states (
  playthrough_id uuid not null,
  pin_id uuid not null,
  world_id uuid not null references public.worlds (id) on delete cascade,
  resolved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (playthrough_id, pin_id),
  foreign key (playthrough_id, world_id) references public.playthroughs (id, world_id) on delete cascade,
  foreign key (pin_id, world_id) references public.dungeon_pins (id, world_id) on delete cascade
);

-- Dónde está el grupo: una fila por partida y mazmorra. `room_id` nulo = el grupo está en la mazmorra sin sala marcada
-- (también queda así si se borra la sala). La sala tiene que ser de esa mazmorra (lo vigila un disparador).
create table public.dungeon_parties (
  playthrough_id uuid not null,
  dungeon_id uuid not null,
  world_id uuid not null references public.worlds (id) on delete cascade,
  room_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (playthrough_id, dungeon_id),
  foreign key (playthrough_id, world_id) references public.playthroughs (id, world_id) on delete cascade,
  foreign key (dungeon_id, world_id) references public.dungeons (id, world_id) on delete cascade,
  foreign key (room_id, world_id) references public.dungeon_rooms (id, world_id) on delete set null (room_id)
);

create index dungeon_room_states_room_idx on public.dungeon_room_states (room_id);
create index dungeon_room_states_world_idx on public.dungeon_room_states (world_id);
create index dungeon_door_states_door_idx on public.dungeon_door_states (door_id);
create index dungeon_door_states_world_idx on public.dungeon_door_states (world_id);
create index dungeon_pin_states_pin_idx on public.dungeon_pin_states (pin_id);
create index dungeon_pin_states_world_idx on public.dungeon_pin_states (world_id);
create index dungeon_parties_dungeon_idx on public.dungeon_parties (dungeon_id);
create index dungeon_parties_room_idx on public.dungeon_parties (room_id) where room_id is not null;
create index dungeon_parties_world_idx on public.dungeon_parties (world_id);

create trigger dungeon_room_states_set_updated_at before update on public.dungeon_room_states
  for each row execute function public.set_updated_at();
create trigger dungeon_door_states_set_updated_at before update on public.dungeon_door_states
  for each row execute function public.set_updated_at();
create trigger dungeon_pin_states_set_updated_at before update on public.dungeon_pin_states
  for each row execute function public.set_updated_at();
create trigger dungeon_parties_set_updated_at before update on public.dungeon_parties
  for each row execute function public.set_updated_at();
-- (la clave de la fila son las dos columnas: «partida:sala», «partida:puerta», «partida:pin», «partida:mazmorra»)
create trigger dungeon_room_states_audit after insert or update or delete on public.dungeon_room_states
  for each row execute function public.audit_row('playthrough_id', 'room_id');
create trigger dungeon_door_states_audit after insert or update or delete on public.dungeon_door_states
  for each row execute function public.audit_row('playthrough_id', 'door_id');
create trigger dungeon_pin_states_audit after insert or update or delete on public.dungeon_pin_states
  for each row execute function public.audit_row('playthrough_id', 'pin_id');
create trigger dungeon_parties_audit after insert or update or delete on public.dungeon_parties
  for each row execute function public.audit_row('playthrough_id', 'dungeon_id');

comment on table public.dungeon_room_states is
  'Mazmorras 2a: salas reveladas/visitadas por partida. Lee y escribe solo el GM.';
comment on table public.dungeon_door_states is
  'Mazmorras 2a: puertas reveladas/abiertas por partida (sin fila = oculta si es secreta). Solo el GM.';
comment on table public.dungeon_pin_states is
  'Mazmorras 2a: pines resueltos por partida. Solo el GM.';
comment on table public.dungeon_parties is
  'Mazmorras 2a: dónde está el grupo en cada mazmorra y partida (room_id nulo = sin sala marcada). Solo el GM.';

-- Avisos para el tiempo real. Sin claves foráneas a propósito: el disparador de baja de las tablas de estado también
-- corre cuando se borra la partida, la sala, la puerta, el pin, la mazmorra o el mundo (cascada), y un aviso que apunta a
-- algo recién borrado no puede fallar. `dungeon_id` es nulo cuando ya no se puede saber de qué mazmorra era (la sala,
-- puerta o pin se acaba de borrar): quien escucha vuelve a pedir lo de esa partida igual. Duran una hora (los borra el
-- propio disparador) y no llevan nada del estado.
create table public.dungeon_events (
  id bigint generated always as identity primary key,
  world_id uuid not null,
  dungeon_id uuid,
  playthrough_id uuid not null,
  created_at timestamptz not null default now()
);

create index dungeon_events_created_idx on public.dungeon_events (created_at);

comment on table public.dungeon_events is
  'Avisos de cambio de estado de mazmorras (2a), solo para el tiempo real. Sin datos; los crean los disparadores de las tablas de estado.';

-- ---------------------------------------------------------------------------
-- Reglas que dependen de otras filas (disparadores; search_path vacío)
-- ---------------------------------------------------------------------------
-- Las columnas que atan una fila a su partida, su sala/puerta/pin o su mazmorra (y el mundo) no cambian nunca: el
-- estado no se muda a otra partida ni a otra sala (se borra y se crea otro). Mismo disparador que la etapa 1.
create trigger dungeon_room_states_before_update_immutable
  before update of world_id, playthrough_id, room_id on public.dungeon_room_states
  for each row execute function public.dungeon_forbid_column_change('world_id', 'playthrough_id', 'room_id');
create trigger dungeon_door_states_before_update_immutable
  before update of world_id, playthrough_id, door_id on public.dungeon_door_states
  for each row execute function public.dungeon_forbid_column_change('world_id', 'playthrough_id', 'door_id');
create trigger dungeon_pin_states_before_update_immutable
  before update of world_id, playthrough_id, pin_id on public.dungeon_pin_states
  for each row execute function public.dungeon_forbid_column_change('world_id', 'playthrough_id', 'pin_id');
create trigger dungeon_parties_before_update_immutable
  before update of world_id, playthrough_id, dungeon_id on public.dungeon_parties
  for each row execute function public.dungeon_forbid_column_change('world_id', 'playthrough_id', 'dungeon_id');

-- La sala del grupo es de la mazmorra del grupo. Primero se comprueba que quien escribe es GM del mundo (antes que
-- cualquier otra cosa, para que quien no lo es no pueda sondear salas ajenas por los mensajes de error); sin sesión
-- (el servidor: seed, migraciones) no se exige.
create function public.dungeon_parties_check_room()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null
     and not coalesce(new.world_id = any (public.my_gm_world_ids()), false) then
    raise exception 'Solo el GM puede mover al grupo' using errcode = '42501';
  end if;
  if new.room_id is not null and not exists (
       select 1
       from public.dungeon_rooms r
       join public.dungeon_floors f on f.id = r.floor_id
       where r.id = new.room_id and f.dungeon_id = new.dungeon_id) then
    raise exception 'La sala del grupo tiene que ser de esa mazmorra' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger dungeon_parties_before_write_check_room
  before insert or update of room_id, dungeon_id on public.dungeon_parties
  for each row execute function public.dungeon_parties_check_room();

-- Aviso por cada alta, cambio y baja de una fila de estado. Sin datos del estado. De paso se barren los avisos de más
-- de una hora. La mazmorra se averigua con una consulta (sala → piso, puerta → piso, pin → sala → piso); si la fila
-- se está borrando por cascada y ya no se encuentra, el aviso lleva `dungeon_id` nulo. Nunca falla.
create function public.dungeon_state_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_dungeon uuid;
begin
  v_dungeon := case tg_table_name
    when 'dungeon_parties' then (v_row ->> 'dungeon_id')::uuid
    when 'dungeon_room_states' then (
      select f.dungeon_id from public.dungeon_rooms r
      join public.dungeon_floors f on f.id = r.floor_id
      where r.id = (v_row ->> 'room_id')::uuid)
    when 'dungeon_door_states' then (
      select f.dungeon_id from public.dungeon_doors d
      join public.dungeon_floors f on f.id = d.floor_id
      where d.id = (v_row ->> 'door_id')::uuid)
    when 'dungeon_pin_states' then (
      select f.dungeon_id from public.dungeon_pins p
      join public.dungeon_rooms r on r.id = p.room_id
      join public.dungeon_floors f on f.id = r.floor_id
      where p.id = (v_row ->> 'pin_id')::uuid)
  end;

  insert into public.dungeon_events (world_id, dungeon_id, playthrough_id)
  values ((v_row ->> 'world_id')::uuid, v_dungeon, (v_row ->> 'playthrough_id')::uuid);
  delete from public.dungeon_events where created_at < now() - interval '1 hour';
  return null;
end;
$$;

create trigger dungeon_room_states_notify_changes
  after insert or update or delete on public.dungeon_room_states
  for each row execute function public.dungeon_state_notify();
create trigger dungeon_door_states_notify_changes
  after insert or update or delete on public.dungeon_door_states
  for each row execute function public.dungeon_state_notify();
create trigger dungeon_pin_states_notify_changes
  after insert or update or delete on public.dungeon_pin_states
  for each row execute function public.dungeon_state_notify();
create trigger dungeon_parties_notify_changes
  after insert or update or delete on public.dungeon_parties
  for each row execute function public.dungeon_state_notify();

-- ---------------------------------------------------------------------------
-- RLS y permisos
-- ---------------------------------------------------------------------------
alter table public.dungeon_room_states enable row level security;
alter table public.dungeon_door_states enable row level security;
alter table public.dungeon_pin_states enable row level security;
alter table public.dungeon_parties enable row level security;
alter table public.dungeon_events enable row level security;

-- Estado: solo el GM del mundo lee y escribe
create policy dungeon_room_states_gm on public.dungeon_room_states for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy dungeon_door_states_gm on public.dungeon_door_states for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy dungeon_pin_states_gm on public.dungeon_pin_states for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy dungeon_parties_gm on public.dungeon_parties for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

-- Avisos: lo mismo que map_fog_events (partidas propias o GM del mundo); sin política de escritura
create policy dungeon_events_select on public.dungeon_events for select to authenticated
  using (playthrough_id = any (public.my_playthrough_ids())
         or world_id = any (public.my_gm_world_ids()));

revoke all on public.dungeon_room_states, public.dungeon_door_states, public.dungeon_pin_states,
  public.dungeon_parties, public.dungeon_events from anon, authenticated;
grant select, insert, update, delete on public.dungeon_room_states, public.dungeon_door_states,
  public.dungeon_pin_states, public.dungeon_parties to authenticated;
grant select on public.dungeon_events to authenticated;

alter publication supabase_realtime add table public.dungeon_events;

-- ---------------------------------------------------------------------------
-- dungeon_move_party: mueve al grupo y, si se pide, revela y marca visitada la sala, todo en UNA transacción.
-- `security invoker`: las políticas mandan, y además se exige ser GM del mundo de la mazmorra (42501 si no, igual para
-- una mazmorra ajena que para una que no existe). La sala (si hay) tiene que ser de esa mazmorra (23514) y la partida,
-- del mismo mundo (23503). Con sala nula solo se quita al grupo de la sala; con `p_reveal` falso no se toca el estado
-- de la sala.
-- ---------------------------------------------------------------------------
create function public.dungeon_move_party(p_playthrough_id uuid, p_dungeon_id uuid, p_room_id uuid, p_reveal boolean)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_world uuid;
begin
  select d.world_id into v_world from public.dungeons d where d.id = p_dungeon_id;
  if v_world is null or not (v_world = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM puede mover al grupo de su mundo' using errcode = '42501';
  end if;

  insert into public.dungeon_parties (playthrough_id, dungeon_id, world_id, room_id)
  values (p_playthrough_id, p_dungeon_id, v_world, p_room_id)
  on conflict (playthrough_id, dungeon_id) do update set room_id = excluded.room_id;

  if coalesce(p_reveal, false) and p_room_id is not null then
    insert into public.dungeon_room_states (playthrough_id, room_id, world_id, revealed, visited)
    values (p_playthrough_id, p_room_id, v_world, true, true)
    on conflict (playthrough_id, room_id) do update set revealed = true, visited = true;
  end if;
end;
$$;

revoke execute on function public.dungeon_parties_check_room(), public.dungeon_state_notify()
  from public, anon, authenticated;
revoke execute on function public.dungeon_move_party(uuid, uuid, uuid, boolean) from public, anon;
grant execute on function public.dungeon_move_party(uuid, uuid, uuid, boolean) to authenticated;
