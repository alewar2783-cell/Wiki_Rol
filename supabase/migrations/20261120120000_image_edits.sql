-- F9a (Editor de imágenes): ediciones de imágenes del mundo.
--
-- Cada fila de `image_edits` es el RESULTADO de una edición: el archivo nuevo que salió de «Aplicar» (`asset_id`),
-- la imagen ORIGINAL sobre la que se aplicaron las ediciones (`source_asset_id`) y lo que se dibujó o filtró
-- (`annotations`, `filters`) para poder seguir editando. «Volver a la original» es apuntar de nuevo a `source_asset_id`.
--
-- La original es siempre la raíz: editar de nuevo una imagen ya editada parte de la misma original, así que `source`
-- nunca es ella misma el resultado de otra edición (lo vigila un disparador). Las anotaciones pueden llevar texto del
-- GM (pistas, notas), por eso la tabla es SOLO del GM: un jugador no lee, inserta ni borra nada. No se modifica una
-- fila (no hay permiso de update): una edición nueva es un archivo nuevo y una fila nueva.
--
-- La forma fina de las formas y los filtros la validan Zod en el cliente y el servidor; aquí solo van los topes
-- que protegen la base: tipo (arreglo / objeto), cantidad y peso.

-- ---------------------------------------------------------------------------
-- Tabla
-- ---------------------------------------------------------------------------
create table public.image_edits (
  -- el archivo resultante; si se borra, se va su edición
  asset_id uuid primary key,
  world_id uuid not null references public.worlds (id) on delete cascade,
  -- la original (la raíz): no puede ser a su vez un resultado
  source_asset_id uuid not null,
  annotations jsonb not null default '[]'
    check (case when jsonb_typeof(annotations) = 'array'
                then jsonb_array_length(annotations) <= 400 and octet_length(annotations::text) < 262144
                else false end),
  filters jsonb not null default '{}'
    check (case when jsonb_typeof(filters) = 'object'
                then octet_length(filters::text) < 4096
                else false end),
  -- píxeles del archivo resultante (iguales a los de `assets`, lo vigila un disparador)
  width integer not null check (width between 1 and 4096),
  height integer not null check (height between 1 and 4096),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (source_asset_id <> asset_id),
  foreign key (asset_id, world_id) references public.assets (id, world_id) on delete cascade,
  foreign key (source_asset_id, world_id) references public.assets (id, world_id)
);

create index image_edits_source_idx on public.image_edits (source_asset_id);
create index image_edits_world_idx on public.image_edits (world_id);

-- (la clave de la fila es `asset_id`: esta tabla no tiene `id`)
create trigger image_edits_audit after insert or update or delete on public.image_edits
  for each row execute function public.audit_row('asset_id');

comment on table public.image_edits is
  'Ediciones de imágenes (F9a): resultado → original + anotaciones + filtros. Solo del GM; no se modifica, se crea otra.';

-- ---------------------------------------------------------------------------
-- Reglas que dependen de otras filas
-- ---------------------------------------------------------------------------
-- 1. Solo el GM del mundo (antes que cualquier otra comprobación, para que un jugador no pueda sondear los
--    archivos del mundo por los mensajes de error). auth.uid() nulo = el propio servidor (seed, migraciones).
-- 2. La original es la raíz: no es el resultado de otra edición, y el resultado no es la original de otra
--    (la relación es de un solo nivel en los dos sentidos).
-- 3. Las medidas coinciden con las del archivo resultante, y este las tiene registradas.
--    (Si el archivo no existe, se deja pasar: la clave foránea responde con su propio error.)
-- Las comprobaciones 2 y 3 solo miran archivos y ediciones DE ESTE MUNDO (ya validado el GM): lo de otro mundo
-- no se cuela en los mensajes de error; la clave foránea responde sin datos del archivo.
create function public.image_edits_check_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_asset record;
begin
  -- (con world_id nulo la comparación da NULL: coalesce lo cuenta como «no es GM»)
  if (select auth.uid()) is not null
     and not coalesce(new.world_id = any (public.my_gm_world_ids()), false) then
    raise exception 'Solo el GM puede registrar ediciones de imágenes' using errcode = '42501';
  end if;

  if exists (select 1 from public.image_edits e
             where e.asset_id = new.source_asset_id and e.world_id = new.world_id) then
    raise exception 'La imagen original de una edición no puede ser, a su vez, el resultado de otra edición'
      using errcode = '23514';
  end if;
  if exists (select 1 from public.image_edits e
             where e.source_asset_id = new.asset_id and e.world_id = new.world_id) then
    raise exception 'El resultado de una edición no puede ser, a su vez, la imagen original de otra edición'
      using errcode = '23514';
  end if;

  select a.width, a.height into v_asset
  from public.assets a where a.id = new.asset_id and a.world_id = new.world_id;
  if found and (v_asset.width is distinct from new.width or v_asset.height is distinct from new.height) then
    raise exception 'El tamaño de la edición (% × %) no coincide con el de su imagen (% × %)',
      new.width, new.height, v_asset.width, v_asset.height using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger image_edits_before_insert_check
  before insert on public.image_edits
  for each row execute function public.image_edits_check_insert();

-- ---------------------------------------------------------------------------
-- RLS y permisos: solo el GM del mundo; sin update
-- ---------------------------------------------------------------------------
alter table public.image_edits enable row level security;

create policy image_edits_select_gm on public.image_edits for select to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy image_edits_insert_gm on public.image_edits for insert to authenticated
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy image_edits_delete_gm on public.image_edits for delete to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]));

revoke all on public.image_edits from anon, authenticated;

grant select on public.image_edits to authenticated;
-- (`created_by` y `created_at` los pone la base)
grant insert (asset_id, world_id, source_asset_id, annotations, filters, width, height)
  on public.image_edits to authenticated;
grant delete on public.image_edits to authenticated;

revoke execute on function public.image_edits_check_insert() from public, anon, authenticated;
