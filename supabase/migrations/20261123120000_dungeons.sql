-- Mazmorras, etapa 1 (editor del GM): mazmorra → pisos → salas, puertas y pines.
--
-- Una MAZMORRA tiene hasta 20 pisos; cada PISO es una grilla de `cols × rows` casillas (1–60); una SALA es un
-- rectángulo de casillas `[x, x+w) × [y, y+h)` (no se superponen en un piso); una PUERTA vive en el borde
-- entre dos casillas de dos salas distintas; un PIN cuelga de una sala (con posición `dx, dy` dentro de ella o sin
-- posición). Escribe y lee SOLO el GM del mundo: ningún dato de mazmorras llega a un jugador.
--
-- La base vigila la geometría (rangos, superposición, puertas válidas, pines dentro de su sala, límites por
-- conteo) para que ninguna ruta de escritura (la aplicación, un script, `replace_floor_content`) pueda romperla.

create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------
create table public.dungeons (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  page_id uuid, -- página asociada (opcional)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, world_id),
  foreign key (page_id, world_id) references public.pages (id, world_id) on delete set null (page_id)
);

create table public.dungeon_floors (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  dungeon_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 60),
  position text not null default 'a0' collate "C", -- orden de los pisos (índice fraccionario)
  cols integer not null check (cols between 1 and 60),
  rows integer not null check (rows between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, world_id),
  unique (id, dungeon_id),
  foreign key (dungeon_id, world_id) references public.dungeons (id, world_id) on delete cascade
);

