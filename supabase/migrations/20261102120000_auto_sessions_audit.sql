-- F5.6: sesiones automáticas (AUDIT-05), informe de sesión (AUDIT-06) y panel de auditoría
-- (AUDIT-03).
--
-- Sesión automática: si en una partida se tiran dados, o un jugador mueve su ficha, sin sesión
-- en curso, se abre sola una "Sesión N: Sin registrar". Se cierra sola tras 3 horas sin
-- actividad (se cierra "tarde": la próxima vez que pasa algo en esa partida, con la hora de su
-- última actividad; la app ya la muestra cerrada antes). El GM puede renombrarla o unirla a
-- otra sesión. Si el GM inicia una sesión de verdad, la automática se cierra.
--
-- El respaldo al terminar cada sesión (BAK-01) llega con la publicación (fase FP): en local no
-- hay a dónde mandarlo.

-- La hora real de cada cambio (now() sería la del principio de la transacción): el informe de
-- sesión usa estas horas para saber qué pasó durante cada sesión
alter table public.audit_log alter column at set default clock_timestamp();

alter table public.game_sessions
  add column auto_created boolean not null default false,
  add column last_activity_at timestamptz not null default clock_timestamp();

-- Que una sesión siga viva (last_activity_at) cambia con cada tirada: eso no se apunta en la
-- auditoría, solo lo demás
drop trigger game_sessions_audit on public.game_sessions;
create trigger game_sessions_audit after insert or delete on public.game_sessions
  for each row execute function public.audit_row();
create trigger game_sessions_audit_update after update on public.game_sessions
  for each row
  when ((to_jsonb(old) - 'last_activity_at') is distinct from (to_jsonb(new) - 'last_activity_at'))
  execute function public.audit_row();

