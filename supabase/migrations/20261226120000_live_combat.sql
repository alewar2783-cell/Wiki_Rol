-- Combate en vivo: la pelea de una partida, lo que ve cada jugador y lo que cada jugador manda.
--
-- Seguridad (PERMISSIONS §3.15):
--   · `live_combats` y `live_combat_undos` tienen la pelea entera (vida, tiradas, ocultos): SOLO del GM.
--   · `live_combat_views` tiene, por personaje, lo que su jugador puede ver, ya recortado. La fila se toca nada más
--     que cuando cambia lo que ese jugador ve: si actúa un oculto no hay cambio, ni aviso en vivo, ni fecha nueva.
--     Si el que abre la pelea está oculto, la fila de la pelea anterior queda como estaba.
--   · `live_combat_inputs` es el buzón de los jugadores (cómo se defiende, un ataque, su vida). No cambia nada por
--     sí solo: lo aplica la pantalla del GM. La respuesta es siempre la misma, actúe quien actúe.
--   · La vida y el maná de la ficha se escriben con `change_sheet_field`, la misma función que usa la ficha.
--
-- Sin auditoría a propósito: la pelea se guarda en cada acción (sería enorme) y para volver atrás están los
-- «Deshacer». Lo que cambia en la ficha sí queda auditado, por los disparadores de la ficha.
--
-- Solo agrega cosas nuevas: la versión anterior de la aplicación funciona igual con esta migración puesta.
-- Volver atrás:
--   drop function public.send_combat_input(uuid, text, jsonb);
--   drop function public.save_live_combat(uuid, integer, text, jsonb, jsonb, text, uuid[], bigint);
--   drop function public.start_live_combat(uuid, jsonb, jsonb);
--   drop function public.live_combat_apply_views(uuid, uuid, jsonb);
--   drop table public.live_combat_inputs, public.live_combat_views, public.live_combat_undos, public.live_combats;

create table public.live_combats (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  playthrough_id uuid not null references public.playthroughs (id) on delete cascade,
  -- active: en curso · finished: terminó y se muestra el resumen · closed: archivada
  status text not null default 'active' check (status in ('active', 'finished', 'closed')),
  version integer not null default 1, -- sube con cada guardado: dos pestañas no se pisan
  state jsonb not null check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 600000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- una sola pelea abierta por partida
create unique index live_combats_open_idx on public.live_combats (playthrough_id) where status <> 'closed';
create index live_combats_playthrough_idx on public.live_combats (playthrough_id, created_at desc);
create index live_combats_world_idx on public.live_combats (world_id);

create table public.live_combat_undos (
  id bigint generated always as identity primary key,
  world_id uuid not null references public.worlds (id) on delete cascade,
  combat_id uuid not null references public.live_combats (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 200),
  state jsonb not null
);
create index live_combat_undos_combat_idx on public.live_combat_undos (combat_id, id desc);
create index live_combat_undos_world_idx on public.live_combat_undos (world_id);

create table public.live_combat_views (
  participation_id uuid primary key references public.participations (id) on delete cascade,
  world_id uuid not null references public.worlds (id) on delete cascade,
  playthrough_id uuid not null references public.playthroughs (id) on delete cascade,
  view jsonb not null check (jsonb_typeof(view) = 'object' and octet_length(view::text) <= 200000)
);
create index live_combat_views_world_idx on public.live_combat_views (world_id);
create index live_combat_views_playthrough_idx on public.live_combat_views (playthrough_id);

create table public.live_combat_inputs (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  playthrough_id uuid not null references public.playthroughs (id) on delete cascade,
  participation_id uuid not null references public.participations (id) on delete cascade,
  kind text not null check (kind in ('defend', 'tie', 'attack', 'again', 'hp', 'mana')),
  payload jsonb not null default '{}'
    check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 1000),
  created_at timestamptz not null default clock_timestamp()
);
create index live_combat_inputs_playthrough_idx on public.live_combat_inputs (playthrough_id, created_at);
create index live_combat_inputs_participation_idx on public.live_combat_inputs (participation_id);
create index live_combat_inputs_world_idx on public.live_combat_inputs (world_id);

create trigger live_combats_set_updated_at before update on public.live_combats
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Permisos: se lee por RLS y se escribe solo con las funciones de abajo.
-- ---------------------------------------------------------------------------
alter table public.live_combats enable row level security;
alter table public.live_combat_undos enable row level security;
alter table public.live_combat_views enable row level security;
alter table public.live_combat_inputs enable row level security;

create policy live_combats_gm on public.live_combats for select to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]));
create policy live_combat_undos_gm on public.live_combat_undos for select to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[]));
-- cada jugador, solo la fila de su personaje (y mientras siga en el mundo)
create policy live_combat_views_select on public.live_combat_views for select to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[])
         or (participation_id = any ((select public.my_participation_ids())::uuid[])
             and world_id = any ((select public.my_world_ids())::uuid[])));
