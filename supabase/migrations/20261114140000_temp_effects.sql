-- Fichas modulares, parte 3 (Efectos): efectos temporales, rondas y descanso.
--
-- Un efecto temporal (una bendición, una furia) vive en la ficha y dura rondas o «hasta descansar». La
-- tabla y sus renglones ya existen (migración anterior); aquí van las funciones que los crean, los cambian
-- y los hacen vencer. Quien escribe es el dueño de la ficha o el GM, como en los objetos.

-- Crea un temporal con sus renglones (opcionales). Devuelve su id.
create function public.add_temp_effect(
  p_sheet_id uuid, p_name text, p_duration_kind text, p_rounds integer, p_lines jsonb default '[]'
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_sheet public.character_sheets;
  v_id uuid;
  v_name text := btrim(coalesce(p_name, ''));
begin
  perform public.sheet_item_assert_writer(p_sheet_id);
  select * into v_sheet from public.character_sheets where id = p_sheet_id;
  if char_length(v_name) not between 1 and 80 then
    raise exception 'El nombre del efecto debe tener entre 1 y 80 letras' using errcode = '22023';
  end if;
  if p_duration_kind is null or p_duration_kind not in ('rounds', 'rest') then
    raise exception 'La duración debe ser en rondas o hasta descansar' using errcode = '22023';
  end if;
  if p_duration_kind = 'rounds' and (p_rounds is null or p_rounds not between 0 and 9999) then
    raise exception 'Las rondas deben estar entre 0 y 9999' using errcode = '22023';
  end if;
  if (select count(*) from public.sheet_temp_effects where sheet_id = p_sheet_id) >= 50 then
    raise exception 'Ya hay demasiados efectos temporales' using errcode = '22023';
  end if;

  insert into public.sheet_temp_effects (world_id, sheet_id, name, duration_kind, rounds_left, position)
  values (v_sheet.world_id, p_sheet_id, v_name, p_duration_kind,
          case when p_duration_kind = 'rounds' then p_rounds end,
          public.sheet_position((select count(*) + 1 from public.sheet_temp_effects where sheet_id = p_sheet_id)))
  returning id into v_id;

  -- Los renglones pasan por las mismas validaciones y filtros que cualquier otro origen
  if p_lines is not null and p_lines <> '[]'::jsonb then
    perform public.set_effect_lines('temp', v_id, p_lines);
  end if;
  perform public.sheet_touch_session(p_sheet_id);
  return v_id;
end;
$$;

-- Cambia el nombre, las rondas que quedan o si está activo. Una clave desconocida se rechaza.
create function public.update_temp_effect(p_id uuid, p_patch jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_temp public.sheet_temp_effects;
  v_key text;
  v_name text;
  v_rounds integer;
begin
  select * into v_temp from public.sheet_temp_effects where id = p_id;
  if v_temp.id is null then
    raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
  end if;
  perform public.sheet_item_assert_writer(v_temp.sheet_id);
  if jsonb_typeof(p_patch) is distinct from 'object' then
    raise exception 'El cambio no es válido' using errcode = '22023';
  end if;
  for v_key in select jsonb_object_keys(p_patch) loop
    if v_key not in ('name', 'roundsLeft', 'isActive') then
      raise exception 'El cambio no es válido' using errcode = '22023';
    end if;
  end loop;

  if p_patch ? 'name' then
    v_name := btrim(coalesce(p_patch ->> 'name', ''));
    if jsonb_typeof(p_patch -> 'name') is distinct from 'string' or char_length(v_name) not between 1 and 80 then
      raise exception 'El nombre del efecto debe tener entre 1 y 80 letras' using errcode = '22023';
    end if;
  end if;
  if p_patch ? 'roundsLeft' then
    if jsonb_typeof(p_patch -> 'roundsLeft') is distinct from 'number'
       or (p_patch ->> 'roundsLeft') !~ '^[0-9]{1,4}$' then
      raise exception 'Las rondas deben estar entre 0 y 9999' using errcode = '22023';
    end if;
    v_rounds := (p_patch ->> 'roundsLeft')::integer;
  end if;
  if p_patch ? 'isActive' and jsonb_typeof(p_patch -> 'isActive') is distinct from 'boolean' then
    raise exception 'El cambio no es válido' using errcode = '22023';
  end if;

  update public.sheet_temp_effects
  set name = coalesce(v_name, name),
      -- «Hasta descansar» no lleva rondas: se ignoran
      rounds_left = case when duration_kind = 'rounds' then coalesce(v_rounds, rounds_left) end,
      is_active = coalesce((p_patch ->> 'isActive')::boolean, is_active),
      updated_by = (select auth.uid()), updated_at = now()
  where id = p_id;
  perform public.sheet_touch_session(v_temp.sheet_id);
end;
$$;

-- Borra un temporal (sus renglones se van con él)
create function public.remove_temp_effect(p_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_sheet uuid;
begin
  select sheet_id into v_sheet from public.sheet_temp_effects where id = p_id;
  if v_sheet is null then
    raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
  end if;
  perform public.sheet_item_assert_writer(v_sheet);
  delete from public.sheet_temp_effects where id = p_id;
  perform public.sheet_touch_session(v_sheet);
end;
$$;

-- Pasa una ronda: a los activos por rondas les descuenta una; los que llegan a 0 se apagan.
-- Devuelve los nombres de los que vencieron, para avisarlo en pantalla.
create function public.advance_sheet_round(p_sheet_id uuid)
returns text[]
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_expired text[];
begin
  perform public.sheet_item_assert_writer(p_sheet_id);
  with stepped as (
    update public.sheet_temp_effects
    set rounds_left = greatest(rounds_left - 1, 0), is_active = rounds_left - 1 > 0,
        updated_by = (select auth.uid()), updated_at = now()
    where sheet_id = p_sheet_id and duration_kind = 'rounds' and is_active
    returning name, is_active, position, created_at
  )
  select coalesce(array_agg(name order by position, created_at) filter (where not is_active), '{}')
  into v_expired from stepped;
  perform public.sheet_touch_session(p_sheet_id);
  return v_expired;
end;
$$;

-- Descansar: apaga los efectos «hasta descansar». Devuelve cuántos.
create function public.rest_sheet(p_sheet_id uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform public.sheet_item_assert_writer(p_sheet_id);
  with rested as (
    update public.sheet_temp_effects
    set is_active = false, updated_by = (select auth.uid()), updated_at = now()
    where sheet_id = p_sheet_id and duration_kind = 'rest' and is_active
    returning 1
  )
  select count(*) into v_count from rested;
  perform public.sheet_touch_session(p_sheet_id);
  return v_count;
end;
$$;

revoke all on function public.add_temp_effect(uuid, text, text, integer, jsonb),
  public.update_temp_effect(uuid, jsonb), public.remove_temp_effect(uuid),
  public.advance_sheet_round(uuid), public.rest_sheet(uuid) from public, anon;
grant execute on function public.add_temp_effect(uuid, text, text, integer, jsonb),
  public.update_temp_effect(uuid, jsonb), public.remove_temp_effect(uuid),
  public.advance_sheet_round(uuid), public.rest_sheet(uuid) to authenticated;
