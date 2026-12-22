-- Categoría de 1 a 10 en los objetos (pedido del dueño para las reliquias), aparte de la rareza, con intermedios: 3,5.
--
-- 1) sheet_items.grade y world_items.grade: opcional, de 1 a 10 con un decimal como mucho.
-- 2) `itemOptions.graded` en el molde (opcional): qué TIPOS de objeto la usan. Es de cada mundo, como los tipos y las
--    rarezas: acá no se nombra ninguno. Los moldes viejos siguen siendo válidos.
-- 3) Las funciones que leen, cambian o copian un objeto la llevan. Cada una es la última versión publicada más esa columna.
--    Se ve donde se ve la rareza: un compañero, solo si el módulo es público.
--
-- La app vieja sigue funcionando con esta migración: no manda `grade` e ignora los datos de más.

alter table public.sheet_items add column grade numeric(3, 1) check (grade between 1 and 10);
alter table public.world_items add column grade numeric(3, 1) check (grade between 1 and 10);

create or replace function public.sheet_item_patch_is_valid(p_patch jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  v_key text;
  v_value jsonb;
  v_number numeric;
begin
  if jsonb_typeof(p_patch) is distinct from 'object' then
    return false;
  end if;
  for v_key, v_value in select * from jsonb_each(p_patch) loop
    case v_key
      when 'name' then
        if jsonb_typeof(v_value) <> 'string' or char_length(btrim(v_value #>> '{}')) not between 1 and 120 then
          return false;
        end if;
      when 'quantity', 'uses', 'slot_cost' then
        if v_key = 'uses' and jsonb_typeof(v_value) = 'null' then
          continue;
        end if;
        if jsonb_typeof(v_value) <> 'number' then
          return false;
        end if;
        v_number := (v_value #>> '{}')::numeric;
        if v_number <> trunc(v_number) or v_number < (case v_key when 'slot_cost' then 1 else 0 end)
           or v_number > (case v_key when 'slot_cost' then 99 else 1000000 end) then
          return false;
        end if;
      when 'grade' then
        -- Del 1 al 10, con un decimal como mucho
        if jsonb_typeof(v_value) = 'null' then
          continue;
        end if;
        if jsonb_typeof(v_value) <> 'number' then
          return false;
        end if;
        v_number := (v_value #>> '{}')::numeric;
        if v_number not between 1 and 10 or v_number <> round(v_number, 1) then
          return false;
        end if;
      when 'types' then
        if jsonb_typeof(v_value) <> 'array' or jsonb_array_length(v_value) > 40
           or exists (select 1 from jsonb_array_elements(v_value) as t
                      where jsonb_typeof(t) <> 'string' or char_length(btrim(t #>> '{}')) not between 1 and 60) then
          return false;
        end if;
      when 'rarity' then
        if jsonb_typeof(v_value) not in ('string', 'null') or char_length(v_value #>> '{}') > 60 then
          return false;
        end if;
      when 'slot_key' then
        if jsonb_typeof(v_value) not in ('string', 'null') or (v_value #>> '{}') !~ '^[a-z0-9_]{1,40}$' then
          return false;
        end if;
      when 'description' then
        if jsonb_typeof(v_value) <> 'string' or char_length(v_value #>> '{}') > 2000 then
          return false;
        end if;
      when 'position' then
        if jsonb_typeof(v_value) <> 'string' or char_length(v_value #>> '{}') not between 1 and 200 then
          return false;
        end if;
      else
        return false;
    end case;
  end loop;
  return true;
end;
$function$;

create or replace function public.sheet_item_json(p_item sheet_items, p_with_page boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'id', p_item.id, 'sheetId', p_item.sheet_id, 'name', p_item.name, 'equipped', p_item.equipped,
    'quantity', p_item.quantity, 'uses', p_item.uses, 'types', to_jsonb(p_item.types),
    'rarity', p_item.rarity, 'grade', p_item.grade, 'slotKey', p_item.slot_key, 'slotCost', p_item.slot_cost,
    'description', p_item.description, 'pageId', case when p_with_page then p_item.page_id end,
    'position', p_item.position);
$function$;

-- DEFINER: como la versión anterior; los permisos se validan adentro.
create or replace function public.update_sheet_item(p_item_id uuid, p_patch jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_item public.sheet_items := public.sheet_item_lock(p_item_id);
  v_slot_key text;
  v_slot_cost integer;
begin
  perform public.sheet_item_assert_live(v_item);
  if not public.sheet_item_patch_is_valid(p_patch) then
    raise exception 'Esos datos no son válidos para un objeto' using errcode = '22023';
  end if;
  v_slot_key := case when p_patch ? 'slot_key' then p_patch ->> 'slot_key' else v_item.slot_key end;
  v_slot_cost := case when p_patch ? 'slot_cost' then (p_patch ->> 'slot_cost')::integer else v_item.slot_cost end;
  -- Editar otra cosa, o bajar lo que ocupa, nunca queda bloqueado por un límite que el GM bajó
  if v_item.equipped and (v_slot_key is distinct from v_item.slot_key or v_slot_cost > v_item.slot_cost) then
    perform public.sheet_item_assert_fits(v_item, v_slot_key, v_slot_cost);
  end if;

  perform public.sheet_touch_session(v_item.sheet_id);
  update public.sheet_items
  set name = case when p_patch ? 'name' then btrim(p_patch ->> 'name') else name end,
      quantity = case when p_patch ? 'quantity' then (p_patch ->> 'quantity')::integer else quantity end,
      uses = case when p_patch ? 'uses' then (p_patch ->> 'uses')::integer else uses end,
      types = case when p_patch ? 'types'
                   then array(select btrim(t) from jsonb_array_elements_text(p_patch -> 'types') as t)
                   else types end,
      rarity = case when p_patch ? 'rarity' then p_patch ->> 'rarity' else rarity end,
      grade = case when p_patch ? 'grade' then (p_patch ->> 'grade')::numeric else grade end,
      slot_key = v_slot_key,
      slot_cost = v_slot_cost,
      description = case when p_patch ? 'description' then p_patch ->> 'description' else description end,
      position = case when p_patch ? 'position' then p_patch ->> 'position' else position end,
      updated_by = (select auth.uid()),
      updated_at = now()
  where id = p_item_id;
end;
$function$;

-- DEFINER: como la versión anterior; los permisos se validan adentro.
create or replace function public.update_catalog_item(p_id uuid, p_patch jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.catalog_assert_gm((select world_id from public.world_items where id = p_id));
  if not public.sheet_item_patch_is_valid(p_patch) then
    raise exception 'Esos datos no son válidos para un objeto' using errcode = '22023';
  end if;
  update public.world_items
  set name = case when p_patch ? 'name' then btrim(p_patch ->> 'name') else name end,
      quantity = case when p_patch ? 'quantity' then (p_patch ->> 'quantity')::integer else quantity end,
      uses = case when p_patch ? 'uses' then (p_patch ->> 'uses')::integer else uses end,
      types = case when p_patch ? 'types'
                   then array(select btrim(t) from jsonb_array_elements_text(p_patch -> 'types') as t)
                   else types end,
      rarity = case when p_patch ? 'rarity' then p_patch ->> 'rarity' else rarity end,
      grade = case when p_patch ? 'grade' then (p_patch ->> 'grade')::numeric else grade end,
      slot_key = case when p_patch ? 'slot_key' then p_patch ->> 'slot_key' else slot_key end,
      slot_cost = case when p_patch ? 'slot_cost' then (p_patch ->> 'slot_cost')::integer else slot_cost end,
      description = case when p_patch ? 'description' then p_patch ->> 'description' else description end,
      position = case when p_patch ? 'position' then p_patch ->> 'position' else position end,
      updated_by = (select auth.uid()),
      updated_at = now()
  where id = p_id;
end;
$function$;

-- DEFINER: como la versión anterior; los permisos se validan adentro.
create or replace function public.save_item_to_catalog(p_item_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  insert into public.world_items (world_id, name, quantity, uses, types, rarity, grade, slot_key, slot_cost,
                                  description, page_id, position)
  values (v_item.world_id, v_item.name, v_item.quantity, v_item.uses, v_item.types, v_item.rarity, v_item.grade,
          v_item.slot_key, v_item.slot_cost, v_item.description, v_page,
          coalesce((select max(i.position) || 'V' from public.world_items i where i.world_id = v_item.world_id), 'a0'))
  returning id into v_id;
  insert into public.effect_lines (world_id, catalog_item_id, target, step, value, is_hidden, position)
  select l.world_id, v_id, l.target, l.step, l.value, l.is_hidden, l.position
  from public.effect_lines l where l.item_id = p_item_id;
  return v_id;
end;
$function$;

-- DEFINER: como la versión anterior; los permisos se validan adentro.
create or replace function public.take_catalog_item(p_sheet_id uuid, p_item_id uuid, p_quantity integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_sheet record;
  v_source public.world_items;
  v_page uuid;
  v_id uuid;
begin
  perform public.sheet_item_assert_writer(p_sheet_id);
  select s.world_id, s.owner_participation_id as participation_id, s.playthrough_id into v_sheet
  from public.character_sheets s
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
                                    'custom', array_remove(array[v_sheet.participation_id], null));
  end if;
  perform public.sheet_touch_session(p_sheet_id);
  insert into public.sheet_items (world_id, sheet_id, name, quantity, uses, types, rarity, grade, slot_key, slot_cost,
                                  description, page_id, catalog_item_id, position)
  values (v_sheet.world_id, p_sheet_id, v_source.name, p_quantity, v_source.uses, v_source.types, v_source.rarity, v_source.grade,
          v_source.slot_key, v_source.slot_cost, v_source.description, v_page, v_source.id,
          coalesce((select max(i.position) || 'V' from public.sheet_items i where i.sheet_id = p_sheet_id), 'a0'))
  returning id into v_id;
  -- Los renglones del catálogo, también los ocultos por el GM, pasan al objeto de la ficha
  insert into public.effect_lines (world_id, item_id, target, step, value, is_hidden, position)
  select l.world_id, v_id, l.target, l.step, l.value, l.is_hidden, l.position
  from public.effect_lines l where l.catalog_item_id = v_source.id;
  return v_id;
end;
$function$;

-- DEFINER: como la versión anterior; los permisos se validan adentro.
create or replace function public.send_sheet_item(p_item_id uuid, p_to_sheet_id uuid, p_quantity integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  insert into public.sheet_items (world_id, sheet_id, name, quantity, uses, types, rarity, grade, slot_key, slot_cost,
                                  description, page_id, catalog_item_id, pending_to_sheet_id,
                                  split_from_item_id, position)
  values (v_item.world_id, v_item.sheet_id, v_item.name, p_quantity, v_item.uses, v_item.types, v_item.rarity, v_item.grade,
          v_item.slot_key, v_item.slot_cost, v_item.description, v_page, v_item.catalog_item_id, p_to_sheet_id,
          p_item_id, v_item.position)
  returning id into v_id;
  insert into public.effect_lines (world_id, item_id, target, step, value, is_hidden, position)
  select l.world_id, v_id, l.target, l.step, l.value, l.is_hidden, l.position
  from public.effect_lines l where l.item_id = p_item_id;
  return v_id;
end;
$function$;

-- DEFINER: como la versión anterior; los permisos se validan adentro.
create or replace function public.sheet_copy_content(p_source uuid, p_target uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    insert into public.sheet_items (world_id, sheet_id, name, equipped, quantity, uses, types, rarity, grade, slot_key,
                                    slot_cost, description, page_id, catalog_item_id, position)
    values (v_dst.world_id, p_target, v_item.name, v_item.equipped, v_item.quantity, v_item.uses, v_item.types,
            v_item.rarity, v_item.grade, v_item.slot_key, v_item.slot_cost, v_item.description, v_new, v_item.catalog_item_id,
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
$function$;

-- DEFINER: como la versión anterior; los permisos se validan adentro.
create or replace function public.build_participation_sheet(p_participation_id uuid, p_template_id uuid DEFAULT NULL::uuid, p_copy_from uuid DEFAULT NULL::uuid, p_folder_position text DEFAULT NULL::text, p_page_position text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      insert into public.sheet_items (world_id, sheet_id, name, equipped, quantity, uses, types, rarity, grade, slot_key,
                                      slot_cost, description, page_id, catalog_item_id, position)
      values (v_part.world_id, v_sheet, v_item.name, v_item.equipped, v_item.quantity, v_item.uses, v_item.types,
              v_item.rarity, v_item.grade, v_item.slot_key, v_item.slot_cost, v_item.description, v_new, v_item.catalog_item_id,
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
$function$;

-- DEFINER: como la versión anterior; los permisos se validan adentro.
create or replace function public.get_catalog_options(p_world_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'types', coalesce(o.definition -> 'itemOptions' -> 'types', '[]'),
    'rarities', coalesce(o.definition -> 'itemOptions' -> 'rarities', '[]'),
    'graded', coalesce(o.definition -> 'itemOptions' -> 'graded', '[]'),
    'abilityCategories', coalesce(o.definition -> 'abilityOptions' -> 'categories', '[]'),
    'slots', coalesce((
      select jsonb_agg(jsonb_build_object('key', f ->> 'key', 'label', f ->> 'label'))
      from jsonb_array_elements(o.definition -> 'modules') m
      cross join jsonb_array_elements(m -> 'fields') f
      where f ->> 'kind' = 'slot' and coalesce((m ->> 'enabled')::boolean, true)
    ), '[]'))
  from (
    select (select t.definition
            from public.worlds w
            join public.sheet_templates t on t.id = w.default_sheet_template_id
            where w.id = p_world_id and w.id = any (public.my_world_ids())) as definition
  ) o;
$function$;

create or replace function public.sheet_definition_is_valid(p_definition jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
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
    -- Colores de las opciones: nombre de la opción -> uno de los 8 colores del tema
    if p_definition -> 'itemOptions' ? 'colors' then
      if jsonb_typeof(p_definition -> 'itemOptions' -> 'colors') <> 'object'
         or (select count(*) from jsonb_object_keys(p_definition -> 'itemOptions' -> 'colors')) > 80
         or exists (select 1 from jsonb_each(p_definition -> 'itemOptions' -> 'colors') as c
                    where char_length(c.key) not between 1 and 60
                       or jsonb_typeof(c.value) <> 'string'
                       or (c.value #>> '{}') not in
                          ('link', 'success', 'danger', 'private', 'unknown', 'accent', 'missing', 'muted')) then
        return false;
      end if;
    end if;
    -- Los tipos cuyos objetos llevan una categoría de 1 a 10 (opcional)
    if p_definition -> 'itemOptions' ? 'graded' then
      if jsonb_typeof(p_definition -> 'itemOptions' -> 'graded') <> 'array'
         or jsonb_array_length(p_definition -> 'itemOptions' -> 'graded') > 40
         or exists (select 1 from jsonb_array_elements(p_definition -> 'itemOptions' -> 'graded') as o
                    where jsonb_typeof(o) <> 'string' or char_length(btrim(o #>> '{}')) not between 1 and 60) then
        return false;
      end if;
    end if;
    if exists (select 1 from jsonb_object_keys(p_definition -> 'itemOptions') as k
               where k not in ('types', 'rarities', 'colors', 'graded')) then
      return false;
    end if;
  end if;
  -- Las categorías de las habilidades: hasta 40, de 1 a 40 letras, sin repetir
  if p_definition ? 'abilityOptions' then
    if jsonb_typeof(p_definition -> 'abilityOptions') <> 'object'
       or exists (select 1 from jsonb_object_keys(p_definition -> 'abilityOptions') as k where k <> 'categories')
       or jsonb_typeof(p_definition -> 'abilityOptions' -> 'categories') <> 'array'
       or jsonb_array_length(p_definition -> 'abilityOptions' -> 'categories') > 40
       or exists (select 1 from jsonb_array_elements(p_definition -> 'abilityOptions' -> 'categories') as o
                  where jsonb_typeof(o) <> 'string' or char_length(btrim(o #>> '{}')) not between 1 and 40)
       or (select count(distinct btrim(o #>> '{}')) from jsonb_array_elements(p_definition -> 'abilityOptions' -> 'categories') as o)
          <> jsonb_array_length(p_definition -> 'abilityOptions' -> 'categories') then
      return false;
    end if;
  end if;
  for v_module in select * from jsonb_array_elements(p_definition -> 'modules') loop
    if jsonb_typeof(v_module) <> 'object'
       or coalesce(v_module ->> 'key', '') !~ v_key_pattern
       or v_module ->> 'key' = any (v_module_keys)
       or char_length(btrim(coalesce(v_module ->> 'label', ''))) not between 1 and 120
       or coalesce(v_module ->> 'group', '') not in
            ('hud', 'trasfondo', 'stats', 'inventario', 'habilidades', 'minifichas')
       or jsonb_typeof(v_module -> 'fields') <> 'array' then
      return false;
    end if;
    v_inventory := v_module ->> 'group' = 'inventario';
    if v_module ->> 'key' = 'objetos'
       and (not v_inventory or jsonb_array_length(v_module -> 'fields') > 0) then
      return false;
    end if;
    if v_module ->> 'key' = 'habilidades'
       and (v_module ->> 'group' <> 'habilidades' or jsonb_array_length(v_module -> 'fields') > 0) then
      return false;
    end if;
    if v_module ->> 'key' = 'minifichas'
       and (v_module ->> 'group' <> 'minifichas' or jsonb_array_length(v_module -> 'fields') > 0) then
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
      -- Un recurso puede quedar en negativo; otro tipo de campo no
      if v_field -> 'config' ? 'negative'
         and (v_field ->> 'kind' <> 'resource' or jsonb_typeof(v_field -> 'config' -> 'negative') <> 'boolean') then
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
$function$;

-- DEFINER: como la versión anterior; los permisos se validan adentro.
create or replace function public.get_sheet_items(p_sheet_id uuid, p_as_participation uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_viewer text := public.sheet_viewer(p_sheet_id, p_as_participation);
  v_mate boolean := v_viewer = 'mate';
  v_options jsonb;
  v_items jsonb;
  v_types jsonb;
  v_rarities jsonb;
begin
  if v_viewer is null or (v_mate and not public.sheet_objects_public(p_sheet_id)) then
    return null;
  end if;
  -- Los moldes son del GM: las listas le llegan a quien edita por acá
  select t.definition -> 'itemOptions' into v_options
  from public.character_sheets s
  join public.sheet_templates t on t.id = s.template_id
  where s.id = p_sheet_id;

  select coalesce(jsonb_agg(public.sheet_item_json(i, not v_mate) order by i.position, i.id), '[]') into v_items
  from public.sheet_items i
  where i.sheet_id = p_sheet_id and i.deleted_at is null and i.pending_to_sheet_id is null;

  if v_mate then
    -- Solo las opciones en uso, en el orden del molde; lo que ya no está en la lista no tiene color
    select coalesce(jsonb_agg(o), '[]') into v_types
    from jsonb_array_elements_text(coalesce(v_options -> 'types', '[]')) with ordinality as t(o, n)
    where exists (select 1 from jsonb_array_elements(v_items) as it where it -> 'types' ? o);
    select coalesce(jsonb_agg(o), '[]') into v_rarities
    from jsonb_array_elements_text(coalesce(v_options -> 'rarities', '[]')) with ordinality as t(o, n)
    where exists (select 1 from jsonb_array_elements(v_items) as it where it ->> 'rarity' = o);
  else
    v_types := coalesce(v_options -> 'types', '[]');
    v_rarities := coalesce(v_options -> 'rarities', '[]');
  end if;

  return jsonb_build_object(
    'items', v_items,
    'deleted', case when v_mate then '[]'::jsonb else coalesce((
      select jsonb_agg(public.sheet_item_json(i) order by i.deleted_at desc, i.id)
      from public.sheet_items i
      where i.sheet_id = p_sheet_id and i.deleted_at is not null), '[]') end,
    'outgoing', case when v_mate then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'quantity', i.quantity,
                                          'toCharacter', c.name) order by i.position, i.id)
      from public.sheet_items i
      join public.character_sheets s on s.id = i.pending_to_sheet_id
      join public.participations pa on pa.id = s.participation_id
      join public.characters c on c.id = pa.character_id
      where i.sheet_id = p_sheet_id and i.deleted_at is null), '[]') end,
    'incoming', case when v_mate then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'quantity', i.quantity,
                                          'types', to_jsonb(i.types), 'rarity', i.rarity,
                                          'fromCharacter', c.name) order by i.position, i.id)
      from public.sheet_items i
      join public.character_sheets s on s.id = i.sheet_id
      join public.participations pa on pa.id = s.participation_id
      join public.characters c on c.id = pa.character_id
      where i.pending_to_sheet_id = p_sheet_id and i.deleted_at is null), '[]') end,
    'options', jsonb_build_object('types', v_types, 'rarities', v_rarities,
      -- (un compañero, solo los de tipos en uso, como el resto de las listas)
      'graded', coalesce((
        select jsonb_agg(g)
        from jsonb_array_elements(coalesce(v_options -> 'graded', '[]')) as g
        where not v_mate or v_types ? (g #>> '{}')), '[]'),
      'colors', coalesce((
        select jsonb_object_agg(c.key, c.value)
        from jsonb_each(coalesce(v_options -> 'colors', '{}')) as c
        where not v_mate or v_types ? c.key or v_rarities ? c.key), '{}')),
    'mates', case when v_mate then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('sheetId', other.id, 'characterName', c.name) order by c.name, other.id)
      from public.character_sheets s
      join public.participations pa on pa.id = s.participation_id
      join public.participations other_pa on other_pa.playthrough_id = pa.playthrough_id and other_pa.id <> pa.id
      join public.character_sheets other on other.participation_id = other_pa.id
      join public.characters c on c.id = other_pa.character_id
      where s.id = p_sheet_id and public.page_is_live(other.page_id)
        -- sin jugador todavía: solo el GM sabe que existe (quien mira como un jugador, no)
        and (v_viewer = 'gm' or public.character_has_player(other_pa.character_id))
        and exists (select 1 from public.sheet_modules m
                    where m.sheet_id = other.id and m.key = 'objetos' and m.archived_at is null)), '[]') end);
end;
$function$;
