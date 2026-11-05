-- Fichas modulares, parte 4 (Habilidades): los efectos pasivos y los «al usar» de una habilidad.
--
-- Los renglones de efecto de la parte 3 ganan un origen más: la habilidad. Cada habilidad tiene dos listas:
--  · «pasivo» (ability_part = 'passive'): cuenta mientras la habilidad está prendida, como un objeto equipado;
--  · «al usar» (ability_part = 'use'): son los efectos del temporal que crea el uso; no cuentan en la ficha.
-- Todo lo oculto sigue las reglas de siempre: una habilidad oculta o un renglón oculto llegan al dueño sin
-- nombre, y lo que apunta a un campo oculto no le llega.

alter table public.effect_lines
  add column ability_id uuid,
  add column ability_part text check (ability_part in ('passive', 'use'));

alter table public.effect_lines
  add constraint effect_lines_ability_fk foreign key (ability_id, world_id)
    references public.sheet_abilities (id, world_id) on delete cascade;
create index effect_lines_ability_idx on public.effect_lines (ability_id) where ability_id is not null;

alter table public.effect_lines drop constraint effect_lines_one_source;
alter table public.effect_lines
  add constraint effect_lines_one_source
    check (num_nonnulls(item_id, catalog_item_id, field_id, temp_id, ability_id) = 1),
  add constraint effect_lines_ability_part check ((ability_id is null) = (ability_part is null));

-- ---------------------------------------------------------------------------
-- Tiempo real: un renglón de una habilidad avisa a su ficha
-- ---------------------------------------------------------------------------
create function public.effect_line_sheet(p_item uuid, p_field uuid, p_temp uuid, p_ability uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select i.sheet_id from public.sheet_items i where i.id = p_item),
                  (select f.sheet_id from public.sheet_fields f where f.id = p_field),
                  (select t.sheet_id from public.sheet_temp_effects t where t.id = p_temp),
                  (select a.sheet_id from public.sheet_abilities a where a.id = p_ability));
$$;

create or replace function public.effect_lines_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.sheet_events (world_id, page_id)
  select s.world_id, s.page_id from public.character_sheets s
  where s.id = public.effect_line_sheet(coalesce(new.item_id, old.item_id), coalesce(new.field_id, old.field_id),
                                        coalesce(new.temp_id, old.temp_id), coalesce(new.ability_id, old.ability_id));
  return null;
end;
$$;

