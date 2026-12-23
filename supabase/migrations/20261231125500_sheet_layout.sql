-- Fichas modulares: el acomodo de cada ficha, «casillas» como forma de un recurso y cambiar el tipo de un
-- campo sin perder su valor. Todo es aditivo: la app anterior sigue funcionando.

-- ---------------------------------------------------------------------------
-- 1. «boxes» (casillas) como forma de un recurso
-- ---------------------------------------------------------------------------
create or replace function public.sheet_config_for(p_kind public.sheet_field_kind, p_config jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_config jsonb := coalesce(p_config, '{}');
begin
  if jsonb_typeof(v_config) <> 'object' then
    raise exception 'Configuración no válida' using errcode = '22023';
  end if;
  if p_kind = 'resource' then
    if not v_config ? 'display' then
      v_config := v_config || '{"display": "bar"}';
    elsif v_config ->> 'display' not in ('bar', 'pips', 'boxes', 'counter') then
      raise exception 'Un recurso se muestra como barra, puntitos, casillas o número' using errcode = '22023';
    end if;
  end if;
  return v_config;
end;
$$;

create or replace function public.sheet_definition_is_valid(p_definition jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare
  v_module jsonb;
  v_field jsonb;
  v_list text;
  v_keys text[] := '{}';
  v_module_keys text[] := '{}';
  v_identity boolean := false;
  v_inventory boolean;
  v_number numeric;
  v_key_pattern constant text := '^[a-z0-9_]{1,40}$';
begin
  if jsonb_typeof(p_definition) <> 'object' or jsonb_typeof(p_definition -> 'modules') <> 'array' then
    return false;
  end if;
  if p_definition ? 'itemOptions' then
    if jsonb_typeof(p_definition -> 'itemOptions') <> 'object' then
      return false;
    end if;
    foreach v_list in array array['types', 'rarities'] loop
      if jsonb_typeof(p_definition -> 'itemOptions' -> v_list) <> 'array'
         or jsonb_array_length(p_definition -> 'itemOptions' -> v_list) > 40
         or exists (select 1 from jsonb_array_elements(p_definition -> 'itemOptions' -> v_list) as o
                    where jsonb_typeof(o) <> 'string' or char_length(btrim(o #>> '{}')) not between 1 and 60) then
        return false;
      end if;
    end loop;
    -- Colores de las opciones: nombre de la opción -> uno de los 8 colores del tema
    if p_definition -> 'itemOptions' ? 'colors' then
      if jsonb_typeof(p_definition -> 'itemOptions' -> 'colors') <> 'object'
         or (select count(*) from jsonb_object_keys(p_definition -> 'itemOptions' -> 'colors')) > 80
         or exists (select 1 from jsonb_each(p_definition -> 'itemOptions' -> 'colors') as c
                    where char_length(c.key) not between 1 and 60
                       or jsonb_typeof(c.value) <> 'string'
                       or (c.value #>> '{}') not in
                          ('link', 'success', 'danger', 'private', 'unknown', 'accent', 'missing', 'muted')) then
        return false;
      end if;
    end if;
    -- Los tipos cuyos objetos llevan una categoría de 1 a 10 (opcional)
    if p_definition -> 'itemOptions' ? 'graded' then
      if jsonb_typeof(p_definition -> 'itemOptions' -> 'graded') <> 'array'
         or jsonb_array_length(p_definition -> 'itemOptions' -> 'graded') > 40
         or exists (select 1 from jsonb_array_elements(p_definition -> 'itemOptions' -> 'graded') as o
                    where jsonb_typeof(o) <> 'string' or char_length(btrim(o #>> '{}')) not between 1 and 60) then
        return false;
      end if;
    end if;
    if exists (select 1 from jsonb_object_keys(p_definition -> 'itemOptions') as k
               where k not in ('types', 'rarities', 'colors', 'graded')) then
      return false;
    end if;
  end if;
  -- Las categorías de las habilidades: hasta 40, de 1 a 40 letras, sin repetir
  if p_definition ? 'abilityOptions' then
    if jsonb_typeof(p_definition -> 'abilityOptions') <> 'object'
       or exists (select 1 from jsonb_object_keys(p_definition -> 'abilityOptions') as k where k <> 'categories')
       or jsonb_typeof(p_definition -> 'abilityOptions' -> 'categories') <> 'array'
       or jsonb_array_length(p_definition -> 'abilityOptions' -> 'categories') > 40
       or exists (select 1 from jsonb_array_elements(p_definition -> 'abilityOptions' -> 'categories') as o
                  where jsonb_typeof(o) <> 'string' or char_length(btrim(o #>> '{}')) not between 1 and 40)
       or (select count(distinct btrim(o #>> '{}')) from jsonb_array_elements(p_definition -> 'abilityOptions' -> 'categories') as o)
          <> jsonb_array_length(p_definition -> 'abilityOptions' -> 'categories') then
      return false;
    end if;
  end if;
  for v_module in select * from jsonb_array_elements(p_definition -> 'modules') loop
    if jsonb_typeof(v_module) <> 'object'
       or coalesce(v_module ->> 'key', '') !~ v_key_pattern
       or v_module ->> 'key' = any (v_module_keys)
       or char_length(btrim(coalesce(v_module ->> 'label', ''))) not between 1 and 120
       or coalesce(v_module ->> 'group', '') not in
            ('hud', 'trasfondo', 'stats', 'inventario', 'habilidades', 'minifichas')
       or jsonb_typeof(v_module -> 'fields') <> 'array' then
      return false;
    end if;
    v_inventory := v_module ->> 'group' = 'inventario';
    if v_module ->> 'key' = 'objetos'
       and (not v_inventory or jsonb_array_length(v_module -> 'fields') > 0) then
      return false;
    end if;
    if v_module ->> 'key' = 'habilidades'
       and (v_module ->> 'group' <> 'habilidades' or jsonb_array_length(v_module -> 'fields') > 0) then
      return false;
    end if;
    if v_module ->> 'key' = 'minifichas'
       and (v_module ->> 'group' <> 'minifichas' or jsonb_array_length(v_module -> 'fields') > 0) then
      return false;
    end if;
    v_module_keys := v_module_keys || (v_module ->> 'key');
    if v_module ->> 'key' = 'identidad' and coalesce((v_module ->> 'enabled')::boolean, true) then
      v_identity := true;
    end if;
    for v_field in select * from jsonb_array_elements(v_module -> 'fields') loop
      if jsonb_typeof(v_field) <> 'object'
         or coalesce(v_field ->> 'key', '') !~ v_key_pattern
         or v_field ->> 'key' = any (v_keys)
         or char_length(btrim(coalesce(v_field ->> 'label', ''))) not between 1 and 120
         or coalesce(v_field ->> 'kind', '') not in
            ('number', 'dice', 'text', 'checkbox', 'resource', 'training', 'status', 'slot')
         or char_length(coalesce(v_field ->> 'formula', '')) > 500 then
        return false;
      end if;
      if v_field ->> 'kind' = 'resource'
         and coalesce(v_field -> 'config' ->> 'display', '') not in ('bar', 'pips', 'boxes', 'counter') then
        return false;
      end if;
      -- Un recurso puede quedar en negativo; otro tipo de campo no
      if v_field -> 'config' ? 'negative'
         and (v_field ->> 'kind' <> 'resource' or jsonb_typeof(v_field -> 'config' -> 'negative') <> 'boolean') then
        return false;
      end if;
      -- Los efectos de un estado; en otro tipo de campo no se admiten
      if v_field -> 'config' ? 'effects'
         and (v_field ->> 'kind' <> 'status' or not public.status_effects_are_valid(v_field -> 'config' -> 'effects')) then
        return false;
      end if;
      -- Un espacio: solo en inventario, con su cantidad
      if v_field ->> 'kind' = 'slot' then
        if not v_inventory or v_field ? 'formula' then
          return false;
        end if;
        if v_field -> 'default' ? 'capacity' then
          if jsonb_typeof(v_field -> 'default' -> 'capacity') <> 'number' then
            return false;
          end if;
          v_number := (v_field -> 'default' ->> 'capacity')::numeric;
          if v_number <> trunc(v_number) or v_number not between 0 and 999 then
            return false;
          end if;
        end if;
      end if;
      -- Una moneda: un número de inventario con su valor, sin fórmula
      if v_field -> 'config' ? 'coin_value' then
        if not v_inventory or v_field ->> 'kind' <> 'number' or v_field ? 'formula'
           or jsonb_typeof(v_field -> 'config' -> 'coin_value') <> 'number' then
          return false;
        end if;
        v_number := (v_field -> 'config' ->> 'coin_value')::numeric;
        if v_number <> trunc(v_number) or v_number not between 1 and 1000000000000 then
          return false;
        end if;
      end if;
      v_keys := v_keys || (v_field ->> 'key');
    end loop;
  end loop;
  return v_identity;
exception when invalid_text_representation then
  -- "enabled" no era un booleano
  return false;
end;
$function$;

-- ---------------------------------------------------------------------------
-- 2. El acomodo de la ficha: vistas, orden y lo que cada uno oculta de su vista
-- ---------------------------------------------------------------------------
alter table public.sheet_prefs
  add column layout jsonb not null default '{}'::jsonb
    check (jsonb_typeof(layout) = 'object' and pg_column_size(layout) <= 100000);

-- DEFINER: la tabla no tiene permisos directos; el permiso se valida adentro con sheet_viewer.
create function public.get_sheet_layout(p_sheet_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if coalesce(public.sheet_viewer(p_sheet_id), '') not in ('gm', 'owner') then
    return '{}'::jsonb;
  end if;
  return coalesce((select p.layout from public.sheet_prefs p where p.sheet_id = p_sheet_id), '{}'::jsonb);
end;
$$;

-- La forma de adentro la lee la app y descarta lo que no entiende; la base cuida quién y cuánto.
create function public.set_sheet_layout(p_sheet_id uuid, p_layout jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(public.sheet_viewer(p_sheet_id), '') not in ('gm', 'owner') then
    raise exception 'no puedes cambiar esta ficha' using errcode = '42501';
  end if;
  if p_layout is null or jsonb_typeof(p_layout) <> 'object' or pg_column_size(p_layout) > 100000 then
    raise exception 'acomodo no válido' using errcode = '22023';
  end if;
  insert into public.sheet_prefs (sheet_id, layout) values (p_sheet_id, p_layout)
  on conflict (sheet_id) do update
    set layout = excluded.layout, updated_by = auth.uid(), updated_at = now();
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Cambiar el tipo de un campo conservando su valor
-- ---------------------------------------------------------------------------

-- El valor en el tipo nuevo; NULL si al pasarlo se perdería algo.
create function public.sheet_converted_value(
  p_from public.sheet_field_kind,
  p_to public.sheet_field_kind,
  p_value jsonb
)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_number numeric;
  v_max numeric;
  v_text text;
  v_parts text[];
begin
  -- Primero, a un número (y su máximo u objetivo, si tiene)
  if p_from = 'number' then
    v_number := case
      when jsonb_typeof(p_value -> 'override') = 'number' then (p_value ->> 'override')::numeric
      when jsonb_typeof(p_value -> 'number') = 'number' then (p_value ->> 'number')::numeric
    end;
  elsif p_from in ('resource', 'training') then
    if jsonb_typeof(p_value -> 'current') = 'number' then
      v_number := (p_value ->> 'current')::numeric;
    end if;
    v_text := case when p_from = 'resource' then 'max' else 'target' end;
    if jsonb_typeof(p_value -> v_text) = 'number' then
      v_max := (p_value ->> v_text)::numeric;
    end if;
  elsif p_from = 'checkbox' then
    v_number := case when p_value -> 'checked' = 'true'::jsonb then 1 else 0 end;
    if p_to = 'text' then
      return jsonb_build_object('text', case when v_number = 1 then 'Sí' else 'No' end);
    end if;
    v_max := 1;
  elsif p_from = 'text' then
    v_text := btrim(coalesce(p_value ->> 'text', ''));
    v_parts := regexp_match(v_text, '^(-?[0-9]{1,7}(?:[.,][0-9]{1,6})?)(?:\s*/\s*(-?[0-9]{1,7}(?:[.,][0-9]{1,6})?))?$');
    if v_parts is not null then
      v_number := replace(v_parts[1], ',', '.')::numeric;
      v_max := replace(v_parts[2], ',', '.')::numeric;
    elsif lower(v_text) in ('sí', 'si') then
      v_number := 1;
    elsif lower(v_text) = 'no' then
      v_number := 0;
    elsif v_text <> '' then
      return null;
    end if;
  else
    return null;
  end if;

  if abs(coalesce(v_number, 0)) > 1000000 or abs(coalesce(v_max, 0)) > 1000000 then
    return null;
  end if;
  return case p_to
    when 'number' then jsonb_build_object('number', v_number)
    when 'resource' then jsonb_build_object('current', v_number, 'max', coalesce(v_max, v_number))
    when 'training' then jsonb_build_object('current', v_number, 'target', v_max)
    when 'checkbox' then case
      when coalesce(v_number, 0) in (0, 1) and coalesce(v_max, 1) <= 1
        then jsonb_build_object('checked', coalesce(v_number, 0) = 1)
    end
    when 'text' then jsonb_build_object('text',
      coalesce(replace(trim_scale(v_number)::text, '.', ','), '')
      || coalesce('/' || replace(trim_scale(v_max)::text, '.', ','), ''))
  end;
end;
$$;

-- El dueño (en lo que ve) o el GM. No toca clave, nombre, módulo, posición ni lo oculto.
-- Se niega si algo depende del campo. Al dueño solo se le cuenta lo que él puede ver: negarse por algo
-- oculto le avisaría que existe.
create function public.convert_sheet_field(p_field_id uuid, p_kind public.sheet_field_kind)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_field public.sheet_fields;
  v_viewer text;
  v_gm boolean;
  v_targets text[];
  v_value jsonb;
  v_config jsonb;
begin
  select * into v_field from public.sheet_fields where id = p_field_id for update;
  v_viewer := case when v_field.id is null then null else public.sheet_viewer(v_field.sheet_id) end;
  if coalesce(v_viewer, '') not in ('gm', 'owner') or v_field.archived_at is not null
     or (v_viewer = 'owner' and v_field.is_hidden) then
    raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
  end if;
  v_gm := v_viewer = 'gm';
  if p_kind is null or p_kind = v_field.kind
     or p_kind not in ('number', 'resource', 'checkbox', 'text', 'training')
     or v_field.kind not in ('number', 'resource', 'checkbox', 'text', 'training')
     or v_field.config ? 'coin_value' then
    raise exception 'Ese campo no se puede convertir' using errcode = '22023';
  end if;

  v_targets := array[v_field.key, v_field.key || '_max'];
  if v_field.formula is not null
     -- fórmulas de otros campos
     or exists (select 1 from public.sheet_fields f
                where f.sheet_id = v_field.sheet_id and f.id <> v_field.id and f.archived_at is null
                  and (v_gm or not f.is_hidden) and f.formula is not null
                  and public.formula_refs(f.formula) && v_targets)
     -- costos de habilidades
     or exists (select 1 from public.sheet_abilities a
                where a.sheet_id = v_field.sheet_id and a.deleted_at is null and (v_gm or not a.is_hidden)
                  and a.costs @> jsonb_build_array(jsonb_build_object('kind', 'resource', 'key', v_field.key)))
     -- efectos de objetos, estados, temporales y habilidades
     or exists (select 1 from public.effect_lines l
                where l.target = any (v_targets) and (v_gm or not l.is_hidden)
                  and (exists (select 1 from public.sheet_items i
                               where i.id = l.item_id and i.sheet_id = v_field.sheet_id and i.deleted_at is null)
                       or exists (select 1 from public.sheet_fields s
                                  where s.id = l.field_id and s.sheet_id = v_field.sheet_id
                                    and s.archived_at is null and (v_gm or not s.is_hidden))
                       or exists (select 1 from public.sheet_temp_effects t
                                  where t.id = l.temp_id and t.sheet_id = v_field.sheet_id)
                       or exists (select 1 from public.sheet_abilities a
                                  where a.id = l.ability_id and a.sheet_id = v_field.sheet_id
                                    and a.deleted_at is null and (v_gm or not a.is_hidden))))
     -- efectos que trae un estado del molde
     or exists (select 1 from public.sheet_fields s
                cross join lateral jsonb_array_elements(
                  case when jsonb_typeof(s.config -> 'effects') = 'array' then s.config -> 'effects'
                       else '[]'::jsonb end) as e
                where s.sheet_id = v_field.sheet_id and s.archived_at is null and (v_gm or not s.is_hidden)
                  and e ->> 'target' = any (v_targets)) then
    raise exception 'Otra cosa de la ficha depende de este campo' using errcode = '55006';
  end if;

  v_value := public.sheet_converted_value(v_field.kind, p_kind, v_field.value);
  if v_value is null then
    raise exception 'El valor se perdería al convertir' using errcode = '22000';
  end if;
  v_config := v_field.config - array['display', 'negative', 'level'];
  if p_kind = 'resource' and v_field.config ? 'color' then
    v_config := v_config || jsonb_build_object('display', 'bar');
  end if;

  perform public.sheet_touch_session(v_field.sheet_id);
  update public.sheet_fields
  set kind = p_kind, config = public.sheet_config_for(p_kind, v_config), value = v_value,
      updated_by = (select auth.uid()), updated_at = now()
  where id = p_field_id;
  perform public.sheet_notify(v_field.sheet_id);
end;
$$;

revoke all on function public.sheet_converted_value(public.sheet_field_kind, public.sheet_field_kind, jsonb)
  from public, anon, authenticated;
revoke all on function public.get_sheet_layout(uuid), public.set_sheet_layout(uuid, jsonb),
  public.convert_sheet_field(uuid, public.sheet_field_kind) from public, anon;
grant execute on function public.get_sheet_layout(uuid), public.set_sheet_layout(uuid, jsonb),
  public.convert_sheet_field(uuid, public.sheet_field_kind) to authenticated;
