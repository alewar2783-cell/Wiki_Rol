-- F5.5: la ficha de partida de cada personaje (HIER-05, ROLE-06, SHEET-08, ROLE-09).
--
-- Cada participación ("Lyra · Los Lobos") puede tener su FICHA: una página normal de la wiki,
-- de la partida, revelada a esa participación y guardada en la carpeta "Fichas · <partida>"
-- (oculta). El GM la crea en blanco, desde una plantilla o copiando la ficha de otra partida
-- del mismo personaje.
--
-- El jugador USA su ficha: cambia los valores de sus contadores, barras y casillas que puede
-- ver (vida, munición, envenenado…), con use_sheet_block. Todo lo demás (texto, bloques,
-- visibilidad) sigue siendo solo del GM (R-04).
--
-- Tiempo real: cada cambio de valor de un bloque de ficha deja un aviso sin datos en
-- sheet_events ("la ficha X cambió"); quien la está mirando vuelve a pedirla.

alter table public.participations add column sheet_page_id uuid unique
  references public.pages (id) on delete set null;
alter table public.playthroughs add column sheets_folder_id uuid
  references public.pages (id) on delete set null;

-- ---------------------------------------------------------------------------
-- Avisos de tiempo real
-- ---------------------------------------------------------------------------
create table public.sheet_events (
  id bigint generated always as identity primary key,
  world_id uuid not null references public.worlds (id) on delete cascade,
  page_id uuid not null references public.pages (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index sheet_events_page_idx on public.sheet_events (page_id);

alter table public.sheet_events enable row level security;
-- Solo lo recibe quien puede ver esa página (y el GM)
create policy sheet_events_select on public.sheet_events for select to authenticated
  using (world_id = any (public.my_gm_world_ids()) or public.can_see_page(page_id));
revoke all on public.sheet_events from anon, authenticated;
grant select on public.sheet_events to authenticated;
alter publication supabase_realtime add table public.sheet_events;

-- Cualquier cambio de valor de un contador, barra o casillas avisa (lo cambie el jugador con
-- use_sheet_block o el GM desde el editor)
create function public.sheet_blocks_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.sheet_events (world_id, page_id) values (new.world_id, new.page_id);
  return null;
end;
$$;
create trigger blocks_sheet_notify after update of content on public.blocks
  for each row
  when (new.type in ('counter', 'progress', 'status_list') and old.content is distinct from new.content)
  execute function public.sheet_blocks_notify();
revoke execute on function public.sheet_blocks_notify() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- El jugador usa su ficha
-- ---------------------------------------------------------------------------

-- Cambia el valor de un bloque de ficha:
--   contador  {"value": n}                (dentro de su mínimo y máximo)
--   barra     {"value": n}                (de 0 a su máximo fijo; con máximo calculado, sin tope)
--   casillas  {"index": i, "on": bool}
-- Puede el GM del mundo, o el jugador dueño de la participación cuya ficha es esa página,
-- y solo en bloques que ve. Devuelve el contenido nuevo del bloque.
create function public.use_sheet_block(p_block_id uuid, p_change jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_block public.blocks;
  v_value numeric;
  v_index int;
  v_content jsonb;
begin
  select * into v_block from public.blocks
  where id = p_block_id and deleted_at is null and public.page_is_live(page_id);
  if v_block.id is null or not (v_block.world_id = any (public.my_world_ids())) then
    raise exception 'Ese bloque no existe' using errcode = '42501';
  end if;
  if not (v_block.world_id = any (public.my_gm_world_ids())) and not (
       exists (select 1 from public.participations pa
               join public.characters c on c.id = pa.character_id
               where pa.sheet_page_id = v_block.page_id and pa.world_id = v_block.world_id
                 and c.player_user_id = (select auth.uid()))
       and public.can_see(v_block.world_id, v_block.eff_visibility, v_block.eff_visible_to,
                          v_block.eff_owner_user_id)) then
    raise exception 'Solo puedes usar tu propia ficha' using errcode = '42501';
  end if;
  if jsonb_typeof(p_change) is distinct from 'object' then
    raise exception 'Cambio no válido' using errcode = '22023';
  end if;

  v_content := v_block.content;
  case v_block.type
    when 'counter', 'progress' then
      if jsonb_typeof(p_change -> 'value') is distinct from 'number' then
        raise exception 'Cambio no válido' using errcode = '22023';
      end if;
      v_value := least(greatest((p_change ->> 'value')::numeric, -1000000), 1000000);
      if v_block.type = 'counter' then
        if jsonb_typeof(v_content -> 'min') = 'number' then
          v_value := greatest(v_value, (v_content ->> 'min')::numeric);
        end if;
        if jsonb_typeof(v_content -> 'max') = 'number' then
          v_value := least(v_value, (v_content ->> 'max')::numeric);
        end if;
      else
        v_value := greatest(v_value, 0);
        if coalesce(btrim(v_content ->> 'max_formula'), '') = ''
           and jsonb_typeof(v_content -> 'max') = 'number' then
          v_value := least(v_value, (v_content ->> 'max')::numeric);
        end if;
      end if;
      v_content := jsonb_set(v_content, '{value}', to_jsonb(v_value));
    when 'status_list' then
      if jsonb_typeof(p_change -> 'index') is distinct from 'number'
         or jsonb_typeof(p_change -> 'on') is distinct from 'boolean' then
        raise exception 'Cambio no válido' using errcode = '22023';
      end if;
      v_index := (p_change ->> 'index')::int;
      if v_index < 0 or v_index >= coalesce(jsonb_array_length(v_content -> 'items'), 0) then
        raise exception 'Esa casilla no existe' using errcode = '22023';
      end if;
      v_content := jsonb_set(v_content, array['items', v_index::text, 'on'], p_change -> 'on');
    else
      raise exception 'Ese bloque no es de ficha' using errcode = '22023';
  end case;

  update public.blocks set content = v_content, updated_by = (select auth.uid())
  where id = p_block_id;
  return v_content;
end;
$$;

-- ---------------------------------------------------------------------------
-- El GM crea la ficha de una participación (HIER-05)
-- ---------------------------------------------------------------------------

-- Al copiar una ficha de otra partida, lo revelado a la participación de origen pasa a la de
-- destino; lo revelado a la PARTIDA de origen queda oculto, para que el GM decida (F-25).
create function public.copied_visibility(
  p_visibility public.visibility_level,
  p_visible_to uuid[],
  p_from_playthrough uuid
)
returns public.visibility_level
language sql
immutable
set search_path = ''
as $$
  select case when p_visibility = 'custom' and p_from_playthrough = any (p_visible_to)
              then 'gm'::public.visibility_level else p_visibility end;
$$;

create function public.copied_audiences(
  p_visible_to uuid[],
  p_from_participation uuid,
  p_to_participation uuid
)
returns uuid[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(case when a = p_from_participation then p_to_participation else a end), '{}')
  from unnest(p_visible_to) as a;
$$;

create function public.create_participation_sheet(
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
begin
  select pa.id, pa.world_id, pa.playthrough_id, pa.character_id, pa.sheet_page_id,
         c.name as character_name, pt.name as playthrough_name, pt.sheets_folder_id
  into v_part
  from public.participations pa
  join public.characters c on c.id = pa.character_id
  join public.playthroughs pt on pt.id = pa.playthrough_id
  where pa.id = p_participation_id;
  if v_part.id is null or not (v_part.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM crea fichas' using errcode = '42501';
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
            left('Fichas · ' || v_part.playthrough_name, 200), '📋', coalesce(p_folder_position, 'a0'))
    returning id into v_folder;
    update public.playthroughs set sheets_folder_id = v_folder where id = v_part.playthrough_id;
  end if;

  v_title := left('Ficha de ' || v_part.character_name || ' · ' || v_part.playthrough_name, 200);

  if p_template_id is not null then
    -- create_page_from_template comprueba que la plantilla sea del mundo del GM
    v_page := public.create_page_from_template(p_template_id, v_title, v_folder, null,
                                               coalesce(p_page_position, 'a0'));
    update public.pages set playthrough_id = v_part.playthrough_id where id = v_page;
  else
    insert into public.pages (world_id, playthrough_id, parent_id, title, icon, position)
    values (v_part.world_id, v_part.playthrough_id, v_folder, v_title, '📋',
            coalesce(p_page_position, 'a0'))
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

revoke all on function public.copied_visibility(public.visibility_level, uuid[], uuid),
  public.copied_audiences(uuid[], uuid, uuid) from public, anon, authenticated;
revoke all on function public.use_sheet_block(uuid, jsonb),
  public.create_participation_sheet(uuid, uuid, uuid, text, text) from public, anon;
grant execute on function public.use_sheet_block(uuid, jsonb),
  public.create_participation_sheet(uuid, uuid, uuid, text, text) to authenticated;
