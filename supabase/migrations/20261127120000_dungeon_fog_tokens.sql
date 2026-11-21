-- Mazmorras 2b: la niebla PINTADA de cada piso (por partida) y las fichas de jugadores en el plano.
--
-- Esto SOLO agrega objetos de mazmorras: no toca `maps`, `map_fog` ni `map_fog_events`, ni cambia ninguna tabla de las
-- etapas 1 y 2a (solo se reemplaza la función de avisos para que también conozca estas dos tablas).
--
-- · `dungeon_fog`: una fila por partida y piso. `cells` guarda un símbolo por casilla, fila mayor primero (índice
--   `row * cols + col`): `0` = sin pincelar (sigue a su sala), `1` = mostrada a la fuerza, `2` = tapada a la fuerza.
--   Sin fila = todo `0`. `cols` y `rows` tienen que coincidir con el piso; si el piso cambia de ancho o de alto, la
--   niebla de ese piso (de todas las partidas) se borra, porque ya no cuadra.
-- · `dungeon_tokens`: una ficha por jugador (participación) o suelta (`participation_id` nulo: monstruos, aliados),
--   en una casilla de un piso de la mazmorra. Tope de 40 por partida y mazmorra. Si el piso se achica, las fichas que
--   quedan fuera se borran.
--
-- Las dos son SOLO del GM (leen y escriben él; los jugadores no ven ninguna fila: en la etapa 3 leerán una función que
-- recorta). Cada fila lleva el mundo y se ata con claves compuestas a su partida, piso y (la ficha) participación, así
-- que nada de otro mundo encaja. Borrar la partida, el piso, la mazmorra, la participación o el mundo borra lo suyo.
-- Los avisos del tiempo real (`dungeon_events`) los crea el mismo disparador que usan las tablas de estado de la 2a.

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------
create table public.dungeon_fog (
  playthrough_id uuid not null,
  floor_id uuid not null,
  world_id uuid not null references public.worlds (id) on delete cascade,
  dungeon_id uuid not null,
  cols integer not null check (cols between 1 and 60),
  rows integer not null check (rows between 1 and 60),
  -- un símbolo por casilla; que cols y rows sean los del piso lo vigila un disparador
  cells text not null check (cells ~ '^[012]+$' and char_length(cells) = cols * rows),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (playthrough_id, floor_id),
  foreign key (playthrough_id, world_id) references public.playthroughs (id, world_id) on delete cascade,
  foreign key (floor_id, world_id) references public.dungeon_floors (id, world_id) on delete cascade,
  foreign key (floor_id, dungeon_id) references public.dungeon_floors (id, dungeon_id) on delete cascade
);

