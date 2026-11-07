-- Mini-fichas (FM parte 5), paso 10: usar una habilidad desde una mini-ficha. El aviso del registro dice el nombre de la
-- mini-ficha («Lobo gris usó Mordisco») y es de su dueño (sin participación si está suelta). Las reglas de la parte 4 no
-- cambian: una habilidad oculta o «solo GM» sigue siendo privada. Deshacer no necesita cambios: trabaja con el aviso
-- guardado.

create or replace function public.use_sheet_ability(p_id uuid, p_confirm boolean default false, p_maxes jsonb default '{}')
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_a public.sheet_abilities := public.sheet_ability_lock(p_id);
  v_viewer text;
  v_policy text;
  v_cost jsonb;
  v_field public.sheet_fields;
  v_item public.sheet_items;
  v_amount numeric;
  v_current numeric;
  v_new numeric;
  v_floor numeric;
  v_hint numeric;
  v_max numeric;
  v_running jsonb := '{}';
  v_resources jsonb := '[]';
  v_items jsonb := '[]';
  v_uses integer := 0;
  v_warns text[] := '{}';
  v_warn_labels text[] := '{}';
  v_delta jsonb;
  v_participation uuid;
  v_playthrough uuid;
  v_character text;
  v_visibility public.roll_visibility;
  v_log_id uuid;
  -- El efecto temporal
  v_lines jsonb := '[]';
  v_has_effect boolean := false;
  v_active public.sheet_temp_effects;
  v_ended public.sheet_temp_effects;
  v_temp_id uuid;
  v_temp_name text;
  v_effect jsonb;
  v_added integer;
  v_old_value numeric;
  v_new_value numeric;
  v_line jsonb;
  v_line_id uuid;
  v_line_deltas jsonb := '[]';
  v_prev_lines jsonb;
