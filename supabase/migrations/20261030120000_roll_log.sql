-- F5.3: tiradas de dados (DICE-01..06, LOG-01, LOG-02, D-03, D-04).
--
-- Los dados se tiran AQUÍ, en PostgreSQL, con su generador de azar seguro (gen_random_bytes,
-- un CSPRNG). Nadie puede inventarse un resultado: la tabla no se puede escribir directamente y
-- roll_dice decide los dados ella misma. La app manda la fórmula ya resuelta ("1d20 + 3"), y al
-- leer calcula el total y el desglose con el mismo motor (src/engines/dice) reproduciendo esos
-- dados. Así no hace falta ninguna clave secreta de servidor (ADR-006, actualizado).
--
-- Visibilidad de una tirada:
--   all      la ve toda la partida
--   private  el jugador que tiró y el GM (D-04)
--   gm       tirada secreta del GM: los jugadores ven "El GM tiró en secreto", sin nada más (D-03)

create type public.roll_visibility as enum ('all', 'private', 'gm');

create table public.roll_log (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  playthrough_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- null si tira el GM
  participation_id uuid references public.participations (id) on delete set null,
  source_label text check (char_length(source_label) <= 100),
  source_page_id uuid references public.pages (id) on delete set null,
  -- la fórmula ya resuelta y con los modificadores ("3d20kh1 + 3")
  expression text not null check (char_length(expression) between 1 and 700),
  -- como estaba escrita ("1d20 + @fuerza")
  original_formula text check (char_length(original_formula) <= 500),
  modifiers jsonb not null default '[]'
    check (jsonb_typeof(modifiers) = 'array' and jsonb_array_length(modifiers) <= 10),
  -- los dados de cada término, en el orden en que aparecen: [[17, 4, 9], [3]]
  dice jsonb not null check (jsonb_typeof(dice) = 'array'),
  visibility public.roll_visibility not null default 'all',
  -- la hora real de la tirada (now() sería la misma para todas las de una transacción)
  created_at timestamptz not null default clock_timestamp(),
  foreign key (playthrough_id, world_id) references public.playthroughs (id, world_id) on delete cascade
);

create index roll_log_playthrough_idx on public.roll_log (playthrough_id, created_at desc);

-- Nadie la lee ni la escribe directamente: solo con roll_dice y get_roll_log (PERMISSIONS F-15)
alter table public.roll_log enable row level security;
revoke all on public.roll_log from anon, authenticated;

-- Aviso para el tiempo real: "hay una tirada nueva en esta partida". No lleva nada de la tirada
-- (ni quién, ni qué, ni si es secreta): cada uno vuelve a pedir el registro con get_roll_log.
create table public.roll_events (
  id bigint generated always as identity primary key,
  world_id uuid not null references public.worlds (id) on delete cascade,
  playthrough_id uuid not null references public.playthroughs (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.roll_events enable row level security;
create policy roll_events_select on public.roll_events for select to authenticated
  using (playthrough_id = any (public.my_playthrough_ids())
         or world_id = any (public.my_gm_world_ids()));
revoke all on public.roll_events from anon, authenticated;
grant select on public.roll_events to authenticated;
alter publication supabase_realtime add table public.roll_events;

-- Un dado de N caras con azar seguro y sin sesgo (se descartan los valores del final que harían
-- que unas caras salieran más que otras).
create function public.random_die(p_sides int)
returns int
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_value bigint;
  v_limit bigint := 4294967296 - (4294967296 % p_sides);
begin
  loop
    v_value := ('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint;
    if v_value < v_limit then
      return (v_value % p_sides) + 1;
    end if;
  end loop;
end;
$$;

-- Los términos de dados de una fórmula, en orden ("2d20kh1 + d6" → (2, 20), (1, 6)). Lee igual
-- que el motor de la app: "NdX" que no esté pegado a una palabra.
create function public.dice_terms(p_expression text)
returns table (ord int, count int, sides int)
language sql
immutable
set search_path = ''
as $$
  select (row_number() over ())::int,
         case when m[1] = '' then 1 else least(m[1]::numeric, 100000)::int end,
         least(m[2]::numeric, 100000)::int
  from regexp_matches(p_expression, '(?:^|[^[:alnum:]_@])(\d*)[dD](\d+)', 'g') as m;
$$;

-- Tira los dados de una fórmula y la apunta en el registro de la partida en curso:
-- la de la participación activa del jugador, o la "partida en curso" que eligió el GM.
create function public.roll_dice(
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
                               visibility)
  values (p_world_id, v_playthrough, v_uid, v_participation, nullif(trim(p_source_label), ''),
          (select id from public.pages where id = p_source_page_id and world_id = p_world_id),
          p_expression, p_original_formula, coalesce(p_modifiers, '[]'), v_dice, v_visibility)
  returning * into v_row;

  insert into public.roll_events (world_id, playthrough_id) values (p_world_id, v_playthrough);

  return jsonb_build_object('id', v_row.id, 'created_at', v_row.created_at,
                            'expression', v_row.expression, 'dice', v_row.dice,
                            'visibility', v_row.visibility);
end;
$$;

-- El registro de tiradas de una partida (LOG-01), lo más nuevo primero.
-- GM: la partida que pida (o su partida en curso), con todo. Jugador: la partida de su personaje
-- activo; las secretas del GM llegan sin nada ("El GM tiró en secreto") y las privadas de otros
-- jugadores no llegan.
create function public.get_roll_log(
  p_world_id uuid,
  p_playthrough_id uuid default null,
  p_limit int default 50,
  p_as_participation uuid default null
)
returns table (
  id uuid,
  created_at timestamptz,
  playthrough_id uuid,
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
  left join public.participations pa on pa.id = r.participation_id
  left join public.characters ch on ch.id = pa.character_id
  cross join lateral (select not v_is_gm and r.visibility = 'gm' as hide) h
  where r.playthrough_id = v_playthrough
    and r.world_id = p_world_id
    and (v_is_gm or r.visibility <> 'private' or r.user_id = v_viewer)
  order by r.created_at desc, r.id
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

revoke all on function public.random_die(int), public.dice_terms(text) from public, anon;
revoke all on function public.roll_dice(uuid, text, text, text, jsonb, uuid, public.roll_visibility),
  public.get_roll_log(uuid, uuid, int, uuid) from public, anon;
grant execute on function public.roll_dice(uuid, text, text, text, jsonb, uuid, public.roll_visibility),
  public.get_roll_log(uuid, uuid, int, uuid) to authenticated;
