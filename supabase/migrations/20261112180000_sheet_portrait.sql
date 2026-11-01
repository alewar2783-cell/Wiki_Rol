-- Retrato del personaje: el jugador sube una imagen a su propia carpeta del mundo
-- ({world_id}/portraits/{user_id}/…). Lo ven el GM, su jugador y, si la identidad de la ficha es
-- pública, sus compañeros de partida.

-- ¿Es mi carpeta de retratos, en un mundo donde estoy?
create function public.is_my_portrait_path(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (storage.foldername(p_name))[1] = any (select unnest(public.my_world_ids())::text)
    and (storage.foldername(p_name))[2] = 'portraits'
    and (storage.foldername(p_name))[3] = (select auth.uid())::text;
$$;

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
  );
$$;

create policy assets_insert_portrait on public.assets for insert to authenticated
  with check (public.is_my_portrait_path(storage_path)
              and (thumb_path is null or public.is_my_portrait_path(thumb_path)));

create policy world_assets_insert_portrait on storage.objects for insert to authenticated
  with check (bucket_id = 'world-assets' and public.is_my_portrait_path(name));

-- El jugador solo puede usar lo que subió él; el GM, cualquier imagen del mundo.
create function public.set_character_portrait(p_character_id uuid, p_asset_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid;
  v_player uuid;
  v_is_gm boolean;
begin
  select c.world_id, c.player_user_id into v_world, v_player
  from public.characters c where c.id = p_character_id;
  v_is_gm := v_world = any (public.my_gm_world_ids());
  if v_world is null or not (v_is_gm or v_player = (select auth.uid())) then
    raise exception 'not your character' using errcode = '42501';
  end if;
  if p_asset_id is not null and not exists (
    select 1 from public.assets a
    where a.id = p_asset_id and a.world_id = v_world and a.deleted_at is null and a.kind = 'image'
      and (v_is_gm or public.is_my_portrait_path(a.storage_path))
  ) then
    raise exception 'not an image you can use' using errcode = '22023';
  end if;

  update public.characters set portrait_asset_id = p_asset_id where id = p_character_id;

  perform public.sheet_notify(s.id)
  from public.character_sheets s
  join public.participations pa on pa.id = s.participation_id
  where pa.character_id = p_character_id;
end;
$$;

revoke all on function public.is_my_portrait_path(text),
  public.set_character_portrait(uuid, uuid) from public, anon;
grant execute on function public.is_my_portrait_path(text),
  public.set_character_portrait(uuid, uuid) to authenticated;
