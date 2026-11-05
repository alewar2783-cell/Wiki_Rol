-- Fichas modulares, parte 4 (Habilidades): el catálogo de habilidades del mundo.
--
-- Lo administra el GM, que marca qué habilidades ven los jugadores. Tomar una hace una copia independiente
-- (cambiarla o borrarla acá no toca las copias), y el GM puede guardar una habilidad de una ficha en el
-- catálogo. Nadie lee ni escribe la tabla directamente: la lectura filtra por quien mira.

create table public.world_abilities (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  category text check (char_length(category) between 1 and 40),
  level integer check (level between 0 and 9999),
  range_text text check (char_length(range_text) <= 120),
  description text not null default '' check (char_length(description) <= 2000),
  page_id uuid references public.pages (id) on delete set null,
  -- Solo recursos: un objeto es de una ficha, no del mundo
  costs jsonb not null default '[]' check (jsonb_typeof(costs) = 'array' and jsonb_array_length(costs) <= 5),
  uses_max integer check (uses_max between 1 and 9999),
  recovery text not null default 'manual' check (recovery in ('rest', 'round', 'manual')),
  notify text not null default 'all' check (notify in ('all', 'gm')),
  use_name text check (char_length(use_name) between 1 and 80),
  use_kind text check (use_kind in ('rounds', 'rest')),
  use_rounds integer check (use_rounds between 0 and 9999),
  use_mode text not null default 'renew' check (use_mode in ('renew', 'stack', 'accumulate')),
  position text not null default 'a0',
  is_public boolean not null default false,
  updated_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, world_id),
  constraint world_abilities_use_effect check (
    (use_kind = 'rounds' and use_rounds is not null)
    or (use_kind is null and use_rounds is null)
    or (use_kind = 'rest' and use_rounds is null))
);
create index world_abilities_world_idx on public.world_abilities (world_id);

alter table public.world_abilities enable row level security;
revoke all on public.world_abilities from anon, authenticated;

create trigger world_abilities_audit after insert or update or delete on public.world_abilities
  for each row execute function public.audit_row();

-- Su página sigue a la habilidad, igual que en una ficha
create trigger world_abilities_rename_page after update of name on public.world_abilities
  for each row when (old.name is distinct from new.name and new.page_id is not null)
  execute function public.sheet_abilities_sync_page();
create trigger world_abilities_delete_page after delete on public.world_abilities
  for each row when (old.page_id is not null)
  execute function public.sheet_abilities_sync_page();

-- De qué habilidad del catálogo salió una copia: solo una referencia
alter table public.sheet_abilities add constraint sheet_abilities_catalog_fkey
  foreign key (catalog_ability_id) references public.world_abilities (id) on delete set null;
create index sheet_abilities_catalog_idx on public.sheet_abilities (catalog_ability_id)
  where catalog_ability_id is not null;

-- ---------------------------------------------------------------------------
-- Los renglones de efecto del catálogo
-- ---------------------------------------------------------------------------
alter table public.effect_lines add column catalog_ability_id uuid;
alter table public.effect_lines
  add constraint effect_lines_catalog_ability_fk foreign key (catalog_ability_id, world_id)
    references public.world_abilities (id, world_id) on delete cascade;
create index effect_lines_catalog_ability_idx on public.effect_lines (catalog_ability_id)
  where catalog_ability_id is not null;

alter table public.effect_lines drop constraint effect_lines_one_source;
alter table public.effect_lines drop constraint effect_lines_ability_part;
alter table public.effect_lines
  add constraint effect_lines_one_source
    check (num_nonnulls(item_id, catalog_item_id, field_id, temp_id, ability_id, catalog_ability_id) = 1),
  add constraint effect_lines_ability_part
    check ((ability_id is null and catalog_ability_id is null) = (ability_part is null));

