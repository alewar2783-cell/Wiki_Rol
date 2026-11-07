-- Mini-fichas (FM parte 5), paso 2: quién ve una ficha, cómo se lee y quién escribe en sus notas.
-- Los personajes dan lo mismo que antes (su dueño es su propia participación); una mini-ficha mira a su dueño y a su
-- partida, y un modelo del catálogo es solo del GM.

create or replace function public.sheet_viewer(p_sheet_id uuid, p_as_participation uuid default null)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_sheet record;
  v_parts uuid[];
begin
  select s.world_id, s.kind, s.playthrough_id, s.owner_participation_id, s.dismissed_at, s.page_id into v_sheet
  from public.character_sheets s
  where s.id = p_sheet_id;
  if v_sheet.world_id is null or not public.page_is_live(v_sheet.page_id) then
    return null;
  end if;
  if v_sheet.world_id = any (public.my_gm_world_ids()) then
    if p_as_participation is null then
      return 'gm';
    end if;
    v_parts := array[p_as_participation];
  else
    v_parts := public.my_participation_ids();
  end if;
  -- Un modelo del catálogo solo lo trabaja el GM (los públicos se leen con get_world_minis)
  if v_sheet.kind = 'model' then
    return null;
  end if;
  if v_sheet.owner_participation_id = any (v_parts) then
    return 'owner';
  end if;
  -- Una mini-ficha suelta o despedida no le llega a un compañero
  if v_sheet.kind = 'mini' and (v_sheet.owner_participation_id is null or v_sheet.dismissed_at is not null) then
    return null;
  end if;
  if exists (select 1 from public.participations pa
             where pa.id = any (v_parts) and pa.playthrough_id = v_sheet.playthrough_id) then
    return 'mate';
  end if;
  return null;
end;
$$;

create or replace function public.get_sheet(p_sheet_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer text := public.sheet_viewer(p_sheet_id, p_as_participation);
  v_sheet record;
begin
  if v_viewer is null or (v_viewer = 'mate' and not public.sheet_has_public_module(p_sheet_id)) then
    return null;
  end if;
  select s.id, s.world_id, s.kind, s.participation_id, s.owner_participation_id, s.playthrough_id, s.page_id,
         s.template_id, s.applied_version, s.name as sheet_name, s.portrait_asset_id as sheet_portrait,
         s.duration_kind, s.rounds_left, s.dismissed_at, s.starred, c.name, c.portrait_asset_id,
         pr.display_name, t.name as template_name
  into v_sheet
  from public.character_sheets s
  left join public.participations pa on pa.id = s.owner_participation_id
  left join public.characters c on c.id = pa.character_id
  left join public.profiles pr on pr.id = c.player_user_id
  left join public.sheet_templates t on t.id = s.template_id
  where s.id = p_sheet_id;

  return jsonb_build_object(
    'id', v_sheet.id,
    'worldId', v_sheet.world_id,
    'kind', v_sheet.kind,
    'participationId', v_sheet.participation_id,
    'playthroughId', v_sheet.playthrough_id,
    'pageId', v_sheet.page_id,
    'templateId', v_sheet.template_id,
    'appliedVersion', v_sheet.applied_version,
    'viewer', v_viewer,
    'character', jsonb_build_object(
      'name', case when v_sheet.kind = 'character' then v_sheet.name else v_sheet.sheet_name end,
      'playerName', v_sheet.display_name,
      'portraitAssetId', case when v_sheet.kind = 'character' then v_sheet.portrait_asset_id
                              else v_sheet.sheet_portrait end),
    'mini', case when v_sheet.kind = 'character' then null else jsonb_build_object(
      'name', v_sheet.sheet_name, 'ownerParticipationId', v_sheet.owner_participation_id,
      'ownerCharacterName', v_sheet.name, 'durationKind', v_sheet.duration_kind,
      'roundsLeft', v_sheet.rounds_left, 'dismissed', v_sheet.dismissed_at is not null,
      'starred', v_sheet.starred, 'templateName', v_sheet.template_name) end,
    'modules', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', m.id, 'key', m.key, 'label', m.label, 'group', m."group", 'hud', m.hud,
               'isPublic', m.is_public, 'position', m.position)
             order by m.position, m.key)
      from public.sheet_modules m
      where m.sheet_id = p_sheet_id and m.archived_at is null
        and (v_viewer <> 'mate' or m.is_public)), '[]'),
    'fields', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', f.id, 'moduleId', f.module_id, 'key', f.key, 'label', f.label,
               'kind', f.kind, 'config', public.status_config_for_viewer(p_sheet_id, f.config, v_viewer), 'value', f.value, 'formula', f.formula,
               'origin', f.origin, 'isHidden', f.is_hidden, 'position', f.position)
             order by f.position, f.key)
      from public.sheet_fields f
      join public.sheet_modules m on m.id = f.module_id
      where f.sheet_id = p_sheet_id and f.archived_at is null and m.archived_at is null
        and (v_viewer = 'gm' or not f.is_hidden)
        and (v_viewer <> 'mate' or m.is_public)), '[]'));
end;
$$;

create or replace function public.sheet_touch_session(p_sheet_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.touch_game_session(s.world_id, s.playthrough_id,
                                    not (s.world_id = any (public.my_gm_world_ids())))
  from public.character_sheets s
  where s.id = p_sheet_id and s.playthrough_id is not null;
end;
$$;

-- Las notas de una ficha las escribe quien la maneja: el jugador del personaje, o el del dueño de la mini-ficha
create or replace function public.is_my_sheet_page(p_page_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.character_sheets s
    join public.pages p on p.id = s.page_id
    join public.participations pa on pa.id = s.owner_participation_id
    join public.characters c on c.id = pa.character_id
    where s.page_id = p_page_id and p.kind = 'page' and p.deleted_at is null
      and c.player_user_id = (select auth.uid()));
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
  )
  or exists (
    select 1 from public.character_sheets s
    where s.portrait_asset_id = p_asset_id and s.kind = 'mini'
      and (public.sheet_viewer(s.id) = 'owner'
           or (public.sheet_viewer(s.id) = 'mate' and exists (
                 select 1 from public.sheet_modules m
                 where m.sheet_id = s.id and m.key = 'identidad' and m.is_public and m.archived_at is null)))
  );
$$;

-- El retrato de una mini-ficha (o de un modelo, que lo cambia el GM): lo sube su dueño con la subida de retratos
create function public.set_mini_portrait(p_sheet_id uuid, p_asset_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets;
  v_viewer text;
begin
  select * into v_sheet from public.character_sheets where id = p_sheet_id;
  v_viewer := case when v_sheet.id is null then null else public.sheet_viewer(p_sheet_id) end;
  if v_sheet.kind is distinct from 'mini' and v_sheet.kind is distinct from 'model'
     or v_viewer is null or v_viewer = 'mate' then
    raise exception 'not your mini sheet' using errcode = '42501';
  end if;
  if p_asset_id is not null and not exists (
    select 1 from public.assets a
    where a.id = p_asset_id and a.world_id = v_sheet.world_id and a.deleted_at is null and a.kind = 'image'
      and (v_viewer = 'gm' or public.is_my_portrait_path(a.storage_path))
  ) then
    raise exception 'not an image you can use' using errcode = '22023';
  end if;
  update public.character_sheets set portrait_asset_id = p_asset_id, updated_at = now() where id = p_sheet_id;
  perform public.sheet_notify(p_sheet_id);
end;
$$;

revoke all on function public.set_mini_portrait(uuid, uuid) from public, anon;
grant execute on function public.set_mini_portrait(uuid, uuid) to authenticated;
