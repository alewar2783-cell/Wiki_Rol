-- F8b (Mapas): lectura de las imágenes de los mapas, tope del bucket y endurecimiento de dos disparadores.
-- Ya estaba hecho en 20261119120000_maps.sql: el disparador que recalcula lo revelado a una partida cuando
-- alguien entra o sale (participations_after_change_refresh_maps) y `refresh_expansion` con los mapas.

-- ---------------------------------------------------------------------------
-- can_read_asset: la imagen base de un mapa y la de una capa se leen si se ve la fila
-- ---------------------------------------------------------------------------
-- Copia de la versión vigente (20261118120100_audio.sql; ninguna migración posterior la redefine) más dos
-- cláusulas al final. Un mapa o una capa no tienen visibilidad de archivo: la imagen se lee si se ve la fila
-- (visibilidad efectiva: ya combina mapa, capa y expansión activa) Y el archivo es del MISMO mundo.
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
  )
  or exists (
    -- Mapas (F8b): la imagen base de un mapa que quien pregunta puede ver (del MISMO mundo que el mapa)
    select 1
    from public.maps m
    join public.assets a on a.id = p_asset_id and a.world_id = m.world_id
    where m.base_asset_id = p_asset_id
      and public.can_see(m.world_id, m.eff_visibility, m.eff_visible_to, m.eff_owner_user_id)
  )
  or exists (
    -- Mapas (F8b): la imagen de una capa que quien pregunta puede ver (visibilidad efectiva: capa dentro de mapa)
    select 1
    from public.map_layers l
    join public.assets a on a.id = p_asset_id and a.world_id = l.world_id
    where l.asset_id = p_asset_id
      and public.can_see(l.world_id, l.eff_visibility, l.eff_visible_to, l.eff_owner_user_id)
  );
$$;


-- ---------------------------------------------------------------------------
-- El bucket admite hasta 30 MiB (los mapas pueden pesar más que una imagen normal; cada tipo tiene su
-- tope en la aplicación). Los tipos permitidos no cambian.
-- ---------------------------------------------------------------------------
update storage.buckets set file_size_limit = 31457280 where id = 'world-assets';

-- ---------------------------------------------------------------------------
-- Endurecimiento: los disparadores security definer solo leen filas del mismo mundo que la fila nueva.
-- Así, un uuid de otro mundo no revela sus medidas en el mensaje de error: la clave foránea compuesta
-- falla enseguida (23503) sin que el disparador las haya mirado.
-- ---------------------------------------------------------------------------
create or replace function public.maps_check_base_asset()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_asset record;
begin
  select a.width, a.height into v_asset
  from public.assets a where a.id = new.base_asset_id and a.world_id = new.world_id;
  if v_asset.width is not null and v_asset.height is not null
     and (v_asset.width <> new.width or v_asset.height <> new.height) then
    raise exception 'El tamaño del mapa (% × %) no coincide con el de su imagen (% × %)',
      new.width, new.height, v_asset.width, v_asset.height using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function public.map_pins_check_inside()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_map record;
begin
  select m.width, m.height into v_map from public.maps m where m.id = new.map_id and m.world_id = new.world_id;
  if v_map.width is not null and (new.x > v_map.width or new.y > v_map.height) then
    raise exception 'El pin tiene que caer dentro de la imagen del mapa (% × %)', v_map.width, v_map.height
      using errcode = '23514';
  end if;
  return new;
end;
$$;