create table public.dungeon_tokens (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  playthrough_id uuid not null,
  dungeon_id uuid not null,
  floor_id uuid not null,
  participation_id uuid, -- nulo = ficha suelta (no es de un jugador)
  label text not null check (char_length(btrim(label)) between 1 and 40),
  -- casilla: columna hacia la derecha, fila hacia abajo; que caiga dentro del piso lo vigila un disparador
  col integer not null check (col >= 0),
  "row" integer not null check ("row" >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- una ficha por participación y partida (los nulos no chocan entre sí)
  unique (playthrough_id, participation_id),
  foreign key (playthrough_id, world_id) references public.playthroughs (id, world_id) on delete cascade,
  foreign key (floor_id, world_id) references public.dungeon_floors (id, world_id) on delete cascade,
  foreign key (floor_id, dungeon_id) references public.dungeon_floors (id, dungeon_id) on delete cascade,
  foreign key (participation_id, world_id) references public.participations (id, world_id) on delete cascade
);

create index dungeon_fog_floor_idx on public.dungeon_fog (floor_id);
create index dungeon_fog_world_idx on public.dungeon_fog (world_id);
create index dungeon_tokens_playthrough_dungeon_idx on public.dungeon_tokens (playthrough_id, dungeon_id);
create index dungeon_tokens_floor_idx on public.dungeon_tokens (floor_id);
create index dungeon_tokens_participation_idx on public.dungeon_tokens (participation_id) where participation_id is not null;
create index dungeon_tokens_world_idx on public.dungeon_tokens (world_id);

create trigger dungeon_fog_set_updated_at before update on public.dungeon_fog
  for each row execute function public.set_updated_at();
create trigger dungeon_tokens_set_updated_at before update on public.dungeon_tokens
  for each row execute function public.set_updated_at();
-- (la clave de la niebla en la auditoría es «partida:piso»; la de la ficha, su id)
create trigger dungeon_fog_audit after insert or update or delete on public.dungeon_fog
  for each row execute function public.audit_row('playthrough_id', 'floor_id');
create trigger dungeon_tokens_audit after insert or update or delete on public.dungeon_tokens
  for each row execute function public.audit_row();

comment on table public.dungeon_fog is
  'Mazmorras 2b: niebla pintada por partida y piso (un símbolo por casilla: 0 sin pincelar, 1 mostrada, 2 tapada). Solo el GM.';
comment on column public.dungeon_fog.cells is
  'cols × rows símbolos 0/1/2, fila mayor primero (índice row * cols + col). Sin fila = todo 0.';
comment on table public.dungeon_tokens is
  'Mazmorras 2b: fichas de jugadores (o sueltas) sobre el plano de un piso, por partida. Tope 40 por partida y mazmorra. Solo el GM.';

-- ---------------------------------------------------------------------------
-- Reglas que dependen de otras filas (disparadores; search_path vacío)
-- ---------------------------------------------------------------------------
-- Las columnas que atan una fila a su partida, piso/mazmorra o participación (y el mundo) no cambian nunca. Mismo
-- disparador que la etapa 1. (La ficha SÍ puede cambiar de piso: se queda en la misma mazmorra por la clave compuesta.)
create trigger dungeon_fog_before_update_immutable
  before update of world_id, playthrough_id, floor_id, dungeon_id on public.dungeon_fog
  for each row execute function public.dungeon_forbid_column_change('world_id', 'playthrough_id', 'floor_id', 'dungeon_id');
create trigger dungeon_tokens_before_update_immutable
  before update of world_id, playthrough_id, dungeon_id, participation_id on public.dungeon_tokens
  for each row execute function public.dungeon_forbid_column_change('world_id', 'playthrough_id', 'dungeon_id', 'participation_id');

-- La niebla mide lo mismo que su piso. Primero se comprueba que quien escribe es GM del mundo (antes que cualquier otra
-- cosa, para que quien no lo es no pueda sondear por los mensajes de error); sin sesión (el servidor: seed,
-- migraciones) no se exige. Si el piso no existe en ese mundo no se dice nada: lo informa la clave foránea.
create function public.dungeon_fog_check_valid()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_floor record;
begin
  if (select auth.uid()) is not null
     and not coalesce(new.world_id = any (public.my_gm_world_ids()), false) then
    raise exception 'Solo el GM puede pintar la niebla' using errcode = '42501';
  end if;
  select f.cols, f.rows into v_floor
  from public.dungeon_floors f where f.id = new.floor_id and f.world_id = new.world_id;
  if found and (new.cols <> v_floor.cols or new.rows <> v_floor.rows) then
    raise exception 'La niebla tiene que medir lo mismo que el piso (% × %)', v_floor.cols, v_floor.rows
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger dungeon_fog_before_write_check_valid
  before insert or update on public.dungeon_fog
  for each row execute function public.dungeon_fog_check_valid();

-- Una ficha: la casilla cae dentro del piso, la participación es de esa partida y (al poner una nueva) no se pasa el
-- tope de 40 por partida y mazmorra. Mismo orden que arriba: GM primero. El tope serializa por mazmorra con un bloqueo
-- de su fila, como los límites de la etapa 1.
create function public.dungeon_tokens_check_valid()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_floor record;
begin
  if (select auth.uid()) is not null
     and not coalesce(new.world_id = any (public.my_gm_world_ids()), false) then
    raise exception 'Solo el GM puede mover las fichas' using errcode = '42501';
  end if;

  select f.cols, f.rows into v_floor
  from public.dungeon_floors f where f.id = new.floor_id and f.world_id = new.world_id;
  if found and (new.col >= v_floor.cols or new."row" >= v_floor.rows) then
    raise exception 'La ficha tiene que caer dentro del piso (% × %)', v_floor.cols, v_floor.rows
      using errcode = '23514';
  end if;

  if new.participation_id is not null and not exists (
       select 1 from public.participations p
       where p.id = new.participation_id and p.playthrough_id = new.playthrough_id and p.world_id = new.world_id) then
    raise exception 'La participación de la ficha tiene que ser de esa partida' using errcode = '23503';
  end if;

  if tg_op = 'INSERT' then
    perform 1 from public.dungeons d where d.id = new.dungeon_id for update;
    if (select count(*) from public.dungeon_tokens t
        where t.playthrough_id = new.playthrough_id and t.dungeon_id = new.dungeon_id) >= 40 then
      raise exception 'Una partida tiene como máximo 40 fichas por mazmorra' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger dungeon_tokens_before_write_check_valid
  before insert or update on public.dungeon_tokens
  for each row execute function public.dungeon_tokens_check_valid();

-- Cambiar el ancho o el alto de un piso: la niebla pintada ya no cuadra (se borra, de todas las partidas) y las fichas
-- que quedan fuera de la grilla nueva se borran. Corre DESPUÉS del cambio; los borrados avisan como cualquier otro.
create function public.dungeon_floors_after_resize()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.dungeon_fog where floor_id = new.id;
  delete from public.dungeon_tokens t where t.floor_id = new.id and (t.col >= new.cols or t."row" >= new.rows);
  return null;
end;
$$;

create trigger dungeon_floors_after_update_resize
  after update of cols, rows on public.dungeon_floors
  for each row
  when (old.cols is distinct from new.cols or old.rows is distinct from new.rows)
  execute function public.dungeon_floors_after_resize();

-- ---------------------------------------------------------------------------
-- Avisos: la función de la 2a, ahora también para la niebla y las fichas (ambas llevan su `dungeon_id`). Sin datos.
-- ---------------------------------------------------------------------------
create or replace function public.dungeon_state_notify()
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
    when 'dungeon_fog' then (v_row ->> 'dungeon_id')::uuid
    when 'dungeon_tokens' then (v_row ->> 'dungeon_id')::uuid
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

create trigger dungeon_fog_notify_changes
  after insert or update or delete on public.dungeon_fog
  for each row execute function public.dungeon_state_notify();
create trigger dungeon_tokens_notify_changes
  after insert or update or delete on public.dungeon_tokens
  for each row execute function public.dungeon_state_notify();

-- ---------------------------------------------------------------------------
-- RLS y permisos: solo el GM del mundo lee y escribe
-- ---------------------------------------------------------------------------
alter table public.dungeon_fog enable row level security;
alter table public.dungeon_tokens enable row level security;

create policy dungeon_fog_gm on public.dungeon_fog for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy dungeon_tokens_gm on public.dungeon_tokens for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

revoke all on public.dungeon_fog, public.dungeon_tokens from anon, authenticated;
grant select, insert, update, delete on public.dungeon_fog, public.dungeon_tokens to authenticated;

-- ---------------------------------------------------------------------------
-- dungeon_move_token: mueve la ficha (y, si hace falta, la pasa de piso) y, si se pide, revela y marca visitada la sala
-- de la casilla de llegada, todo en UNA transacción. `security invoker`: las políticas mandan, y además se exige ser GM
-- del mundo de la ficha (42501 si no, igual para una ficha ajena que para una que no existe). Fuera del piso falla
-- (23514) y un piso de otra mazmorra u otro mundo también (23503); si falla, no se revela nada. Una casilla sin sala
-- solo mueve la ficha; con `p_reveal` nulo o falso no se toca el estado de ninguna sala.
-- ---------------------------------------------------------------------------
create function public.dungeon_move_token(
  p_token_id uuid, p_floor_id uuid, p_col integer, p_row integer, p_reveal boolean)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_token record;
  v_room uuid;
begin
  select t.world_id, t.playthrough_id into v_token from public.dungeon_tokens t where t.id = p_token_id;
  if not found or not (v_token.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM puede mover las fichas de su mundo' using errcode = '42501';
  end if;

  update public.dungeon_tokens set floor_id = p_floor_id, col = p_col, "row" = p_row where id = p_token_id;

  if coalesce(p_reveal, false) then
    select r.id into v_room
    from public.dungeon_rooms r
    where r.floor_id = p_floor_id and r.world_id = v_token.world_id
      and p_col >= r.x and p_col < r.x + r.w and p_row >= r.y and p_row < r.y + r.h;
    if v_room is not null then
      insert into public.dungeon_room_states (playthrough_id, room_id, world_id, revealed, visited)
      values (v_token.playthrough_id, v_room, v_token.world_id, true, true)
      on conflict (playthrough_id, room_id) do update set revealed = true, visited = true;
    end if;
  end if;
end;
$$;

revoke execute on function public.dungeon_fog_check_valid(), public.dungeon_tokens_check_valid(),
  public.dungeon_floors_after_resize() from public, anon, authenticated;
revoke execute on function public.dungeon_move_token(uuid, uuid, integer, integer, boolean) from public, anon;
grant execute on function public.dungeon_move_token(uuid, uuid, integer, integer, boolean) to authenticated;
