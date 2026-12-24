-- Atlas (M2, segunda parte): islas para los jugadores, exportar y restaurar lo descubierto, y avisar al mostrar u ocultar
-- un mapa entero. Plan: docs/PLAN-MAPAS.md. Va después de 20261231241000_atlas_discover.sql.
--
-- Alejo autorizó las tres cosas el 2026-12-24 (PR 203). Sobre `maps`, solo el disparador del final: no cambian sus
-- columnas, sus permisos ni sus otros disparadores. `map_fog` no se toca.
--
-- La versión anterior de la aplicación funciona igual con esto puesto: `announce_atlas_map` deja de existir, y ella ya
-- seguía de largo si ese aviso fallaba.
--
-- Volver atrás: borrar el disparador `maps_after_update_announce_atlas` y la función `atlas_maps_announce`; volver a crear
-- get_atlas (20261231240000), can_read_asset (20261231191000), restore_world_tables (20261231236000),
-- advance_world_restore (20261231190000), y announce_atlas_map con el disparador de las marcas (20261231241000).

-- ---------------------------------------------------------------------------
-- 1. Islas
-- ---------------------------------------------------------------------------
-- Es la de 20261231240000 sin la excepción que dejaba las islas solo para el GM: ahora siguen la regla de toda marca.
create or replace function public.get_atlas(p_world_id uuid, p_map_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s record;
  v_root uuid;
  v_result jsonb;
begin
  if p_world_id is null or not coalesce(p_world_id = any (public.my_world_ids()), false) then
    return null;
  end if;
  -- «Ver como» solo vale para el GM; si lo manda un jugador, se ignora
  perform public.apply_view_as(p_world_id,
    case when p_world_id = any (public.my_gm_world_ids()) then p_as_participation end);
  s := public.viewer_scope(p_world_id);

  with recursive seen_marks as materialized (
    select k.id from public.atlas_marks k
    where k.world_id = p_world_id
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer, k.eff_visibility, k.eff_visible_to, null)
  ), seen_maps as materialized (
    select a.map_id,
           -- Sin su marca a la vista, el mapa no cuelga de nadie
           case when a.mark_id in (select id from seen_marks) then a.parent_id end as parent_id
    from public.atlas_maps a
    join public.maps m on m.id = a.map_id
    where a.world_id = p_world_id
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                            m.eff_visibility, m.eff_visible_to, m.eff_owner_user_id)
  ), up as (
    select q.map_id, q.parent_id, 0 as depth from seen_maps q where q.map_id = p_map_id
    union all
    select q.map_id, q.parent_id, up.depth + 1 from up join seen_maps q on q.map_id = up.parent_id where up.depth < 12
  )
  select up.map_id into v_root from up order by up.depth desc limit 1;
  if v_root is null then
    return null;
  end if;

  with recursive seen_marks as materialized (
    select k.id, k.kind, k.eff_visibility,
           k.page_id is not null as linked, p.id as page_id, p.title as page_title, k.name
    from public.atlas_marks k
    left join public.pages p on p.id = k.page_id and p.deleted_at is null
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                            p.eff_visibility, p.eff_visible_to, p.owner_user_id)
    where k.world_id = p_world_id
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer, k.eff_visibility, k.eff_visible_to, null)
  ), tree as (
    select a.map_id, 0 as depth from public.atlas_maps a where a.map_id = v_root
    union
    select a.map_id, tree.depth + 1
    from tree
    join public.atlas_maps a on a.parent_id = tree.map_id and a.world_id = p_world_id
    join public.maps m on m.id = a.map_id
    where tree.depth < 12
      and a.mark_id in (select id from seen_marks)
      and public.scope_sees(s.sees_all, s.member, s.parts, s.viewer,
                            m.eff_visibility, m.eff_visible_to, m.eff_owner_user_id)
  )
  select jsonb_build_object(
    'root', v_root,
    'focus', p_map_id,
    'gm', s.sees_all,
    'maps', jsonb_agg(jsonb_build_object(
      'id', a.map_id,
      'name', m.name,
      'ground', m.base_asset_id,
      -- El de más arriba no dice si cuelga de otro: sería contar que existe algo que no ve
      'parent', case when a.map_id <> v_root then jsonb_build_object(
        'id', a.parent_id, 'mark', a.mark_id, 'x', a.center_x, 'y', a.center_y, 'scale', a.scale) end,
      'drawing', a.drawing,
      'marks', (
        select coalesce(jsonb_agg(jsonb_build_object(
                 'id', k.id, 'kind', k.kind, 'data', o.data - 'hash',
                 -- Con página, manda su título. Página que no se ve: «???», sin enlace (S-06). Al GM, el nombre de siempre
                 'name', case when k.page_id is not null then k.page_title
                              when k.linked and not s.sees_all then '???' else k.name end,
                 'page', case when k.page_id is not null
                              then jsonb_build_object('id', k.page_id, 'title', k.page_title) end,
                 'shown', not s.sees_all or k.eff_visibility <> 'gm')
                 || case when k.kind = 'island' then jsonb_build_object('asset', o.asset_id) else '{}'::jsonb end
                 order by k.id), '[]'::jsonb)
        from public.atlas_spots o join seen_marks k on k.id = o.mark_id
        where o.map_id = a.map_id),
      -- Un camino, solo si se ven sus dos puntas
      'roads', (
        select coalesce(jsonb_agg(jsonb_build_object('from', r.from_mark, 'to', r.to_mark, 'via', r.via)
                                  order by r.id), '[]'::jsonb)
        from public.atlas_roads r
        where r.map_id = a.map_id
          and r.from_mark in (select id from seen_marks) and r.to_mark in (select id from seen_marks)))
      order by tree.depth, a.map_id))
  into v_result
  from tree
  join public.atlas_maps a on a.map_id = tree.map_id
  join public.maps m on m.id = a.map_id;
  return v_result;
