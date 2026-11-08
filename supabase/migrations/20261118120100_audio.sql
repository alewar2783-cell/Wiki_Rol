-- F8a (audio): duración de los audios, tope del bucket y lectura de audios en can_read_asset.
-- Un audio no tiene visibilidad propia: se lee si se ve el bloque `audio` (o su portada) o la propiedad
-- `audio` que lo usa, y SIEMPRE del mismo mundo que el bloque o la propiedad.

alter table public.assets add column duration_s numeric check (duration_s > 0);

-- Bucket: además de WebP, los cuatro formatos de audio; tope de 20 MiB (cada tipo tiene el suyo en la
-- aplicación: imagen 5 MB, audio 20 MB; 8b lo sube a 30 MiB para los mapas)
update storage.buckets
set file_size_limit = 20971520,
    allowed_mime_types = array['image/webp', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/x-m4a']
where id = 'world-assets';

create index blocks_audio_asset_idx on public.blocks ((content ->> 'asset_id')) where type = 'audio';

create or replace function public.can_read_asset(p_asset_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.assets a
    where a.id = p_asset_id
      and (a.world_id = any (public.my_gm_world_ids()) or public.is_my_portrait_path(a.storage_path))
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
  )
  or exists (
    select 1
    from public.infobox_images i
    join public.pages p on p.id = i.page_id
    where i.asset_id = p_asset_id
      and p.deleted_at is null
      and public.can_see(i.world_id, i.eff_visibility, i.eff_visible_to, i.eff_owner_user_id)
  )
  or exists (
    select 1
    from public.page_property_values v
    join public.property_definitions d on d.id = v.property_id
    join public.pages p on p.id = v.page_id
    where d.type = 'image'
      and v.value ->> 'asset_id' = p_asset_id::text
      and p.deleted_at is null
      and public.can_see(v.world_id, v.eff_visibility, v.eff_visible_to, v.eff_owner_user_id)
  )
  or exists (
    select 1 from public.characters c
    where c.portrait_asset_id = p_asset_id and c.player_user_id = (select auth.uid())
  )
  or exists (
    select 1
    from public.characters c
    join public.participations pa on pa.character_id = c.id
    join public.character_sheets s on s.participation_id = pa.id
    join public.sheet_modules m on m.sheet_id = s.id
    where c.portrait_asset_id = p_asset_id
      and m.key = 'identidad' and m.is_public and m.archived_at is null
      and public.sheet_viewer(s.id) = 'mate'
  )
  or exists (
    select 1 from public.character_sheets s
    where s.portrait_asset_id = p_asset_id and s.kind = 'mini'
      and (public.sheet_viewer(s.id) = 'owner'
           or (public.sheet_viewer(s.id) = 'mate' and exists (
                 select 1 from public.sheet_modules m
                 where m.sheet_id = s.id and m.key = 'identidad' and m.is_public and m.archived_at is null)))
  )
  or exists (
    -- El fondo de un tema (F7): no es secreto, lo lee cualquier miembro del mundo
    select 1 from public.themes t
    where t.background ->> 'assetId' = p_asset_id::text
      and t.world_id = any (public.my_world_ids())
  )
  or exists (
    -- El ícono de imagen de una página (F7): solo si quien pregunta puede ver la página
    select 1 from public.pages p
    where p.icon = 'asset:' || p_asset_id::text
      and p.deleted_at is null
      -- la imagen tiene que ser DE ESE mundo: un ícono no abre la imagen de otro mundo
      and exists (select 1 from public.assets a where a.id = p_asset_id and a.world_id = p.world_id)
      and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)
  )
  or exists (
    -- Audio (F8a): el archivo o la portada de un bloque `audio` que quien pregunta puede ver
    select 1
    from public.blocks b
    join public.pages p on p.id = b.page_id
    join public.assets a on a.id = p_asset_id and a.world_id = b.world_id -- del MISMO mundo que el bloque
    where b.type = 'audio'
      and (b.content ->> 'asset_id' = p_asset_id::text or b.content ->> 'cover_asset_id' = p_asset_id::text)
      and b.deleted_at is null
      and p.deleted_at is null
      and public.can_see(b.world_id, b.eff_visibility, b.eff_visible_to, b.eff_owner_user_id)
  )
  or exists (
    -- Audio (F8a): el valor de una propiedad de tipo audio que quien pregunta puede ver
    select 1
    from public.page_property_values v
    join public.property_definitions d on d.id = v.property_id
    join public.pages p on p.id = v.page_id
    join public.assets a on a.id = p_asset_id and a.world_id = v.world_id
    where d.type = 'audio'
      and v.value ->> 'asset_id' = p_asset_id::text
      and p.deleted_at is null
      and public.can_see(v.world_id, v.eff_visibility, v.eff_visible_to, v.eff_owner_user_id)
  );
$$;
