-- Inventario: monedas y espacios en la ficha. Una moneda es un número del molde con coin_value;
-- un espacio es un campo slot con su límite, que solo cambia el GM.

create or replace function public.sheet_value_is_valid(p_kind public.sheet_field_kind, p_value jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_allowed text[];
begin
  if jsonb_typeof(p_value) is distinct from 'object' then
    return false;
  end if;
  v_allowed := case p_kind
    when 'number' then array['number', 'override']
    when 'dice' then array['notation']
    when 'text' then array['text']
    when 'checkbox' then array['checked']
    when 'resource' then array['current', 'max']
    when 'training' then array['current', 'target']
    when 'status' then array['on']
    when 'slot' then array['capacity']
  end;
  if exists (select 1 from jsonb_object_keys(p_value) as k where k <> all (v_allowed)) then
    return false;
  end if;
  return case p_kind
    when 'number' then public.sheet_number_is_valid(p_value -> 'number')
                       and public.sheet_number_is_valid(p_value -> 'override')
    when 'dice' then not (p_value ? 'notation')
                     or (jsonb_typeof(p_value -> 'notation') = 'string'
                         and char_length(p_value ->> 'notation') <= 500)
    when 'text' then not (p_value ? 'text')
                     or (jsonb_typeof(p_value -> 'text') = 'string'
                         and char_length(p_value ->> 'text') <= 20000)
    when 'checkbox' then not (p_value ? 'checked') or jsonb_typeof(p_value -> 'checked') = 'boolean'
    when 'status' then not (p_value ? 'on') or jsonb_typeof(p_value -> 'on') = 'boolean'
    when 'resource' then public.sheet_number_is_valid(p_value -> 'current')
                         and public.sheet_number_is_valid(p_value -> 'max')
    when 'training' then public.sheet_number_is_valid(p_value -> 'current')
                         and public.sheet_number_is_valid(p_value -> 'target')
    when 'slot' then not (p_value ? 'capacity')
                     or (jsonb_typeof(p_value -> 'capacity') = 'number'
                         and (p_value ->> 'capacity')::numeric between 0 and 999
                         and (p_value ->> 'capacity')::numeric = trunc((p_value ->> 'capacity')::numeric))
  end;
end;
$$;

-- Lo que puede guardar una moneda: un entero de 0 al tope, sin corrección manual
create function public.sheet_coin_is_valid(p_value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_value) = 'object'
         and not exists (select 1 from jsonb_object_keys(p_value) as k where k <> 'number')
         and jsonb_typeof(p_value -> 'number') = 'number'
         and (p_value ->> 'number')::numeric between 0 and 1000000000000
         and (p_value ->> 'number')::numeric = trunc((p_value ->> 'number')::numeric);
$$;

create or replace function public.change_sheet_field(p_field_id uuid, p_value jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_field public.sheet_fields;
  v_viewer text;
  v_value jsonb;
  v_current numeric;
begin
  select * into v_field from public.sheet_fields where id = p_field_id for update;
  v_viewer := case when v_field.id is null then null else public.sheet_viewer(v_field.sheet_id) end;
  if v_viewer is null or v_viewer = 'mate' or (v_viewer = 'owner' and v_field.is_hidden)
     or v_field.archived_at is not null then
    raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
  end if;
  if v_field.kind = 'slot' and v_viewer <> 'gm' then
    raise exception 'Solo el GM cambia un límite' using errcode = '42501';
  end if;
  if v_field.config ? 'coin_value' then
    if not public.sheet_coin_is_valid(p_value) then
      raise exception 'Una moneda es un número entero, sin negativos' using errcode = '22023';
    end if;
  elsif not public.sheet_value_is_valid(v_field.kind, p_value) then
    raise exception 'Ese valor no es válido para este campo' using errcode = '22023';
  end if;

  -- Lo que no viene se conserva (cambiar el número no borra la corrección manual, y viceversa);
  -- una corrección en null es que se quitó
  v_value := v_field.value || p_value;
  if v_field.kind = 'number' and jsonb_typeof(v_value -> 'override') = 'null' then
    v_value := v_value - 'override';
  end if;
  if v_field.kind = 'resource' and jsonb_typeof(v_value -> 'current') = 'number' then
    v_current := greatest((v_value ->> 'current')::numeric, 0);
    -- Con fórmula, el máximo lo calcula la app y la base no lo conoce
    if v_field.formula is null and jsonb_typeof(v_value -> 'max') = 'number' then
      v_current := least(v_current, greatest((v_value ->> 'max')::numeric, 0));
    end if;
    v_value := jsonb_set(v_value, '{current}', to_jsonb(v_current));
  end if;

  perform public.sheet_touch_session(v_field.sheet_id);
  update public.sheet_fields
  set value = v_value, updated_by = (select auth.uid()), updated_at = now()
  where id = p_field_id;
  return v_value;
end;
$$;

create or replace function public.add_sheet_field(
  p_module_id uuid,
  p_key text,
  p_label text,
  p_kind public.sheet_field_kind,
  p_config jsonb default '{}'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_module public.sheet_modules;
  v_viewer text;
  v_key text := p_key;
  v_taken record;
  v_id uuid;
begin
  select * into v_module from public.sheet_modules where id = p_module_id;
  v_viewer := case when v_module.id is null then null else public.sheet_viewer(v_module.sheet_id) end;
  if v_viewer is null or v_viewer = 'mate' or v_module.archived_at is not null then
    raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
  end if;
  -- Monedas y espacios se definen en el molde: los usan la conversión y el equipo
  if p_kind = 'slot' or coalesce(p_config ? 'coin_value', false) then
    raise exception 'Las monedas y los espacios vienen del molde' using errcode = '42501';
  end if;
  if v_module.key = 'objetos' then
    raise exception 'La tabla de objetos no admite campos' using errcode = '22023';
  end if;
  if v_key !~ '^[a-z0-9_]{1,40}$' then
    raise exception 'Esa clave no es válida' using errcode = '22023';
  end if;
  select f.is_hidden, f.archived_at into v_taken
  from public.sheet_fields f where f.sheet_id = v_module.sheet_id and f.key = v_key;
  if found then
    -- Lo oculto no viaja: al jugador no se le avisa de una clave que no puede ver
    if v_viewer = 'gm' or (not v_taken.is_hidden and v_taken.archived_at is null) then
      raise exception 'Ya hay un campo con esa clave' using errcode = '23505';
    end if;
    v_key := left(v_key, 35) || '_' || left(gen_random_uuid()::text, 4);
  end if;

  perform public.sheet_touch_session(v_module.sheet_id);
  insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, config, origin, position)
  values (v_module.world_id, v_module.sheet_id, v_module.page_id, p_module_id, v_key, btrim(p_label), p_kind,
          public.sheet_config_for(p_kind, p_config), 'player',
          coalesce((select max(f.position) || 'V' from public.sheet_fields f where f.module_id = p_module_id), 'a0'))
  returning id into v_id;
  perform public.sheet_notify(v_module.sheet_id);
  return v_id;
end;
$$;

create or replace function public.update_sheet_field(
  p_field_id uuid,
  p_label text,
  p_formula text default null,
  p_config jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_field public.sheet_fields;
  v_viewer text;
begin
  select * into v_field from public.sheet_fields where id = p_field_id;
  v_viewer := case when v_field.id is null then null else public.sheet_viewer(v_field.sheet_id) end;
  if v_viewer is null or v_viewer = 'mate' or v_field.archived_at is not null
     or (v_viewer = 'owner' and (v_field.origin <> 'player' or v_field.is_hidden)) then
    raise exception 'Solo el GM cambia los campos del molde' using errcode = '42501';
  end if;
  if coalesce(p_config ? 'coin_value', false) then
    raise exception 'El valor de una moneda se cambia en el molde' using errcode = '42501';
  end if;
  perform public.sheet_touch_session(v_field.sheet_id);
  update public.sheet_fields
  set label = btrim(p_label),
      -- null deja la fórmula como está; vacío la quita
      formula = case when p_formula is null then formula else nullif(btrim(p_formula), '') end,
      -- Una moneda sigue siendo moneda aunque le cambien otra cosa de la configuración
      config = case
        when p_config is null then config
        when config ? 'coin_value' then public.sheet_config_for(kind, p_config)
                                        || jsonb_build_object('coin_value', config -> 'coin_value')
        else public.sheet_config_for(kind, p_config)
      end,
      updated_by = (select auth.uid()),
      updated_at = now()
  where id = p_field_id;
end;
$$;

-- Convierte de una moneda a otra en una transacción y en un mismo lote del historial
create function public.convert_sheet_currency(p_sheet_id uuid, p_from text, p_to text, p_amount numeric)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer text := public.sheet_viewer(p_sheet_id);
  v_world uuid;
  v_row public.sheet_fields;
  v_from public.sheet_fields;
  v_to public.sheet_fields;
  v_from_value numeric;
  v_to_value numeric;
  v_received numeric;
  v_used numeric;
  v_from_balance numeric;
  v_to_balance numeric;
  v_headers text := current_setting('request.headers', true);
  v_batch uuid;
begin
  if v_viewer is null or v_viewer = 'mate' then
    raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
  end if;
  if p_from = p_to or p_amount is null or p_amount <= 0 or p_amount > 1000000000000
     or p_amount <> trunc(p_amount) then
    raise exception 'Esa conversión no es válida' using errcode = '22023';
  end if;

  -- Siempre en el mismo orden: dos conversiones al revés no se traban entre sí
  for v_row in
    select f.* from public.sheet_fields f
    where f.sheet_id = p_sheet_id and f.key in (p_from, p_to) and f.archived_at is null
    order by f.key
    for update
  loop
    if v_row.key = p_from then v_from := v_row; else v_to := v_row; end if;
  end loop;
  if v_from.id is null or v_to.id is null
     or not (v_from.config ? 'coin_value') or not (v_to.config ? 'coin_value')
     or (v_viewer = 'owner' and (v_from.is_hidden or v_to.is_hidden)) then
    raise exception 'Solo se convierte entre monedas' using errcode = '22023';
  end if;

  v_from_value := (v_from.config ->> 'coin_value')::numeric;
  v_to_value := (v_to.config ->> 'coin_value')::numeric;
  v_received := floor(p_amount * v_from_value / v_to_value);
  v_used := ceil(v_received * v_to_value / v_from_value);
  v_from_balance := coalesce((v_from.value ->> 'number')::numeric, 0);
  v_to_balance := coalesce((v_to.value ->> 'number')::numeric, 0);
  if v_received = 0 then
    raise exception 'coin_too_few' using hint = format('Esa cantidad no alcanza para una moneda de %s.', v_to.label);
  end if;
  if v_used > v_from_balance then
    raise exception 'coin_no_balance' using hint = format('No tienes suficiente %s.', v_from.label);
  end if;
  if v_to_balance + v_received > 1000000000000 then
    raise exception 'coin_too_many' using hint = format('Esa cantidad supera el máximo de %s.', v_to.label);
  end if;

  select s.world_id into v_world from public.character_sheets s where s.id = p_sheet_id;
  insert into public.change_batches (world_id, actor_user_id, via, kind, label)
  values (v_world, (select auth.uid()), 'web', 'system', 'Conversión de monedas')
  returning id into v_batch;
  perform set_config('request.headers', json_build_object('x-batch-id', v_batch)::text, true);

  perform public.sheet_touch_session(p_sheet_id);
  update public.sheet_fields
  set value = value || jsonb_build_object('number', v_from_balance - v_used),
      updated_by = (select auth.uid()), updated_at = now()
  where id = v_from.id;
  update public.sheet_fields
  set value = value || jsonb_build_object('number', v_to_balance + v_received),
      updated_by = (select auth.uid()), updated_at = now()
  where id = v_to.id;

  perform set_config('request.headers', coalesce(v_headers, ''), true);
  return jsonb_build_object('used', v_used, 'received', v_received);
end;
$$;

revoke all on function public.sheet_coin_is_valid(jsonb) from public, anon, authenticated;
revoke all on function public.convert_sheet_currency(uuid, text, text, numeric) from public, anon;
grant execute on function public.convert_sheet_currency(uuid, text, text, numeric) to authenticated;
