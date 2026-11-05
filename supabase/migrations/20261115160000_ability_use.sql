-- Fichas modulares, parte 4 (Habilidades): Usar y Deshacer.
--
-- Usar es UNA operación de la base que bloquea la ficha y hace todo o nada: primero revisa cada costo (un
-- recurso, un objeto, los usos propios) sin tocar nada, y recién si todo se puede (y, si hubo aviso, la persona
-- confirmó) descuenta, escribe el aviso en el registro y guarda el rastro. Deshacer revierte el último uso
-- SUMANDO lo que se restó, para no pisar cambios hechos después.

-- ---------------------------------------------------------------------------
-- El rastro de cada uso
-- ---------------------------------------------------------------------------
create table public.sheet_ability_uses (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null,
  sheet_id uuid not null,
  ability_id uuid not null,
  -- Qué se descontó: {resources: [{fieldId, key, label, amount}], items: [{itemId, name, amount}], uses: 0|1}
  deltas jsonb not null,
  log_id uuid references public.roll_log (id) on delete set null,
  undone_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  -- La hora real: varios usos en una misma transacción siguen en orden
  created_at timestamptz not null default clock_timestamp(),
  foreign key (sheet_id, world_id) references public.character_sheets (id, world_id) on delete cascade,
  foreign key (ability_id, world_id) references public.sheet_abilities (id, world_id) on delete cascade
);
create index sheet_ability_uses_sheet_idx on public.sheet_ability_uses (sheet_id, created_at desc);

alter table public.sheet_ability_uses enable row level security;
revoke all on public.sheet_ability_uses from anon, authenticated;
create trigger sheet_ability_uses_audit after insert or update or delete on public.sheet_ability_uses
  for each row execute function public.audit_row();

-- El último uso que quien mira puede deshacer: el de un jugador ignora las habilidades que el GM ocultó
create or replace function public.sheet_ability_last_use(p_sheet_id uuid, p_viewer text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_viewer in ('gm', 'owner') then (
    select jsonb_build_object('id', u.id)
    from public.sheet_ability_uses u
    join public.sheet_abilities a on a.id = u.ability_id
    where u.sheet_id = p_sheet_id and u.undone_at is null and (p_viewer = 'gm' or not a.is_hidden)
    order by u.created_at desc, u.id desc
    limit 1) end;
$$;

-- ---------------------------------------------------------------------------
-- Usar
-- ---------------------------------------------------------------------------
-- Devuelve {status: 'used', message} o {status: 'confirm', message} (sin tocar nada). Si no se puede, P0001
-- con el texto en el hint. p_maxes: el máximo que calculó la app de los recursos con fórmula ({clave: número}).
create function public.use_sheet_ability(p_id uuid, p_confirm boolean default false, p_maxes jsonb default '{}')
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
      -- Con fórmula, el máximo lo calcula la app: se usa lo que mandó, dentro de 0 a 1.000.000
      v_hint := case when v_field.formula is not null and jsonb_typeof(p_maxes -> v_field.key) = 'number'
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
                                                       'label', v_field.label, 'amount', v_amount);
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
  perform public.sheet_touch_session(v_a.sheet_id);

  -- 4. El aviso en el registro: una habilidad oculta solo la ve el GM
  select s.participation_id, pa.playthrough_id, c.name into v_participation, v_playthrough, v_character
  from public.character_sheets s
  join public.participations pa on pa.id = s.participation_id
  join public.characters c on c.id = pa.character_id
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
          jsonb_build_object('resources', v_resources, 'items', v_items, 'uses', v_uses), v_log_id);
  perform public.sheet_notify(v_a.sheet_id);
  return jsonb_build_object('status', 'used', 'message', format('Usaste %s.', v_a.name));
end;
$$;