drop function public.effect_line_sheet(uuid, uuid, uuid);
revoke execute on function public.effect_line_sheet(uuid, uuid, uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Escribir
-- ---------------------------------------------------------------------------

-- De dónde viene el renglón y si quien llama puede escribir ahí. Suma las dos listas de una habilidad.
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

-- ¿Este renglón pertenece al origen que se está guardando?
create function public.effect_line_is_of(p_line public.effect_lines, p_kind text, p_id uuid)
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
    else false
  end;
$$;
revoke execute on function public.effect_line_is_of(public.effect_lines, text, uuid) from public, anon, authenticated;

-- Reemplaza los renglones de un origen. Un jugador reemplaza solo lo que ve: lo oculto por el GM (y lo que
-- apunta a un campo que no ve) se conserva tal cual.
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

  insert into public.effect_lines (world_id, item_id, catalog_item_id, field_id, temp_id, ability_id, ability_part,
                                   target, step, value, is_hidden, position)
  select v_src.o_world,
         case when p_source_kind = 'item' then p_source_id end,
         case when p_source_kind = 'catalog' then p_source_id end,
         case when p_source_kind = 'status' then p_source_id end,
         case when p_source_kind = 'temp' then p_source_id end,
         case when p_source_kind in ('ability_passive', 'ability_use') then p_source_id end,
         case p_source_kind when 'ability_passive' then 'passive' when 'ability_use' then 'use' end,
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
-- Leer
-- ---------------------------------------------------------------------------

-- Los efectos de la ficha: suma los renglones pasivos de las habilidades. Los «al usar» nunca salen de acá.
create or replace function public.get_sheet_effects(p_sheet_id uuid, p_as_participation uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer text := public.sheet_viewer(p_sheet_id, p_as_participation);
  v_sheet record;
begin
  if v_viewer is null or (v_viewer = 'mate' and not public.sheet_has_public_module(p_sheet_id)) then
    return null;
  end if;
  select s.effect_recipe as own_recipe, w.effect_recipe as world_recipe into v_sheet
  from public.character_sheets s join public.worlds w on w.id = s.world_id
  where s.id = p_sheet_id;

  return jsonb_build_object(
    'recipe', coalesce(v_sheet.own_recipe, v_sheet.world_recipe),
    'ownRecipe', v_sheet.own_recipe is not null,
    'lines', coalesce((
      with sources as (
        select 'item'::text as kind, i.id as source_id, i.name as source_name, i.equipped as source_on,
               false as source_hidden, l.id as line_id, l.target, l.step, l.value, l.is_hidden, l.position
        from public.effect_lines l join public.sheet_items i on i.id = l.item_id
        where i.sheet_id = p_sheet_id and i.deleted_at is null and i.pending_to_sheet_id is null
        union all
        select 'status', f.id, f.label, coalesce((f.value ->> 'on')::boolean, false), f.is_hidden,
               l.id, l.target, l.step, l.value, l.is_hidden, l.position
        from public.effect_lines l
        join public.sheet_fields f on f.id = l.field_id
        join public.sheet_modules m on m.id = f.module_id
        where f.sheet_id = p_sheet_id and f.archived_at is null and m.archived_at is null
        union all
        select 'temp', t.id, t.name, t.is_active, false, l.id, l.target, l.step, l.value, l.is_hidden, l.position
        from public.effect_lines l join public.sheet_temp_effects t on t.id = l.temp_id
        where t.sheet_id = p_sheet_id
        union all
        -- Las habilidades: solo los renglones pasivos de las que no están borradas
        select 'ability', a.id, a.name, a.is_active, a.is_hidden, l.id, l.target, l.step, l.value, l.is_hidden,
               l.position
        from public.effect_lines l join public.sheet_abilities a on a.id = l.ability_id
        where a.sheet_id = p_sheet_id and a.deleted_at is null and l.ability_part = 'passive'
        union all
        -- Los efectos de un estado oculto viajan en su configuración, que el dueño no recibe: llegan aparte
        select 'status', f.id, f.label, coalesce((f.value ->> 'on')::boolean, false), true,
               null::uuid, e ->> 'target', e ->> 'step', (e ->> 'value')::numeric, true, f.position
        from public.sheet_fields f
        join public.sheet_modules m on m.id = f.module_id
        cross join lateral jsonb_array_elements(
          case when jsonb_typeof(f.config -> 'effects') = 'array' then f.config -> 'effects' else '[]'::jsonb end) e
        where v_viewer = 'owner' and f.sheet_id = p_sheet_id and f.kind = 'status' and f.is_hidden
          and f.archived_at is null and m.archived_at is null
      ), targets as (
        select t.target, bool_or(t.hidden) as hidden, bool_and(t.is_public) as is_public
        from (
          select f.key as target, f.is_hidden as hidden, m.is_public
          from public.sheet_fields f join public.sheet_modules m on m.id = f.module_id
          where f.sheet_id = p_sheet_id and f.archived_at is null and m.archived_at is null
            and f.kind in ('number', 'dice')
          union all
          select f.key || '_max', f.is_hidden, m.is_public
          from public.sheet_fields f join public.sheet_modules m on m.id = f.module_id
          where f.sheet_id = p_sheet_id and f.archived_at is null and m.archived_at is null
            and f.kind = 'resource'
          union all
          -- Un campo oculto que se archiva sigue siendo oculto: sus renglones no se delatan
          select case when f.kind = 'resource' then f.key || '_max' else f.key end, true, m.is_public
          from public.sheet_fields f join public.sheet_modules m on m.id = f.module_id
          where f.sheet_id = p_sheet_id and f.is_hidden and f.kind in ('number', 'dice', 'resource')
            and (f.archived_at is not null or m.archived_at is not null)
        ) t
        group by t.target
      ), visible as (
        select s.*
        from sources s left join targets t on t.target = s.target
        where case v_viewer
                when 'gm' then s.kind is not null and s.line_id is not null
                when 'owner' then not coalesce(t.hidden, false)
                else s.source_on and t.target is not null and t.is_public and not t.hidden
              end
      )
      select jsonb_agg(
        case
          when v_viewer = 'gm' or (v_viewer = 'owner' and not (v.is_hidden or v.source_hidden)) then
            jsonb_build_object('id', v.line_id, 'sourceKind', v.kind, 'sourceId', v.source_id,
                               'sourceName', v.source_name, 'target', v.target, 'step', v.step,
                               'value', v.value, 'hidden', v.is_hidden, 'active', v.source_on)
          else
            jsonb_build_object('id', null::uuid, 'sourceKind', null::text, 'sourceId', null::uuid,
                               'sourceName', null::text, 'target', v.target, 'step', v.step,
                               'value', v.value, 'hidden', v_viewer <> 'mate', 'active', v.source_on)
        end
        order by v.position, v.line_id)
      from visible v), '[]'::jsonb),
    'temps', case when v_viewer = 'mate' then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'durationKind', t.duration_kind,
                                          'roundsLeft', t.rounds_left, 'isActive', t.is_active)
                       order by t.position, t.created_at)
      from public.sheet_temp_effects t where t.sheet_id = p_sheet_id), '[]'::jsonb) end);
end;
$$;

-- Los renglones de una habilidad en el editor. El dueño recibe solo lo que ve: ni los renglones que el GM
-- ocultó ni los que apuntan a un campo oculto.
create or replace function public.sheet_ability_lines(p_ability public.sheet_abilities, p_part text, p_viewer text)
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
  where l.ability_id = p_ability.id and l.ability_part = p_part
    and (p_viewer = 'gm' or (not l.is_hidden and not public.effect_target_is_hidden(p_ability.sheet_id, l.target)));
$$;
revoke execute on function public.sheet_ability_lines(public.sheet_abilities, text, text) from public, anon, authenticated;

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
                       'passiveLines', public.sheet_ability_lines(p_ability, 'passive', p_viewer),
                       'useLines', public.sheet_ability_lines(p_ability, 'use', p_viewer))
  end;
$$;
