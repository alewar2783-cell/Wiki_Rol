-- La portada de la ficha, elegir retrato o portada entre las imágenes que ya están en la wiki, y las
-- barras que ya usan las fichas de un mundo (sugerencias para la lista de barras del GM).
--
-- La portada es la imagen ancha detrás del nombre. Como el retrato, vive en el personaje.
-- No abre ninguna imagen: quien mira la ficha la ve solo si ya podía ver esa imagen
-- (can_read_asset no cambia), así que elegir una portada no le muestra a nadie nada nuevo.
--
-- Qué imagen puede elegir cada uno, para el retrato y para la portada:
--   el GM, cualquier imagen del mundo;
--   el jugador, una que subió como retrato o una que subió él y todavía puede ver
--   (por ejemplo, las fotos de lo que importó). No una que subió otro, aunque la vea:
--   el retrato lo ven los compañeros y no puede servir para mostrarles un secreto.

alter table public.characters add column cover_asset_id uuid;

create function public.can_use_sheet_image(p_world_id uuid, p_asset_id uuid, p_is_gm boolean)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.assets a
    where a.id = p_asset_id and a.world_id = p_world_id and a.deleted_at is null and a.kind = 'image'
      and (
        p_is_gm
        or public.is_my_portrait_path(a.storage_path)
        or (a.uploaded_by = (select auth.uid()) and public.can_read_asset(a.id))
      )
  );
$$;

create or replace function public.set_character_portrait(p_character_id uuid, p_asset_id uuid)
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
  if p_asset_id is not null and not public.can_use_sheet_image(v_world, p_asset_id, v_is_gm) then
    raise exception 'not an image you can use' using errcode = '22023';
  end if;

  update public.characters set portrait_asset_id = p_asset_id where id = p_character_id;

  perform public.sheet_notify(s.id)
  from public.character_sheets s
  join public.participations pa on pa.id = s.participation_id
  where pa.character_id = p_character_id;
end;
$$;

create function public.set_character_cover(p_character_id uuid, p_asset_id uuid)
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
  if p_asset_id is not null and not public.can_use_sheet_image(v_world, p_asset_id, v_is_gm) then
    raise exception 'not an image you can use' using errcode = '22023';
  end if;

  update public.characters set cover_asset_id = p_asset_id where id = p_character_id;

  perform public.sheet_notify(s.id)
  from public.character_sheets s
  join public.participations pa on pa.id = s.participation_id
  where pa.character_id = p_character_id;
end;
$$;

revoke all on function public.can_use_sheet_image(uuid, uuid, boolean),
  public.set_character_cover(uuid, uuid) from public, anon, authenticated;
grant execute on function public.set_character_cover(uuid, uuid) to authenticated;

-- Las barras que ya usan las fichas de un mundo, de la más usada a la menos. Solo el GM: le sirven
-- de sugerencias para la lista de barras del mundo (que se guarda en worlds.settings.sheetBars).
create function public.world_bar_labels(p_world_id uuid)
returns table (label text, uses integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (p_world_id = any (public.my_gm_world_ids())) then
    raise exception 'not your world' using errcode = '42501';
  end if;
  return query
    select f.label, count(*)::integer
    from public.sheet_fields f
    where f.world_id = p_world_id and f.kind = 'resource' and f.config ->> 'display' = 'bar'
    group by f.label
    order by count(*) desc, f.label;
end;
$$;

revoke all on function public.world_bar_labels(uuid) from public, anon;
grant execute on function public.world_bar_labels(uuid) to authenticated;
