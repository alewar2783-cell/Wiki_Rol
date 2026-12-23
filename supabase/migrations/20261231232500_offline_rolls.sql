-- Tirar los dados sin internet (T6d, NFR-04c, DICE-05). Son las únicas tiradas que no hace el servidor: las tira el celular, con
-- el mismo motor y su azar seguro, y llegan al volver la conexión. Quien sepa programar puede inventar un resultado, así que
-- llevan SIEMPRE una marca que pone la base (`offline_id`) y que ven todos: «Sin conexión». Por roll_dice nada de esto cambia.

-- El identificador que le puso el dispositivo: dice que se tiró sin conexión y evita guardarla dos veces. No sale por la API.
alter table public.roll_log add column offline_id uuid;
-- (con el mundo: una copia de seguridad restaurada en un mundo nuevo trae las mismas)
create unique index roll_log_offline_idx on public.roll_log (user_id, offline_id, world_id)
  where offline_id is not null;

-- ¿La fórmula se puede leer, y los dados son los que pide? Mismas reglas y topes que el motor (src/engines/formula/parse.ts),
-- sin variables: ya vienen resueltas. En vez de armar un árbol, achica el texto: cada número y cada dado pasa a ser «#», y cada
-- operación, paréntesis o función bien escrita también, hasta que queda uno solo.
create function public.is_valid_roll(p_expression text, p_dice jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_text text := lower(p_expression);
  v_before text;
  v_term record;
  v_rolled jsonb;
  v_terms int := 0;
  v_total numeric := 0;
begin
  if v_text is null or char_length(v_text) not between 1 and 500 or v_text ~ '[#$~?]'
     or jsonb_typeof(p_dice) is distinct from 'array' then
    return false;
  end if;

  -- Los dados: cuántos, de cuántas caras, y que cada uno haya salido dentro de las suyas
  for v_term in
    select case when m[1] = '' then 1 else m[1]::numeric end as count, m[2]::numeric as sides, m[3]::numeric as keep
    from regexp_matches(v_text, '(\d*)d(\d+)(?:k[hl](\d+))?', 'g') as m
  loop
    v_rolled := p_dice -> v_terms;
    v_terms := v_terms + 1;
    v_total := v_total + v_term.count;
    if v_term.count not between 1 and 100 or v_total > 500 or v_term.sides not between 2 and 1000
       or v_term.keep not between 1 and v_term.count
       or jsonb_typeof(v_rolled) is distinct from 'array' then
      return false;
    end if;
    if jsonb_array_length(v_rolled) <> v_term.count
       or exists (select 1 from jsonb_array_elements(v_rolled) as d
                  where case when jsonb_typeof(d) = 'number'
                             then d::numeric <> trunc(d::numeric) or d::numeric not between 1 and v_term.sides
                             else true end) then
      return false;
    end if;
  end loop;
  -- Al menos un dado, y ninguno de más
  if v_terms = 0 or jsonb_array_length(p_dice) <> v_terms then
    return false;
  end if;

  -- La forma. $ = función de un valor, ~ = de uno o más, ? = «if», de tres; toda comparación es «<»
  v_text := regexp_replace(v_text, '\d*d\d+(?:k[hl]\d+)?|\d+(?:[.,]\d+)?', '#', 'g');
  v_text := regexp_replace(v_text, '\m(?:floor|ceil|round|abs)\M', '$', 'g');
  v_text := regexp_replace(v_text, '\m(?:min|max)\M', '~', 'g');
  v_text := regexp_replace(v_text, '\mif\M', '?', 'g');
  v_text := regexp_replace(v_text, '<=|>=|==|!=|[≤≥≠<>=]', '<', 'g');
  v_text := regexp_replace(translate(v_text, '−×÷', '-*/'), '\s', '', 'g');
  loop
    v_before := v_text;
    v_text := regexp_replace(v_text, '(^|[-+*/^<(,])[-+]+#', '\1#', 'g'); -- signos
    v_text := regexp_replace(v_text, '#(?:[-+*/^]#)+', '#', 'g');
    v_text := regexp_replace(v_text, '\$\(#(?:<#)?\)', '#', 'g');
    v_text := regexp_replace(v_text, '~\(#(?:<#)?(?:,#(?:<#)?)*\)', '#', 'g');
    v_text := regexp_replace(v_text, '\?\(#(?:<#)?(?:,#(?:<#)?){2}\)', '#', 'g');
    v_text := regexp_replace(v_text, '(^|[^$~?])\(#(?:<#)?\)', '\1#', 'g');
    exit when v_text = v_before;
  end loop;
  return v_text ~ '^#(?:<#)?$';
end;
$$;

-- Guarda UNA tirada hecha sin conexión, con su hora real, en la partida del personaje con que se tiró. Volver a mandarla no
-- hace nada. Lo que no se acepta sale con un error; la app nunca dice cuál.
create function public.receive_offline_roll(
  p_id uuid,
  p_participation_id uuid,
  p_rolled_at timestamptz,
  p_expression text,
  p_dice jsonb,
  p_original_formula text default null,
  p_source_label text default null,
  p_modifiers jsonb default '[]',
  p_visibility public.roll_visibility default 'all'
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_part public.journal_owner;
  -- como en roll_dice: un jugador no hace tiradas secretas de GM; como mucho, privadas
  v_visibility public.roll_visibility :=
    case when p_visibility = 'all' then 'all' else 'private' end::public.roll_visibility;
begin
  if exists (select 1 from public.roll_log r where r.user_id = v_user and r.offline_id = p_id) then
    return;
  end if;
  -- Solo el jugador de ese personaje: uno ajeno y uno que no existe responden igual
  v_part := public.journal_participation(p_participation_id, true);
  if not (v_part.world_id = any (public.my_world_ids())) then
    raise exception 'No eres de este mundo' using errcode = '42501';
  end if;
  if p_id is null or p_visibility is null
     or not public.is_valid_roll(p_expression, p_dice)
     or octet_length(coalesce(p_modifiers, '[]')::text) > 4000 then
    raise exception 'Tirada no válida' using errcode = '22023';
  end if;
  -- Ni futura (se perdonan 5 minutos de un reloj adelantado, y queda con la hora de ahora) ni de hace más de 30 días
  if p_rolled_at is null or p_rolled_at > now() + interval '5 minutes'
     or p_rolled_at < now() - interval '30 days' then
    raise exception 'Fecha no válida' using errcode = '22023';
  end if;

  perform public.close_idle_sessions(v_part.playthrough_id);
  insert into public.roll_log (world_id, playthrough_id, user_id, participation_id, source_label, expression,
                               original_formula, modifiers, dice, visibility, created_at, session_id, offline_id)
  values (v_part.world_id, v_part.playthrough_id, v_user, v_part.id, nullif(btrim(p_source_label), ''), p_expression,
          p_original_formula, coalesce(p_modifiers, '[]'), p_dice, v_visibility, least(p_rolled_at, now()),
          -- la sesión que había a esa hora, si había: una tirada vieja no abre ni alarga ninguna
          (select g.id from public.game_sessions g
           where g.playthrough_id = v_part.playthrough_id and g.started_at <= p_rolled_at
             and (g.ended_at is null or g.ended_at >= p_rolled_at)
           order by g.started_at desc limit 1),
          p_id)
  on conflict (user_id, offline_id, world_id) where offline_id is not null do nothing;
  -- El aviso de «hay una tirada nueva» llega a toda la partida: por una privada no se avisa nada
  if found and v_visibility = 'all' then
    insert into public.roll_events (world_id, playthrough_id) values (v_part.world_id, v_part.playthrough_id);
  end if;
end;
$$;

revoke all on function public.is_valid_roll(text, jsonb) from public, anon, authenticated;
revoke all on function public.receive_offline_roll(uuid, uuid, timestamptz, text, jsonb, text, text, jsonb, public.roll_visibility)
  from public, anon;
grant execute on function public.receive_offline_roll(uuid, uuid, timestamptz, text, jsonb, text, text, jsonb, public.roll_visibility)
  to authenticated;

-- ── La marca, en el registro y en el informe de la sesión ───────────────
-- (igual que en 20261115150000, más `offline`)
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
  undone_at timestamptz,
  offline boolean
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
         r.undone_at,
         r.offline_id is not null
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
revoke all on function public.get_roll_log(uuid, uuid, int, uuid, timestamptz) from public, anon;
grant execute on function public.get_roll_log(uuid, uuid, int, uuid, timestamptz) to authenticated;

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
               'modifiers', r.modifiers, 'dice', r.dice,
               'offline', r.offline_id is not null) order by r.created_at, r.id)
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

-- La IA de cada uno (T10b) también lee la marca, para que no cuente una tirada sin conexión como si la hubiera hecho el servidor.
-- Es la función de 20261231231000 con ese dato más.
create or replace function public.ai_rolls()
returns jsonb
language sql
volatile
security invoker
set search_path = ''
as $$
  select public.ai_slice((
    select jsonb_agg(jsonb_build_object(
             'at', r.created_at, 'who', case when r.by_gm then 'GM' else r.character_name end, 'label', r.source_label,
             'expression', r.expression, 'modifiers', r.modifiers, 'dice', r.dice, 'kind', r.kind, 'text', r.message,
             'undone', r.undone_at is not null, 'offline', r.offline) order by r.created_at desc, r.id)
    from public.get_roll_log(public.ai_world_id(), null, 50) r
    where not r.secret), 0);
$$;
