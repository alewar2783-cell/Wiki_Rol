-- Fichas modulares, parte 4 (Habilidades): el registro de usos, la política del mundo y las barras en negativo.
--
-- Usar una habilidad deja un aviso en el registro de tiradas: es una entrada de otro tipo (`use`) que lleva un
-- mensaje en vez de dados. Un recurso marcado «puede quedar en negativo» baja hasta 1 − su máximo.

-- ---------------------------------------------------------------------------
-- El registro: tiradas y usos
-- ---------------------------------------------------------------------------
alter table public.roll_log
  add column kind text not null default 'roll' check (kind in ('roll', 'use')),
  add column message text check (char_length(message) between 1 and 300),
  add column undone_at timestamptz;
alter table public.roll_log alter column expression drop not null;
alter table public.roll_log alter column dice drop not null;
alter table public.roll_log add constraint roll_log_kind_shape check (
  (kind = 'roll' and expression is not null and dice is not null)
  or (kind = 'use' and message is not null));

drop function public.get_roll_log(uuid, uuid, int, uuid, timestamptz);

create function public.get_roll_log(
  p_world_id uuid,
  p_playthrough_id uuid default null,
  p_limit int default 50,
  p_as_participation uuid default null,
  p_before timestamptz default null
)
returns table (
  id uuid,
  created_at timestamptz,
  playthrough_id uuid,
  session_id uuid,
  session_number int,
  session_title text,
  player_name text,
  character_name text,
  by_gm boolean,
  mine boolean,
  secret boolean,
  visibility public.roll_visibility,
  source_label text,
  expression text,
  original_formula text,
  modifiers jsonb,
  dice jsonb,
  kind text,
  message text,
  undone_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_is_gm boolean;
  v_viewer uuid;
  v_playthrough uuid;
begin
  if not (p_world_id = any (public.my_world_ids())) then
    return;
  end if;
  perform public.apply_view_as(p_world_id, p_as_participation);
  v_is_gm := public.acts_as_gm(p_world_id);

  if v_is_gm then
    v_viewer := (select auth.uid());
    v_playthrough := coalesce(p_playthrough_id, (
      select current_playthrough_id from public.world_members
      where world_id = p_world_id and user_id = v_viewer));
  else
    v_viewer := coalesce(public.view_as_user(p_world_id), (select auth.uid()));
    select pa.playthrough_id into v_playthrough
    from public.participations pa
    where pa.id = coalesce(public.view_as_participation(p_world_id),
                           public.my_active_participation(p_world_id));
  end if;
  if v_playthrough is null then
    return;
  end if;

  return query
  select r.id, r.created_at, r.playthrough_id,
         r.session_id, gs.number, gs.title,
         pr.display_name,
         ch.name,
         r.participation_id is null,
         r.user_id = v_viewer,
         hide,
         r.visibility,
         case when hide then null else r.source_label end,
         case when hide then null else r.expression end,
         case when hide then null else r.original_formula end,
         case when hide then null else r.modifiers end,
         case when hide then null else r.dice end,
         r.kind,
         case when hide then null else r.message end,
         r.undone_at
  from public.roll_log r
  join public.profiles pr on pr.id = r.user_id
  left join public.game_sessions gs on gs.id = r.session_id
  left join public.participations pa on pa.id = r.participation_id
  left join public.characters ch on ch.id = pa.character_id
  cross join lateral (select not v_is_gm and r.visibility = 'gm' as hide) h
  where r.playthrough_id = v_playthrough
    and r.world_id = p_world_id
    and (v_is_gm or r.visibility <> 'private' or r.user_id = v_viewer)
    and (p_before is null or r.created_at < p_before)
  order by r.created_at desc, r.id
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

-- El informe de una sesión cuenta las tiradas de dados; los avisos de uso no llevan dados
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
      where r.session_id = v_session.id and r.kind = 'roll'), '[]'),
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

revoke all on function public.get_roll_log(uuid, uuid, int, uuid, timestamptz) from public, anon;
grant execute on function public.get_roll_log(uuid, uuid, int, uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- La política del mundo: qué pasa si no alcanza un costo y la barra queda bajo 0
-- ---------------------------------------------------------------------------
alter table public.worlds
  add column ability_use_policy text not null default 'warn' check (ability_use_policy in ('warn', 'block'));

create function public.set_world_ability_policy(p_world_id uuid, p_policy text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not (p_world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM cambia esto' using errcode = '42501';
  end if;
  if p_policy is null or p_policy not in ('warn', 'block') then
    raise exception 'La política no es válida' using errcode = '22023';
  end if;
  update public.worlds set ability_use_policy = p_policy where id = p_world_id;
end;
$$;
revoke all on function public.set_world_ability_policy(uuid, text) from public, anon;
grant execute on function public.set_world_ability_policy(uuid, text) to authenticated;

-- El gancho de la lectura de habilidades ya lee la política de verdad
create or replace function public.sheet_ability_policy(p_world_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$ select coalesce((select w.ability_use_policy from public.worlds w where w.id = p_world_id), 'warn'); $$;

-- ---------------------------------------------------------------------------
-- El piso de una barra
-- ---------------------------------------------------------------------------
-- 0, o 1 − máximo si el recurso puede quedar en negativo (−99/100, −199/200). El máximo es la pista que manda
-- la app (con fórmulas y efectos), si no el guardado; sin máximo no hay negativo. Nunca baja de −1.000.000.
create function public.sheet_resource_floor(p_config jsonb, p_value jsonb, p_max_hint numeric default null)
returns numeric
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_max numeric;
begin
  if coalesce(p_config ->> 'negative', 'false') <> 'true' then
    return 0;
  end if;
  v_max := coalesce(p_max_hint,
                    case when jsonb_typeof(p_value -> 'max') = 'number' then (p_value ->> 'max')::numeric end, 0);
  return least(0, greatest(1 - v_max, -1000000));
end;
$$;
revoke all on function public.sheet_resource_floor(jsonb, jsonb, numeric) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Cambiar un valor a mano: una barra con la marca puede quedar bajo 0
-- ---------------------------------------------------------------------------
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
    v_current := greatest((v_value ->> 'current')::numeric,
                          public.sheet_resource_floor(v_field.config, v_value));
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
