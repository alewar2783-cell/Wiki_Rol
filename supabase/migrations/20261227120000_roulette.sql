-- Ruleta de habilidades: el catálogo del GM, la bolsa de cada partida y lo que ve cada jugador.
--
-- Seguridad (PERMISSIONS §3.16):
--   · `roulette_skills` (el catálogo) y `roulette_states` (la bolsa, las probabilidades y el turno ya sorteado): SOLO
--     del GM. Un jugador no se entera de qué más hay, ni de cuántas quedan.
--   · `roulette_views` tiene, por personaje, lo que su jugador puede ver, ya recortado.
--   · El sorteo lo hace el servidor como GM al dar el turno. `pull_roulette` solo revela lo ya sorteado: por eso el
--     catálogo nunca pasa por el jugador.
--   · Lo que sale entra en la ficha del personaje (`sheet_abilities`), auditado por los disparadores de la ficha.
--
-- Solo agrega cosas nuevas: la versión anterior de la aplicación funciona igual con esta migración puesta.
-- Volver atrás:
--   drop function public.pull_roulette(uuid, integer);
--   drop function public.save_roulette(uuid, integer, jsonb, jsonb, jsonb, uuid[]);
--   drop function public.roulette_give(uuid, uuid, jsonb);
--   drop table public.roulette_views, public.roulette_states, public.roulette_skills;

create table public.roulette_skills (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  key text not null check (char_length(key) between 1 and 80), -- el id del archivo: volver a cargarlo actualiza
  game text not null check (char_length(btrim(game)) between 1 and 80),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  rank text not null check (rank in ('F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS')),
  -- tipo, costo, recarga, alcance, duración, etiquetas, efecto, datos extra y notas del GM
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 20000),
  created_at timestamptz not null default now(),
  unique (world_id, key)
);

create table public.roulette_states (
  playthrough_id uuid primary key references public.playthroughs (id) on delete cascade,
  world_id uuid not null references public.worlds (id) on delete cascade,
  version integer not null default 1, -- sube con cada guardado: dos pestañas no se pisan
  state jsonb not null check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 1500000)
);
create index roulette_states_world_idx on public.roulette_states (world_id);

create table public.roulette_views (
  participation_id uuid primary key references public.participations (id) on delete cascade,
  world_id uuid not null references public.worlds (id) on delete cascade,
  playthrough_id uuid not null references public.playthroughs (id) on delete cascade,
  view jsonb not null check (jsonb_typeof(view) = 'object' and octet_length(view::text) <= 1000000)
);
create index roulette_views_world_idx on public.roulette_views (world_id);
create index roulette_views_playthrough_idx on public.roulette_views (playthrough_id);

alter table public.roulette_skills enable row level security;
alter table public.roulette_states enable row level security;
alter table public.roulette_views enable row level security;

create policy roulette_skills_gm on public.roulette_skills for all to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]))
  with check (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy roulette_states_gm on public.roulette_states for select to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]));
-- cada jugador, solo la fila de su personaje (y mientras siga en el mundo)
create policy roulette_views_select on public.roulette_views for select to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[])
         or (participation_id = any ((select public.my_participation_ids())::uuid[])
             and world_id = any ((select public.my_world_ids())::uuid[])));

revoke all on public.roulette_skills, public.roulette_states, public.roulette_views from anon, authenticated;
grant select, insert, update, delete on public.roulette_skills to authenticated;
grant select on public.roulette_states, public.roulette_views to authenticated;

alter publication supabase_realtime add table public.roulette_states, public.roulette_views;