-- ---------------------------------------------------------------------------
-- Deshacer el último uso
-- ---------------------------------------------------------------------------
create function public.undo_sheet_ability_use(p_sheet_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_viewer text;
  v_use public.sheet_ability_uses;
  v_name text;
  v_delta jsonb;
  v_field public.sheet_fields;
  v_item public.sheet_items;
  v_current numeric;
  v_new numeric;
  v_skipped text[] := '{}';
  v_playthrough uuid;
begin
  perform public.sheet_item_assert_writer(p_sheet_id);
  perform 1 from public.character_sheets where id = p_sheet_id for update;
  v_viewer := public.sheet_viewer(p_sheet_id);

  select u.* into v_use
  from public.sheet_ability_uses u
  join public.sheet_abilities a on a.id = u.ability_id
  where u.sheet_id = p_sheet_id and u.undone_at is null and (v_viewer = 'gm' or not a.is_hidden)
  order by u.created_at desc, u.id desc
  limit 1;
  if v_use.id is null then
    raise exception 'nothing_to_undo' using hint = 'No hay nada para deshacer.';
  end if;
  select a.name into v_name from public.sheet_abilities a where a.id = v_use.ability_id;

  -- Se suma lo que se restó: un recurso hasta su máximo guardado (sin pasar lo que ya tenía)
  for v_delta in select * from jsonb_array_elements(v_use.deltas -> 'resources') loop
    select * into v_field from public.sheet_fields f
    where f.id = (v_delta ->> 'fieldId')::uuid and f.archived_at is null for update;
    if v_field.id is null then
      v_skipped := v_skipped || (v_delta ->> 'label');
      continue;
    end if;
    v_current := coalesce((v_field.value ->> 'current')::numeric, 0);
    v_new := v_current + (v_delta ->> 'amount')::numeric;
    if v_field.formula is null and jsonb_typeof(v_field.value -> 'max') = 'number' then
      v_new := least(v_new, greatest((v_field.value ->> 'max')::numeric, v_current));
    end if;
    update public.sheet_fields
    set value = jsonb_set(value, '{current}', to_jsonb(v_new)), updated_by = (select auth.uid()), updated_at = now()
    where id = v_field.id;
  end loop;
  for v_delta in select * from jsonb_array_elements(v_use.deltas -> 'items') loop
    select * into v_item from public.sheet_items i
    where i.id = (v_delta ->> 'itemId')::uuid and i.sheet_id = p_sheet_id
      and i.deleted_at is null and i.pending_to_sheet_id is null for update;
    if v_item.id is null then
      v_skipped := v_skipped || (v_delta ->> 'name');
      continue;
    end if;
    update public.sheet_items
    set quantity = least(quantity + (v_delta ->> 'amount')::integer, 1000000),
        updated_by = (select auth.uid()), updated_at = now()
    where id = v_item.id;
  end loop;
  if coalesce((v_use.deltas ->> 'uses')::integer, 0) > 0 then
    update public.sheet_abilities set uses_current = least(uses_current + 1, uses_max)
    where id = v_use.ability_id and uses_max is not null;
  end if;

  update public.sheet_ability_uses set undone_at = now() where id = v_use.id;
  update public.roll_log set undone_at = now() where id = v_use.log_id
  returning playthrough_id into v_playthrough;
  if v_playthrough is not null then
    insert into public.roll_events (world_id, playthrough_id) values (v_use.world_id, v_playthrough);
  end if;
  perform public.sheet_touch_session(p_sheet_id);
  perform public.sheet_notify(p_sheet_id);
  return jsonb_build_object('message',
    format('Se deshizo el uso de %s.', v_name)
    || case when cardinality(v_skipped) > 0
            then format(' No se pudo devolver: %s.', array_to_string(v_skipped, ', ')) else '' end);
end;
$$;

revoke all on function public.sheet_ability_last_use(uuid, text) from public, anon, authenticated;
revoke all on function public.use_sheet_ability(uuid, boolean, jsonb), public.undo_sheet_ability_use(uuid)
  from public, anon;
grant execute on function public.use_sheet_ability(uuid, boolean, jsonb), public.undo_sheet_ability_use(uuid)
  to authenticated;
