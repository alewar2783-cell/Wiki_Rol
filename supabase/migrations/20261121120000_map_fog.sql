-- F9b (Niebla de guerra): la niebla de un mapa, por partida.
--
-- Una fila de `map_fog` es la niebla de UN mapa para UNA partida: una rejilla de `cols × rows` celdas de `cell`
-- píxeles (medidos sobre la imagen base del mapa) y una máscara de bits empaquetada en base64 (un bit por celda,
-- 1 = revelada, 0 = oculta). Sin fila no hay niebla: el mapa se ve entero, como hasta ahora.
--
-- Solo el GM escribe. Lee el GM del mundo y quien juega en ESA partida (W-10), y solo si ve el mapa: un jugador de
-- otra partida nunca recibe la máscara. La máscara es la zona que el GM ha ido revelando, así que es información
-- del GM hasta que llega a la partida correcta.
--
-- `map_fog_events` son avisos para el tiempo real, sin datos («la niebla de este mapa y esta partida cambió»):
-- cada quien vuelve a pedir su fila con sus permisos. NUNCA llevan la máscara. Nadie los escribe directamente:
-- los crea un disparador de `map_fog`.

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------
create table public.map_fog (
  map_id uuid not null,
  playthrough_id uuid not null,
  world_id uuid not null references public.worlds (id) on delete cascade,
  -- la rejilla: cols = ceil(width / cell), rows = ceil(height / cell) del mapa (lo vigila un disparador)
  cols integer not null check (cols between 1 and 512),
  rows integer not null check (rows between 1 and 512),
  cell integer not null check (cell between 1 and 8000),
  -- un bit por celda, empaquetado en base64: 4 × ceil(ceil(cols × rows / 8) / 3) caracteres, ni uno más ni uno menos
  mask text not null
    check (mask ~ '^[A-Za-z0-9+/]*={0,2}$'),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references public.profiles (id) on delete set null,
  primary key (map_id, playthrough_id),
  -- (aritmética entera: ceil(n / d) = (n + d - 1) / d)
  check (char_length(mask) = (((cols * rows + 7) / 8 + 2) / 3) * 4),
  foreign key (map_id, world_id) references public.maps (id, world_id) on delete cascade,
  foreign key (playthrough_id, world_id) references public.playthroughs (id, world_id) on delete cascade
);

create index map_fog_playthrough_idx on public.map_fog (playthrough_id);
create index map_fog_world_idx on public.map_fog (world_id);

create trigger map_fog_set_updated_at before update on public.map_fog
  for each row execute function public.set_updated_at();
-- (la clave de la fila son las dos columnas: «mapa:partida»)
create trigger map_fog_audit after insert or update or delete on public.map_fog
  for each row execute function public.audit_row('map_id', 'playthrough_id');

comment on table public.map_fog is
  'Niebla de guerra (F9b): máscara de bits en base64 por mapa y partida. Escribe solo el GM; lee el GM y la partida, si ven el mapa.';

-- Avisos para el tiempo real. Sin claves foráneas a propósito: el disparador de baja de `map_fog` también corre
-- cuando se borra el mapa, la partida o el mundo (cascada), y un aviso que apunta a algo recién borrado no puede
-- fallar. Duran una hora (los borra el propio disparador) y no llevan nada de la niebla.
create table public.map_fog_events (
  id bigint generated always as identity primary key,
  world_id uuid not null,
  map_id uuid not null,
  playthrough_id uuid not null,
  created_at timestamptz not null default now()
);

create index map_fog_events_created_idx on public.map_fog_events (created_at);

comment on table public.map_fog_events is
  'Avisos de cambio de niebla (F9b), solo para el tiempo real. Sin datos; los crea el disparador de map_fog.';

-- ---------------------------------------------------------------------------
-- Reglas que dependen de otras filas
-- ---------------------------------------------------------------------------
-- 1. Solo el GM del mundo (antes que cualquier otra comprobación, para que quien no lo es no pueda sondear los
--    mapas del mundo por los mensajes de error). auth.uid() nulo = el propio servidor (seed, migraciones).
-- 2. La rejilla corresponde al mapa: cols = ceil(width / cell), rows = ceil(height / cell). Solo se mira el mapa
--    DE ESTE MUNDO (ya validado el GM); si no existe, la clave foránea responde con su propio error.
-- 3. `updated_by` lo pone la base (el cliente no tiene permiso sobre la columna).
create function public.map_fog_check_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_map record;
  v_uid uuid := (select auth.uid());