end;
$$;

-- Es la de 20261231191000 con una condición más al final. La imagen de una isla oculta no se abre ni sabiendo su id.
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
    join public.assets a on a.id = p_asset_id and a.world_id = b.world_id -- del MISMO mundo que el bloque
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
    join public.assets a on a.id = p_asset_id and a.world_id = i.world_id -- del MISMO mundo que la infobox
    where i.asset_id = p_asset_id
      and p.deleted_at is null
      and public.can_see(i.world_id, i.eff_visibility, i.eff_visible_to, i.eff_owner_user_id)
  )
  or exists (
    select 1
    from public.page_property_values v
    join public.property_definitions d on d.id = v.property_id
    join public.pages p on p.id = v.page_id
    join public.assets a on a.id = p_asset_id and a.world_id = v.world_id -- del MISMO mundo que la propiedad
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
    join public.assets a on a.id = p_asset_id and a.world_id = t.world_id -- del MISMO mundo que el tema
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
  )
  or exists (
    -- Atlas: la imagen de una isla, si quien pregunta ve la isla Y algún mapa donde está (del MISMO mundo que la isla)
    select 1
    from public.atlas_spots o
    join public.atlas_marks k on k.id = o.mark_id
    join public.maps m on m.id = o.map_id
    join public.assets a on a.id = p_asset_id and a.world_id = o.world_id
    where o.asset_id = p_asset_id
      and k.kind = 'island'
      and public.can_see(k.world_id, k.eff_visibility, k.eff_visible_to, null)
      and public.can_see(m.world_id, m.eff_visibility, m.eff_visible_to, m.eff_owner_user_id)
  );
$$;

-- Una isla que se muestra u oculta ahora también avisa: es el disparador de 20261231241000 sin esa excepción.
drop trigger atlas_marks_after_update_announce on public.atlas_marks;
create trigger atlas_marks_after_update_announce
  after update on public.atlas_marks
  for each row
  when ((old.eff_visibility, old.eff_visible_to, old.page_id, old.name)
        is distinct from (new.eff_visibility, new.eff_visible_to, new.page_id, new.name))
  execute function public.atlas_marks_announce();

