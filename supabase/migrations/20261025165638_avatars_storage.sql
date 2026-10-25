-- F0 paso 3 — Foto de perfil en Supabase Storage (STRUCTURE §6, PERMISSIONS §6)
-- Primer uso de Storage: cada usuario sube su foto a avatars/{su id}/avatar.webp

-- 1. Dónde guardamos la foto subida (además de avatar_url, que trae la foto de Google)
alter table public.profiles add column avatar_path text;

comment on column public.profiles.avatar_path is
  'Ruta en el bucket privado "avatars" ({user_id}/avatar.webp). Tiene prioridad sobre avatar_url.';

-- 2. Bucket PRIVADO: nada es público; se lee con URLs firmadas que caducan.
--    Solo WebP (comprimimos en el navegador antes de subir) y máximo 1 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 1048576, array['image/webp']);

-- 3. Reglas (RLS de storage.objects): cada usuario solo toca SU carpeta.
--    storage.foldername(name)[1] es la primera carpeta de la ruta, o sea el id del usuario.
create policy avatars_select_own on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy avatars_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy avatars_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy avatars_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- En F1: los miembros de un mismo mundo podrán ver las fotos de sus compañeros.