begin
  -- (con world_id nulo la comparación da NULL: coalesce lo cuenta como «no es GM»)
  if v_uid is not null
     and not coalesce(new.world_id = any (public.my_gm_world_ids()), false) then
    raise exception 'Solo el GM puede cambiar la niebla de un mapa' using errcode = '42501';
  end if;

  select m.width, m.height into v_map
  from public.maps m where m.id = new.map_id and m.world_id = new.world_id;
  -- (solo con `cell` en rango: si no, se salta la cuenta y responde el CHECK de la columna, sin dividir por cero)
  if found and new.cell between 1 and 8000
     and (new.cols is distinct from (v_map.width + new.cell - 1) / new.cell
          or new.rows is distinct from (v_map.height + new.cell - 1) / new.cell) then
    raise exception 'La niebla (% × % celdas de % px) no corresponde al mapa de % × % px (% × % celdas)',
      new.cols, new.rows, new.cell, v_map.width, v_map.height,
      (v_map.width + new.cell - 1) / new.cell, (v_map.height + new.cell - 1) / new.cell
      using errcode = '23514';
  end if;

  -- (sin sesión —el servidor— se deja lo que haya: así el `on delete set null` de quien se borró no se deshace)
  if tg_op = 'UPDATE' and v_uid is not null then
    new.updated_by := v_uid;
  end if;
  return new;
end;
$$;

create trigger map_fog_before_write_check
  before insert or update on public.map_fog
  for each row execute function public.map_fog_check_write();

-- Aviso por cada alta, cambio y baja. Sin la máscara. De paso se barren los avisos de más de una hora.
create function public.map_fog_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    insert into public.map_fog_events (world_id, map_id, playthrough_id)
    values (old.world_id, old.map_id, old.playthrough_id);
  else
    insert into public.map_fog_events (world_id, map_id, playthrough_id)
    values (new.world_id, new.map_id, new.playthrough_id);
  end if;
  delete from public.map_fog_events where created_at < now() - interval '1 hour';
  return null;
end;
$$;

create trigger map_fog_notify_changes
  after insert or update or delete on public.map_fog
  for each row execute function public.map_fog_notify();

-- Si la imagen del mapa cambia de medidas, la rejilla de TODAS sus nieblas deja de corresponder (los jugadores
-- recibirían una máscara sobre otra rejilla y el GM no podría guardar): se borran, y el disparador de baja avisa
-- a los jugadores para que vuelvan a pedirlas. El GM la activa de nuevo.
create function public.maps_drop_fog_on_resize()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.map_fog where map_id = new.id;
  return null;
end;
$$;

create trigger maps_after_resize_drop_fog
  after update of width, height on public.maps
  for each row
  when (old.width is distinct from new.width or old.height is distinct from new.height)
  execute function public.maps_drop_fog_on_resize();

-- ---------------------------------------------------------------------------
-- RLS y permisos
-- ---------------------------------------------------------------------------
alter table public.map_fog enable row level security;
alter table public.map_fog_events enable row level security;

-- Lectura: una partida mía (o GM del mundo) Y un mapa que yo veo (el `exists` pasa por la RLS de `maps`)
create policy map_fog_select on public.map_fog for select to authenticated
  using (
    (playthrough_id = any ((select public.my_playthrough_ids())::uuid[])
     or world_id = any ((select public.my_gm_world_ids())::uuid[]))
    and exists (select 1 from public.maps m where m.id = map_fog.map_id)
  );
-- Escritura: solo el GM del mundo
create policy map_fog_insert_gm on public.map_fog for insert to authenticated
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy map_fog_update_gm on public.map_fog for update to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy map_fog_delete_gm on public.map_fog for delete to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]));

-- Avisos: lo mismo que roll_events (partidas propias o GM del mundo)
create policy map_fog_events_select on public.map_fog_events for select to authenticated
  using (playthrough_id = any (public.my_playthrough_ids())
         or world_id = any (public.my_gm_world_ids()));

revoke all on public.map_fog, public.map_fog_events from anon, authenticated;

grant select on public.map_fog to authenticated;
-- (`updated_at` y `updated_by` los pone la base; mapa, partida y mundo no se cambian: se borra y se crea otra)
grant insert (map_id, playthrough_id, world_id, cols, rows, cell, mask) on public.map_fog to authenticated;
grant update (cols, rows, cell, mask) on public.map_fog to authenticated;
grant delete on public.map_fog to authenticated;

grant select on public.map_fog_events to authenticated;

alter publication supabase_realtime add table public.map_fog_events;

revoke execute on function public.map_fog_check_write(), public.map_fog_notify(), public.maps_drop_fog_on_resize()
  from public, anon, authenticated;