begin
  perform public.sheet_ability_assert_live(v_a);
  v_viewer := public.sheet_viewer(v_a.sheet_id);
  v_policy := public.sheet_ability_policy(v_a.world_id);
  if jsonb_typeof(p_maxes) is distinct from 'object' then
    p_maxes := '{}';
  end if;

  -- 1. Revisar todo, sin escribir nada: un costo que falla corta con la ficha como estaba
  for v_cost in select * from jsonb_array_elements(v_a.costs) loop
    v_amount := (v_cost ->> 'amount')::numeric;
    if v_cost ->> 'kind' = 'resource' then
      select * into v_field from public.sheet_fields f
      where f.sheet_id = v_a.sheet_id and f.key = v_cost ->> 'key' and f.kind = 'resource'
        and f.archived_at is null and (v_viewer = 'gm' or not f.is_hidden)
      for update;
      if v_field.id is null then
        raise exception 'ability_cost_gone' using hint = 'El costo apunta a algo que ya no existe.';
      end if;
      v_current := coalesce((v_running ->> v_field.id::text)::numeric,
                            (v_field.value ->> 'current')::numeric, 0);
      -- El máximo con fórmulas y efectos lo calcula la app: se usa lo que mandó, dentro de 0 a 1.000.000
      v_hint := case when jsonb_typeof(p_maxes -> v_field.key) = 'number'
                     then least(greatest((p_maxes ->> v_field.key)::numeric, 0), 1000000) end;
      v_floor := public.sheet_resource_floor(v_field.config, v_field.value, v_hint);
      v_max := coalesce(v_hint, case when jsonb_typeof(v_field.value -> 'max') = 'number'
                                     then (v_field.value ->> 'max')::numeric end, 0);
      v_new := v_current - v_amount;
      if v_new < v_floor then
        raise exception 'ability_cost_short'
          using hint = format('Faltan %s de %s.', v_floor - v_new, v_field.label);
      elsif v_new < 0 then
        if v_policy = 'block' then
          raise exception 'ability_cost_short' using hint = format('Faltan %s de %s.', -v_new, v_field.label);
        end if;
        v_warns := v_warns || format('Quedaría en %s/%s.', replace(v_new::text, '-', '−'), v_max);
        v_warn_labels := v_warn_labels || format('%s quedaría en %s/%s.', v_field.label,
                                                 replace(v_new::text, '-', '−'), v_max);
      end if;
      v_running := jsonb_set(v_running, array[v_field.id::text], to_jsonb(v_new), true);
      v_resources := v_resources || jsonb_build_object('fieldId', v_field.id, 'key', v_field.key,
                                                       'label', v_field.label, 'amount', v_amount,
                                                       'before', v_current);
    else
      select * into v_item from public.sheet_items i
      where i.id = (v_cost ->> 'itemId')::uuid and i.sheet_id = v_a.sheet_id
        and i.deleted_at is null and i.pending_to_sheet_id is null
      for update;
      if v_item.id is null then
        raise exception 'ability_cost_gone' using hint = 'El costo apunta a algo que ya no existe.';
      end if;
      v_current := coalesce((v_running ->> v_item.id::text)::numeric, v_item.quantity);
      if v_current < v_amount then
        raise exception 'ability_cost_short' using hint = format('Falta %s de %s.', v_amount - v_current, v_item.name);
      end if;
      v_running := jsonb_set(v_running, array[v_item.id::text], to_jsonb(v_current - v_amount), true);
      v_items := v_items || jsonb_build_object('itemId', v_item.id, 'name', v_item.name, 'amount', v_amount);
    end if;
  end loop;
  if v_a.uses_max is not null then
    if v_a.uses_current < 1 then
      raise exception 'ability_no_uses' using hint = 'No quedan usos.';
    end if;
    v_uses := 1;
  end if;

  -- El efecto temporal: los renglones del molde, y si hace falta uno nuevo, que haya lugar (antes de gastar nada)
  if v_a.use_kind is not null then
    select coalesce(jsonb_agg(jsonb_build_object('target', l.target, 'step', l.step, 'value', l.value,
                                                 'hidden', l.is_hidden) order by l.position, l.id), '[]')
    into v_lines
    from public.effect_lines l where l.ability_id = p_id and l.ability_part = 'use';
    v_has_effect := jsonb_array_length(v_lines) > 0;
  end if;
  if v_has_effect then
    select * into v_active from public.sheet_temp_effects t
    where t.ability_id = p_id and t.is_active
    order by t.updated_at desc, t.created_at desc limit 1 for update;
    select * into v_ended from public.sheet_temp_effects t
    where t.ability_id = p_id and not t.is_active
    order by t.updated_at desc, t.created_at desc limit 1 for update;
    if (v_a.use_mode = 'stack' or (v_active.id is null and v_ended.id is null))
       and (select count(*) from public.sheet_temp_effects t where t.sheet_id = v_a.sheet_id) >= 50 then
      raise exception 'ability_effects_full' using hint = 'Ya hay demasiados efectos temporales.';
    end if;
  end if;

  -- 2. ¿Hace falta que la persona confirme?
  if cardinality(v_warns) > 0 and not coalesce(p_confirm, false) then
    return jsonb_build_object('status', 'confirm',
      'message', case when cardinality(v_warns) = 1 then v_warns[1] else array_to_string(v_warn_labels, ' ') end);
  end if;

  -- 3. Descontar
  for v_delta in select * from jsonb_array_elements(v_resources) loop
    update public.sheet_fields
    set value = jsonb_set(value, '{current}', to_jsonb((v_running ->> (v_delta ->> 'fieldId'))::numeric)),
        updated_by = (select auth.uid()), updated_at = now()
    where id = (v_delta ->> 'fieldId')::uuid;
  end loop;
  for v_delta in select * from jsonb_array_elements(v_items) loop
    update public.sheet_items
    set quantity = (v_running ->> (v_delta ->> 'itemId'))::integer,
        updated_by = (select auth.uid()), updated_at = now()
    where id = (v_delta ->> 'itemId')::uuid;
  end loop;
  if v_uses > 0 then
    update public.sheet_abilities set uses_current = uses_current - 1 where id = p_id;
  end if;

  -- 3b. El efecto temporal. Una habilidad oculta no delata su nombre: el temporal se llama como el GM quiso o «Efecto»
  if v_has_effect then
    v_temp_name := left(coalesce(v_a.use_name, case when v_a.is_hidden then 'Efecto' else v_a.name end), 80);
    if v_a.use_mode = 'stack' or (v_active.id is null and v_ended.id is null) then
      -- Crear
      insert into public.sheet_temp_effects (world_id, sheet_id, name, duration_kind, rounds_left, ability_id, position)
      values (v_a.world_id, v_a.sheet_id, v_temp_name, v_a.use_kind,
              case when v_a.use_kind = 'rounds' then v_a.use_rounds end, p_id,
              public.sheet_position((select count(*) + 1 from public.sheet_temp_effects where sheet_id = v_a.sheet_id)))
      returning id into v_temp_id;
      insert into public.effect_lines (world_id, temp_id, target, step, value, is_hidden, position)
      select v_a.world_id, v_temp_id, t.line ->> 'target', t.line ->> 'step', (t.line ->> 'value')::numeric,
             (t.line ->> 'hidden')::boolean, public.sheet_position(t.n)
      from jsonb_array_elements(v_lines) with ordinality as t (line, n);
      v_effect := jsonb_build_object('action', 'created', 'tempId', v_temp_id, 'tempName', v_temp_name);
    elsif v_active.id is not null and v_a.use_mode = 'accumulate' then
      -- Acumular: suma las rondas (si ambas son por rondas) y los valores de los renglones del mismo objetivo y paso
      v_added := 0;
      if v_active.duration_kind = 'rounds' and v_a.use_kind = 'rounds' then
        v_added := least(v_active.rounds_left + v_a.use_rounds, 9999) - v_active.rounds_left;
        update public.sheet_temp_effects
        set rounds_left = rounds_left + v_added, updated_by = (select auth.uid()), updated_at = now()
        where id = v_active.id;
      else
        update public.sheet_temp_effects set updated_by = (select auth.uid()), updated_at = now()
        where id = v_active.id;
      end if;
      for v_line in select * from jsonb_array_elements(v_lines) loop
        select l.id, l.value into v_line_id, v_old_value from public.effect_lines l
        where l.temp_id = v_active.id and l.target = v_line ->> 'target' and l.step = v_line ->> 'step'
        order by l.position limit 1 for update;
        if v_line_id is null then
          v_new_value := least(greatest((v_line ->> 'value')::numeric, -1000000), 1000000);
          insert into public.effect_lines (world_id, temp_id, target, step, value, is_hidden, position)
          values (v_a.world_id, v_active.id, v_line ->> 'target', v_line ->> 'step', v_new_value,
                  (v_line ->> 'hidden')::boolean,
                  public.sheet_position((select count(*) + 1 from public.effect_lines where temp_id = v_active.id)))
          returning id into v_line_id;
          v_line_deltas := v_line_deltas || jsonb_build_object('lineId', v_line_id, 'target', v_line ->> 'target',
                                                               'step', v_line ->> 'step', 'delta', v_new_value);
        else
          v_new_value := least(greatest(v_old_value + (v_line ->> 'value')::numeric, -1000000), 1000000);
          update public.effect_lines set value = v_new_value, updated_at = now() where id = v_line_id;
          v_line_deltas := v_line_deltas || jsonb_build_object('lineId', v_line_id, 'target', v_line ->> 'target',
                                                               'step', v_line ->> 'step',
                                                               'delta', v_new_value - v_old_value);
        end if;
        v_line_id := null;
      end loop;
      v_effect := jsonb_build_object('action', 'accumulated', 'tempId', v_active.id, 'tempName', v_active.name,
                                     'addedRounds', v_added, 'lines', v_line_deltas);
    elsif v_active.id is not null then
      -- Renovar uno activo: vuelve a su duración inicial
      update public.sheet_temp_effects
      set duration_kind = v_a.use_kind, rounds_left = case when v_a.use_kind = 'rounds' then v_a.use_rounds end,
          updated_by = (select auth.uid()), updated_at = now()
      where id = v_active.id;
      v_effect := jsonb_build_object('action', 'renewed', 'tempId', v_active.id, 'tempName', v_active.name,
                                     'prevActive', true, 'prevKind', v_active.duration_kind,
                                     'prevRounds', v_active.rounds_left);
    else
      -- Reactivar uno terminado, con los renglones del molde
      select coalesce(jsonb_agg(jsonb_build_object('target', l.target, 'step', l.step, 'value', l.value,
                                                   'hidden', l.is_hidden) order by l.position, l.id), '[]')
      into v_prev_lines from public.effect_lines l where l.temp_id = v_ended.id;
      update public.sheet_temp_effects
      set is_active = true, duration_kind = v_a.use_kind,
          rounds_left = case when v_a.use_kind = 'rounds' then v_a.use_rounds end,
          updated_by = (select auth.uid()), updated_at = now()
      where id = v_ended.id;
      delete from public.effect_lines where temp_id = v_ended.id;
      insert into public.effect_lines (world_id, temp_id, target, step, value, is_hidden, position)
      select v_a.world_id, v_ended.id, t.line ->> 'target', t.line ->> 'step', (t.line ->> 'value')::numeric,
             (t.line ->> 'hidden')::boolean, public.sheet_position(t.n)
      from jsonb_array_elements(v_lines) with ordinality as t (line, n);
      v_effect := jsonb_build_object('action', 'reactivated', 'tempId', v_ended.id, 'tempName', v_ended.name,
                                     'prevActive', false, 'prevKind', v_ended.duration_kind,
                                     'prevRounds', v_ended.rounds_left, 'prevLines', v_prev_lines);
    end if;
  end if;
  perform public.sheet_touch_session(v_a.sheet_id);

  -- 4. El aviso en el registro: una habilidad oculta solo la ve el GM
  -- Una mini-ficha avisa con su nombre y con su dueño como participación (nula si está suelta)
  select case when s.kind = 'mini' then s.owner_participation_id else s.participation_id end, s.playthrough_id,
         case when s.kind = 'mini' then s.name else c.name end
  into v_participation, v_playthrough, v_character
  from public.character_sheets s
  left join public.participations pa on pa.id = s.participation_id
  left join public.characters c on c.id = pa.character_id
  where s.id = v_a.sheet_id;
  v_visibility := case when v_a.is_hidden or v_a.notify = 'gm' then 'private' else 'all' end;
  insert into public.roll_log (world_id, playthrough_id, user_id, participation_id, kind, message, visibility,
                               session_id)
  values (v_a.world_id, v_playthrough, (select auth.uid()), v_participation, 'use',
          format('%s usó %s', v_character, v_a.name), v_visibility,
          public.touch_game_session(v_a.world_id, v_playthrough, true))
  returning id into v_log_id;
  insert into public.roll_events (world_id, playthrough_id) values (v_a.world_id, v_playthrough);

  -- 5. El rastro, para poder deshacer
  insert into public.sheet_ability_uses (world_id, sheet_id, ability_id, deltas, log_id)
  values (v_a.world_id, v_a.sheet_id, p_id,
          jsonb_build_object('resources', v_resources, 'items', v_items, 'uses', v_uses,
                             'effect', v_effect), v_log_id);
  perform public.sheet_notify(v_a.sheet_id);
  return jsonb_build_object('status', 'used', 'message', format('Usaste %s.', v_a.name));
end;
$$;