-- ---------------------------------------------------------------------------
-- 2. Exportar y restaurar
-- ---------------------------------------------------------------------------
-- La lista de 20261231236000 con las cuatro tablas del atlas al final. (`atlas_events` son avisos: no se restaura.)
create or replace function public.restore_world_tables()
returns setof text
language sql
immutable
set search_path = ''
as $$
  select unnest(array[
    'campaigns', 'playthroughs', 'characters', 'participations', 'pages', 'page_layers', 'page_player_notes',
    'blocks', 'mention_aliases', 'assets', 'property_definitions', 'page_property_values', 'infobox_images', 'links',
    'collections', 'collection_views', 'templates', 'expansions', 'campaign_expansions', 'playthrough_expansions',
    'playthrough_session_templates', 'roll_log', 'game_sessions', 'sheet_events', 'knowledge_requests',
    'sheet_templates', 'character_sheets', 'sheet_prefs', 'sheet_tab_pages', 'sheet_modules', 'sheet_fields',
    'sheet_items', 'world_items', 'sheet_temp_effects', 'effect_lines', 'sheet_abilities', 'sheet_ability_uses',
    'world_abilities', 'themes', 'maps', 'map_layers', 'map_pins', 'image_edits', 'map_fog', 'dungeons',
    'dungeon_floors', 'dungeon_rooms', 'dungeon_doors', 'dungeon_pins', 'dungeon_room_states', 'dungeon_door_states',
    'dungeon_pin_states', 'dungeon_parties', 'dungeon_clocks', 'dungeon_fog', 'dungeon_tokens', 'graph_positions',
    'calendars', 'calendar_moons', 'timelines', 'timeline_lanes', 'timeline_events', 'quests', 'quest_links',
    'playthrough_quests', 'boards', 'anchors', 'board_nodes', 'board_edges', 'bestiary_pieces', 'bestiary_recipes',
    'live_combats', 'roulette_skills', 'roulette_states', 'sheet_todos', 'sheet_gm_notes',
    'sheet_field_changes', 'atlas_marks', 'atlas_maps', 'atlas_spots', 'atlas_roads']);
$$;

