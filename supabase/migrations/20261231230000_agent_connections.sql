-- T10a: conectar la IA de cada uno (docs/PLAN-IA.md, PERMISSIONS §5.1).
-- La llave que recibe una IA es una llave de Supabase con la identidad de quien la conectó y una marca propia (`client_id`).
-- Acá se decide qué puede hacer esa llave: SOLO las funciones de `ai_allowed_functions()`, con una conexión vigente.

-- ---------------------------------------------------------------------------
-- 1. ¿Este pedido lo hace una IA?
-- ---------------------------------------------------------------------------
create function public.is_ai_request()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ? 'client_id', false);
$$;
revoke execute on function public.is_ai_request() from public;
grant execute on function public.is_ai_request() to anon, authenticated, service_role;

-- La lista de lo permitido. Agregar una función acá es darle acceso a TODAS las IA conectadas: esa función tiene que
-- mirar `ai_connection()` (mundo y permisos), y el test `agent_connections.test.sql` obliga a decidirlo a propósito.
create function public.ai_allowed_functions()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['ai_connection_status'];
$$;
revoke execute on function public.ai_allowed_functions() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Las conexiones. Sin permisos directos: se leen y se tocan solo con las funciones de abajo.
--    No se guarda ninguna llave: las da y las guarda (con hash) Supabase Auth.
-- ---------------------------------------------------------------------------
create table public.agent_connections (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references public.worlds (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  client_id text not null check (char_length(client_id) between 1 and 200),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  scopes text[] not null check (
    scopes <@ array['read', 'propose_sheet', 'propose_journal', 'propose_wiki'] and 'read' = any (scopes)
  ),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_used_at timestamptz,
  revoked_at timestamptz,
  check (expires_at > created_at and expires_at <= created_at + interval '90 days')
);
create unique index agent_connections_active on public.agent_connections (user_id, client_id) where revoked_at is null;
create index agent_connections_world on public.agent_connections (world_id);
alter table public.agent_connections enable row level security;
revoke all on public.agent_connections from public, anon, authenticated;

-- La conexión vigente de la IA que hace este pedido (o nada): ni cortada, ni vencida, ni de un mundo que ya no es suyo.
create function public.ai_connection()
returns public.agent_connections
language sql
stable
security definer
set search_path = ''
as $$
  select c.*
  from public.agent_connections c
  where public.is_ai_request()
    and c.user_id = (select auth.uid())
    and c.client_id = (select auth.jwt() ->> 'client_id')
    and c.revoked_at is null
    and c.expires_at > now()
    and c.world_id = any (public.my_world_ids());
$$;
revoke execute on function public.ai_connection() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. El portero: PostgREST lo corre antes de CADA pedido a la base (`pgrst.db_pre_request`).
-- ---------------------------------------------------------------------------
create function public.check_ai_request()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_path text := current_setting('request.path', true);
  v_connection uuid;
begin
  -- Prueba de que el portero corrió en este pedido: sin ella no se conecta ninguna IA
  perform set_config('app.request_checked', '1', true);
  if not public.is_ai_request() then
    return;
  end if;
  if v_path = any (select unnest(array['/rpc/' || f, 'rpc/' || f]) from unnest(public.ai_allowed_functions()) as f) then
    v_connection := (public.ai_connection()).id;
  end if;
  -- Una sola respuesta para todo: no permitido, cortada, vencida o inexistente
  if v_connection is null then
    raise insufficient_privilege using message = 'AI_NOT_ALLOWED';
  end if;
  -- Un pedido GET es de solo lectura: ahí no se puede anotar
  if current_setting('transaction_read_only') = 'off' then
    update public.agent_connections c set last_used_at = now()
    where c.id = v_connection and (c.last_used_at is null or c.last_used_at < now() - interval '1 minute');
  end if;
end;
$$;
revoke execute on function public.check_ai_request() from public;
grant execute on function public.check_ai_request() to anon, authenticated, service_role;

alter role authenticator set pgrst.db_pre_request = 'public.check_ai_request';
notify pgrst, 'reload config';

-- ---------------------------------------------------------------------------
-- 4. Lo que no pasa por PostgREST: archivos (Storage) y avisos en vivo (Realtime). Reglas restrictivas: se suman a las que ya hay.
--    Una tabla nueva en `supabase_realtime` necesita la suya (lo controla el test).
-- ---------------------------------------------------------------------------
create policy no_ai on storage.objects as restrictive for all to authenticated
  using ((select not public.is_ai_request())) with check ((select not public.is_ai_request()));

do $$
declare
  t text;
begin
  foreach t in array array['roll_events', 'sheet_events', 'map_fog_events', 'dungeon_events', 'live_combat_views',
                           'live_combat_inputs', 'roulette_states', 'roulette_views'] loop
    execute format(
      'create policy no_ai on public.%I as restrictive for all to authenticated
         using ((select not public.is_ai_request())) with check ((select not public.is_ai_request()))', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Conectar, ver y desconectar: solo la persona, desde la web.
-- ---------------------------------------------------------------------------
-- Autorizar una IA en UN mundo. Si esa misma IA ya tenía una conexión, la reemplaza.
create function public.connect_agent(
  p_client_id text, p_world_id uuid, p_name text, p_propose boolean default false, p_days int default 30
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
begin
  if v_user is null or public.is_ai_request() then
    raise insufficient_privilege using message = 'NOT_ALLOWED';
  end if;
  -- Sin el portero, la llave de la IA podría escribir como la persona: no se conecta nada
  if current_setting('app.request_checked', true) is distinct from '1' then
    raise object_not_in_prerequisite_state using message = 'AI_GUARD_MISSING';
  end if;
  if not coalesce(p_world_id = any (public.my_world_ids()), false) then
    raise no_data_found using message = 'WORLD_NOT_FOUND';
  end if;
  if p_days is null or p_days not between 1 and 90 then
    raise invalid_parameter_value using message = 'BAD_DAYS';
  end if;

  update public.agent_connections c set revoked_at = now()
  where c.user_id = v_user and c.client_id = p_client_id and c.revoked_at is null;
  if (select count(*) from public.agent_connections c
      where c.user_id = v_user and c.revoked_at is null and c.expires_at > now()) >= 10 then
    raise program_limit_exceeded using message = 'TOO_MANY_CONNECTIONS';
  end if;

  insert into public.agent_connections (world_id, user_id, client_id, name, scopes, expires_at)
  values (
    p_world_id, v_user, p_client_id, btrim(p_name),
    case
      when not coalesce(p_propose, false) then array['read']
      when p_world_id = any (public.my_gm_world_ids()) then array['read', 'propose_wiki']
      else array['read', 'propose_sheet', 'propose_journal']
    end,
    now() + make_interval(days => p_days)
  )
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.connect_agent(text, uuid, text, boolean, int) from public, anon;
grant execute on function public.connect_agent(text, uuid, text, boolean, int) to authenticated;

-- Mis conexiones sin cortar, también las vencidas (para poder volver a conectar o sacarlas de la lista).
create function public.my_agent_connections()
returns table (
  id uuid, client_id text, name text, world_name text, can_propose boolean, is_gm boolean,
  created_at timestamptz, expires_at timestamptz, last_used_at timestamptz, expired boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.client_id, c.name, w.name, cardinality(c.scopes) > 1, w.id = any (public.my_gm_world_ids()),
         c.created_at, c.expires_at, c.last_used_at, c.expires_at <= now()
  from public.agent_connections c
  join public.worlds w on w.id = c.world_id
  where not public.is_ai_request()
    and c.user_id = (select auth.uid())
    and c.revoked_at is null
    and c.world_id = any (public.my_world_ids())
  order by c.created_at desc;
$$;
revoke execute on function public.my_agent_connections() from public, anon;
grant execute on function public.my_agent_connections() to authenticated;

-- Cortar una conexión propia: vale desde el pedido siguiente. Devuelve de qué IA era, para borrar también su permiso en
-- Supabase Auth. Ajena, inexistente o ya cortada: nulo.
create function public.disconnect_agent(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client text;
begin
  if (select auth.uid()) is null or public.is_ai_request() then
    raise insufficient_privilege using message = 'NOT_ALLOWED';
  end if;
  update public.agent_connections c set revoked_at = now()
  where c.id = p_id and c.user_id = (select auth.uid()) and c.revoked_at is null
  returning c.client_id into v_client;
  return v_client;
end;
$$;
revoke execute on function public.disconnect_agent(uuid) from public, anon;
grant execute on function public.disconnect_agent(uuid) to authenticated;

-- Salir del mundo (o que el GM saque a alguien) corta sus conexiones para siempre: volver a entrar no las revive.
create function public.revoke_agents_on_leave()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.agent_connections c set revoked_at = now()
  where c.world_id = old.world_id and c.user_id = old.user_id and c.revoked_at is null;
  return null;
end;
$$;
revoke execute on function public.revoke_agents_on_leave() from public, anon, authenticated;
create trigger revoke_agents_on_leave after delete on public.world_members
  for each row execute function public.revoke_agents_on_leave();

-- ---------------------------------------------------------------------------
-- 6. Lo único que una IA puede pedir en la T10a: cómo está su propia conexión.
-- ---------------------------------------------------------------------------
create function public.ai_connection_status()
returns jsonb
language plpgsql
volatile -- PostgREST corre las «stable» en solo lectura, y ahí el portero no podría anotar el uso
security definer
set search_path = ''
as $$
declare
  c public.agent_connections := public.ai_connection();
begin
  if c.id is null then
    raise insufficient_privilege using message = 'AI_NOT_ALLOWED';
  end if;
  return jsonb_build_object(
    'connection', c.name,
    'world', (select w.name from public.worlds w where w.id = c.world_id),
    'can_propose', cardinality(c.scopes) > 1,
    'expires_at', c.expires_at
  );
end;
$$;
revoke execute on function public.ai_connection_status() from public, anon;
grant execute on function public.ai_connection_status() to authenticated;