create policy live_combat_inputs_select on public.live_combat_inputs for select to authenticated
  using (world_id = any ((select public.my_gm_world_ids())::uuid[])
         or (participation_id = any ((select public.my_participation_ids())::uuid[])
             and world_id = any ((select public.my_world_ids())::uuid[])));

revoke all on public.live_combats, public.live_combat_undos, public.live_combat_views, public.live_combat_inputs
  from anon, authenticated;
grant select on public.live_combats, public.live_combat_undos, public.live_combat_views, public.live_combat_inputs
  to authenticated;

alter publication supabase_realtime add table public.live_combat_views, public.live_combat_inputs;

-- ---------------------------------------------------------------------------
-- Reparte lo que ve cada jugador y pone al día su ficha.
-- p_views: [{ "participation": uuid, "view": {…} | null, "resources": { "vida": 12, "mana": 3 } }]
--   view null: no cambia nada para ese jugador.
--   resources: los números que ese jugador YA puede ver (no los de un cierre de ronda que todavía no vio).
-- ---------------------------------------------------------------------------
-- DEFINER: nadie escribe estas tablas directo; el permiso lo comprueba quien la llama.
create function public.live_combat_apply_views(p_world_id uuid, p_playthrough_id uuid, p_views jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_participation uuid;
  v_key text;
  v_value jsonb;
  v_field record;
begin
  if jsonb_typeof(p_views) is distinct from 'array' or jsonb_array_length(p_views) > 40 then
    raise exception 'Datos no válidos' using errcode = '22023';
  end if;
  for v_item in select value from jsonb_array_elements(p_views) order by value ->> 'participation' loop
    v_participation := (v_item ->> 'participation')::uuid;
    if not exists (
      select 1 from public.participations p
      where p.id = v_participation and p.playthrough_id = p_playthrough_id and p.world_id = p_world_id) then
      continue; -- no es de esta partida, o lo borraron a mitad de la pelea: no se traba el resto
    end if;

    if jsonb_typeof(v_item -> 'view') = 'object' then
      insert into public.live_combat_views as v (participation_id, world_id, playthrough_id, view)
      values (v_participation, p_world_id, p_playthrough_id, v_item -> 'view')
      on conflict (participation_id) do update set view = excluded.view
      -- sin cambios no se toca la fila: un aviso en vivo delataría que actuó alguien que no ven
      where v.view is distinct from excluded.view;
    end if;

    for v_key, v_value in select key, value from jsonb_each(coalesce(v_item -> 'resources', '{}'::jsonb)) loop
      select f.id, f.value into v_field
      from public.character_sheets s
      join public.sheet_fields f on f.sheet_id = s.id
      where s.participation_id = v_participation and s.kind = 'character'
        and f.key = v_key and f.kind = 'resource' and f.archived_at is null;
      -- una deuda (vida bajo cero) sigue como está mientras en la pelea siga en 0
      if found and greatest(case when jsonb_typeof(v_field.value -> 'current') = 'number'
                                 then (v_field.value ->> 'current')::numeric end, 0)
                 is distinct from (v_value #>> '{}')::numeric then
        perform public.change_sheet_field(v_field.id, jsonb_build_object('current', v_value));
      end if;
    end loop;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Empezar. Si la partida ya tiene una pelea abierta: 23505.
-- ---------------------------------------------------------------------------
-- DEFINER: `authenticated` no escribe la tabla; se comprueba que sea el GM de la partida.
create function public.start_live_combat(p_playthrough_id uuid, p_state jsonb, p_views jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_world uuid;
  v_id uuid;
begin
  select pt.world_id into v_world from public.playthroughs pt
  where pt.id = p_playthrough_id and pt.deleted_at is null;
  if v_world is null or not (v_world = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM lleva el combate' using errcode = '42501';
  end if;
  insert into public.live_combats (world_id, playthrough_id, state)
  values (v_world, p_playthrough_id, p_state) returning id into v_id;
  -- lo que hubiera quedado sin leer es de otra pelea
  delete from public.live_combat_inputs where playthrough_id = p_playthrough_id;
  -- se guardan las últimas 10 peleas de cada partida
  delete from public.live_combats where id in (
    select c.id from public.live_combats c
    where c.playthrough_id = p_playthrough_id and c.status = 'closed'
    order by c.created_at desc offset 10);
  perform public.live_combat_apply_views(v_world, p_playthrough_id, p_views);
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Guardar un cambio. Devuelve la versión nueva, o null si otra pestaña guardó antes (no se escribe nada).
--   p_undo: cómo se llama este cambio en «Deshacer» (guarda el estado anterior; null: no se deshace)
--   p_consumed: los mensajes de jugadores que este guardado ya aplicó
--   p_pop: el «Deshacer» que se acaba de usar
-- ---------------------------------------------------------------------------
-- DEFINER: `authenticated` no escribe las tablas; se comprueba que sea el GM del mundo de la pelea.
create function public.save_live_combat(
  p_id uuid, p_version integer, p_status text, p_state jsonb, p_views jsonb,
  p_undo text default null, p_consumed uuid[] default '{}', p_pop bigint default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_combat public.live_combats;
begin
  select * into v_combat from public.live_combats where id = p_id for update;
  if v_combat.id is null or not (v_combat.world_id = any (public.my_gm_world_ids())) then
    raise exception 'Solo el GM lleva el combate' using errcode = '42501';
  end if;
  if v_combat.status = 'closed' or v_combat.version <> p_version then
    return null;
  end if;

  if p_undo is not null then
    insert into public.live_combat_undos (world_id, combat_id, label, state)
    values (v_combat.world_id, p_id, p_undo, v_combat.state);
    delete from public.live_combat_undos where id in (
      select u.id from public.live_combat_undos u where u.combat_id = p_id order by u.id desc offset 40);
  end if;
  if p_pop is not null then
    delete from public.live_combat_undos where combat_id = p_id and id >= p_pop;
  end if;
  update public.live_combats set state = p_state, status = p_status, version = version + 1 where id = p_id;
  if p_status = 'closed' then
    delete from public.live_combat_undos where combat_id = p_id;
  end if;
  delete from public.live_combat_inputs
  where playthrough_id = v_combat.playthrough_id and (id = any (p_consumed) or p_status <> 'active');
  perform public.live_combat_apply_views(v_combat.world_id, v_combat.playthrough_id, p_views);
  return p_version + 1;
end;
$$;

-- ---------------------------------------------------------------------------
-- El jugador manda algo. Nunca dice si «llegó a tiempo»: eso contaría de quién es el turno de verdad.
-- ---------------------------------------------------------------------------
-- DEFINER: `authenticated` no escribe la tabla; se comprueba que el personaje sea suyo y que vea una pelea.
create function public.send_combat_input(p_participation_id uuid, p_kind text, p_payload jsonb default '{}')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_view public.live_combat_views;
begin
  if p_participation_id = any (public.my_participation_ids()) then
    -- bloquea su fila: dos toques a la vez entran de a uno
    select * into v_view from public.live_combat_views
    where participation_id = p_participation_id and world_id = any (public.my_world_ids())
    for update;
  end if;
  if v_view.participation_id is null or v_view.view ->> 'state' is distinct from 'fight' then
    raise exception 'No estás en ninguna pelea' using errcode = '42501';
  end if;
  -- elegir de nuevo reemplaza lo que el GM todavía no leyó
  if p_kind in ('defend', 'tie', 'attack', 'again') then
    delete from public.live_combat_inputs where participation_id = p_participation_id and kind = p_kind;
  end if;
  -- tope: con la pantalla del GM cerrada no se junta una pila sin fin
  if (select count(*) from public.live_combat_inputs where participation_id = p_participation_id) >= 20 then
    return;
  end if;
  insert into public.live_combat_inputs (world_id, playthrough_id, participation_id, kind, payload)
  values (v_view.world_id, v_view.playthrough_id, p_participation_id, p_kind, coalesce(p_payload, '{}'));
end;
$$;

revoke execute on function public.live_combat_apply_views(uuid, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.start_live_combat(uuid, jsonb, jsonb) from public, anon;
revoke execute on function public.save_live_combat(uuid, integer, text, jsonb, jsonb, text, uuid[], bigint) from public, anon;
revoke execute on function public.send_combat_input(uuid, text, jsonb) from public, anon;
grant execute on function public.start_live_combat(uuid, jsonb, jsonb) to authenticated;
grant execute on function public.save_live_combat(uuid, integer, text, jsonb, jsonb, text, uuid[], bigint) to authenticated;
grant execute on function public.send_combat_input(uuid, text, jsonb) to authenticated;

comment on table public.live_combats is 'Combate en vivo: la pelea entera de una partida. Lee solo el GM.';
comment on table public.live_combat_undos is 'Combate en vivo: los últimos 40 estados, para «Deshacer». Lee solo el GM.';
comment on table public.live_combat_views is 'Combate en vivo: lo que ve cada jugador, ya recortado. Lee el dueño del personaje y el GM.';
comment on table public.live_combat_inputs is 'Combate en vivo: lo que mandan los jugadores, hasta que la pantalla del GM lo aplica.';