create table public.dungeon_rooms (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  floor_id uuid not null,
  -- casillas: x hacia la derecha, y hacia abajo; que entre en la grilla lo vigila un disparador
  x integer not null check (x >= 0),
  y integer not null check (y >= 0),
  w integer not null check (w >= 1),
  h integer not null check (h >= 1),
  name text not null default '' check (char_length(name) <= 80),
  room_type text not null default 'chamber' check (room_type in (
    'entrance', 'corridor', 'chamber', 'treasure', 'boss', 'rest', 'other')),
  danger text not null default 'safe' check (danger in ('safe', 'low', 'medium', 'high', 'deadly')),
  light text not null default 'dim' check (light in ('dark', 'dim', 'lit')),
  length_text text not null default '' check (char_length(length_text) <= 20),
  width_text text not null default '' check (char_length(width_text) <= 20),
  height_text text not null default '' check (char_length(height_text) <= 20),
  read_aloud text not null default '' check (char_length(read_aloud) <= 4000),
  description text not null default '' check (char_length(description) <= 4000),
  gm_notes text not null default '' check (char_length(gm_notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, world_id),
  foreign key (floor_id, world_id) references public.dungeon_floors (id, world_id) on delete cascade,
  -- dos salas del mismo piso no comparten casillas (los rangos son [x, x+w) × [y, y+h))
  constraint dungeon_rooms_no_overlap exclude using gist (
    floor_id extensions.gist_uuid_ops with =,
    int4range(x, x + w) with &&,
    int4range(y, y + h) with &&)
);

create table public.dungeon_doors (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  floor_id uuid not null,
  -- (x, y, 'n') = borde entre (x, y-1) y (x, y); (x, y, 'w') = borde entre (x-1, y) y (x, y)
  x integer not null check (x >= 0),
  y integer not null check (y >= 0),
  side text not null check (side in ('n', 'w')),
  kind text not null default 'normal' check (kind in ('normal', 'locked', 'secret')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (floor_id, x, y, side),
  foreign key (floor_id, world_id) references public.dungeon_floors (id, world_id) on delete cascade
);

create table public.dungeon_pins (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  room_id uuid not null,
  -- posición relativa a la esquina de la sala: los dos o ninguno (que caiga dentro lo vigila un disparador)
  dx integer check (dx >= 0),
  dy integer check (dy >= 0),
  kind text not null check (kind in ('enemy', 'loot', 'trap', 'puzzle', 'npc', 'object', 'note', 'stairs')),
  label text not null default '' check (char_length(label) <= 80),
  quantity integer not null default 1 check (quantity between 1 and 999),
  notes text not null default '' check (char_length(notes) <= 2000),
  target_page_id uuid,
  target_floor_id uuid, -- solo en una escalera: un piso de la misma mazmorra (lo vigila un disparador)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((dx is null) = (dy is null)),
  check (target_floor_id is null or kind = 'stairs'),
  foreign key (room_id, world_id) references public.dungeon_rooms (id, world_id) on delete cascade,
  foreign key (target_page_id, world_id) references public.pages (id, world_id)
    on delete set null (target_page_id),
  foreign key (target_floor_id, world_id) references public.dungeon_floors (id, world_id)
    on delete set null (target_floor_id)
);

create index dungeons_world_idx on public.dungeons (world_id);
create index dungeons_page_idx on public.dungeons (page_id) where page_id is not null;
create index dungeon_floors_dungeon_idx on public.dungeon_floors (dungeon_id, position);
create index dungeon_pins_room_idx on public.dungeon_pins (room_id);
create index dungeon_pins_target_page_idx on public.dungeon_pins (target_page_id) where target_page_id is not null;
create index dungeon_pins_target_floor_idx on public.dungeon_pins (target_floor_id) where target_floor_id is not null;

create trigger dungeons_set_updated_at before update on public.dungeons
  for each row execute function public.set_updated_at();
create trigger dungeon_floors_set_updated_at before update on public.dungeon_floors
  for each row execute function public.set_updated_at();
create trigger dungeon_rooms_set_updated_at before update on public.dungeon_rooms
  for each row execute function public.set_updated_at();
create trigger dungeon_doors_set_updated_at before update on public.dungeon_doors
  for each row execute function public.set_updated_at();
create trigger dungeon_pins_set_updated_at before update on public.dungeon_pins
  for each row execute function public.set_updated_at();
create trigger dungeons_audit after insert or update or delete on public.dungeons
  for each row execute function public.audit_row();
create trigger dungeon_floors_audit after insert or update or delete on public.dungeon_floors
  for each row execute function public.audit_row();
create trigger dungeon_rooms_audit after insert or update or delete on public.dungeon_rooms
  for each row execute function public.audit_row();
create trigger dungeon_doors_audit after insert or update or delete on public.dungeon_doors
  for each row execute function public.audit_row();
create trigger dungeon_pins_audit after insert or update or delete on public.dungeon_pins
  for each row execute function public.audit_row();

comment on table public.dungeons is
  'Mazmorras del mundo (etapa 1: editor del GM). Pisos, salas, puertas y pines; lee y escribe solo el GM.';

-- ---------------------------------------------------------------------------
-- Reglas que dependen de otras filas (disparadores; search_path vacío)
-- ---------------------------------------------------------------------------

-- ¿Es válida una puerta? Sus dos casillas están en dos salas distintas del mismo piso.
create function public.dungeon_door_is_valid(p_floor_id uuid, p_x integer, p_y integer, p_side text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.dungeon_rooms a, public.dungeon_rooms b
    where a.floor_id = p_floor_id and b.floor_id = p_floor_id and a.id <> b.id
      -- casilla del lado norte/oeste: (x, y-1) o (x-1, y)
      and a.x <= p_x - (p_side = 'w')::int and p_x - (p_side = 'w')::int < a.x + a.w
      and a.y <= p_y - (p_side = 'n')::int and p_y - (p_side = 'n')::int < a.y + a.h
      and b.x <= p_x and p_x < b.x + b.w
      and b.y <= p_y and p_y < b.y + b.h
  );
$$;

-- Una sala cabe en la grilla de su piso
create function public.dungeon_rooms_check_inside()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_floor record;
begin
  select f.cols, f.rows into v_floor from public.dungeon_floors f where f.id = new.floor_id;
  -- (si el piso no existe, lo informa la clave foránea)
  if v_floor.cols is not null and (new.x + new.w > v_floor.cols or new.y + new.h > v_floor.rows) then
    raise exception 'La sala tiene que caer dentro de la grilla del piso (% × %)', v_floor.cols, v_floor.rows
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger dungeon_rooms_before_write_check_inside
  before insert or update of x, y, w, h, floor_id on public.dungeon_rooms
  for each row execute function public.dungeon_rooms_check_inside();

-- Achicar la grilla de un piso no puede dejar salas afuera
create function public.dungeon_floors_check_rooms_inside()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.dungeon_rooms r
             where r.floor_id = new.id and (r.x + r.w > new.cols or r.y + r.h > new.rows)) then
    raise exception 'Hay salas fuera de la nueva grilla del piso' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger dungeon_floors_before_update_check_rooms_inside
  before update of cols, rows on public.dungeon_floors
  for each row execute function public.dungeon_floors_check_rooms_inside();

-- Una puerta separa dos salas distintas del mismo piso
create function public.dungeon_doors_check_valid()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.dungeon_door_is_valid(new.floor_id, new.x, new.y, new.side) then
    raise exception 'Una puerta tiene que estar entre dos salas distintas' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger dungeon_doors_before_write_check_valid
  before insert or update of floor_id, x, y, side on public.dungeon_doors
  for each row execute function public.dungeon_doors_check_valid();

-- Mover, achicar o borrar una sala: las puertas del piso que dejan de separar dos salas se borran
-- (se revisan TODAS las del piso, no solo las de esa sala; las que siguen siendo válidas no se tocan).
-- Crear una sala no invalida ninguna puerta, por eso no hay disparador de insert.
create function public.dungeon_rooms_cleanup_doors()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.dungeon_doors d
  where d.floor_id = old.floor_id
    and not public.dungeon_door_is_valid(d.floor_id, d.x, d.y, d.side);
  return null;
end;
$$;

create trigger dungeon_rooms_after_update_cleanup_doors
  after update of x, y, w, h, floor_id on public.dungeon_rooms
  for each row execute function public.dungeon_rooms_cleanup_doors();
create trigger dungeon_rooms_after_delete_cleanup_doors
  after delete on public.dungeon_rooms
  for each row execute function public.dungeon_rooms_cleanup_doors();

-- Achicar una sala: los pines que quedan fuera pierden su posición (dx y dy nulos), no se borran
create function public.dungeon_rooms_reset_pins_outside()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.dungeon_pins p set dx = null, dy = null
  where p.room_id = new.id and p.dx is not null and (p.dx >= new.w or p.dy >= new.h);
  return null;
end;
$$;

create trigger dungeon_rooms_after_update_reset_pins_outside
  after update of w, h on public.dungeon_rooms
  for each row execute function public.dungeon_rooms_reset_pins_outside();

-- Un pin con posición cae dentro de su sala
create function public.dungeon_pins_check_inside()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room record;
begin
  if new.dx is not null then
    select r.w, r.h into v_room from public.dungeon_rooms r where r.id = new.room_id;
    if v_room.w is not null and (new.dx >= v_room.w or new.dy >= v_room.h) then
      raise exception 'El pin tiene que caer dentro de su sala (% × %)', v_room.w, v_room.h
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger dungeon_pins_before_write_check_inside
  before insert or update of dx, dy, room_id on public.dungeon_pins
  for each row execute function public.dungeon_pins_check_inside();

-- Una escalera lleva a un piso de la MISMA mazmorra
create function public.dungeon_pins_check_target_floor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.target_floor_id is not null and (
       select f.dungeon_id from public.dungeon_floors f where f.id = new.target_floor_id
     ) is distinct from (
       select f.dungeon_id from public.dungeon_rooms r
       join public.dungeon_floors f on f.id = r.floor_id where r.id = new.room_id
     ) then
    raise exception 'La escalera tiene que llevar a un piso de la misma mazmorra' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger dungeon_pins_before_write_check_target_floor
  before insert or update of target_floor_id, room_id on public.dungeon_pins
  for each row execute function public.dungeon_pins_check_target_floor();

-- Límites por conteo: 20 pisos por mazmorra, 200 salas y 400 puertas por piso, 40 pines por sala.
-- Se bloquea la fila padre (dos altas a la vez no se cuelan).
create function public.dungeon_floors_check_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.dungeons d where d.id = new.dungeon_id for update;
  if (select count(*) from public.dungeon_floors f where f.dungeon_id = new.dungeon_id) >= 20 then
    raise exception 'Una mazmorra tiene como máximo 20 pisos' using errcode = '23514';
  end if;
  return new;
end;
$$;

create function public.dungeon_rooms_check_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.dungeon_floors f where f.id = new.floor_id for update;
  if (select count(*) from public.dungeon_rooms r where r.floor_id = new.floor_id) >= 200 then
    raise exception 'Un piso tiene como máximo 200 salas' using errcode = '23514';
  end if;
  return new;
end;
$$;

create function public.dungeon_doors_check_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.dungeon_floors f where f.id = new.floor_id for update;
  if (select count(*) from public.dungeon_doors d where d.floor_id = new.floor_id) >= 400 then
    raise exception 'Un piso tiene como máximo 400 puertas' using errcode = '23514';
  end if;
  return new;
end;
$$;

create function public.dungeon_pins_check_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.dungeon_rooms r where r.id = new.room_id for update;
  if (select count(*) from public.dungeon_pins p where p.room_id = new.room_id) >= 40 then
    raise exception 'Una sala tiene como máximo 40 pines' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger dungeon_floors_before_insert_check_limit
  before insert on public.dungeon_floors
  for each row execute function public.dungeon_floors_check_limit();
create trigger dungeon_rooms_before_insert_check_limit
  before insert on public.dungeon_rooms
  for each row execute function public.dungeon_rooms_check_limit();
create trigger dungeon_doors_before_insert_check_limit
  before insert on public.dungeon_doors
  for each row execute function public.dungeon_doors_check_limit();
create trigger dungeon_pins_before_insert_check_limit
  before insert on public.dungeon_pins
  for each row execute function public.dungeon_pins_check_limit();

-- Las columnas que atan una fila a su padre (y el mundo) no cambian nunca: así ni la regla de «escalera dentro de
-- la misma mazmorra» ni los límites por conteo se esquivan moviendo una fila a otro padre.
create function public.dungeon_forbid_column_change()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_col text;
begin
  foreach v_col in array tg_argv loop
    if to_jsonb(new) -> v_col is distinct from to_jsonb(old) -> v_col then
      raise exception 'La columna % de % no se puede cambiar', v_col, tg_table_name using errcode = '23514';
    end if;
  end loop;
  return new;
end;
$$;

create trigger dungeons_before_update_immutable
  before update of world_id on public.dungeons
  for each row execute function public.dungeon_forbid_column_change('world_id');
create trigger dungeon_floors_before_update_immutable
  before update of world_id, dungeon_id on public.dungeon_floors
  for each row execute function public.dungeon_forbid_column_change('world_id', 'dungeon_id');
create trigger dungeon_rooms_before_update_immutable
  before update of world_id, floor_id on public.dungeon_rooms
  for each row execute function public.dungeon_forbid_column_change('world_id', 'floor_id');
create trigger dungeon_doors_before_update_immutable
  before update of world_id, floor_id on public.dungeon_doors
  for each row execute function public.dungeon_forbid_column_change('world_id', 'floor_id');
create trigger dungeon_pins_before_update_immutable
  before update of world_id, room_id on public.dungeon_pins
  for each row execute function public.dungeon_forbid_column_change('world_id', 'room_id');

-- ---------------------------------------------------------------------------
-- RLS: solo el GM del mundo lee y escribe
-- ---------------------------------------------------------------------------
alter table public.dungeons enable row level security;
alter table public.dungeon_floors enable row level security;
alter table public.dungeon_rooms enable row level security;
alter table public.dungeon_doors enable row level security;
alter table public.dungeon_pins enable row level security;

create policy dungeons_gm on public.dungeons for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy dungeon_floors_gm on public.dungeon_floors for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy dungeon_rooms_gm on public.dungeon_rooms for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy dungeon_doors_gm on public.dungeon_doors for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy dungeon_pins_gm on public.dungeon_pins for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

revoke all on public.dungeons, public.dungeon_floors, public.dungeon_rooms, public.dungeon_doors,
  public.dungeon_pins from anon, authenticated;
grant select, insert, update, delete on public.dungeons, public.dungeon_floors, public.dungeon_rooms,
  public.dungeon_doors, public.dungeon_pins to authenticated;

-- ---------------------------------------------------------------------------
-- replace_floor_content: reemplaza salas, puertas y pines de UN piso en una sola transacción.
-- `security invoker`: las políticas de arriba mandan (un jugador no ve el piso: 42501). Si algo falla, el error
-- sube y no cambia nada. p_rooms = [{x,y,w,h,name,room_type}], p_doors = [{x,y,side,kind}].
-- ---------------------------------------------------------------------------
create function public.replace_floor_content(p_floor_id uuid, p_rooms jsonb, p_doors jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_world uuid;
begin
  -- (bloquea el piso: dos reemplazos a la vez no se mezclan)
  select f.world_id into v_world from public.dungeon_floors f where f.id = p_floor_id for update;
  -- un piso que no existe responde igual que uno ajeno
  if v_world is null or not (v_world = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM puede reemplazar el contenido de un piso de su mundo' using errcode = '42501';
  end if;

  -- los pines se van en cascada con sus salas
  delete from public.dungeon_doors where floor_id = p_floor_id;
  delete from public.dungeon_rooms where floor_id = p_floor_id;

  insert into public.dungeon_rooms (world_id, floor_id, x, y, w, h, name, room_type)
  select v_world, p_floor_id, r.x, r.y, r.w, r.h, coalesce(r.name, ''), coalesce(r.room_type, 'chamber')
  from jsonb_to_recordset(coalesce(p_rooms, '[]'::jsonb))
    as r(x integer, y integer, w integer, h integer, name text, room_type text);

  insert into public.dungeon_doors (world_id, floor_id, x, y, side, kind)
  select v_world, p_floor_id, d.x, d.y, d.side, coalesce(d.kind, 'normal')
  from jsonb_to_recordset(coalesce(p_doors, '[]'::jsonb))
    as d(x integer, y integer, side text, kind text);
end;
$$;

revoke execute on function public.dungeon_door_is_valid(uuid, integer, integer, text),
  public.dungeon_rooms_check_inside(), public.dungeon_floors_check_rooms_inside(),
  public.dungeon_doors_check_valid(), public.dungeon_rooms_cleanup_doors(),
  public.dungeon_rooms_reset_pins_outside(), public.dungeon_pins_check_inside(),
  public.dungeon_pins_check_target_floor(), public.dungeon_floors_check_limit(),
  public.dungeon_rooms_check_limit(), public.dungeon_doors_check_limit(), public.dungeon_pins_check_limit(),
  public.dungeon_forbid_column_change()
  from public, anon, authenticated;
revoke execute on function public.replace_floor_content(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.replace_floor_content(uuid, jsonb, jsonb) to authenticated;
