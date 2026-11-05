-- Fichas modulares, parte 3 (Efectos): los efectos viajan con las copias.
--
-- Tomar un objeto del catálogo, guardarlo en él, darlo (una parte o entero) y copiar una ficha a otra
-- partida llevan sus renglones consigo. Y un estado del molde puede declarar sus efectos
-- (config.effects), que se validan al guardar el molde.

-- Los efectos de un estado del molde: hasta 20, cada uno con objetivo, paso y valor, y nada más
create function public.status_effects_are_valid(p_effects jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_effect jsonb;
begin
  if jsonb_typeof(p_effects) is distinct from 'array' or jsonb_array_length(p_effects) > 20 then
    return false;
  end if;
  for v_effect in select * from jsonb_array_elements(p_effects) loop
    if jsonb_typeof(v_effect) is distinct from 'object'
       or (select count(*) from jsonb_object_keys(v_effect) as k where k not in ('target', 'step', 'value')) > 0
       or coalesce(v_effect ->> 'target', '') !~ '^[a-z0-9_]{1,60}$'
       or coalesce(v_effect ->> 'step', '') !~ '^[a-z0-9_]{1,30}$'
       or jsonb_typeof(v_effect -> 'value') is distinct from 'number' then
      return false;
    end if;
    if (v_effect ->> 'value')::numeric not between -1000000 and 1000000 then
      return false;
    end if;
  end loop;
  return true;
end;
$$;
revoke execute on function public.status_effects_are_valid(jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- La forma del molde, ahora con los efectos de los estados
-- ---------------------------------------------------------------------------
create or replace function public.sheet_definition_is_valid(p_definition jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_module jsonb;
  v_field jsonb;
  v_list text;
  v_keys text[] := '{}';
  v_module_keys text[] := '{}';
  v_identity boolean := false;
  v_inventory boolean;
  v_number numeric;
  v_key_pattern constant text := '^[a-z0-9_]{1,40}$';
begin
  if jsonb_typeof(p_definition) <> 'object' or jsonb_typeof(p_definition -> 'modules') <> 'array' then
    return false;
  end if;
  if p_definition ? 'itemOptions' then
    if jsonb_typeof(p_definition -> 'itemOptions') <> 'object' then
      return false;
    end if;
    foreach v_list in array array['types', 'rarities'] loop
      if jsonb_typeof(p_definition -> 'itemOptions' -> v_list) <> 'array'
         or jsonb_array_length(p_definition -> 'itemOptions' -> v_list) > 40
         or exists (select 1 from jsonb_array_elements(p_definition -> 'itemOptions' -> v_list) as o
                    where jsonb_typeof(o) <> 'string' or char_length(btrim(o #>> '{}')) not between 1 and 60) then
        return false;
      end if;
    end loop;
  end if;
  for v_module in select * from jsonb_array_elements(p_definition -> 'modules') loop
    if jsonb_typeof(v_module) <> 'object'
       or coalesce(v_module ->> 'key', '') !~ v_key_pattern
       or v_module ->> 'key' = any (v_module_keys)
       or char_length(btrim(coalesce(v_module ->> 'label', ''))) not between 1 and 120
       or coalesce(v_module ->> 'group', '') not in ('hud', 'trasfondo', 'stats', 'inventario')
       or jsonb_typeof(v_module -> 'fields') <> 'array' then
      return false;
    end if;
    v_inventory := v_module ->> 'group' = 'inventario';
    if v_module ->> 'key' = 'objetos'
       and (not v_inventory or jsonb_array_length(v_module -> 'fields') > 0) then
      return false;
    end if;
    v_module_keys := v_module_keys || (v_module ->> 'key');
    if v_module ->> 'key' = 'identidad' and coalesce((v_module ->> 'enabled')::boolean, true) then
      v_identity := true;
    end if;
    for v_field in select * from jsonb_array_elements(v_module -> 'fields') loop
      if jsonb_typeof(v_field) <> 'object'
         or coalesce(v_field ->> 'key', '') !~ v_key_pattern
         or v_field ->> 'key' = any (v_keys)
         or char_length(btrim(coalesce(v_field ->> 'label', ''))) not between 1 and 120
         or coalesce(v_field ->> 'kind', '') not in
            ('number', 'dice', 'text', 'checkbox', 'resource', 'training', 'status', 'slot')
         or char_length(coalesce(v_field ->> 'formula', '')) > 500 then
        return false;
      end if;
      if v_field ->> 'kind' = 'resource'
         and coalesce(v_field -> 'config' ->> 'display', '') not in ('bar', 'pips', 'counter') then
        return false;
      end if;
      -- Los efectos de un estado; en otro tipo de campo no se admiten
      if v_field -> 'config' ? 'effects'
         and (v_field ->> 'kind' <> 'status' or not public.status_effects_are_valid(v_field -> 'config' -> 'effects')) then
        return false;
      end if;
      -- Un espacio: solo en inventario, con su cantidad
      if v_field ->> 'kind' = 'slot' then
        if not v_inventory or v_field ? 'formula' then
          return false;
        end if;
        if v_field -> 'default' ? 'capacity' then
          if jsonb_typeof(v_field -> 'default' -> 'capacity') <> 'number' then
            return false;
          end if;
          v_number := (v_field -> 'default' ->> 'capacity')::numeric;
          if v_number <> trunc(v_number) or v_number not between 0 and 999 then
            return false;
          end if;
        end if;
      end if;
      -- Una moneda: un número de inventario con su valor, sin fórmula
      if v_field -> 'config' ? 'coin_value' then
        if not v_inventory or v_field ->> 'kind' <> 'number' or v_field ? 'formula'
           or jsonb_typeof(v_field -> 'config' -> 'coin_value') <> 'number' then
          return false;
        end if;
        v_number := (v_field -> 'config' ->> 'coin_value')::numeric;
        if v_number <> trunc(v_number) or v_number not between 1 and 1000000000000 then
          return false;
        end if;
      end if;
      v_keys := v_keys || (v_field ->> 'key');
    end loop;
  end loop;
  return v_identity;
exception when invalid_text_representation then
  -- "enabled" no era un booleano
  return false;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tomar del catálogo y guardar en él
-- ---------------------------------------------------------------------------
-- Un jugador solo puede tomar lo público: lo oculto responde igual que lo que no existe
create or replace function public.take_catalog_item(p_sheet_id uuid, p_item_id uuid, p_quantity integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sheet record;
  v_source public.world_items;
  v_page uuid;
  v_id uuid;
begin
  perform public.sheet_item_assert_writer(p_sheet_id);
  select s.world_id, s.participation_id, pa.playthrough_id into v_sheet
  from public.character_sheets s
  join public.participations pa on pa.id = s.participation_id
  where s.id = p_sheet_id
  for update of s;
  select * into v_source from public.world_items i where i.id = p_item_id and i.world_id = v_sheet.world_id;
  if v_source.id is null or not (v_source.is_public or public.sheet_viewer(p_sheet_id) = 'gm') then
    raise exception 'Ese objeto no está disponible' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity not between 1 and 1000000 then
    raise exception 'Esa cantidad no es válida' using errcode = '22023';
  end if;
  if not exists (select 1 from public.sheet_modules m
                 where m.sheet_id = p_sheet_id and m.key = 'objetos' and m.archived_at is null) then
    raise exception 'Esta ficha no tiene tabla de objetos' using errcode = 'P0001',
      hint = 'Esta ficha todavía no tiene tabla de objetos. El GM la agrega aplicando el molde.';
  end if;

  if v_source.page_id is not null then
    v_page := public.copy_item_page(v_source.page_id, v_sheet.world_id, v_sheet.playthrough_id, v_source.name,
                                    'custom', array[v_sheet.participation_id]);
  end if;
  perform public.sheet_touch_session(p_sheet_id);
  insert into public.sheet_items (world_id, sheet_id, name, quantity, uses, types, rarity, slot_key, slot_cost,
                                  description, page_id, catalog_item_id, position)
  values (v_sheet.world_id, p_sheet_id, v_source.name, p_quantity, v_source.uses, v_source.types, v_source.rarity,
          v_source.slot_key, v_source.slot_cost, v_source.description, v_page, v_source.id,
          coalesce((select max(i.position) || 'V' from public.sheet_items i where i.sheet_id = p_sheet_id), 'a0'))
  returning id into v_id;
  -- Los renglones del catálogo, también los ocultos por el GM, pasan al objeto de la ficha
  insert into public.effect_lines (world_id, item_id, target, step, value, is_hidden, position)
  select l.world_id, v_id, l.target, l.step, l.value, l.is_hidden, l.position
  from public.effect_lines l where l.catalog_item_id = v_source.id;
  return v_id;
end;
$$;

-- El camino inverso, solo para el GM: queda oculto hasta que lo decida
create or replace function public.save_item_to_catalog(p_item_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.sheet_items;
  v_page uuid;
  v_id uuid;
begin
  perform public.catalog_assert_gm((select world_id from public.sheet_items where id = p_item_id));
  v_item := public.sheet_item_lock(p_item_id);
  perform public.sheet_item_assert_live(v_item);
  if v_item.page_id is not null then
    v_page := public.copy_item_page(v_item.page_id, v_item.world_id, null, v_item.name, 'gm', '{}');
  end if;
  insert into public.world_items (world_id, name, quantity, uses, types, rarity, slot_key, slot_cost,
                                  description, page_id, position)
  values (v_item.world_id, v_item.name, v_item.quantity, v_item.uses, v_item.types, v_item.rarity,
          v_item.slot_key, v_item.slot_cost, v_item.description, v_page,
          coalesce((select max(i.position) || 'V' from public.world_items i where i.world_id = v_item.world_id), 'a0'))
  returning id into v_id;
  insert into public.effect_lines (world_id, catalog_item_id, target, step, value, is_hidden, position)
  select l.world_id, v_id, l.target, l.step, l.value, l.is_hidden, l.position
  from public.effect_lines l where l.item_id = p_item_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Dar una parte de un objeto copia sus renglones al objeto nuevo
-- ---------------------------------------------------------------------------
create or replace function public.send_sheet_item(p_item_id uuid, p_to_sheet_id uuid, p_quantity integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.sheet_items := public.sheet_item_lock(p_item_id);
  v_from record;
  v_page uuid;
  v_id uuid;
begin
  perform public.sheet_item_assert_live(v_item);
  select s.participation_id, pa.playthrough_id into v_from
  from public.character_sheets s
  join public.participations pa on pa.id = s.participation_id
  where s.id = v_item.sheet_id;
  if p_to_sheet_id is null or p_to_sheet_id = v_item.sheet_id or not exists (
       select 1 from public.character_sheets s
       join public.participations pa on pa.id = s.participation_id
       join public.sheet_modules m on m.sheet_id = s.id
       where s.id = p_to_sheet_id and pa.playthrough_id = v_from.playthrough_id
         and public.page_is_live(s.page_id)
         and m.key = 'objetos' and m.archived_at is null) then
    raise exception 'Solo se da a otro personaje de la partida con tabla de objetos' using errcode = 'P0001',
      hint = 'Ese personaje no puede recibirlo: tiene que estar en tu partida y tener tabla de objetos.';
  end if;
  if p_quantity is null or p_quantity < 1 then
    raise exception 'Esa cantidad no es válida' using errcode = '22023';
  end if;
  if p_quantity > v_item.quantity then
    raise exception 'transfer_too_many' using hint = 'No tienes tantos para dar.';
  end if;

  perform public.sheet_touch_session(v_item.sheet_id);
  if p_quantity = v_item.quantity then
    update public.sheet_items
    set equipped = false, pending_to_sheet_id = p_to_sheet_id, updated_by = (select auth.uid()), updated_at = now()
    where id = p_item_id;
    return p_item_id;
  end if;

  -- Una parte: la original sigue como estaba, con lo que le queda
  update public.sheet_items
  set quantity = quantity - p_quantity, updated_by = (select auth.uid()), updated_at = now()
  where id = p_item_id;
  if v_item.page_id is not null then
    v_page := public.copy_item_page(v_item.page_id, v_item.world_id, v_from.playthrough_id, v_item.name,
                                    'custom', array[v_from.participation_id]);
  end if;
  insert into public.sheet_items (world_id, sheet_id, name, quantity, uses, types, rarity, slot_key, slot_cost,
                                  description, page_id, catalog_item_id, pending_to_sheet_id,
                                  split_from_item_id, position)
  values (v_item.world_id, v_item.sheet_id, v_item.name, p_quantity, v_item.uses, v_item.types, v_item.rarity,
          v_item.slot_key, v_item.slot_cost, v_item.description, v_page, v_item.catalog_item_id, p_to_sheet_id,
          p_item_id, v_item.position)
  returning id into v_id;
  insert into public.effect_lines (world_id, item_id, target, step, value, is_hidden, position)
  select l.world_id, v_id, l.target, l.step, l.value, l.is_hidden, l.position
  from public.effect_lines l where l.item_id = p_item_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Copiar una ficha a otra partida copia también sus efectos
-- ---------------------------------------------------------------------------
create or replace function public.build_participation_sheet(
  p_participation_id uuid,
  p_template_id uuid default null,
  p_copy_from uuid default null,
  p_folder_position text default null,
  p_page_position text default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_part record;
  v_source_id uuid;
  v_source_playthrough uuid;
  v_source_page uuid;
  v_source_sheet public.character_sheets;
  v_template public.sheet_templates;
  v_folder uuid;
  v_title text;
  v_page uuid;
  v_sheet uuid;
  v_map jsonb := '{}';
  v_item record;
  v_new uuid;
  v_new_item uuid;
  v_page_position text;
begin
  select pa.id, pa.world_id, pa.playthrough_id, pa.character_id, pa.sheet_page_id,
         c.name as character_name, pt.name as playthrough_name, pt.sheets_folder_id
  into v_part
  from public.participations pa
  join public.characters c on c.id = pa.character_id
  join public.playthroughs pt on pt.id = pa.playthrough_id
  where pa.id = p_participation_id;
  if v_part.id is null then
    raise exception 'Esa participación no existe' using errcode = '22023';
  end if;
  -- (una página de ficha de antes, hecha con bloques y sin ficha modular, no cuenta: queda como
  -- página normal y la nueva ocupa su lugar)
  if v_part.sheet_page_id is not null and public.page_is_live(v_part.sheet_page_id)
     and exists (select 1 from public.character_sheets where participation_id = v_part.id) then
    raise exception 'sheet_exists' using errcode = 'P0001',
      hint = 'Este personaje ya tiene ficha en esta partida.';
  end if;
  if p_template_id is not null and p_copy_from is not null then
    raise exception 'O molde o copia, no las dos' using errcode = '22023';
  end if;
  if p_copy_from is not null then
    select pa.id, pa.playthrough_id, pa.sheet_page_id
    into v_source_id, v_source_playthrough, v_source_page
    from public.participations pa
    where pa.id = p_copy_from and pa.world_id = v_part.world_id
      and pa.character_id = v_part.character_id and pa.id <> v_part.id;
    select * into v_source_sheet from public.character_sheets where participation_id = v_source_id;
    if v_source_id is null or v_source_page is null or not public.page_is_live(v_source_page)
       or v_source_sheet.id is null then
      raise exception 'Solo se copia la ficha de otra partida del mismo personaje' using errcode = '22023';
    end if;
  else
    select t.* into v_template from public.sheet_templates t
    join public.worlds w on w.id = t.world_id
    where t.world_id = v_part.world_id
      and t.id = coalesce(p_template_id, w.default_sheet_template_id);
    if p_template_id is not null and v_template.id is null then
      raise exception 'Ese molde no es de este mundo' using errcode = '22023';
    end if;
  end if;

  -- La ficha anterior ya estaba en la papelera: la nueva ocupa su lugar
  delete from public.character_sheets where participation_id = v_part.id;

  -- La carpeta de fichas de la partida (oculta; si se borró, otra)
  select id into v_folder from public.pages
  where id = v_part.sheets_folder_id and deleted_at is null;
  if v_folder is null then
    insert into public.pages (world_id, playthrough_id, kind, title, icon, position)
    values (v_part.world_id, v_part.playthrough_id, 'folder',
            left('Fichas · ' || v_part.playthrough_name, 200), '📋', coalesce(p_folder_position, (select max(p.position) || 'V' from public.pages p
                                              where p.world_id = v_part.world_id and p.parent_id is null), 'a0'))
    returning id into v_folder;
    update public.playthroughs set sheets_folder_id = v_folder where id = v_part.playthrough_id;
  end if;

  v_page_position := coalesce(p_page_position,
    (select max(p.position) || 'V' from public.pages p where p.parent_id = v_folder), 'a0');

  v_title := left('Ficha de ' || v_part.character_name || ' · ' || v_part.playthrough_name, 200);

  insert into public.pages (world_id, playthrough_id, parent_id, title, icon, position)
  values (v_part.world_id, v_part.playthrough_id, v_folder, v_title, '📋', v_page_position)
  returning id into v_page;

  insert into public.character_sheets (world_id, participation_id, template_id, applied_version, page_id,
                                       effect_recipe)
  values (v_part.world_id, v_part.id, coalesce(v_template.id, v_source_sheet.template_id),
          coalesce(v_template.version, v_source_sheet.applied_version, 0), v_page, v_source_sheet.effect_recipe)
  returning id into v_sheet;

  if v_source_id is null then
    -- Sin predeterminado (no debería pasar): la ficha mínima, con su identidad
    perform public.sheet_add_from_definition(
      v_sheet, coalesce(v_template.definition, public.sheet_preset_definition('blank')));
  else
    -- Módulos y campos, con sus valores (también lo archivado: puede volver al aplicar un molde)
    for v_item in select * from public.sheet_modules where sheet_id = v_source_sheet.id loop
      v_new := gen_random_uuid();
      v_map := v_map || jsonb_build_object(v_item.id::text, v_new);
      insert into public.sheet_modules (id, world_id, sheet_id, page_id, key, label, "group", hud, is_public,
                                        position, archived_at)
      values (v_new, v_part.world_id, v_sheet, v_page, v_item.key, v_item.label, v_item."group", v_item.hud,
              v_item.is_public, v_item.position, v_item.archived_at);
    end loop;
    insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, config, value,
                                     formula, origin, is_hidden, position, archived_at)
    select v_part.world_id, v_sheet, v_page, (v_map ->> f.module_id::text)::uuid, f.key, f.label, f.kind,
           f.config, f.value, f.formula, f.origin, f.is_hidden, f.position, f.archived_at
    from public.sheet_fields f where f.sheet_id = v_source_sheet.id;

    -- Los efectos de los estados (los campos nuevos se unen con los viejos por su clave)
    insert into public.effect_lines (world_id, field_id, target, step, value, is_hidden, position)
    select v_part.world_id, nf.id, l.target, l.step, l.value, l.is_hidden, l.position
    from public.effect_lines l
    join public.sheet_fields old_f on old_f.id = l.field_id and old_f.sheet_id = v_source_sheet.id
    join public.sheet_fields nf on nf.sheet_id = v_sheet and nf.key = old_f.key;

    -- Los efectos temporales, con sus renglones
    for v_item in select * from public.sheet_temp_effects t where t.sheet_id = v_source_sheet.id order by t.position, t.id loop
      insert into public.sheet_temp_effects (world_id, sheet_id, name, duration_kind, rounds_left, is_active, position)
      values (v_part.world_id, v_sheet, v_item.name, v_item.duration_kind, v_item.rounds_left, v_item.is_active,
              v_item.position)
      returning id into v_new;
      insert into public.effect_lines (world_id, temp_id, target, step, value, is_hidden, position)
      select v_part.world_id, v_new, l.target, l.step, l.value, l.is_hidden, l.position
      from public.effect_lines l where l.temp_id = v_item.id;
    end loop;

    -- Bloques de notas (los padres antes que sus hijos, para conocer ya su id nuevo)
    v_map := '{}';
    for v_item in
      with recursive tree as (
        select b.*, 0 as depth from public.blocks b
        where b.page_id = v_source_page and b.parent_block_id is null and b.deleted_at is null
        union all
        select b.*, t.depth + 1 from public.blocks b join tree t on b.parent_block_id = t.id
        where b.deleted_at is null
      )
      select * from tree order by depth, position, id
    loop
      v_new := gen_random_uuid();
      v_map := v_map || jsonb_build_object(v_item.id::text, v_new);
      insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, props,
                                 position, visibility, visible_to)
      values (v_new, v_part.world_id, v_page, (v_map ->> v_item.parent_block_id::text)::uuid,
              v_item.type, v_item.content, v_item.props, v_item.position,
              public.copied_visibility(v_item.visibility, v_item.visible_to, v_source_playthrough),
              public.copied_audiences(v_item.visible_to, v_source_id, v_part.id));
    end loop;

    -- Propiedades sueltas de la Infobox, con su valor
    for v_item in
      select d.*, v.value, v.visibility as value_visibility, v.visible_to as value_visible_to
      from public.property_definitions d
      left join public.page_property_values v on v.property_id = d.id and v.page_id = d.page_id
      where d.page_id = v_source_page
    loop
      v_new := gen_random_uuid();
      insert into public.property_definitions (id, world_id, page_id, key, label, type, config,
                                               section, position, visibility, visible_to)
      values (v_new, v_part.world_id, v_page, v_item.key, v_item.label, v_item.type, v_item.config,
              v_item.section, v_item.position,
              public.copied_visibility(v_item.visibility, v_item.visible_to, v_source_playthrough),
              public.copied_audiences(v_item.visible_to, v_source_id, v_part.id));
      if v_item.value is not null then
        insert into public.page_property_values (world_id, page_id, property_id, value, visibility,
                                                 visible_to)
        values (v_part.world_id, v_page, v_new, v_item.value,
                public.copied_visibility(v_item.value_visibility, v_item.value_visible_to,
                                         v_source_playthrough),
                public.copied_audiences(v_item.value_visible_to, v_source_id, v_part.id));
      end if;
    end loop;

    -- Pestañas de imagen: la misma imagen (no se duplica el archivo)
    insert into public.infobox_images (world_id, page_id, label, asset_id, caption, position,
                                       visibility, visible_to)
    select v_part.world_id, v_page, i.label, i.asset_id, i.caption, i.position,
           public.copied_visibility(i.visibility, i.visible_to, v_source_playthrough),
           public.copied_audiences(i.visible_to, v_source_id, v_part.id)
    from public.infobox_images i where i.page_id = v_source_page;

    -- Objetos: lo que no está borrado ni en camino, con su página propia y su estado de equipado
    for v_item in
      select * from public.sheet_items i
      where i.sheet_id = v_source_sheet.id and i.deleted_at is null and i.pending_to_sheet_id is null
      order by i.position, i.id
    loop
      v_new := null;
      if v_item.page_id is not null then
        v_new := public.copy_item_page(v_item.page_id, v_part.world_id, v_part.playthrough_id, v_item.name,
                                       'custom', array[v_part.id]);
      end if;
      insert into public.sheet_items (world_id, sheet_id, name, equipped, quantity, uses, types, rarity, slot_key,
                                      slot_cost, description, page_id, catalog_item_id, position)
      values (v_part.world_id, v_sheet, v_item.name, v_item.equipped, v_item.quantity, v_item.uses, v_item.types,
              v_item.rarity, v_item.slot_key, v_item.slot_cost, v_item.description, v_new, v_item.catalog_item_id,
              v_item.position)
      returning id into v_new_item;
      insert into public.effect_lines (world_id, item_id, target, step, value, is_hidden, position)
      select v_part.world_id, v_new_item, l.target, l.step, l.value, l.is_hidden, l.position
      from public.effect_lines l where l.item_id = v_item.id;
    end loop;
  end if;

  -- La ficha la ve su participación (y el GM)
  update public.pages set visibility = 'custom', visible_to = array[v_part.id] where id = v_page;
  update public.participations set sheet_page_id = v_page where id = v_part.id;
  return v_sheet;
end;
$$;
