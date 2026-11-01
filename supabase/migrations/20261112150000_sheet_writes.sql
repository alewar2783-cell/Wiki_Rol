-- Fichas modulares: las escrituras. Nadie escribe directo en las tablas; estas funciones
-- deciden quién puede qué, validan el valor según su tipo y mantienen viva la sesión.

-- Forma del valor de un campo (lo mismo que fieldValueSchema en src/lib/sheets/definition.ts)
create function public.sheet_number_is_valid(p_value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_value is null or jsonb_typeof(p_value) = 'null'
         or (jsonb_typeof(p_value) = 'number' and abs((p_value #>> '{}')::numeric) <= 1000000);
$$;

create function public.sheet_value_is_valid(p_kind public.sheet_field_kind, p_value jsonb)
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
  end;
end;
$$;

-- La partida de la ficha: un jugador cambiando su ficha sin sesión en curso abre una automática;
-- el GM solo mantiene viva la que haya (AUDIT-05).
create function public.sheet_touch_session(p_sheet_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.touch_game_session(s.world_id, pa.playthrough_id,
                                    not (s.world_id = any (public.my_gm_world_ids())))
  from public.character_sheets s
  join public.participations pa on pa.id = s.participation_id
  where s.id = p_sheet_id;
end;
$$;

-- Avisa a quien mira la ficha de algo que el trigger de sheet_fields no ve
create function public.sheet_notify(p_sheet_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.sheet_events (world_id, page_id)
  select s.world_id, s.page_id from public.character_sheets s where s.id = p_sheet_id;
$$;

-- Cambiar la configuración de un campo también cambia lo que se ve
drop trigger sheet_fields_notify on public.sheet_fields;
create trigger sheet_fields_notify after update on public.sheet_fields
  for each row
  when (old.value is distinct from new.value or old.label is distinct from new.label
        or old.formula is distinct from new.formula or old.config is distinct from new.config
        or old.is_hidden is distinct from new.is_hidden or old.archived_at is distinct from new.archived_at)
  execute function public.sheet_fields_notify();

-- Un recurso siempre dice cómo se muestra
create function public.sheet_config_for(p_kind public.sheet_field_kind, p_config jsonb)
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
    elsif v_config ->> 'display' not in ('bar', 'pips', 'counter') then
      raise exception 'Un recurso se muestra como barra, casillas o contador' using errcode = '22023';
    end if;
  end if;
  return v_config;
end;
$$;

-- ---------------------------------------------------------------------------
-- Cambiar un valor
-- ---------------------------------------------------------------------------
create function public.change_sheet_field(p_field_id uuid, p_value jsonb)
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
  select * into v_field from public.sheet_fields where id = p_field_id;
  v_viewer := case when v_field.id is null then null else public.sheet_viewer(v_field.sheet_id) end;
  if v_viewer is null or v_viewer = 'mate' or (v_viewer = 'owner' and v_field.is_hidden)
     or v_field.archived_at is not null then
    raise exception 'Solo puedes cambiar tu propia ficha' using errcode = '42501';
  end if;
  if not public.sheet_value_is_valid(v_field.kind, p_value) then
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

-- ---------------------------------------------------------------------------
-- Campos propios
-- ---------------------------------------------------------------------------
create function public.add_sheet_field(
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

create function public.update_sheet_field(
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
  perform public.sheet_touch_session(v_field.sheet_id);
  update public.sheet_fields
  set label = btrim(p_label),
      -- null deja la fórmula como está; vacío la quita
      formula = case when p_formula is null then formula else nullif(btrim(p_formula), '') end,
      config = case when p_config is null then config else public.sheet_config_for(kind, p_config) end,
      updated_by = (select auth.uid()),
      updated_at = now()
  where id = p_field_id;
end;
$$;

-- Lo propio se borra de verdad; lo del molde se archiva (y solo lo hace el GM).
create function public.delete_sheet_field(p_field_id uuid)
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
  if v_viewer is null or v_viewer = 'mate'
     or (v_viewer = 'owner' and (v_field.origin <> 'player' or v_field.is_hidden)) then
    raise exception 'Solo el GM borra los campos del molde' using errcode = '42501';
  end if;
  perform public.sheet_touch_session(v_field.sheet_id);
  if v_field.origin = 'player' then
    delete from public.sheet_fields where id = p_field_id;
    perform public.sheet_notify(v_field.sheet_id);
  else
    update public.sheet_fields set archived_at = now(), updated_at = now() where id = p_field_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Lo que decide el GM
-- ---------------------------------------------------------------------------
create function public.set_sheet_module_public(p_module_id uuid, p_public boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_module public.sheet_modules;
begin
  select * into v_module from public.sheet_modules where id = p_module_id;
  if v_module.id is null or not (v_module.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM decide qué es público' using errcode = '42501';
  end if;
  update public.sheet_modules set is_public = p_public, updated_at = now() where id = p_module_id;
  perform public.sheet_notify(v_module.sheet_id);
end;
$$;

create function public.set_sheet_field_hidden(p_field_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid;
begin
  select world_id into v_world from public.sheet_fields where id = p_field_id;
  if v_world is null or not (v_world = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM oculta campos' using errcode = '42501';
  end if;
  update public.sheet_fields set is_hidden = p_hidden, updated_at = now() where id = p_field_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 🔒: las variables que usan las fórmulas que quien mira ve, pero que no puede ver
-- ---------------------------------------------------------------------------
create function public.get_sheet_locked_variables(p_sheet_id uuid, p_as_participation uuid default null)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_viewer text := public.sheet_viewer(p_sheet_id, p_as_participation);
begin
  if v_viewer is null or v_viewer = 'gm' then
    return '{}';
  end if;
  return (
    with live as (
      select f.key, f.kind, f.formula, f.is_hidden, m.is_public
      from public.sheet_fields f
      join public.sheet_modules m on m.id = f.module_id
      where f.sheet_id = p_sheet_id and f.archived_at is null and m.archived_at is null
    ), visible as (
      select * from live where not live.is_hidden and (v_viewer = 'owner' or live.is_public)
    ), refs as (
      select distinct ref from visible, unnest(public.formula_refs(visible.formula)) as ref
      where visible.formula is not null
    )
    select coalesce(array_agg(distinct refs.ref order by refs.ref), '{}')
    from refs
    join live on (live.key = refs.ref or (live.kind = 'resource' and live.key || '_max' = refs.ref))
    where live.is_hidden or (v_viewer = 'mate' and not live.is_public));
end;
$$;

revoke all on function public.sheet_number_is_valid(jsonb), public.sheet_value_is_valid(public.sheet_field_kind, jsonb),
  public.sheet_touch_session(uuid), public.sheet_notify(uuid), public.sheet_config_for(public.sheet_field_kind, jsonb)
  from public, anon, authenticated;
revoke all on function public.change_sheet_field(uuid, jsonb),
  public.add_sheet_field(uuid, text, text, public.sheet_field_kind, jsonb),
  public.update_sheet_field(uuid, text, text, jsonb), public.delete_sheet_field(uuid),
  public.set_sheet_module_public(uuid, boolean), public.set_sheet_field_hidden(uuid, boolean),
  public.get_sheet_locked_variables(uuid, uuid) from public, anon;
grant execute on function public.change_sheet_field(uuid, jsonb),
  public.add_sheet_field(uuid, text, text, public.sheet_field_kind, jsonb),
  public.update_sheet_field(uuid, text, text, jsonb), public.delete_sheet_field(uuid),
  public.set_sheet_module_public(uuid, boolean), public.set_sheet_field_hidden(uuid, boolean),
  public.get_sheet_locked_variables(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- El informe de sesión también lista los cambios de las fichas modulares
-- ---------------------------------------------------------------------------
create or replace function public.get_session_report(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_session public.game_sessions;
  v_from timestamptz;
  v_to timestamptz;
begin
  select * into v_session from public.game_sessions where id = p_session_id;
  if v_session.id is null or not (v_session.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM ve el informe de sesión' using errcode = '42501';
  end if;
  v_from := v_session.started_at;
  v_to := coalesce(v_session.ended_at, clock_timestamp());

  return jsonb_build_object(
    'rolls', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', r.id, 'created_at', r.created_at, 'player_name', pr.display_name,
               'character_name', ch.name, 'by_gm', r.participation_id is null,
               'visibility', r.visibility, 'source_label', r.source_label,
               'expression', r.expression, 'original_formula', r.original_formula,
               'modifiers', r.modifiers, 'dice', r.dice) order by r.created_at, r.id)
      from public.roll_log r
      join public.profiles pr on pr.id = r.user_id
      left join public.participations pa on pa.id = r.participation_id
      left join public.characters ch on ch.id = pa.character_id
      where r.session_id = v_session.id), '[]'),
    'sheet_changes', coalesce((
      select jsonb_agg(change.body order by change.at, change.id)
      from (
        select a.at, a.id, jsonb_build_object(
                 'at', a.at, 'actor', pr.display_name, 'character', ch.name, 'page_id', p.id,
                 'page_title', p.title, 'type', a.new_row ->> 'type',
                 'before', a.old_row -> 'content', 'after', a.new_row -> 'content') as body
        from public.audit_log a
        join public.participations pa on pa.sheet_page_id = a.page_id
        join public.characters ch on ch.id = pa.character_id
        join public.pages p on p.id = a.page_id
        left join public.profiles pr on pr.id = a.actor_user_id
        where a.world_id = v_session.world_id and pa.playthrough_id = v_session.playthrough_id
          and a.table_name = 'blocks' and a.op = 'update'
          and a.new_row ->> 'type' in ('counter', 'progress', 'status_list')
          and a.old_row -> 'content' is distinct from a.new_row -> 'content'
          and a.at between v_from and v_to
        union all
        -- Los campos de las fichas modulares
        select a.at, a.id, jsonb_build_object(
                 'at', a.at, 'actor', pr.display_name, 'character', ch.name, 'page_id', p.id,
                 'page_title', p.title, 'type', 'sheet_field',
                 'before', jsonb_build_object('label', a.old_row ->> 'label', 'kind', a.old_row ->> 'kind',
                                              'value', a.old_row -> 'value'),
                 'after', jsonb_build_object('label', a.new_row ->> 'label', 'kind', a.new_row ->> 'kind',
                                             'value', a.new_row -> 'value'))
        from public.audit_log a
        join public.participations pa on pa.sheet_page_id = a.page_id
        join public.characters ch on ch.id = pa.character_id
        join public.pages p on p.id = a.page_id
        left join public.profiles pr on pr.id = a.actor_user_id
        where a.world_id = v_session.world_id and pa.playthrough_id = v_session.playthrough_id
          and a.table_name = 'sheet_fields' and a.op = 'update'
          and a.old_row -> 'value' is distinct from a.new_row -> 'value'
          and a.at between v_from and v_to
      ) change), '[]'),
    'revelations', coalesce((
      select jsonb_agg(jsonb_build_object(
               'at', a.at, 'page_id', p.id, 'page_title', p.title,
               'before', a.old_row ->> 'visibility', 'after', a.new_row ->> 'visibility')
             order by a.at, a.id)
      from public.audit_log a
      join public.pages p on p.id = a.page_id
      where a.world_id = v_session.world_id and a.table_name = 'pages' and a.op = 'update'
        and (a.old_row -> 'visibility' is distinct from a.new_row -> 'visibility'
             or a.old_row -> 'visible_to' is distinct from a.new_row -> 'visible_to')
        and a.at between v_from and v_to), '[]'),
    'pages_created', coalesce((
      select jsonb_agg(jsonb_build_object('at', a.at, 'page_id', p.id, 'page_title', p.title)
             order by a.at, a.id)
      from public.audit_log a
      join public.pages p on p.id = a.page_id
      where a.world_id = v_session.world_id and a.table_name = 'pages' and a.op = 'insert'
        and p.kind = 'page' and p.id is distinct from v_session.summary_page_id
        and a.at between v_from and v_to), '[]'));
end;
$$;
