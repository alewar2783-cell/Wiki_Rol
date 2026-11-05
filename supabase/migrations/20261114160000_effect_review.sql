-- Revisión final de los efectos (FM parte 3):
--  · la configuración de un estado ya no viaja con efectos sobre campos que quien mira no ve;
--  · un campo oculto que se archiva sigue contando como oculto;
--  · dos guardados a la vez de los renglones de un mismo origen se turnan.

-- ¿Un campo oculto (aunque esté archivado) es el objetivo? Quien no ve ese campo no ve ni toca esos renglones.
create or replace function public.effect_target_is_hidden(p_sheet_id uuid, p_target text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.sheet_fields f
    where f.sheet_id = p_sheet_id and f.is_hidden
      and ((f.kind in ('number', 'dice') and f.key = p_target)
        or (f.kind = 'resource' and f.key || '_max' = p_target)));
$$;

-- ¿Ese número existe en un módulo público y a la vista? (para un compañero)
create function public.effect_target_is_valid_public(p_sheet_id uuid, p_target text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.sheet_fields f
    join public.sheet_modules m on m.id = f.module_id
    where f.sheet_id = p_sheet_id and f.archived_at is null and m.archived_at is null
      and m.is_public and not f.is_hidden
      and ((f.kind in ('number', 'dice') and f.key = p_target)
        or (f.kind = 'resource' and f.key || '_max' = p_target)));
$$;

-- La configuración de un estado como la recibe quien mira: sus efectos solo apuntan a números que ve
create function public.status_config_for_viewer(p_sheet_id uuid, p_config jsonb, p_viewer text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_viewer = 'gm' or coalesce(jsonb_typeof(p_config -> 'effects'), '') <> 'array' then p_config
    else jsonb_set(p_config, '{effects}', coalesce((
      select jsonb_agg(e order by n)
      from jsonb_array_elements(p_config -> 'effects') with ordinality as t (e, n)
      where not public.effect_target_is_hidden(p_sheet_id, e ->> 'target')
        and (p_viewer <> 'mate' or public.effect_target_is_valid_public(p_sheet_id, e ->> 'target'))), '[]'::jsonb))
  end;
$$;

revoke execute on function public.status_config_for_viewer(uuid, jsonb, text),
  public.effect_target_is_valid_public(uuid, text) from public, anon, authenticated;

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
    and ((p_source_kind = 'item' and l.item_id = p_source_id)
      or (p_source_kind = 'status' and l.field_id = p_source_id)
      or (p_source_kind = 'temp' and l.temp_id = p_source_id)
      or (p_source_kind = 'catalog' and l.catalog_item_id = p_source_id));

  insert into public.effect_lines (world_id, item_id, catalog_item_id, field_id, temp_id, target, step, value,
                                   is_hidden, position)
  select v_src.o_world,
         case when p_source_kind = 'item' then p_source_id end,
         case when p_source_kind = 'catalog' then p_source_id end,
         case when p_source_kind = 'status' then p_source_id end,
         case when p_source_kind = 'temp' then p_source_id end,
         t.line ->> 'target', t.line ->> 'step', (t.line ->> 'value')::numeric,
         -- Ocultar es del GM: lo que mande un jugador se ignora
         v_is_gm and coalesce((t.line ->> 'hidden')::boolean, false),
         public.sheet_position(t.n)
  from jsonb_array_elements(p_lines) with ordinality as t (line, n);

  if (select count(*) from public.effect_lines l
      where (p_source_kind = 'item' and l.item_id = p_source_id)
         or (p_source_kind = 'status' and l.field_id = p_source_id)
         or (p_source_kind = 'temp' and l.temp_id = p_source_id)
         or (p_source_kind = 'catalog' and l.catalog_item_id = p_source_id)) > 20 then
    raise exception 'Son demasiados efectos' using errcode = '22023';
  end if;
  if v_src.o_sheet is not null then
    perform public.sheet_touch_session(v_src.o_sheet);
  end if;
end;
$$;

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

create or replace function public.get_sheet(p_sheet_id uuid, p_as_participation uuid default null)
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
  select s.id, s.world_id, s.participation_id, pa.playthrough_id, s.page_id, s.template_id,
         s.applied_version, c.name, c.portrait_asset_id, pr.display_name
  into v_sheet
  from public.character_sheets s
  join public.participations pa on pa.id = s.participation_id
  join public.characters c on c.id = pa.character_id
  left join public.profiles pr on pr.id = c.player_user_id
  where s.id = p_sheet_id;

  return jsonb_build_object(
    'id', v_sheet.id,
    'worldId', v_sheet.world_id,
    'participationId', v_sheet.participation_id,
    'playthroughId', v_sheet.playthrough_id,
    'pageId', v_sheet.page_id,
    'templateId', v_sheet.template_id,
    'appliedVersion', v_sheet.applied_version,
    'viewer', v_viewer,
    'character', jsonb_build_object('name', v_sheet.name, 'playerName', v_sheet.display_name,
                                    'portraitAssetId', v_sheet.portrait_asset_id),
    'modules', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', m.id, 'key', m.key, 'label', m.label, 'group', m."group", 'hud', m.hud,
               'isPublic', m.is_public, 'position', m.position)
             order by m.position, m.key)
      from public.sheet_modules m
      where m.sheet_id = p_sheet_id and m.archived_at is null
        and (v_viewer <> 'mate' or m.is_public)), '[]'),
    'fields', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', f.id, 'moduleId', f.module_id, 'key', f.key, 'label', f.label,
               'kind', f.kind, 'config', public.status_config_for_viewer(p_sheet_id, f.config, v_viewer), 'value', f.value, 'formula', f.formula,
               'origin', f.origin, 'isHidden', f.is_hidden, 'position', f.position)
             order by f.position, f.key)
      from public.sheet_fields f
      join public.sheet_modules m on m.id = f.module_id
      where f.sheet_id = p_sheet_id and f.archived_at is null and m.archived_at is null
        and (v_viewer = 'gm' or not f.is_hidden)
        and (v_viewer <> 'mate' or m.is_public)), '[]'));
end;
$$;
