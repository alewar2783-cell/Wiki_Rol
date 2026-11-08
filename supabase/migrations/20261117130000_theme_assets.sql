-- F7 (Theming Engine), paso 2: las imágenes de los temas y los íconos de imagen.
--
-- - can_read_asset suma dos casos: el fondo de un tema (lo lee cualquier miembro de ese mundo) y la imagen de ícono de una
--   página, solo si quien pregunta puede ver esa página (así una página oculta no filtra su ícono).
-- - pages.icon acepta, además de un texto corto (el emoji), el formato `asset:<uuid>` de una imagen del mundo.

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
      and public.can_see(p.world_id, p.eff_visibility, p.eff_visible_to, p.owner_user_id)
  );
$$;

alter table public.pages drop constraint pages_icon_check;
alter table public.pages add constraint pages_icon_check
  check (icon is null or char_length(icon) <= 16
         or icon ~ '^asset:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
