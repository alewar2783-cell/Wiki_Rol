-- Fichas modulares: toda ficha nace del molde del mundo (o copiando otra del mismo personaje).
-- La plantilla de ficha por campaña se retira: el molde ahora es del mundo.

alter table public.campaigns drop column sheet_template_id;

-- Copia a una ficha los módulos y campos de una definición, con sus valores por defecto.
-- Lo apagado (enabled: false) no se copia.
create function public.sheet_add_from_definition(p_sheet_id uuid, p_definition jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets;
  v_module record;
  v_module_id uuid;
begin
  select * into v_sheet from public.character_sheets where id = p_sheet_id;
  for v_module in
    select m.value as body, m.ordinality
    from jsonb_array_elements(p_definition -> 'modules') with ordinality as m
    where coalesce((m.value ->> 'enabled')::boolean, true)
  loop
    insert into public.sheet_modules (world_id, sheet_id, page_id, key, label, "group", hud, is_public, position)
    values (v_sheet.world_id, p_sheet_id, v_sheet.page_id, v_module.body ->> 'key', v_module.body ->> 'label',
            v_module.body ->> 'group', coalesce((v_module.body ->> 'hud')::boolean, false),
            coalesce((v_module.body ->> 'public')::boolean, false), public.sheet_position(v_module.ordinality))
    returning id into v_module_id;

    insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, config, value,
                                     formula, is_hidden, position)
    select v_sheet.world_id, p_sheet_id, v_sheet.page_id, v_module_id, f.value ->> 'key', f.value ->> 'label',
           (f.value ->> 'kind')::public.sheet_field_kind, coalesce(f.value -> 'config', '{}'),
           coalesce(f.value -> 'default', '{}'), f.value ->> 'formula',
           coalesce((f.value ->> 'hidden')::boolean, false), public.sheet_position(f.ordinality)
    from jsonb_array_elements(v_module.body -> 'fields') with ordinality as f;
  end loop;
end;
$$;

-- El orden de una fila dentro de la ficha, tal como viene en el molde
create function public.sheet_position(p_index bigint)
returns text
language sql
immutable
set search_path = ''
as $$
  select 'a' || lpad(p_index::text, 4, '0');
$$;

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
  end if;

  -- La ficha la ve su participación (y el GM)
  update public.pages set visibility = 'custom', visible_to = array[v_part.id] where id = v_page;
  update public.participations set sheet_page_id = v_page where id = v_part.id;
  return v_sheet;
end;
$$;

create or replace function public.create_participation_sheet(
  p_participation_id uuid,
  p_template_id uuid default null,
  p_copy_from uuid default null,
  p_folder_position text default 'a0',
  p_page_position text default 'a0'
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.participations pa
                 where pa.id = p_participation_id and pa.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM crea fichas' using errcode = '42501';
  end if;
  return public.build_participation_sheet(p_participation_id, p_template_id, p_copy_from,
                                          p_folder_position, p_page_position);
end;
$$;

-- Unirse a una partida: la ficha nace del molde predeterminado del mundo
create or replace function public.join_playthrough(
  p_code text,
  p_character_id uuid default null,
  p_character_name text default null
)
returns table (world_slug text, participation_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_invite public.playthrough_invites;
  v_character uuid;
  v_participation uuid;
  v_name text := nullif(trim(coalesce(p_character_name, '')), '');
begin
  if v_user is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '42501';
  end if;

  select * into v_invite
  from public.playthrough_invites
  where code = upper(trim(p_code))
  for update;

  if v_invite.id is null
     or v_invite.revoked_at is not null
     or (v_invite.expires_at is not null and v_invite.expires_at <= now())
     or (v_invite.max_uses is not null and v_invite.uses >= v_invite.max_uses)
     or exists (
       select 1 from public.playthroughs t join public.worlds w on w.id = t.world_id
       where t.id = v_invite.playthrough_id and (t.deleted_at is not null or w.deleted_at is not null)
     ) then
    raise exception 'Invitación no válida' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.world_members
    where world_id = v_invite.world_id and user_id = v_user and role = 'gm'
  ) then
    raise exception 'El GM no necesita invitación' using errcode = '22023';
  end if;

  -- 1. Miembro del mundo (si ya lo era por otra partida, no pasa nada)
  insert into public.world_members (world_id, user_id, role)
  values (v_invite.world_id, v_user, 'player')
  on conflict (world_id, user_id) do nothing;

  -- 2. Personaje: uno existente suyo de ese mundo, o uno nuevo
  if p_character_id is not null then
    select id into v_character
    from public.characters
    where id = p_character_id and world_id = v_invite.world_id and player_user_id = v_user;
    if v_character is null then
      raise exception 'Ese personaje no es tuyo o no es de este mundo' using errcode = '42501';
    end if;
  else
    if v_name is null or char_length(v_name) > 120 then
      raise exception 'El nombre del personaje debe tener entre 1 y 120 caracteres' using errcode = '23514';
    end if;
    insert into public.characters (world_id, name, player_user_id)
    values (v_invite.world_id, v_name, v_user)
    returning id into v_character;
  end if;

  -- 3. Participación (personaje en esta partida)
  insert into public.participations (world_id, playthrough_id, character_id)
  values (v_invite.world_id, v_invite.playthrough_id, v_character)
  on conflict (playthrough_id, character_id) do nothing;

  select id into v_participation
  from public.participations
  where playthrough_id = v_invite.playthrough_id and character_id = v_character;

  -- 3b. Su ficha de partida, ya mismo. Solo la ven su participación y el GM.
  if not exists (
    select 1 from public.participations pa
    where pa.id = v_participation and pa.sheet_page_id is not null
      and public.page_is_live(pa.sheet_page_id)
  ) then
    perform public.build_participation_sheet(v_participation);
  end if;

  -- 4. Si todavía no tenía participación activa en este mundo, esta pasa a serlo
  update public.world_members
  set active_participation_id = v_participation
  where world_id = v_invite.world_id and user_id = v_user and active_participation_id is null;

  update public.playthrough_invites set uses = uses + 1 where id = v_invite.id;

  return query
    select w.slug, v_participation from public.worlds w where w.id = v_invite.world_id;
end;
$$;

revoke execute on function public.sheet_add_from_definition(uuid, jsonb), public.sheet_position(bigint)
  from public, anon, authenticated;