-- De dónde viene el renglón: suma las dos listas de una habilidad del catálogo
create or replace function public.effect_assert_source(p_kind text, p_id uuid, out o_sheet uuid, out o_world uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_item public.sheet_items;
  v_field record;
  v_temp record;
  v_ability public.sheet_abilities;
begin
  if p_kind = 'item' then
    select * into v_item from public.sheet_items where id = p_id;
    if v_item.id is null then
      raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
    end if;
    perform public.sheet_item_assert_writer(v_item.sheet_id);
    perform public.sheet_item_assert_live(v_item);
    o_sheet := v_item.sheet_id;
    o_world := v_item.world_id;
  elsif p_kind = 'status' then
    select f.sheet_id, f.world_id, f.kind, f.archived_at, f.is_hidden into v_field
    from public.sheet_fields f where f.id = p_id;
    if v_field.sheet_id is null or v_field.kind <> 'status' or v_field.archived_at is not null then
      raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
    end if;
    perform public.sheet_item_assert_writer(v_field.sheet_id);
    -- Un estado que el GM te oculta no existe para ti
    if v_field.is_hidden and public.sheet_viewer(v_field.sheet_id) <> 'gm' then
      raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
    end if;
    o_sheet := v_field.sheet_id;
    o_world := v_field.world_id;
  elsif p_kind = 'temp' then
    select t.sheet_id, t.world_id into v_temp from public.sheet_temp_effects t where t.id = p_id;
    if v_temp.sheet_id is null then
      raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
    end if;
    perform public.sheet_item_assert_writer(v_temp.sheet_id);
    o_sheet := v_temp.sheet_id;
    o_world := v_temp.world_id;
  elsif p_kind = 'catalog' then
    select i.world_id into o_world from public.world_items i where i.id = p_id;
    perform public.catalog_assert_gm(o_world);
    o_sheet := null;
  elsif p_kind in ('catalog_ability_passive', 'catalog_ability_use') then
    select a.world_id into o_world from public.world_abilities a where a.id = p_id;
    perform public.catalog_assert_gm(o_world);
    o_sheet := null;
  elsif p_kind in ('ability_passive', 'ability_use') then
    select * into v_ability from public.sheet_abilities where id = p_id;
    if v_ability.id is null then
      raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
    end if;
    perform public.sheet_item_assert_writer(v_ability.sheet_id);
    -- Una habilidad que el GM te oculta no existe para ti
    if v_ability.is_hidden and public.sheet_viewer(v_ability.sheet_id) <> 'gm' then
      raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
    end if;
    perform public.sheet_ability_assert_live(v_ability);
    o_sheet := v_ability.sheet_id;
    o_world := v_ability.world_id;
  else
    raise exception 'Ese origen no es válido' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.effect_line_is_of(p_line public.effect_lines, p_kind text, p_id uuid)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case p_kind
    when 'item' then p_line.item_id = p_id
    when 'status' then p_line.field_id = p_id
    when 'temp' then p_line.temp_id = p_id
    when 'catalog' then p_line.catalog_item_id = p_id
    when 'ability_passive' then p_line.ability_id = p_id and p_line.ability_part = 'passive'
    when 'ability_use' then p_line.ability_id = p_id and p_line.ability_part = 'use'
    when 'catalog_ability_passive' then p_line.catalog_ability_id = p_id and p_line.ability_part = 'passive'
    when 'catalog_ability_use' then p_line.catalog_ability_id = p_id and p_line.ability_part = 'use'
    else false
  end;
$$;

create or replace function public.set_effect_lines(p_source_kind text, p_source_id uuid, p_lines jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_src record;
  v_is_gm boolean;
  v_line jsonb;
begin
  select * into v_src from public.effect_assert_source(p_source_kind, p_source_id);
  -- Dos guardados a la vez del mismo origen se turnan: si no, ambos borrarían lo mismo y los dos insertarían
  perform pg_advisory_xact_lock(hashtextextended('effect_lines:' || p_source_id::text, 0));
  if not public.effect_lines_shape_is_valid(p_lines) then
    raise exception 'Los efectos no son válidos' using errcode = '22023';
  end if;
  v_is_gm := v_src.o_world = any (public.my_gm_world_ids());

  for v_line in select * from jsonb_array_elements(p_lines) loop
    if v_src.o_sheet is not null
       and not public.effect_target_is_valid(v_src.o_sheet, v_line ->> 'target', not v_is_gm) then
      raise exception 'Ese número no se puede cambiar con un efecto' using errcode = '22023';
    end if;
    if not public.effect_step_exists(v_src.o_world, v_src.o_sheet, v_line ->> 'step') then
      raise exception 'Ese tipo de efecto no existe en la receta' using errcode = '22023';
    end if;
  end loop;

  delete from public.effect_lines l
  where (v_is_gm or (not l.is_hidden and not (v_src.o_sheet is not null
                                              and public.effect_target_is_hidden(v_src.o_sheet, l.target))))
    and public.effect_line_is_of(l, p_source_kind, p_source_id);

  insert into public.effect_lines (world_id, item_id, catalog_item_id, field_id, temp_id, ability_id,
                                   catalog_ability_id, ability_part, target, step, value, is_hidden, position)
  select v_src.o_world,
         case when p_source_kind = 'item' then p_source_id end,
         case when p_source_kind = 'catalog' then p_source_id end,
         case when p_source_kind = 'status' then p_source_id end,
         case when p_source_kind = 'temp' then p_source_id end,
         case when p_source_kind in ('ability_passive', 'ability_use') then p_source_id end,
         case when p_source_kind in ('catalog_ability_passive', 'catalog_ability_use') then p_source_id end,
         case when p_source_kind in ('ability_passive', 'catalog_ability_passive') then 'passive'
              when p_source_kind in ('ability_use', 'catalog_ability_use') then 'use' end,
         t.line ->> 'target', t.line ->> 'step', (t.line ->> 'value')::numeric,
         -- Ocultar es del GM: lo que mande un jugador se ignora
         v_is_gm and coalesce((t.line ->> 'hidden')::boolean, false),
         public.sheet_position(t.n)
  from jsonb_array_elements(p_lines) with ordinality as t (line, n);

  if (select count(*) from public.effect_lines l where public.effect_line_is_of(l, p_source_kind, p_source_id)) > 20 then
    raise exception 'Son demasiados efectos' using errcode = '22023';
  end if;
  if v_src.o_sheet is not null then
    perform public.sheet_touch_session(v_src.o_sheet);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Administrar: solo el GM
-- ---------------------------------------------------------------------------

-- La forma de un cambio: la de una habilidad de ficha, sin lo que es de cada ficha y sin costos de objeto
create function public.world_ability_patch_is_valid(p_patch jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select public.sheet_ability_patch_is_valid(p_patch)
    and not (p_patch ?| array['usesCurrent', 'isActive', 'starred'])
    and not exists (select 1
                    from jsonb_array_elements(case when jsonb_typeof(p_patch -> 'costs') = 'array'
                                                   then p_patch -> 'costs' else '[]'::jsonb end) c
                    where c ->> 'kind' <> 'resource');
$$;

create function public.create_world_ability(p_world_id uuid, p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.catalog_assert_gm(p_world_id);
  if not public.sheet_ability_patch_is_valid(jsonb_build_object('name', p_name)) then
    raise exception 'Ese nombre no es válido' using errcode = '22023';
  end if;
  insert into public.world_abilities (world_id, name, position)
  values (p_world_id, btrim(p_name),
          coalesce((select max(a.position) || 'V' from public.world_abilities a where a.world_id = p_world_id), 'a0'))
  returning id into v_id;
  return v_id;
end;
$$;

create function public.update_world_ability(p_id uuid, p_patch jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.world_abilities;
  v_kind text;
  v_rounds integer;
begin
  select * into v_a from public.world_abilities where id = p_id for update;
  perform public.catalog_assert_gm(v_a.world_id);
  if not public.world_ability_patch_is_valid(p_patch) then
    raise exception 'Esos datos no son válidos para una habilidad del catálogo' using errcode = '22023';
  end if;
  -- Efecto al usar: «hasta descansar» y sin efecto no llevan rondas
  v_kind := case when p_patch ? 'useKind' then p_patch ->> 'useKind' else v_a.use_kind end;
  v_rounds := case when p_patch ? 'useRounds' then (p_patch ->> 'useRounds')::integer else v_a.use_rounds end;
  v_rounds := case v_kind when 'rounds' then coalesce(v_rounds, 1) else null end;
  update public.world_abilities
  set name = case when p_patch ? 'name' then btrim(p_patch ->> 'name') else name end,
      category = case when p_patch ? 'category' then btrim(p_patch ->> 'category') else category end,
      level = case when p_patch ? 'level' then (p_patch ->> 'level')::integer else level end,
      range_text = case when p_patch ? 'rangeText' then p_patch ->> 'rangeText' else range_text end,
      description = case when p_patch ? 'description' then p_patch ->> 'description' else description end,
      costs = case when p_patch ? 'costs' then p_patch -> 'costs' else costs end,
      uses_max = case when p_patch ? 'usesMax' then (p_patch ->> 'usesMax')::integer else uses_max end,
      recovery = case when p_patch ? 'recovery' then p_patch ->> 'recovery' else recovery end,
      notify = case when p_patch ? 'notify' then p_patch ->> 'notify' else notify end,
      use_name = case when p_patch ? 'useName' then btrim(p_patch ->> 'useName') else use_name end,
      use_kind = v_kind,
      use_rounds = v_rounds,
      use_mode = case when p_patch ? 'useMode' then p_patch ->> 'useMode' else use_mode end,
      position = case when p_patch ? 'position' then p_patch ->> 'position' else position end,
      updated_by = (select auth.uid()),
      updated_at = now()
  where id = p_id;
end;
$$;

-- Su página se ve mientras la habilidad sea pública
create function public.set_world_ability_public(p_id uuid, p_public boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_page uuid;
begin
  perform public.catalog_assert_gm((select world_id from public.world_abilities where id = p_id));
  update public.world_abilities
  set is_public = coalesce(p_public, false), updated_by = (select auth.uid()), updated_at = now()
  where id = p_id
  returning page_id into v_page;
  update public.pages
  set visibility = case when coalesce(p_public, false) then 'all' else 'gm' end::public.visibility_level
  where id = v_page;
end;
$$;

-- Definitivo: ya hay copias en las fichas que siguen su camino, y la página se va con ella
create function public.delete_world_ability(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.catalog_assert_gm((select world_id from public.world_abilities where id = p_id));
  delete from public.world_abilities where id = p_id;
end;
$$;

create function public.ensure_world_ability_page(p_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a public.world_abilities;
  v_page uuid;
begin
  perform public.catalog_assert_gm((select world_id from public.world_abilities where id = p_id));
  select * into v_a from public.world_abilities where id = p_id for update;
  if v_a.page_id is not null then
    return v_a.page_id;
  end if;
  insert into public.pages (world_id, kind, title, visibility, visible_to)
  values (v_a.world_id, 'ability', v_a.name,
          case when v_a.is_public then 'all' else 'gm' end::public.visibility_level, '{}')
  returning id into v_page;
  update public.world_abilities set page_id = v_page where id = p_id;
  return v_page;
end;
$$;

-- ---------------------------------------------------------------------------
-- De un lado al otro
-- ---------------------------------------------------------------------------

-- Un jugador solo puede tomar lo público: lo oculto responde igual que lo que no existe
create function public.take_world_ability(p_sheet_id uuid, p_ability_id uuid)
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
  select s.world_id, s.participation_id, pa.playthrough_id into v_sheet
  from public.character_sheets s
  join public.participations pa on pa.id = s.participation_id
  where s.id = p_sheet_id
  for update of s;
  select * into v_source from public.world_abilities a
  where a.id = p_ability_id and a.world_id = v_sheet.world_id;
  if v_source.id is null or not (v_source.is_public or public.sheet_viewer(p_sheet_id) = 'gm') then
    raise exception 'Esa habilidad no está disponible' using errcode = '42501';
  end if;

  if v_source.page_id is not null then
    v_page := public.copy_item_page(v_source.page_id, v_sheet.world_id, v_sheet.playthrough_id, v_source.name,
                                    'custom', array[v_sheet.participation_id]);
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

-- El camino inverso, solo para el GM: queda oculta hasta que lo decida y sin costos de objeto
create function public.save_sheet_ability_to_catalog(p_ability_id uuid)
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
                                      uses_max, recovery, notify, use_name, use_kind, use_rounds, use_mode, position)
  values (v_a.world_id, v_a.name, v_a.category, v_a.level, v_a.range_text, v_a.description, v_page,
          coalesce((select jsonb_agg(c order by n) from jsonb_array_elements(v_a.costs) with ordinality as t (c, n)
                    where c ->> 'kind' = 'resource'), '[]'),
          v_a.uses_max, v_a.recovery, v_a.notify, v_a.use_name, v_a.use_kind, v_a.use_rounds, v_a.use_mode,
          coalesce((select max(w.position) || 'V' from public.world_abilities w where w.world_id = v_a.world_id), 'a0'))
  returning id into v_id;
  insert into public.effect_lines (world_id, catalog_ability_id, ability_part, target, step, value, is_hidden,
                                   position)
  select l.world_id, v_id, l.ability_part, l.target, l.step, l.value, l.is_hidden, l.position
  from public.effect_lines l where l.ability_id = p_ability_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Leer
-- ---------------------------------------------------------------------------

-- Los renglones de una habilidad del catálogo; quien no es GM no recibe los ocultos
create function public.world_ability_lines(p_ability_id uuid, p_part text, p_gm boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'target', l.target, 'step', l.step, 'value', l.value,
                                               'hidden', l.is_hidden)
                            order by l.position, l.id), '[]'::jsonb)
  from public.effect_lines l
  where l.catalog_ability_id = p_ability_id and l.ability_part = p_part and (p_gm or not l.is_hidden);
$$;

-- El GM recibe todas con sus renglones; un jugador, solo las públicas y sin los renglones ocultos
create function public.get_world_abilities(p_world_id uuid)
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
      'catalogAbilityId', null,
      'passiveLines', public.world_ability_lines(a.id, 'passive', v_gm),
      'useLines', public.world_ability_lines(a.id, 'use', v_gm))
      order by a.position, a.id)
    from public.world_abilities a
    where a.world_id = p_world_id and (v_gm or a.is_public)), '[]'::jsonb);
end;
$$;

-- Las listas del molde predeterminado, ahora con las categorías de habilidades
create or replace function public.get_catalog_options(p_world_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'types', coalesce(o.definition -> 'itemOptions' -> 'types', '[]'),
    'rarities', coalesce(o.definition -> 'itemOptions' -> 'rarities', '[]'),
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
$$;

revoke all on function public.world_ability_patch_is_valid(jsonb), public.world_ability_lines(uuid, text, boolean),
  public.effect_line_sheet(uuid, uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.create_world_ability(uuid, text), public.update_world_ability(uuid, jsonb),
  public.set_world_ability_public(uuid, boolean), public.delete_world_ability(uuid),
  public.ensure_world_ability_page(uuid), public.take_world_ability(uuid, uuid),
  public.save_sheet_ability_to_catalog(uuid), public.get_world_abilities(uuid) from public, anon;
grant execute on function public.create_world_ability(uuid, text), public.update_world_ability(uuid, jsonb),
  public.set_world_ability_public(uuid, boolean), public.delete_world_ability(uuid),
  public.ensure_world_ability_page(uuid), public.take_world_ability(uuid, uuid),
  public.save_sheet_ability_to_catalog(uuid), public.get_world_abilities(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Copiar una ficha a otra partida copia también sus habilidades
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
                                          catalog_ability_id, position)
      values (v_part.world_id, v_sheet, v_item.name, v_item.category, v_item.level, v_item.range_text,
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
