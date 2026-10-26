-- F2.5: imágenes de los mundos en Supabase Storage (ADR-007, DATA_MODEL §3.8, PERMISSIONS §6).
--
-- - Bucket PRIVADO "world-assets". Rutas {world_id}/{asset_id}.webp (+ _thumb.webp): nunca el
--   nombre original del archivo, que podría ser un spoiler ("traidor_final.png").
-- - Un archivo se puede leer si lo usa algún bloque que el usuario puede ver (o si es el GM).
-- - El servidor firma URLs con la sesión del usuario: si estas reglas no lo dejan, no hay URL.

create type public.asset_kind as enum ('image', 'audio', 'map', 'other');

create table public.assets (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  storage_path text not null unique,
  thumb_path text unique,
  kind public.asset_kind not null default 'image',
  mime text not null,
  size_bytes bigint not null check (size_bytes >= 0),
  width integer check (width > 0),
  height integer check (height > 0),
  uploaded_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  -- el archivo vive en la carpeta de su mundo
  check (storage_path like world_id::text || '/%'),
  check (thumb_path is null or thumb_path like world_id::text || '/%')
);

comment on table public.assets is
  'Metadatos de los archivos del mundo; el archivo está en Storage (bucket world-assets).';

create index assets_world_idx on public.assets (world_id);
-- Para encontrar rápido qué bloques usan una imagen
create index blocks_image_asset_idx on public.blocks ((content ->> 'asset_id')) where type = 'image';

create trigger assets_audit after insert or update or delete on public.assets
  for each row execute function public.audit_row();

-- ¿El usuario actual puede ver este archivo? GM: siempre. Jugador: si algún bloque que lo usa
-- es visible para él (la visibilidad del bloque ya incluye la de su página y sus contenedores).
create function public.can_read_asset(p_asset_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.assets a
    where a.id = p_asset_id and a.world_id = any (public.my_gm_world_ids())
  )
  or exists (
    select 1
    from public.blocks b
    join public.pages p on p.id = b.page_id
    where b.type = 'image'
      and b.content ->> 'asset_id' = p_asset_id::text
      and b.deleted_at is null
      and p.deleted_at is null
      and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)
  );
$$;

alter table public.assets enable row level security;

create policy assets_select on public.assets for select to authenticated
  using (public.can_read_asset(id));

create policy assets_insert_gm on public.assets for insert to authenticated
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

create policy assets_update_gm on public.assets for update to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));

-- ---------------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('world-assets', 'world-assets', false, 5242880, array['image/webp']);

-- ¿Puede el usuario leer este objeto de Storage? Solo si su asset es legible.
create function public.can_read_world_object(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.assets a
    where (a.storage_path = p_name or a.thumb_path = p_name)
      and public.can_read_asset(a.id)
  );
$$;

-- ¿Es la carpeta de un mundo del que el usuario es GM?
create function public.is_gm_world_folder(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (storage.foldername(p_name))[1] = any (
    select unnest(public.my_gm_world_ids())::text
  );
$$;

create policy world_assets_select on storage.objects for select to authenticated
  using (bucket_id = 'world-assets' and public.can_read_world_object(name));

create policy world_assets_insert_gm on storage.objects for insert to authenticated
  with check (bucket_id = 'world-assets' and public.is_gm_world_folder(name));

create policy world_assets_update_gm on storage.objects for update to authenticated
  using (bucket_id = 'world-assets' and public.is_gm_world_folder(name))
  with check (bucket_id = 'world-assets' and public.is_gm_world_folder(name));

create policy world_assets_delete_gm on storage.objects for delete to authenticated
  using (bucket_id = 'world-assets' and public.is_gm_world_folder(name));

revoke execute on function public.can_read_asset(uuid), public.can_read_world_object(text),
  public.is_gm_world_folder(text) from public, anon;
grant execute on function public.can_read_asset(uuid), public.can_read_world_object(text),
  public.is_gm_world_folder(text) to authenticated;
