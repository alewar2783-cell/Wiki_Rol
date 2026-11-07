-- Mini-fichas (FM parte 5), paso 3: los objetos y las habilidades de una ficha miran a su DUEÑO y a su partida
-- (los de una mini-ficha suelta quedan solo para el GM), y nace sheet_copy_content, la copia completa de una ficha a otra.
-- get_sheet_items, send_sheet_item y accept_sheet_item no cambian: Dar ya se limita a fichas de personaje porque une
-- participation_id, que una mini-ficha no tiene.

create or replace function public.ensure_item_page(p_item_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.sheet_items := public.sheet_item_lock(p_item_id);
  v_sheet record;
  v_page uuid;
begin
  perform public.sheet_item_assert_live(v_item);
  if v_item.page_id is not null then
    return v_item.page_id;
  end if;
  select s.owner_participation_id as participation_id, s.playthrough_id into v_sheet
  from public.character_sheets s
  where s.id = v_item.sheet_id;
  insert into public.pages (world_id, playthrough_id, kind, title, visibility, visible_to)
  values (v_item.world_id, v_sheet.playthrough_id, 'item', v_item.name, 'custom', array_remove(array[v_sheet.participation_id], null))
  returning id into v_page;
  update public.sheet_items set page_id = v_page where id = p_item_id;
  return v_page;
end;
$$;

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
                                      use_rounds, use_mode, catalog_ability_id, position)
  values (v_sheet.world_id, p_sheet_id, v_source.name, v_source.category, v_source.level, v_source.range_text,
          v_source.description, v_page, v_source.costs, v_source.uses_max, v_source.uses_max, v_source.recovery,
          v_source.notify, v_source.use_name, v_source.use_kind, v_source.use_rounds, v_source.use_mode,
          v_source.id,
          coalesce((select max(a.position) || 'V' from public.sheet_abilities a where a.sheet_id = p_sheet_id), 'a0'))
  returning id into v_id;
  -- Los renglones del catálogo, también los ocultos por el GM, pasan a la habilidad de la ficha
  insert into public.effect_lines (world_id, ability_id, ability_part, target, step, value, is_hidden, position)
  select l.world_id, v_id, l.ability_part, l.target, l.step, l.value, l.is_hidden, l.position
  from public.effect_lines l where l.catalog_ability_id = v_source.id;
  return v_id;
end;
$$;

create or replace function public.ensure_ability_page(p_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.sheet_abilities := public.sheet_ability_lock(p_id);
  v_sheet record;
  v_page uuid;
begin
  perform public.sheet_ability_assert_live(v_a);
  if v_a.page_id is not null then
    return v_a.page_id;
  end if;
  select s.owner_participation_id as participation_id, s.playthrough_id into v_sheet
  from public.character_sheets s
  where s.id = v_a.sheet_id;
  -- Una habilidad oculta nace con la página oculta
  insert into public.pages (world_id, playthrough_id, kind, title, visibility, visible_to)
  values (v_a.world_id, v_sheet.playthrough_id, 'ability', v_a.name,
          case when v_a.is_hidden then 'gm'::public.visibility_level else 'custom'::public.visibility_level end,
          case when v_a.is_hidden then '{}'::uuid[] else array_remove(array[v_sheet.participation_id], null) end)
  returning id into v_page;
  update public.sheet_abilities set page_id = v_page where id = p_id;
  return v_page;
end;
$$;

create or replace function public.is_my_item_page(p_page_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.sheet_items i
    join public.pages p on p.id = i.page_id
    join public.character_sheets s on s.id = i.sheet_id
    join public.participations pa on pa.id = s.owner_participation_id
    join public.characters c on c.id = pa.character_id
    where i.page_id = p_page_id and p.kind = 'item' and p.deleted_at is null
      and i.deleted_at is null and i.pending_to_sheet_id is null
      and c.player_user_id = (select auth.uid()));
$$;

create or replace function public.is_my_ability_page(p_page_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.sheet_abilities a
    join public.pages p on p.id = a.page_id
    join public.character_sheets s on s.id = a.sheet_id
    join public.participations pa on pa.id = s.owner_participation_id
    join public.characters c on c.id = pa.character_id
    where a.page_id = p_page_id and p.kind = 'ability' and p.deleted_at is null
      and a.deleted_at is null and not a.is_hidden
      and c.player_user_id = (select auth.uid()));
$$;

create or replace function public.set_sheet_ability_hidden(p_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.sheet_abilities := public.sheet_ability_lock(p_id);
  v_participation uuid;
begin
  if public.sheet_viewer(v_a.sheet_id) <> 'gm' then
    raise exception 'Solo el GM oculta una habilidad' using errcode = '42501';
  end if;
  perform public.sheet_ability_assert_live(v_a);
  perform public.sheet_touch_session(v_a.sheet_id);
  update public.sheet_abilities
  set is_hidden = coalesce(p_hidden, false), updated_by = (select auth.uid()), updated_at = now()
  where id = p_id;
  -- Lo que ya salió con su nombre también se esconde: los avisos de usos anteriores y el nombre de sus temporales
  if coalesce(p_hidden, false) then
    update public.roll_log set visibility = 'private'
    where visibility <> 'private'
      and id in (select u.log_id from public.sheet_ability_uses u where u.ability_id = p_id and u.log_id is not null);
    update public.sheet_temp_effects set name = coalesce(v_a.use_name, 'Efecto')
    where ability_id = p_id and name = left(v_a.name, 80);
  end if;
  if v_a.page_id is not null then
    select s.owner_participation_id into v_participation from public.character_sheets s where s.id = v_a.sheet_id;
    update public.pages
    set visibility = case when coalesce(p_hidden, false) then 'gm'::public.visibility_level
                          else 'custom'::public.visibility_level end,
        visible_to = case when coalesce(p_hidden, false) then '{}'::uuid[] else array_remove(array[v_participation], null) end
    where id = v_a.page_id;
  end if;
end;
$$;

-- Copia el contenido de una ficha a otra ya creada y vacía (un modelo a una mini-ficha, o una mini-ficha a un modelo):
-- módulos, campos, efectos de los estados, notas, objetos, habilidades, renglones y temporales. Un costo de objeto
-- apunta al objeto nuevo y lo oculto sigue oculto. Es interna: la llaman las funciones del catálogo.
create function public.sheet_copy_content(p_source uuid, p_target uuid)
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
                                        catalog_ability_id, position)
    values (v_dst.world_id, p_target, v_item.name, v_item.category, v_item.level, v_item.range_text,
            v_item.description, v_new,
            coalesce((select jsonb_agg(case when c ->> 'kind' = 'item'
                                            then jsonb_set(c, '{itemId}', to_jsonb(v_item_map ->> (c ->> 'itemId')))
                                            else c end order by n)
                      from jsonb_array_elements(v_item.costs) with ordinality as t (c, n)
                      where c ->> 'kind' <> 'item' or v_item_map ? (c ->> 'itemId')), '[]'),
            v_item.uses_max, v_item.uses_current, v_item.recovery, v_item.is_active, v_item.starred,
            v_item.is_hidden, v_item.notify, v_item.use_name, v_item.use_kind, v_item.use_rounds, v_item.use_mode,
            v_item.catalog_ability_id, v_item.position)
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
