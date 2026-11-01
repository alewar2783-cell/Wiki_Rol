-- FP.4: la ficha del jugador se crea sola al unirse a una partida.
--
-- Antes la creaba el GM a mano (create_participation_sheet) y el jugador esperaba sin ficha.
-- Ahora join_playthrough la crea con la plantilla de ficha de la campaña
-- (campaigns.sheet_template_id, la elige el GM en Ajustes) o en blanco si no hay.
-- Solo la ven esa participación y el GM, como las que crea el GM.
--
-- Para no copiar código, la parte que "hace" la página se separa de la que comprueba que
-- seas GM: instantiate_template y build_participation_sheet son internas (nadie las llama
-- desde la web); create_page_from_template y create_participation_sheet siguen igual.

-- ---------------------------------------------------------------------------
-- Plantilla de ficha de cada campaña
-- ---------------------------------------------------------------------------
alter table public.campaigns add column sheet_template_id uuid;
alter table public.campaigns add constraint campaigns_sheet_template_fkey
  foreign key (sheet_template_id, world_id) references public.templates (id, world_id)
  on delete set null (sheet_template_id);

-- ---------------------------------------------------------------------------
-- Plantillas: hacer la página (interna) / comprobar que seas GM (la de siempre)
-- ---------------------------------------------------------------------------
create function public.instantiate_template(
  p_template_id uuid,
  p_title text,
  p_parent_id uuid default null,
  p_collection_id uuid default null,
  p_position text default 'a0'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t public.templates;
  v_world uuid;
  v_page uuid := gen_random_uuid();
  v_parent uuid := p_parent_id;
  v_collection uuid := p_collection_id;
  v_map jsonb := '{}';
  v_item jsonb;
  v_new uuid;
begin
  select * into v_t from public.templates where id = p_template_id;
  if v_t.id is null then
    raise exception 'Esa plantilla no existe' using errcode = '22023';
  end if;
  v_world := v_t.world_id;
  if length(btrim(coalesce(p_title, ''))) not between 1 and 200 then
    raise exception 'La página necesita un título' using errcode = '22023';
  end if;
  if v_collection is not null then
    select c.root_page_id into v_parent from public.collections c
    where c.id = v_collection and c.world_id = v_world;
    if v_parent is null then
      raise exception 'Esa colección no es de este mundo' using errcode = '22023';
    end if;
  elsif v_parent is not null then
    if not exists (select 1 from public.pages where id = v_parent and world_id = v_world) then
      raise exception 'Esa carpeta no es de este mundo' using errcode = '22023';
    end if;
    select c.id into v_collection from public.collections c where c.root_page_id = v_parent;
  end if;

  -- La página nace oculta (R-06)
  -- (si la plantilla es de una expansión, la página también: EXP-02)
  insert into public.pages (id, world_id, parent_id, collection_id, title, icon, position, template_id,
                            expansion_id)
  values (v_page, v_world, v_parent, v_collection, btrim(p_title), v_t.icon,
          coalesce(nullif(p_position, ''), 'a0'), v_t.id, v_t.expansion_id);

  -- Bloques con ids nuevos (los padres van antes, así el hijo ya sabe el id nuevo de su padre)
  for v_item in select * from jsonb_array_elements(v_t.blocks) loop
    v_new := gen_random_uuid();
    v_map := v_map || jsonb_build_object(v_item ->> 'id', v_new);
    insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, props, position,
                               visibility, visible_to)
    values (v_new, v_world, v_page, (v_map ->> (v_item ->> 'parent_block_id'))::uuid,
            v_item ->> 'type', coalesce(v_item -> 'content', '{}'), coalesce(v_item -> 'props', '{}'),
            coalesce(v_item ->> 'position', 'a0'),
            coalesce((v_item ->> 'visibility')::public.visibility_level, 'all'),
            public.template_audiences(v_world, v_item -> 'visible_to'));
  end loop;

  -- Propiedades sueltas con su valor por defecto
  for v_item in select * from jsonb_array_elements(coalesce(v_t.infobox -> 'properties', '[]')) loop
    v_new := gen_random_uuid();
    insert into public.property_definitions (id, world_id, page_id, key, label, type, config, section,
                                             position, visibility, visible_to)
    values (v_new, v_world, v_page, v_item ->> 'key', v_item ->> 'label',
            (v_item ->> 'type')::public.property_type, coalesce(v_item -> 'config', '{}'),
            v_item ->> 'section', coalesce(v_item ->> 'position', 'a0'),
            coalesce((v_item ->> 'visibility')::public.visibility_level, 'all'),
            public.template_audiences(v_world, v_item -> 'visible_to'));
    if jsonb_typeof(v_item -> 'value') = 'object' then
      insert into public.page_property_values (world_id, page_id, property_id, value, visibility, visible_to)
      values (v_world, v_page, v_new, v_item -> 'value',
              coalesce((v_item ->> 'value_visibility')::public.visibility_level, 'all'),
              public.template_audiences(v_world, v_item -> 'value_visible_to'));
    end if;
  end loop;

  insert into public.infobox_images (world_id, page_id, label, caption, position, visibility, visible_to)
  select v_world, v_page, x ->> 'label', x ->> 'caption', coalesce(x ->> 'position', 'a0'),
         coalesce((x ->> 'visibility')::public.visibility_level, 'all'),
         public.template_audiences(v_world, x -> 'visible_to')
  from jsonb_array_elements(coalesce(v_t.infobox -> 'images', '[]')) as x;

  -- Valores de columnas: los de las columnas de su colección con la misma clave
  if v_collection is not null then
    insert into public.page_property_values (world_id, page_id, property_id, value)
    select v_world, v_page, d.id, c.value
    from jsonb_each(coalesce(v_t.infobox -> 'cells', '{}')) as c(k, value)
    join public.property_definitions d on d.collection_id = v_collection and d.key = c.k
    where jsonb_typeof(c.value) = 'object';
  end if;
  return v_page;
