-- Inventario: dar objetos a otro personaje de la misma partida. Nada cambia de ficha hasta que
-- quien recibe acepta; mientras tanto el objeto no cuenta para nadie.

-- La fila en camino, con las dos fichas bloqueadas (siempre en el mismo orden, para no trabarse).
-- Quien responde es quien recibe, y quien cancela, quien envió; el GM puede los dos.
create function public.sheet_item_lock_transfer(p_item_id uuid, p_as_receiver boolean)
returns public.sheet_items
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.sheet_items;
begin
  select * into v_item from public.sheet_items where id = p_item_id;
  if v_item.id is null or v_item.pending_to_sheet_id is null then
    raise exception 'transfer_gone' using hint = 'Esa entrega ya no está disponible.';
  end if;
  perform public.sheet_item_assert_writer(
    case when p_as_receiver then v_item.pending_to_sheet_id else v_item.sheet_id end);
  perform 1 from public.character_sheets
  where id in (v_item.sheet_id, v_item.pending_to_sheet_id)
  order by id
  for update;
  select * into v_item from public.sheet_items where id = p_item_id;
  if v_item.id is null or v_item.pending_to_sheet_id is null then
    raise exception 'transfer_gone' using hint = 'Esa entrega ya no está disponible.';
  end if;
  return v_item;
end;
$$;

create function public.send_sheet_item(p_item_id uuid, p_to_sheet_id uuid, p_quantity integer)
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
  return v_id;
end;
$$;

create function public.accept_sheet_item(p_item_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.sheet_items := public.sheet_item_lock_transfer(p_item_id, true);
  v_participation uuid;
begin
  select participation_id into v_participation from public.character_sheets where id = v_item.pending_to_sheet_id;
  perform public.sheet_touch_session(v_item.pending_to_sheet_id);
  update public.sheet_items
  set sheet_id = v_item.pending_to_sheet_id, pending_to_sheet_id = null, split_from_item_id = null, equipped = false,
      position = coalesce((select max(i.position) || 'V' from public.sheet_items i
                           where i.sheet_id = v_item.pending_to_sheet_id), 'a0'),
      updated_by = (select auth.uid()), updated_at = now()
  where id = p_item_id;
  update public.pages set visible_to = array[v_participation] where id = v_item.page_id;
end;
$$;

-- Vuelve a quien envió. Si era una parte y la original sigue viva, se suma a ella.
create function public.return_sheet_item(p_item public.sheet_items)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_original uuid;
begin
  select i.id into v_original from public.sheet_items i
  where i.id = p_item.split_from_item_id and i.sheet_id = p_item.sheet_id
    and i.deleted_at is null and i.pending_to_sheet_id is null;
  if v_original is not null then
    update public.sheet_items
    set quantity = least(quantity + p_item.quantity, 1000000), updated_by = (select auth.uid()), updated_at = now()
    where id = v_original;
    delete from public.sheet_items where id = p_item.id;
  else
    update public.sheet_items
    set pending_to_sheet_id = null, split_from_item_id = null, updated_by = (select auth.uid()), updated_at = now()
    where id = p_item.id;
  end if;
end;
$$;

create function public.reject_sheet_item(p_item_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.return_sheet_item(public.sheet_item_lock_transfer(p_item_id, true));
end;
$$;

create function public.cancel_sheet_item(p_item_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.return_sheet_item(public.sheet_item_lock_transfer(p_item_id, false));
end;
$$;

revoke all on function public.sheet_item_lock_transfer(uuid, boolean), public.return_sheet_item(public.sheet_items)
  from public, anon, authenticated;
revoke all on function public.send_sheet_item(uuid, uuid, integer), public.accept_sheet_item(uuid),
  public.reject_sheet_item(uuid), public.cancel_sheet_item(uuid) from public, anon;
grant execute on function public.send_sheet_item(uuid, uuid, integer), public.accept_sheet_item(uuid),
  public.reject_sheet_item(uuid), public.cancel_sheet_item(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Copiar una ficha a otra partida también copia sus objetos
-- ---------------------------------------------------------------------------
-- Hacer la ficha (interna). Devuelve el id de character_sheets.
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

  insert into public.character_sheets (world_id, participation_id, template_id, applied_version, page_id)
  values (v_part.world_id, v_part.id, coalesce(v_template.id, v_source_sheet.template_id),
          coalesce(v_template.version, v_source_sheet.applied_version, 0), v_page)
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
              v_item.position);
    end loop;
  end if;

  -- La ficha la ve su participación (y el GM)
  update public.pages set visibility = 'custom', visible_to = array[v_part.id] where id = v_page;
  update public.participations set sheet_page_id = v_page where id = v_part.id;
  return v_sheet;
end;
$$;