-- Cierra las sesiones automáticas de una partida que llevan 3 h sin actividad
create function public.close_idle_sessions(p_playthrough_id uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.game_sessions set ended_at = greatest(last_activity_at, started_at)
  where playthrough_id = p_playthrough_id and ended_at is null and auto_created
    and last_activity_at < clock_timestamp() - interval '3 hours';
$$;

-- Hay actividad en una partida: devuelve su sesión en curso (y la mantiene viva). Si no hay y
-- p_create, abre una automática.
create function public.touch_game_session(p_world_id uuid, p_playthrough_id uuid, p_create boolean)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_session uuid;
  v_number int;
begin
  perform public.close_idle_sessions(p_playthrough_id);
  update public.game_sessions set last_activity_at = clock_timestamp()
  where playthrough_id = p_playthrough_id and ended_at is null
  returning id into v_session;
  if v_session is not null or not p_create then
    return v_session;
  end if;

  -- Bloquea la partida: dos tiradas a la vez no abren dos sesiones
  perform 1 from public.playthroughs where id = p_playthrough_id for update;
  select id into v_session from public.game_sessions
  where playthrough_id = p_playthrough_id and ended_at is null;
  if v_session is not null then
    return v_session;
  end if;
  select coalesce(max(number), 0) + 1 into v_number
  from public.game_sessions where playthrough_id = p_playthrough_id;
  insert into public.game_sessions (world_id, playthrough_id, number, title, auto_created, created_by)
  values (p_world_id, p_playthrough_id, v_number,
          -- sin fecha en el título: la base de datos va en UTC y la fecha ya se ve junto a la sesión
          'Sin registrar', true, null)
  returning id into v_session;
  return v_session;
end;
$$;

-- ---------------------------------------------------------------------------
-- El GM ordena sus sesiones: renombrar y unir (AUDIT-05)
-- ---------------------------------------------------------------------------
create function public.rename_game_session(p_session_id uuid, p_title text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_session public.game_sessions;
  v_title text := nullif(btrim(p_title), '');
begin
  select * into v_session from public.game_sessions where id = p_session_id;
  if v_session.id is null or not (v_session.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM renombra sesiones' using errcode = '42501';
  end if;
  if char_length(v_title) > 120 then
    raise exception 'Título demasiado largo' using errcode = '22023';
  end if;
  -- Al renombrarla, el GM la "adopta": deja de cerrarse sola
  update public.game_sessions set title = v_title, auto_created = false where id = p_session_id;
  if v_session.summary_page_id is not null then
    update public.pages
    set title = left('Sesión ' || v_session.number || coalesce(': ' || v_title, ''), 200)
    where id = v_session.summary_page_id;
  end if;
  insert into public.roll_events (world_id, playthrough_id)
  values (v_session.world_id, v_session.playthrough_id);
end;
$$;

-- Une la sesión p_from a p_into (de la misma partida): sus tiradas pasan a p_into, que abarca
-- las dos, y p_from desaparece (su página de resumen, si tenía, se queda donde está).
create function public.merge_game_session(p_from uuid, p_into uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_from public.game_sessions;
  v_into public.game_sessions;
begin
  select * into v_from from public.game_sessions where id = p_from;
  select * into v_into from public.game_sessions where id = p_into;
  if v_from.id is null or v_into.id is null
     or not (v_from.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM une sesiones' using errcode = '42501';
  end if;
  if v_from.id = v_into.id or v_from.playthrough_id <> v_into.playthrough_id then
    raise exception 'Solo se unen dos sesiones distintas de la misma partida' using errcode = '22023';
  end if;

  update public.roll_log set session_id = v_into.id where session_id = v_from.id;
  delete from public.game_sessions where id = v_from.id;
  update public.game_sessions set
    started_at = least(v_from.started_at, v_into.started_at),
    ended_at = case when v_from.ended_at is null or v_into.ended_at is null then null
                    else greatest(v_from.ended_at, v_into.ended_at) end,
    last_activity_at = greatest(v_from.last_activity_at, v_into.last_activity_at)
  where id = v_into.id;
  insert into public.roll_events (world_id, playthrough_id)
  values (v_into.world_id, v_into.playthrough_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Informe de sesión (AUDIT-06): lo que pasó entre que empezó y terminó. Solo el GM (sale de la
-- auditoría, que guarda valores antiguos y secretos).
--   rolls          las tiradas de la sesión (el total lo calcula la app con sus dados)
--   sheet_changes  cambios de valor en las fichas de la partida (antes → después)
--   revelations    páginas a las que se les cambió la visibilidad
--   pages_created  páginas nuevas
-- ---------------------------------------------------------------------------
create function public.get_session_report(p_session_id uuid)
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
      select jsonb_agg(jsonb_build_object(
               'at', a.at, 'actor', pr.display_name, 'character', ch.name, 'page_id', p.id,
               'page_title', p.title, 'type', a.new_row ->> 'type',
               'before', a.old_row -> 'content', 'after', a.new_row -> 'content')
             order by a.at, a.id)
      from public.audit_log a
      join public.participations pa on pa.sheet_page_id = a.page_id
      join public.characters ch on ch.id = pa.character_id
      join public.pages p on p.id = a.page_id
      left join public.profiles pr on pr.id = a.actor_user_id
      where a.world_id = v_session.world_id and pa.playthrough_id = v_session.playthrough_id
        and a.table_name = 'blocks' and a.op = 'update'
        and a.new_row ->> 'type' in ('counter', 'progress', 'status_list')
        and a.old_row -> 'content' is distinct from a.new_row -> 'content'
        and a.at between v_from and v_to), '[]'),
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

-- ---------------------------------------------------------------------------
-- Panel de auditoría (AUDIT-03): el historial del mundo con filtros, lo más nuevo primero.
-- Por partida: lo de sus páginas y de sus filas (sesiones, participaciones…). Por sesión: lo que
-- pasó mientras duraba. p_before: para "Ver más" (las de id menor).
-- ---------------------------------------------------------------------------
create function public.get_audit_log(
  p_world_id uuid,
  p_actor uuid default null,
  p_playthrough_id uuid default null,
  p_session_id uuid default null,
  p_page_id uuid default null,
  p_via text default null,
  p_op text default null,
  p_before bigint default null,
  p_limit int default 50
)
returns table (
  id bigint,
  at timestamptz,
  actor_name text,
  via text,
  table_name text,
  row_id text,
  op text,
  page_id uuid,
  page_title text,
  old_row jsonb,
  new_row jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from timestamptz;
  v_to timestamptz;
begin
  if not (p_world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM ve la auditoría' using errcode = '42501';
  end if;
  if p_session_id is not null then
    select gs.started_at, coalesce(gs.ended_at, clock_timestamp()) into v_from, v_to
    from public.game_sessions gs where gs.id = p_session_id and gs.world_id = p_world_id;
    if v_from is null then
      return;
    end if;
  end if;

  return query
  select a.id, a.at, pr.display_name, a.via, a.table_name, a.row_id, a.op, a.page_id, p.title,
         a.old_row, a.new_row
  from public.audit_log a
  left join public.profiles pr on pr.id = a.actor_user_id
  left join public.pages p on p.id = a.page_id
  where a.world_id = p_world_id
    and (p_actor is null or a.actor_user_id = p_actor)
    and (p_playthrough_id is null
         or p.playthrough_id = p_playthrough_id
         or coalesce(a.new_row ->> 'playthrough_id', a.old_row ->> 'playthrough_id') = p_playthrough_id::text
         or exists (select 1 from public.participations pa
                    where pa.sheet_page_id = a.page_id and pa.playthrough_id = p_playthrough_id))
    and (p_session_id is null or a.at between v_from and v_to)
    and (p_page_id is null or a.page_id = p_page_id)
    and (p_via is null or a.via = p_via)
    and (p_op is null or a.op = p_op)
    and (p_before is null or a.id < p_before)
  order by a.id desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

-- ---------------------------------------------------------------------------
-- Las tiradas, el uso de la ficha y el inicio de sesión ahora tienen en cuenta las automáticas
-- ---------------------------------------------------------------------------
create or replace function public.roll_dice(
  p_world_id uuid,
  p_expression text,
  p_original_formula text default null,
  p_source_label text default null,
  p_modifiers jsonb default '[]',
  p_source_page_id uuid default null,
  p_visibility public.roll_visibility default 'all'
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_is_gm boolean;
  v_participation uuid;
  v_playthrough uuid;
  v_visibility public.roll_visibility := coalesce(p_visibility, 'all');
  v_dice jsonb := '[]';
  v_total int := 0;
  v_term record;
  v_row public.roll_log;
begin
  if v_uid is null or not (p_world_id = any (public.my_world_ids())) then
    raise exception 'No eres de este mundo' using errcode = '42501';
  end if;
  v_is_gm := p_world_id = any (public.my_gm_world_ids());

  if v_is_gm then
    select current_playthrough_id into v_playthrough
    from public.world_members where world_id = p_world_id and user_id = v_uid;
    -- el GM no tira "en privado para sí mismo": su tirada privada es secreta
    if v_visibility = 'private' then
      v_visibility := 'gm';
    end if;
  else
    v_participation := public.my_active_participation(p_world_id);
    select playthrough_id into v_playthrough
    from public.participations where id = v_participation;
    -- un jugador no puede hacer tiradas secretas de GM: como mucho, privadas (él + el GM)
    if v_visibility = 'gm' then
      v_visibility := 'private';
    end if;
  end if;
  if v_playthrough is null then
    raise exception 'no_playthrough' using errcode = 'P0001',
      hint = 'Elige una partida (el GM: la partida en curso; un jugador: con qué personaje juega).';
  end if;

  -- Los dados (mismos límites que el motor: src/engines/formula/parse.ts)
  for v_term in select * from public.dice_terms(p_expression) loop
    if v_term.count < 1 or v_term.count > 100 or v_term.sides < 2 or v_term.sides > 1000 then
      raise exception 'invalid_dice' using errcode = '22023';
    end if;
    v_total := v_total + v_term.count;
    if v_total > 500 then
      raise exception 'invalid_dice' using errcode = '22023';
    end if;
    v_dice := v_dice || jsonb_build_array(
      (select jsonb_agg(public.random_die(v_term.sides)) from generate_series(1, v_term.count)));
  end loop;

  insert into public.roll_log (world_id, playthrough_id, user_id, participation_id, source_label,
                               source_page_id, expression, original_formula, modifiers, dice,
                               visibility, session_id)
  values (p_world_id, v_playthrough, v_uid, v_participation, nullif(trim(p_source_label), ''),
          (select id from public.pages where id = p_source_page_id and world_id = p_world_id),
          p_expression, p_original_formula, coalesce(p_modifiers, '[]'), v_dice, v_visibility,
          -- la sesión en curso, o una automática si no hay (AUDIT-05)
          public.touch_game_session(p_world_id, v_playthrough, true))
  returning * into v_row;

  insert into public.roll_events (world_id, playthrough_id) values (p_world_id, v_playthrough);

  return jsonb_build_object('id', v_row.id, 'created_at', v_row.created_at,
                            'expression', v_row.expression, 'dice', v_row.dice,
                            'visibility', v_row.visibility);
end;
$$;

create or replace function public.use_sheet_block(p_block_id uuid, p_change jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_block public.blocks;
  v_value numeric;
  v_index int;
  v_content jsonb;
begin
  select * into v_block from public.blocks
  where id = p_block_id and deleted_at is null and public.page_is_live(page_id);
  if v_block.id is null or not (v_block.world_id = any (public.my_world_ids())) then
    raise exception 'Ese bloque no existe' using errcode = '42501';
  end if;
  if not (v_block.world_id = any (public.my_gm_world_ids())) and not (
       exists (select 1 from public.participations pa
               join public.characters c on c.id = pa.character_id
               where pa.sheet_page_id = v_block.page_id and pa.world_id = v_block.world_id
                 and c.player_user_id = (select auth.uid()))
       and public.can_see(v_block.world_id, v_block.eff_visibility, v_block.eff_visible_to,
                          v_block.eff_owner_user_id)) then
    raise exception 'Solo puedes usar tu propia ficha' using errcode = '42501';
  end if;
  if jsonb_typeof(p_change) is distinct from 'object' then
    raise exception 'Cambio no válido' using errcode = '22023';
  end if;

  v_content := v_block.content;
  case v_block.type
    when 'counter', 'progress' then
      if jsonb_typeof(p_change -> 'value') is distinct from 'number' then
        raise exception 'Cambio no válido' using errcode = '22023';
      end if;
      v_value := least(greatest((p_change ->> 'value')::numeric, -1000000), 1000000);
      if v_block.type = 'counter' then
        if jsonb_typeof(v_content -> 'min') = 'number' then
          v_value := greatest(v_value, (v_content ->> 'min')::numeric);
        end if;
        if jsonb_typeof(v_content -> 'max') = 'number' then
          v_value := least(v_value, (v_content ->> 'max')::numeric);
        end if;
      else
        v_value := greatest(v_value, 0);
        if coalesce(btrim(v_content ->> 'max_formula'), '') = ''
           and jsonb_typeof(v_content -> 'max') = 'number' then
          v_value := least(v_value, (v_content ->> 'max')::numeric);
        end if;
      end if;
      v_content := jsonb_set(v_content, '{value}', to_jsonb(v_value));
    when 'status_list' then
      if jsonb_typeof(p_change -> 'index') is distinct from 'number'
         or jsonb_typeof(p_change -> 'on') is distinct from 'boolean' then
        raise exception 'Cambio no válido' using errcode = '22023';
      end if;
      v_index := (p_change ->> 'index')::int;
      if v_index < 0 or v_index >= coalesce(jsonb_array_length(v_content -> 'items'), 0) then
        raise exception 'Esa casilla no existe' using errcode = '22023';
      end if;
      v_content := jsonb_set(v_content, array['items', v_index::text, 'on'], p_change -> 'on');
    else
      raise exception 'Ese bloque no es de ficha' using errcode = '22023';
  end case;

  -- Un jugador moviendo su ficha sin sesión en curso abre una automática; el GM solo mantiene
  -- viva la que haya (AUDIT-05). Antes del cambio: así el cambio ya cae dentro de la sesión
  perform public.touch_game_session(v_block.world_id, pa.playthrough_id,
                                    not (v_block.world_id = any (public.my_gm_world_ids())))
  from public.participations pa where pa.sheet_page_id = v_block.page_id;
  update public.blocks set content = v_content, updated_by = (select auth.uid())
  where id = p_block_id;
  return v_content;
end;
$$;

create or replace function public.start_game_session(
  p_world_id uuid,
  p_playthrough_id uuid,
  p_title text default null,
  p_folder_position text default 'a0',
  p_page_position text default 'a0'
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_playthrough public.playthroughs;
  v_folder uuid;
  v_number int;
  v_title text := nullif(trim(p_title), '');
  v_page uuid;
  v_session uuid;
begin
  if not (p_world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM inicia sesiones' using errcode = '42501';
  end if;
  -- Bloquea la partida: dos "Iniciar" a la vez no pueden sacar el mismo número
  select * into v_playthrough from public.playthroughs
  where id = p_playthrough_id and world_id = p_world_id
  for update;
  if not found then
    raise exception 'Esa partida no es de este mundo' using errcode = '22023';
  end if;
  -- Una sesión automática en curso se cierra: empieza la de verdad (AUDIT-05)
  perform public.close_idle_sessions(p_playthrough_id);
  update public.game_sessions set ended_at = clock_timestamp()
  where playthrough_id = p_playthrough_id and ended_at is null and auto_created;
  if exists (select 1 from public.game_sessions
             where playthrough_id = p_playthrough_id and ended_at is null) then
    raise exception 'session_active' using errcode = 'P0001',
      hint = 'Termina la sesión en curso antes de empezar otra.';
  end if;

  select coalesce(max(number), 0) + 1 into v_number
  from public.game_sessions where playthrough_id = p_playthrough_id;

  -- La carpeta de sesiones (si se borró o está en la papelera, se crea otra)
  select id into v_folder from public.pages
  where id = v_playthrough.sessions_folder_id and deleted_at is null;
  if v_folder is null then
    insert into public.pages (world_id, playthrough_id, kind, title, icon, position)
    values (p_world_id, p_playthrough_id, 'folder',
            left('Sesiones · ' || v_playthrough.name, 200), '🎲', coalesce(p_folder_position, 'a0'))
    returning id into v_folder;
    update public.playthroughs set sessions_folder_id = v_folder where id = p_playthrough_id;
  end if;

  insert into public.pages (world_id, playthrough_id, parent_id, title, icon, position)
  values (p_world_id, p_playthrough_id, v_folder,
          left('Sesión ' || v_number || coalesce(': ' || v_title, ''), 200), '📜',
          coalesce(p_page_position, 'a0'))
  returning id into v_page;

  insert into public.game_sessions (world_id, playthrough_id, number, title, summary_page_id)
  values (p_world_id, p_playthrough_id, v_number, v_title, v_page)
  returning id into v_session;

  -- Avisa a los paneles de dados abiertos (vuelven a pedir el registro)
  insert into public.roll_events (world_id, playthrough_id) values (p_world_id, p_playthrough_id);
  return v_session;
end;
$$;

revoke all on function public.close_idle_sessions(uuid),
  public.touch_game_session(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.rename_game_session(uuid, text), public.merge_game_session(uuid, uuid),
  public.get_session_report(uuid),
  public.get_audit_log(uuid, uuid, uuid, uuid, uuid, text, text, bigint, int) from public, anon;
grant execute on function public.rename_game_session(uuid, text), public.merge_game_session(uuid, uuid),
  public.get_session_report(uuid),
  public.get_audit_log(uuid, uuid, uuid, uuid, uuid, text, text, bigint, int) to authenticated;
