-- F5.4: sesiones de juego (SES-01..03, D-07) y registro de tiradas agrupado por sesión (LOG-05).
--
-- Una sesión de juego es "la tarde del jueves": pertenece a una partida, tiene número automático
-- (Sesión 1, 2, 3…), título opcional y empieza y termina cuando el GM lo dice. Solo puede haber
-- una en curso por partida, y cada tirada hecha mientras tanto queda apuntada en ella.
--
-- Las sesiones no son secretas (W-06): cualquier miembro del mundo ve las de cualquier partida.
-- Lo que sí nace oculto es su PÁGINA DE RESUMEN (R-06), una página normal de la wiki dentro de la
-- carpeta "Sesiones · <partida>"; el GM la revela cuando quiera.

create table public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  playthrough_id uuid not null,
  number int not null check (number >= 1),
  title text check (char_length(title) between 1 and 120),
  started_at timestamptz not null default clock_timestamp(),
  -- null = en curso
  ended_at timestamptz,
  -- la fecha del mundo en esa sesión (opcional; el calendario llega más adelante)
  world_day bigint,
  summary_page_id uuid,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  unique (playthrough_id, number),
  unique (id, world_id),
  check (ended_at is null or ended_at >= started_at),
  foreign key (playthrough_id, world_id) references public.playthroughs (id, world_id) on delete cascade,
  foreign key (summary_page_id) references public.pages (id) on delete set null
);

-- Una sola sesión en curso por partida (SES-01)
create unique index game_sessions_one_active_idx on public.game_sessions (playthrough_id)
  where ended_at is null;

create trigger game_sessions_audit after insert or update or delete on public.game_sessions
  for each row execute function public.audit_row();

-- Se leen (todos los miembros del mundo, W-06); se escriben solo con las funciones de abajo
alter table public.game_sessions enable row level security;
create policy game_sessions_select on public.game_sessions for select to authenticated
  using (world_id = any (public.my_world_ids()));
revoke all on public.game_sessions from anon, authenticated;
grant select on public.game_sessions to authenticated;

-- La carpeta donde van las páginas de resumen de cada partida
alter table public.playthroughs add column sessions_folder_id uuid
  references public.pages (id) on delete set null;

-- Cada tirada recuerda la sesión en la que se hizo (SES-02)
alter table public.roll_log add column session_id uuid
  references public.game_sessions (id) on delete set null;
create index roll_log_session_idx on public.roll_log (session_id);

-- ---------------------------------------------------------------------------
-- Iniciar y terminar (solo el GM)
-- ---------------------------------------------------------------------------

-- Empieza la sesión siguiente de una partida y crea su página de resumen (oculta) dentro de la
-- carpeta de sesiones de la partida (que se crea la primera vez, también oculta).
-- Las posiciones en el árbol las calcula la app (claves fraccionarias, como al crear páginas).
create function public.start_game_session(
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

-- Termina la sesión en curso de una partida (si no hay ninguna, no hace nada)
create function public.end_game_session(p_world_id uuid, p_playthrough_id uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_session uuid;
begin
  if not (p_world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM termina sesiones' using errcode = '42501';
  end if;
  update public.game_sessions set ended_at = clock_timestamp()
  where playthrough_id = p_playthrough_id and world_id = p_world_id and ended_at is null
  returning id into v_session;
  if v_session is not null then
    insert into public.roll_events (world_id, playthrough_id) values (p_world_id, p_playthrough_id);
  end if;
  return v_session;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tiradas: se apuntan en la sesión en curso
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
          (select id from public.game_sessions
           where playthrough_id = v_playthrough and ended_at is null))
  returning * into v_row;

  insert into public.roll_events (world_id, playthrough_id) values (p_world_id, v_playthrough);

  return jsonb_build_object('id', v_row.id, 'created_at', v_row.created_at,
                            'expression', v_row.expression, 'dice', v_row.dice,
                            'visibility', v_row.visibility);
end;
$$;

-- ---------------------------------------------------------------------------
-- El registro: ahora dice de qué sesión es cada tirada y se pide por páginas (LOG-05)
-- ---------------------------------------------------------------------------
drop function public.get_roll_log(uuid, uuid, int, uuid);

-- Lo más nuevo primero. p_before: para "Ver tiradas anteriores" (las de antes de esa hora).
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
  dice jsonb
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
         case when hide then null else r.dice end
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

-- El GM limpia el registro de una partida (LOG-05): todo, o solo las tiradas de una sesión
-- (p_session_id null y p_all false = las que se hicieron fuera de cualquier sesión).
create function public.clear_roll_log(
  p_world_id uuid,
  p_playthrough_id uuid,
  p_session_id uuid default null,
  p_all boolean default false
)
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  if not (p_world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM limpia el registro' using errcode = '42501';
  end if;
  delete from public.roll_log
  where world_id = p_world_id and playthrough_id = p_playthrough_id
    and (coalesce(p_all, false) or session_id is not distinct from p_session_id);
  get diagnostics v_count = row_count;
  if v_count > 0 then
    insert into public.roll_events (world_id, playthrough_id) values (p_world_id, p_playthrough_id);
  end if;
  return v_count;
end;
$$;

revoke all on function public.start_game_session(uuid, uuid, text, text, text),
  public.end_game_session(uuid, uuid),
  public.get_roll_log(uuid, uuid, int, uuid, timestamptz),
  public.clear_roll_log(uuid, uuid, uuid, boolean) from public, anon;
grant execute on function public.start_game_session(uuid, uuid, text, text, text),
  public.end_game_session(uuid, uuid),
  public.get_roll_log(uuid, uuid, int, uuid, timestamptz),
  public.clear_roll_log(uuid, uuid, uuid, boolean) to authenticated;