-- Es la de 20261231190000 con dos agregados: quién ve cada marca se vuelve a calcular, como en las demás tablas, y se
-- corta un atlas que se muerda la cola.
create or replace function public.advance_world_restore(p_world_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
set statement_timeout = '55s'
as $$
declare
  v_restore public.world_restores;
  v_report jsonb;
  v_table text;
  v_hidden integer := 0;
  v_count bigint;
  v_slug text;
begin
  select * into v_restore from public.world_restores r
  where r.world_id = p_world_id and r.user_id = (select auth.uid()) for update;
  if v_restore.world_id is null then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  v_report := v_restore.report;

  if v_restore.step = 0 then
    if exists (select 1 from jsonb_each_text(v_restore.expected) e
               where e.value::integer <> coalesce((v_restore.loaded ->> e.key)::integer, 0)) then
      raise exception 'Faltan filas por cargar' using errcode = '55000';
    end if;
    v_report := public.restore_world_prune(p_world_id);
    v_count := public.restore_world_tidy(p_world_id);
    -- Atlas: un mapa que termina adentro de sí mismo deja de colgar de otro
    set local session_replication_role = replica;
    update public.atlas_maps a set parent_id = null
    where a.world_id = p_world_id and a.parent_id is not null and a.map_id not in (
      with recursive tree as (
        select map_id from public.atlas_maps where world_id = p_world_id and parent_id is null
        union all
        select c.map_id from public.atlas_maps c join tree on c.parent_id = tree.map_id)
      select map_id from tree);
    set local session_replication_role = origin;
    if v_count > 0 then
      v_report := jsonb_set(v_report, '{removed,themes}',
                            to_jsonb(v_count + coalesce((v_report -> 'removed' ->> 'themes')::integer, 0)));
    end if;

  elsif v_restore.step in (1, 2) then
    foreach v_table in array case when v_restore.step = 1 then array['pages', 'blocks'] else array[
      'property_definitions', 'page_property_values', 'infobox_images', 'page_layers', 'maps', 'map_layers', 'map_pins',
      'timelines', 'timeline_events', 'boards', 'board_nodes', 'board_edges', 'anchors', 'links', 'atlas_marks'] end
    loop
      v_hidden := v_hidden + public.restore_world_visibility(p_world_id, v_table);
    end loop;
    v_report := v_report || jsonb_build_object('hidden', coalesce((v_report ->> 'hidden')::integer, 0) + v_hidden);

  elsif v_restore.step = 3 then
    insert into public.block_search (block_id, world_id, tsv)
    select b.id, b.world_id, to_tsvector('public.wiki_es', public.block_plain_text(b.content, b.world_id, false))
    from public.blocks b where b.world_id = p_world_id
    on conflict (block_id) do nothing;
    -- De cada archivo se cree lo que dice el almacenamiento, no el ZIP
    set local session_replication_role = replica;
    update public.assets a set mime = coalesce(o.metadata ->> 'mimetype', a.mime),
                               size_bytes = coalesce((o.metadata ->> 'size')::bigint, a.size_bytes)
    from storage.objects o
    where a.world_id = p_world_id and o.bucket_id = 'world-assets' and o.name = a.storage_path;
    update public.assets a set thumb_path = null
    where a.world_id = p_world_id and a.thumb_path is not null and not exists (
      select 1 from storage.objects o where o.bucket_id = 'world-assets' and o.name = a.thumb_path);
    set local session_replication_role = origin;
    select count(*) into v_count from public.assets a
    where a.world_id = p_world_id and not exists (
      select 1 from storage.objects o where o.bucket_id = 'world-assets' and o.name = a.storage_path);
    v_report := v_report || jsonb_build_object('missing_files', v_count);

  else
    -- Nada suelto y ninguna fila de más ni de menos. Recién ahora se ve.
    if public.restore_world_prune(p_world_id) <> '{"removed": {}, "emptied": {}}'::jsonb then
      raise exception 'La comprobación final encontró filas sueltas' using errcode = '55000';
    end if;
    for v_table in select t from public.restore_world_tables() t
                   where (select via_column from public.export_world_via(t)) is null loop
      execute format('select count(*) from public.%I where world_id = $1', v_table) into v_count using p_world_id;
      if v_count <> coalesce((v_restore.loaded ->> v_table)::integer, 0)
                    - coalesce((v_report -> 'removed' ->> v_table)::integer, 0) then
        raise exception 'La comprobación final no coincide en %', v_table using errcode = '55000';
      end if;
    end loop;
    set local session_replication_role = replica;
    update public.worlds set deleted_at = null, created_at = now(), updated_at = now()
    where id = p_world_id returning slug into v_slug;
    set local session_replication_role = origin;
    delete from public.world_restores where world_id = p_world_id;
    return jsonb_build_object('done', true, 'step', 5, 'steps', 5, 'slug', v_slug, 'report', v_report);
  end if;

  update public.world_restores set step = step + 1, report = v_report, updated_at = now() where world_id = p_world_id;
  return jsonb_build_object('done', false, 'step', v_restore.step + 1, 'steps', 5);
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Mostrar u ocultar un mapa entero avisa enseguida
-- ---------------------------------------------------------------------------
-- Solo a quien lo ve ahora y antes no, o al revés: mostrarlo a otra partida no le avisa a quien ya lo veía.
-- DEFINER: la llama un disparador y tiene que alcanzar a todos los jugadores del mundo.
create function public.atlas_maps_announce()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.atlas_maps a where a.map_id = new.id) then
    return null; -- un mapa común
  end if;
  insert into public.atlas_events (world_id, user_id)
  select new.world_id, coalesce(a.id, b.id)
  from public.atlas_viewers(new.world_id, old.eff_visibility, old.eff_visible_to, old.eff_owner_user_id) as a(id)
  full join public.atlas_viewers(new.world_id, new.eff_visibility, new.eff_visible_to, new.eff_owner_user_id) as b(id)
    on b.id = a.id
  where a.id is null or b.id is null;
  delete from public.atlas_events where created_at < now() - interval '1 hour';
  return null;
end;
$$;
revoke execute on function public.atlas_maps_announce() from public, anon, authenticated;
create trigger maps_after_update_announce_atlas
  after update on public.maps
  for each row
  when ((old.eff_visibility, old.eff_visible_to, old.eff_owner_user_id)
        is distinct from (new.eff_visibility, new.eff_visible_to, new.eff_owner_user_id))
  execute function public.atlas_maps_announce();

-- El disparador hace su trabajo, y mejor: esta avisaba también a quien ya veía el mapa
drop function public.announce_atlas_map(uuid);