-- ---------------------------------------------------------------------------
-- Pone una habilidad sorteada en la ficha del personaje. Sin ficha, no hace nada (queda anotada en la ruleta).
-- ---------------------------------------------------------------------------
-- DEFINER: el jugador que revela su turno no escribe la ficha por su cuenta; el permiso lo comprueba quien la llama.
create function public.roulette_give(p_world_id uuid, p_participation_id uuid, p_ability jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sheet uuid;
begin
  select s.id into v_sheet from public.character_sheets s
  where s.participation_id = p_participation_id and s.world_id = p_world_id and s.kind = 'character'
  for update;
  if v_sheet is null then
    return;
  end if;
  perform public.sheet_touch_session(v_sheet);
  insert into public.sheet_abilities (id, world_id, sheet_id, name, range_text, description, nature, position)
  values (
    (p_ability ->> 'id')::uuid, p_world_id, v_sheet, p_ability ->> 'name', nullif(p_ability ->> 'range', ''),
    coalesce(p_ability ->> 'description', ''), p_ability ->> 'nature',
    coalesce((select max(a.position) || 'V' from public.sheet_abilities a where a.sheet_id = v_sheet), 'a0'));
end;
$$;

-- ---------------------------------------------------------------------------
-- Guardar (GM). Devuelve la versión nueva, o null si otra pestaña guardó antes (no se escribe nada).
--   p_version: la que se leyó; 0, la partida todavía no tenía ruleta
--   p_views: [{ "participation": uuid, "view": {…} }]
--   p_give:  [{ "participation": uuid, "ability": {…} }]
--   p_take:  las habilidades de ficha que se devuelven a la bolsa
-- ---------------------------------------------------------------------------
-- DEFINER: `authenticated` no escribe las tablas; se comprueba que sea el GM de la partida.
create function public.save_roulette(
  p_playthrough_id uuid, p_version integer, p_state jsonb,
  p_views jsonb default '[]', p_give jsonb default '[]', p_take uuid[] default '{}')
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid;
  v_version integer;
  v_item jsonb;
begin
  select pt.world_id into v_world from public.playthroughs pt
  where pt.id = p_playthrough_id and pt.deleted_at is null;
  if v_world is null or not (v_world = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM lleva la ruleta' using errcode = '42501';
  end if;

  if p_version = 0 then
    insert into public.roulette_states (playthrough_id, world_id, state)
    values (p_playthrough_id, v_world, p_state)
    on conflict (playthrough_id) do nothing returning version into v_version;
  else
    update public.roulette_states set state = p_state, version = version + 1
    where playthrough_id = p_playthrough_id and version = p_version returning version into v_version;
  end if;
  if v_version is null then
    return null;
  end if;

  -- una participación que no es de esta partida (o ya no está) se saltea
  insert into public.roulette_views as v (participation_id, world_id, playthrough_id, view)
  select p.id, v_world, p_playthrough_id, item.value -> 'view'
  from jsonb_array_elements(p_views) item
  join public.participations p on p.id = (item.value ->> 'participation')::uuid
  where p.playthrough_id = p_playthrough_id and p.world_id = v_world
  on conflict (participation_id) do update set view = excluded.view
  where v.view is distinct from excluded.view;

  -- como `delete_sheet_ability`: queda marcada como borrada
  update public.sheet_abilities a set deleted_at = now(), updated_by = (select auth.uid()), updated_at = now()
  from public.character_sheets s
  where a.id = any (p_take) and a.deleted_at is null
    and s.id = a.sheet_id and s.world_id = v_world and s.playthrough_id = p_playthrough_id;

  for v_item in select value from jsonb_array_elements(p_give) loop
    if exists (select 1 from public.participations p
               where p.id = (v_item ->> 'participation')::uuid
                 and p.playthrough_id = p_playthrough_id and p.world_id = v_world) then
      perform public.roulette_give(v_world, (v_item ->> 'participation')::uuid, v_item -> 'ability');
    end if;
  end loop;
  return v_version;
end;
$$;

-- ---------------------------------------------------------------------------
-- El jugador usa su turno. En el modo de cartas, la primera vez se las reparte y la segunda elige una (p_choice).
-- Todo está ya sorteado en `state.turn` (src/lib/roulette/desk.ts): acá solo se aplica.
-- ---------------------------------------------------------------------------
-- DEFINER: `authenticated` no escribe las tablas; se comprueba que el personaje sea suyo y que tenga el turno.
create function public.pull_roulette(p_participation_id uuid, p_choice integer default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.roulette_states;
  v_turn jsonb;
  v_option jsonb;
  v_state jsonb;
  v_key text;
begin
  if p_participation_id = any (public.my_participation_ids()) then
    select r.* into v_row from public.roulette_states r
    join public.participations p on p.playthrough_id = r.playthrough_id
    where p.id = p_participation_id and p.status = 'active' and r.world_id = any (public.my_world_ids())
    for update of r; -- dos toques a la vez entran de a uno
  end if;
  v_turn := v_row.state -> 'turn';
  if v_row.playthrough_id is null or v_turn ->> 'by' is distinct from 'player'
     or v_turn ->> 'participation' is distinct from p_participation_id::text then
    raise exception 'No es tu turno' using errcode = '42501';
  end if;

  if jsonb_typeof(v_turn -> 'offerView') = 'object' and not (v_turn ->> 'offered')::boolean then
    update public.roulette_states
    set state = jsonb_set(state, '{turn,offered}', 'true'), version = version + 1
    where playthrough_id = v_row.playthrough_id;
    update public.roulette_views set view = v_turn -> 'offerView' where participation_id = p_participation_id;
    return;
  end if;

  v_option := v_turn -> 'options' -> (case when jsonb_typeof(v_turn -> 'offerView') = 'object' then p_choice else 0 end);
  if v_option is null or p_choice < 0 then
    raise exception 'Esa carta no está' using errcode = '22023';
  end if;
  v_key := v_option ->> 'key';
  v_state := v_row.state || jsonb_build_object(
    'turn', null,
    'last', v_option -> 'last',
    'owners', (v_row.state -> 'owners') || jsonb_build_object(v_key, v_option -> 'owner'),
    'session', (v_row.state -> 'session') || jsonb_build_object(
      'pity', v_option -> 'pity',
      'out', (v_row.state -> 'session' -> 'out') || jsonb_build_object(v_key, v_option -> 'out'),
      'history', jsonb_build_array(v_option -> 'entry') || (v_row.state -> 'session' -> 'history')));
  update public.roulette_states set state = v_state, version = version + 1
  where playthrough_id = v_row.playthrough_id;
  update public.roulette_views set view = v_option -> 'view' where participation_id = p_participation_id;
  perform public.roulette_give(v_row.world_id, p_participation_id, v_option -> 'ability');
end;
$$;

revoke execute on function public.roulette_give(uuid, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.save_roulette(uuid, integer, jsonb, jsonb, jsonb, uuid[]) from public, anon;
revoke execute on function public.pull_roulette(uuid, integer) from public, anon;
grant execute on function public.save_roulette(uuid, integer, jsonb, jsonb, jsonb, uuid[]) to authenticated;
grant execute on function public.pull_roulette(uuid, integer) to authenticated;

comment on table public.roulette_skills is 'Ruleta: el catálogo de habilidades del mundo. Lee solo el GM.';
comment on table public.roulette_states is 'Ruleta: la bolsa de una partida y el turno ya sorteado. Lee solo el GM.';
comment on table public.roulette_views is 'Ruleta: lo que ve cada jugador, ya recortado. Lee el dueño del personaje y el GM.';
