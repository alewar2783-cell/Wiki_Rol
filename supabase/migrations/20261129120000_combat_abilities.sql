-- Habilidades en combate (simulador, entrega 1): la parte de combate de una habilidad (`combat`), en las de ficha y en
-- las del catálogo. El control de forma de SQL es mínimo (nulo, o un objeto con `type` de ataque o de beneficio y poco
-- texto); el esquema estricto vive en la app (zod). Un compañero de partida no la recibe.

-- ---------------------------------------------------------------------------
-- Columnas
-- ---------------------------------------------------------------------------
create function public.combat_ability_is_valid(p_combat jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_combat is null
      or coalesce(jsonb_typeof(p_combat) = 'object'
                  and p_combat ->> 'type' in ('attack', 'buff')
                  and length(p_combat::text) <= 8000, false);
$$;

alter table public.sheet_abilities
  add column combat jsonb,
  add constraint sheet_abilities_combat_valid check (public.combat_ability_is_valid(combat));
alter table public.world_abilities
  add column combat jsonb,
  add constraint world_abilities_combat_valid check (public.combat_ability_is_valid(combat));

-- ---------------------------------------------------------------------------
-- Guardar
-- ---------------------------------------------------------------------------
create function public.set_sheet_ability_combat(p_id uuid, p_combat jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_a public.sheet_abilities := public.sheet_ability_lock(p_id);
begin
  perform public.sheet_ability_assert_live(v_a);
  if not public.combat_ability_is_valid(p_combat) then
    raise exception 'Esos datos de combate no son válidos' using errcode = '22023';
  end if;
  perform public.sheet_touch_session(v_a.sheet_id);
  update public.sheet_abilities
  set combat = p_combat, updated_by = (select auth.uid()), updated_at = now()
  where id = p_id;
end;
$$;

create function public.set_world_ability_combat(p_id uuid, p_combat jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.catalog_assert_gm((select a.world_id from public.world_abilities a where a.id = p_id));
  if not public.combat_ability_is_valid(p_combat) then
    raise exception 'Esos datos de combate no son válidos' using errcode = '22023';
  end if;
  update public.world_abilities
  set combat = p_combat, updated_by = (select auth.uid()), updated_at = now()
  where id = p_id;
end;
$$;

revoke all on function public.combat_ability_is_valid(jsonb), public.set_sheet_ability_combat(uuid, jsonb),
  public.set_world_ability_combat(uuid, jsonb) from public, anon;
grant execute on function public.combat_ability_is_valid(jsonb), public.set_sheet_ability_combat(uuid, jsonb),
  public.set_world_ability_combat(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Leer: un compañero no recibe la parte de combate
-- ---------------------------------------------------------------------------
create or replace function public.sheet_ability_json(p_ability public.sheet_abilities, p_viewer text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_viewer = 'mate' then
    jsonb_build_object('id', p_ability.id, 'name', p_ability.name, 'category', p_ability.category,
                       'level', p_ability.level, 'rangeText', p_ability.range_text,
                       'description', p_ability.description)
  else
    jsonb_build_object('id', p_ability.id, 'name', p_ability.name, 'category', p_ability.category,
                       'level', p_ability.level, 'rangeText', p_ability.range_text,
                       'description', p_ability.description, 'pageId', p_ability.page_id,
                       'costs', p_ability.costs, 'usesMax', p_ability.uses_max,
                       'usesCurrent', p_ability.uses_current, 'recovery', p_ability.recovery,
                       'isActive', p_ability.is_active, 'starred', p_ability.starred,
                       'isHidden', p_ability.is_hidden, 'notify', p_ability.notify,
                       'useName', p_ability.use_name, 'useKind', p_ability.use_kind,
                       'useRounds', p_ability.use_rounds, 'useMode', p_ability.use_mode,
                       'catalogAbilityId', p_ability.catalog_ability_id, 'position', p_ability.position,
                       'combat', p_ability.combat,
                       'passiveLines', public.sheet_ability_lines(p_ability, 'passive', p_viewer),
                       'useLines', public.sheet_ability_lines(p_ability, 'use', p_viewer))
  end;
$$;

-- Catálogo: el GM y los jugadores que lo leen reciben `combat` (un compañero no lee el catálogo)
create or replace function public.get_world_abilities(p_world_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_gm boolean := p_world_id = any (public.my_gm_world_ids()) and public.view_as_participation(p_world_id) is null;
begin
  if p_world_id is null or not (p_world_id = any (public.my_world_ids())) then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id, 'name', a.name, 'category', a.category, 'level', a.level, 'rangeText', a.range_text,
      'description', a.description, 'pageId', a.page_id, 'costs', a.costs, 'usesMax', a.uses_max,
      'recovery', a.recovery, 'notify', a.notify, 'useName', a.use_name, 'useKind', a.use_kind,
      'useRounds', a.use_rounds, 'useMode', a.use_mode, 'position', a.position, 'isPublic', a.is_public,
      'combat', a.combat,
      'catalogAbilityId', null,
      'passiveLines', public.world_ability_lines(a.id, 'passive', v_gm),
      'useLines', public.world_ability_lines(a.id, 'use', v_gm))
      order by a.position, a.id)
    from public.world_abilities a
    where a.world_id = p_world_id and (v_gm or a.is_public)), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Copiar: todos los caminos que copian habilidades conservan `combat`
-- ---------------------------------------------------------------------------
-- Tomar del catálogo (ficha y mini-ficha)
create or replace function public.take_world_ability(p_sheet_id uuid, p_ability_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sheet record;
  v_source public.world_abilities;
  v_page uuid;
  v_id uuid;
begin
  perform public.sheet_item_assert_writer(p_sheet_id);
  select s.world_id, s.owner_participation_id as participation_id, s.playthrough_id into v_sheet
  from public.character_sheets s
  where s.id = p_sheet_id
  for update of s;
  select * into v_source from public.world_abilities a
  where a.id = p_ability_id and a.world_id = v_sheet.world_id;
  if v_source.id is null or not (v_source.is_public or public.sheet_viewer(p_sheet_id) = 'gm') then
    raise exception 'Esa habilidad no está disponible' using errcode = '42501';
  end if;

  if v_source.page_id is not null then
    v_page := public.copy_item_page(v_source.page_id, v_sheet.world_id, v_sheet.playthrough_id, v_source.name,
                                    'custom', array_remove(array[v_sheet.participation_id], null));
    update public.pages set kind = 'ability' where id = v_page;
  end if;
  perform public.sheet_touch_session(p_sheet_id);
  insert into public.sheet_abilities (world_id, sheet_id, name, category, level, range_text, description, page_id,
                                      costs, uses_max, uses_current, recovery, notify, use_name, use_kind,
                                      use_rounds, use_mode, combat, catalog_ability_id, position)
  values (v_sheet.world_id, p_sheet_id, v_source.name, v_source.category, v_source.level, v_source.range_text,
          v_source.description, v_page, v_source.costs, v_source.uses_max, v_source.uses_max, v_source.recovery,
          v_source.notify, v_source.use_name, v_source.use_kind, v_source.use_rounds, v_source.use_mode,
          v_source.combat, v_source.id,
          coalesce((select max(a.position) || 'V' from public.sheet_abilities a where a.sheet_id = p_sheet_id), 'a0'))
  returning id into v_id;
  -- Los renglones del catálogo, también los ocultos por el GM, pasan a la habilidad de la ficha
  insert into public.effect_lines (world_id, ability_id, ability_part, target, step, value, is_hidden, position)
  select l.world_id, v_id, l.ability_part, l.target, l.step, l.value, l.is_hidden, l.position
  from public.effect_lines l where l.catalog_ability_id = v_source.id;
  return v_id;
end;
$$;

-- Guardar en el catálogo
create or replace function public.save_sheet_ability_to_catalog(p_ability_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.sheet_abilities;
  v_page uuid;
  v_id uuid;
begin
  perform public.catalog_assert_gm((select world_id from public.sheet_abilities where id = p_ability_id));
  v_a := public.sheet_ability_lock(p_ability_id);
  perform public.sheet_ability_assert_live(v_a);
  if v_a.page_id is not null then
    v_page := public.copy_item_page(v_a.page_id, v_a.world_id, null, v_a.name, 'gm', '{}');
    update public.pages set kind = 'ability' where id = v_page;
  end if;
  insert into public.world_abilities (world_id, name, category, level, range_text, description, page_id, costs,
                                      uses_max, recovery, notify, use_name, use_kind, use_rounds, use_mode,
                                      combat, position)
  values (v_a.world_id, v_a.name, v_a.category, v_a.level, v_a.range_text, v_a.description, v_page,
          coalesce((select jsonb_agg(c order by n) from jsonb_array_elements(v_a.costs) with ordinality as t (c, n)
                    where c ->> 'kind' = 'resource'), '[]'),
          v_a.uses_max, v_a.recovery, v_a.notify, v_a.use_name, v_a.use_kind, v_a.use_rounds, v_a.use_mode,
          v_a.combat,
          coalesce((select max(w.position) || 'V' from public.world_abilities w where w.world_id = v_a.world_id), 'a0'))
  returning id into v_id;
  insert into public.effect_lines (world_id, catalog_ability_id, ability_part, target, step, value, is_hidden,
                                   position)
  select l.world_id, v_id, l.ability_part, l.target, l.step, l.value, l.is_hidden, l.position
  from public.effect_lines l where l.ability_id = p_ability_id;
  return v_id;
end;
$$;

-- Armar la ficha de una participación (copiar de otra partida)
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
  v_item_map jsonb := '{}';
  v_ability_map jsonb := '{}';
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
                                       effect_recipe, extra_ability_categories)
  values (v_part.world_id, v_part.id, coalesce(v_template.id, v_source_sheet.template_id),
          coalesce(v_template.version, v_source_sheet.applied_version, 0), v_page, v_source_sheet.effect_recipe,
          coalesce(v_source_sheet.extra_ability_categories, '{}'))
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
      v_item_map := v_item_map || jsonb_build_object(v_item.id::text, v_new_item);
      insert into public.effect_lines (world_id, item_id, target, step, value, is_hidden, position)
      select v_part.world_id, v_new_item, l.target, l.step, l.value, l.is_hidden, l.position
      from public.effect_lines l where l.item_id = v_item.id;
    end loop;

    -- Habilidades: las que no están borradas, con su página y sus renglones. Un costo de objeto apunta al objeto
    -- nuevo; si ese objeto no pasó a la ficha, el costo se deja afuera.
    for v_item in
      select * from public.sheet_abilities a
      where a.sheet_id = v_source_sheet.id and a.deleted_at is null
      order by a.position, a.id
    loop
      v_new := null;
      if v_item.page_id is not null then
        v_new := public.copy_item_page(
          v_item.page_id, v_part.world_id, v_part.playthrough_id, v_item.name,
          case when v_item.is_hidden then 'gm'::public.visibility_level else 'custom'::public.visibility_level end,
          case when v_item.is_hidden then '{}'::uuid[] else array[v_part.id] end);
        update public.pages set kind = 'ability' where id = v_new;
      end if;
      insert into public.sheet_abilities (world_id, sheet_id, name, category, level, range_text, description,
                                          page_id, costs, uses_max, uses_current, recovery, is_active, starred,
                                          is_hidden, notify, use_name, use_kind, use_rounds, use_mode,
                                          combat, catalog_ability_id, position)
      values (v_part.world_id, v_sheet, v_item.name, v_item.category, v_item.level, v_item.range_text,
              v_item.description, v_new,
              coalesce((select jsonb_agg(case when c ->> 'kind' = 'item'
                                              then jsonb_set(c, '{itemId}', to_jsonb(v_item_map ->> (c ->> 'itemId')))
                                              else c end order by n)
                        from jsonb_array_elements(v_item.costs) with ordinality as t (c, n)
                        where c ->> 'kind' <> 'item' or v_item_map ? (c ->> 'itemId')), '[]'),
              v_item.uses_max, v_item.uses_current, v_item.recovery, v_item.is_active, v_item.starred,
              v_item.is_hidden, v_item.notify, v_item.use_name, v_item.use_kind, v_item.use_rounds, v_item.use_mode,
              v_item.combat, v_item.catalog_ability_id, v_item.position)
      returning id into v_new_item;
      v_ability_map := v_ability_map || jsonb_build_object(v_item.id::text, v_new_item);
      insert into public.effect_lines (world_id, ability_id, ability_part, target, step, value, is_hidden, position)
      select v_part.world_id, v_new_item, l.ability_part, l.target, l.step, l.value, l.is_hidden, l.position
      from public.effect_lines l where l.ability_id = v_item.id;
    end loop;

    -- Los efectos temporales, con sus renglones y de qué habilidad salieron
    for v_item in select * from public.sheet_temp_effects t where t.sheet_id = v_source_sheet.id order by t.position, t.id loop
      insert into public.sheet_temp_effects (world_id, sheet_id, name, duration_kind, rounds_left, is_active,
                                             ability_id, position)
      values (v_part.world_id, v_sheet, v_item.name, v_item.duration_kind, v_item.rounds_left, v_item.is_active,
              (v_ability_map ->> v_item.ability_id::text)::uuid, v_item.position)
      returning id into v_new;
      insert into public.effect_lines (world_id, temp_id, target, step, value, is_hidden, position)
      select v_part.world_id, v_new, l.target, l.step, l.value, l.is_hidden, l.position
      from public.effect_lines l where l.temp_id = v_item.id;
    end loop;
  end if;

  -- La ficha la ve su participación (y el GM)
  update public.pages set visibility = 'custom', visible_to = array[v_part.id] where id = v_page;
  update public.participations set sheet_page_id = v_page where id = v_part.id;
  return v_sheet;
end;
$$;

-- Copiar una ficha a otra (copiar una mini-ficha e invocar un modelo)
create or replace function public.sheet_copy_content(p_source uuid, p_target uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_src public.character_sheets;
  v_dst public.character_sheets;
  v_module record;
  v_item record;
  v_block record;
  v_new uuid;
  v_new_item uuid;
  v_module_map jsonb := '{}';
  v_block_map jsonb := '{}';
  v_item_map jsonb := '{}';
  v_ability_map jsonb := '{}';
  v_audience uuid[];
begin
  select * into v_src from public.character_sheets where id = p_source;
  select * into v_dst from public.character_sheets where id = p_target;
  if v_src.id is null or v_dst.id is null or v_src.world_id <> v_dst.world_id or p_source = p_target then
    raise exception 'Esas fichas no se pueden copiar' using errcode = '22023';
  end if;
  if exists (select 1 from public.sheet_modules where sheet_id = p_target) then
    raise exception 'La ficha de destino tiene que estar vacía' using errcode = '22023';
  end if;
  v_audience := array_remove(array[v_dst.owner_participation_id], null);

  update public.character_sheets
  set effect_recipe = v_src.effect_recipe, extra_ability_categories = v_src.extra_ability_categories,
      template_id = v_src.template_id, applied_version = v_src.applied_version
  where id = p_target;

  for v_module in select * from public.sheet_modules where sheet_id = p_source loop
    v_new := gen_random_uuid();
    v_module_map := v_module_map || jsonb_build_object(v_module.id::text, v_new);
    insert into public.sheet_modules (id, world_id, sheet_id, page_id, key, label, "group", hud, is_public,
                                      position, archived_at)
    values (v_new, v_dst.world_id, p_target, v_dst.page_id, v_module.key, v_module.label, v_module."group",
            v_module.hud, v_module.is_public, v_module.position, v_module.archived_at);
  end loop;
  insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, config, value,
                                   formula, origin, is_hidden, position, archived_at)
  select v_dst.world_id, p_target, v_dst.page_id, (v_module_map ->> fl.module_id::text)::uuid, fl.key, fl.label,
         fl.kind, fl.config, fl.value, fl.formula, fl.origin, fl.is_hidden, fl.position, fl.archived_at
  from public.sheet_fields fl where fl.sheet_id = p_source;

  -- Los efectos de los estados (los campos nuevos se unen con los viejos por su clave)
  insert into public.effect_lines (world_id, field_id, target, step, value, is_hidden, position)
  select v_dst.world_id, nf.id, l.target, l.step, l.value, l.is_hidden, l.position
  from public.effect_lines l
  join public.sheet_fields old_f on old_f.id = l.field_id and old_f.sheet_id = p_source
  join public.sheet_fields nf on nf.sheet_id = p_target and nf.key = old_f.key;

  -- Las notas: los padres antes que sus hijos. Lo que no era de todos queda solo para el GM
  for v_block in
    with recursive tree as (
      select b.*, 0 as depth from public.blocks b
      where b.page_id = v_src.page_id and b.parent_block_id is null and b.deleted_at is null
      union all
      select b.*, t.depth + 1 from public.blocks b join tree t on b.parent_block_id = t.id
      where b.deleted_at is null
    )
    select * from tree order by depth, position, id
  loop
    v_new := gen_random_uuid();
    v_block_map := v_block_map || jsonb_build_object(v_block.id::text, v_new);
    insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, props, position,
                               visibility, visible_to)
    values (v_new, v_dst.world_id, v_dst.page_id, (v_block_map ->> v_block.parent_block_id::text)::uuid,
            v_block.type, v_block.content, v_block.props, v_block.position,
            case when v_block.visibility = 'all' then 'all'::public.visibility_level
                 else 'gm'::public.visibility_level end, '{}');
  end loop;

  -- Objetos: lo que no está borrado ni en camino, con su página propia y su estado de equipado
  for v_item in
    select * from public.sheet_items i
    where i.sheet_id = p_source and i.deleted_at is null and i.pending_to_sheet_id is null
    order by i.position, i.id
  loop
    v_new := null;
    if v_item.page_id is not null then
      v_new := public.copy_item_page(v_item.page_id, v_dst.world_id, v_dst.playthrough_id, v_item.name,
                                     'custom', v_audience);
    end if;
    insert into public.sheet_items (world_id, sheet_id, name, equipped, quantity, uses, types, rarity, slot_key,
                                    slot_cost, description, page_id, catalog_item_id, position)
    values (v_dst.world_id, p_target, v_item.name, v_item.equipped, v_item.quantity, v_item.uses, v_item.types,
            v_item.rarity, v_item.slot_key, v_item.slot_cost, v_item.description, v_new, v_item.catalog_item_id,
            v_item.position)
    returning id into v_new_item;
    v_item_map := v_item_map || jsonb_build_object(v_item.id::text, v_new_item);
    insert into public.effect_lines (world_id, item_id, target, step, value, is_hidden, position)
    select v_dst.world_id, v_new_item, l.target, l.step, l.value, l.is_hidden, l.position
    from public.effect_lines l where l.item_id = v_item.id;
  end loop;

  -- Habilidades: las que no están borradas, con su página y sus renglones
  for v_item in
    select * from public.sheet_abilities a
    where a.sheet_id = p_source and a.deleted_at is null
    order by a.position, a.id
  loop
    v_new := null;
    if v_item.page_id is not null then
      v_new := public.copy_item_page(
        v_item.page_id, v_dst.world_id, v_dst.playthrough_id, v_item.name,
        case when v_item.is_hidden then 'gm'::public.visibility_level else 'custom'::public.visibility_level end,
        case when v_item.is_hidden then '{}'::uuid[] else v_audience end);
      update public.pages set kind = 'ability' where id = v_new;
    end if;
    insert into public.sheet_abilities (world_id, sheet_id, name, category, level, range_text, description,
                                        page_id, costs, uses_max, uses_current, recovery, is_active, starred,
                                        is_hidden, notify, use_name, use_kind, use_rounds, use_mode,
                                        combat, catalog_ability_id, position)
    values (v_dst.world_id, p_target, v_item.name, v_item.category, v_item.level, v_item.range_text,
            v_item.description, v_new,
            coalesce((select jsonb_agg(case when c ->> 'kind' = 'item'
                                            then jsonb_set(c, '{itemId}', to_jsonb(v_item_map ->> (c ->> 'itemId')))
                                            else c end order by n)
                      from jsonb_array_elements(v_item.costs) with ordinality as t (c, n)
                      where c ->> 'kind' <> 'item' or v_item_map ? (c ->> 'itemId')), '[]'),
            v_item.uses_max, v_item.uses_current, v_item.recovery, v_item.is_active, v_item.starred,
            v_item.is_hidden, v_item.notify, v_item.use_name, v_item.use_kind, v_item.use_rounds, v_item.use_mode,
            v_item.combat, v_item.catalog_ability_id, v_item.position)
    returning id into v_new_item;
    v_ability_map := v_ability_map || jsonb_build_object(v_item.id::text, v_new_item);
    insert into public.effect_lines (world_id, ability_id, ability_part, target, step, value, is_hidden, position)
    select v_dst.world_id, v_new_item, l.ability_part, l.target, l.step, l.value, l.is_hidden, l.position
    from public.effect_lines l where l.ability_id = v_item.id;
  end loop;

  -- Los efectos temporales, con sus renglones y de qué habilidad salieron
  for v_item in select * from public.sheet_temp_effects t where t.sheet_id = p_source order by t.position, t.id loop
    insert into public.sheet_temp_effects (world_id, sheet_id, name, duration_kind, rounds_left, is_active,
                                           ability_id, position)
    values (v_dst.world_id, p_target, v_item.name, v_item.duration_kind, v_item.rounds_left, v_item.is_active,
            (v_ability_map ->> v_item.ability_id::text)::uuid, v_item.position)
    returning id into v_new;
    insert into public.effect_lines (world_id, temp_id, target, step, value, is_hidden, position)
    select v_dst.world_id, v_new, l.target, l.step, l.value, l.is_hidden, l.position
    from public.effect_lines l where l.temp_id = v_item.id;
  end loop;
end;
$$;

revoke all on function public.sheet_copy_content(uuid, uuid) from public, anon, authenticated;