end;
$$;

create or replace function public.create_page_from_template(
  p_template_id uuid,
  p_title text,
  p_parent_id uuid default null,
  p_collection_id uuid default null,
  p_position text default 'a0'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.templates t
                 where t.id = p_template_id and t.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM puede usar plantillas de su mundo' using errcode = '42501';
  end if;
  return public.instantiate_template(p_template_id, p_title, p_parent_id, p_collection_id, p_position);
end;
$$;

-- ---------------------------------------------------------------------------
-- Fichas: hacer la ficha (interna) / comprobar que seas GM (la de siempre)
-- ---------------------------------------------------------------------------
create function public.build_participation_sheet(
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
  v_folder uuid;
  v_title text;
  v_page uuid;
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
  if v_part.sheet_page_id is not null and public.page_is_live(v_part.sheet_page_id) then
    raise exception 'sheet_exists' using errcode = 'P0001',
      hint = 'Este personaje ya tiene ficha en esta partida.';
  end if;
  if p_template_id is not null and p_copy_from is not null then
    raise exception 'O plantilla o copia, no las dos' using errcode = '22023';
  end if;
  if p_copy_from is not null then
    select pa.id, pa.playthrough_id, pa.sheet_page_id
    into v_source_id, v_source_playthrough, v_source_page
    from public.participations pa
    where pa.id = p_copy_from and pa.world_id = v_part.world_id
      and pa.character_id = v_part.character_id and pa.id <> v_part.id;
    if v_source_id is null or v_source_page is null or not public.page_is_live(v_source_page) then
      raise exception 'Solo se copia la ficha de otra partida del mismo personaje' using errcode = '22023';
    end if;
  end if;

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

  if p_template_id is not null then
    if not exists (select 1 from public.templates t
                   where t.id = p_template_id and t.world_id = v_part.world_id) then
      raise exception 'Esa plantilla no es de este mundo' using errcode = '22023';
    end if;
    v_page := public.instantiate_template(p_template_id, v_title, v_folder, null,
                                               v_page_position);
    update public.pages set playthrough_id = v_part.playthrough_id where id = v_page;
  else
    insert into public.pages (world_id, playthrough_id, parent_id, title, icon, position)
    values (v_part.world_id, v_part.playthrough_id, v_folder, v_title, '📋',
            v_page_position)
    returning id into v_page;
  end if;

  if v_source_id is not null then
    -- Bloques (los padres antes que sus hijos, para conocer ya su id nuevo)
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
  return v_page;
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
  if p_template_id is not null and not exists (
    select 1 from public.templates t where t.id = p_template_id
      and t.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM puede usar plantillas de su mundo' using errcode = '42501';
  end if;
  return public.build_participation_sheet(p_participation_id, p_template_id, p_copy_from,
                                          p_folder_position, p_page_position);
end;
$$;

-- ---------------------------------------------------------------------------
-- Unirse a una partida: ahora también crea la ficha
-- ---------------------------------------------------------------------------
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

  -- 3b. FP.4: su ficha de partida, ya mismo (con la plantilla de la campaña, o en blanco).
  -- Solo la ven su participación y el GM.
  if not exists (
    select 1 from public.participations pa
    where pa.id = v_participation and pa.sheet_page_id is not null
      and public.page_is_live(pa.sheet_page_id)
  ) then
    perform public.build_participation_sheet(
      v_participation,
      (select c.sheet_template_id from public.playthroughs t
       join public.campaigns c on c.id = t.campaign_id
       where t.id = v_invite.playthrough_id));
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

revoke execute on function public.instantiate_template(uuid, text, uuid, uuid, text),
  public.build_participation_sheet(uuid, uuid, uuid, text, text)
  from public, anon, authenticated;
