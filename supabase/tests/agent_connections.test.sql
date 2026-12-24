-- Tests pgTAP: la llave de una IA conectada (T10a) solo sirve para las funciones de la lista, y se corta en el momento.
-- Lo que no pasa por la base (la cuenta, el servidor de archivos y el de avisos) se probó aparte: docs/PRUEBA-IA.md.
begin;
select plan(44);

insert into auth.users (id, email, email_confirmed_at) values
  ('11111111-1111-1111-1111-111111111111', 'gm-ia@test.local', now()),
  ('22222222-2222-2222-2222-222222222222', 'ana-ia@test.local', now()),
  ('33333333-3333-3333-3333-333333333333', 'fuera-ia@test.local', now());
insert into public.world_creators (user_id, is_admin) values ('11111111-1111-1111-1111-111111111111', true);
insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-4000-8000-000000000001', 'Mundo IA', 'mundo-ia', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id, role) values
  ('a0000000-0000-4000-8000-000000000001', '22222222-2222-2222-2222-222222222222', 'player');
insert into public.campaigns (id, world_id, name, position) values
  ('a0000000-0000-4000-8000-0000000000c1', 'a0000000-0000-4000-8000-000000000001', 'C', 'a0');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('a0000000-0000-4000-8000-0000000000d1', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-0000000000c1', 'P');
insert into public.roll_events (world_id, playthrough_id) values
  ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-0000000000d1');

-- Un pedido como llega de verdad: la persona (sin marca) o su IA (con `client_id`), y el portero antes que nada
create function pg_temp.act_as(p_user uuid, p_client text default null) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('app.request_checked', '', true),
         set_config('request.jwt.claims', (jsonb_build_object('sub', p_user, 'role', 'authenticated')
           || case when p_client is null then '{}' else jsonb_build_object('client_id', p_client) end)::text, true);
$$;
create function pg_temp.guard(p_path text) returns text language plpgsql as $$
begin
  perform set_config('request.path', p_path, true);
  perform public.check_ai_request();
  return 'pasa';
exception when others then
  return sqlstate || ' ' || sqlerrm;
end;
$$;
-- (la lista no la puede leer nadie desde afuera)
create function pg_temp.allowed() returns text[] language sql security definer as $$ select public.ai_allowed_functions() $$;
create function pg_temp.no() returns text language sql as $$ select '42501 AI_NOT_ALLOWED' $$;
create function pg_temp.connect(p_client text, p_days int default 30, p_propose boolean default false,
  p_world uuid default 'a0000000-0000-4000-8000-000000000001') returns text language sql as $$
  select format('select public.connect_agent(%L, %L, %L, %L, %L)', p_client, p_world, 'Claude', p_propose, p_days);
$$;

-- ── El portero está puesto y la lista es la acordada ──
select ok(
  (select 'pgrst.db_pre_request=public.check_ai_request' = any (setconfig) from pg_db_role_setting
   where setrole = 'authenticator'::regrole and setdatabase = 0),
  'PostgREST corre check_ai_request antes de cada pedido');
select is(public.ai_allowed_functions(), array['ai_connection_status', 'ai_search', 'ai_list_pages', 'ai_read_page', 'ai_collections',
  'ai_timelines', 'ai_quests', 'ai_rolls', 'ai_my_sheet', 'ai_my_journal', 'ai_propose_sheet', 'ai_propose_journal', 'ai_propose_wiki'],
  'la lista permitida: agregar una función es darle acceso a todas las IA. Revisar que lea solo de ai_world_id() y cambiar este test');

-- ── Conectar: solo la persona, en un mundo suyo, por 90 días como mucho ──
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok(pg_temp.connect('ia-ana'), '55000', 'AI_GUARD_MISSING', 'sin el portero no se conecta nada');
select is(pg_temp.guard('/rpc/connect_agent'), 'pasa', 'el portero deja pasar a la persona');
select throws_ok(pg_temp.connect('ia-ana', 0), '22023', 'BAD_DAYS', 'cero días no');
select throws_ok(pg_temp.connect('ia-ana', 91), '22023', 'BAD_DAYS', 'más de 90 días no');
select throws_ok(pg_temp.connect('ia-ana', 30, false, 'a0000000-0000-4000-8000-00000000dead'), 'P0002', 'WORLD_NOT_FOUND',
  'un mundo que no existe');
select lives_ok(pg_temp.connect('ia-ana', 90, true), 'Ana conecta la suya');
select is((select can_propose from public.my_agent_connections()), true, 'y la ve en su lista');
select throws_ok('select * from public.agent_connections', '42501', null, 'la tabla no se lee directo');
select throws_ok($$ insert into public.agent_connections (world_id, user_id, client_id, name, scopes, expires_at)
  values ('a0000000-0000-4000-8000-000000000001', '22222222-2222-2222-2222-222222222222', 'x', 'x', '{read}', now() + interval '1 day') $$,
  '42501', null, 'ni se escribe directo');

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.guard('/rpc/connect_agent'), 'pasa', 'alguien de afuera');
select throws_ok(pg_temp.connect('ia-fuera'), 'P0002', 'WORLD_NOT_FOUND',
  'un mundo ajeno responde igual que uno que no existe');
select is((select count(*)::int from public.my_agent_connections()), 0, 'no ve las conexiones de otros');

-- ── Con la llave de la IA: TODAS las funciones y TODAS las tablas ──
-- Se prueba con la IA del GM, que es quien más puede
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(pg_temp.guard('/rpc/connect_agent'), 'pasa', 'el GM');
select lives_ok(pg_temp.connect('ia-gm', 30, true), 'conecta la suya');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'ia-gm');
select cmp_ok((select count(*)::int from pg_proc where pronamespace = 'public'::regnamespace), '>', 400, 'hay funciones para recorrer');
select is(
  (select array_agg(distinct p.proname::text) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'graphql_public') and pg_temp.guard('/rpc/' || p.proname) = 'pasa'),
  (select array_agg(f order by f) from unnest(pg_temp.allowed()) f),
  'de todas las funciones que existen, solo pasan las de la lista');
select is(
  (select array_agg(c.relname::text) from pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f')
     and pg_temp.guard('/' || c.relname) <> pg_temp.no()),
  null, 'ninguna tabla ni vista: ni leer ni escribir');
select is(
  (select array_agg(p) from unnest(array['', '/', '/rpc', '/rpc/', '//rpc/ai_connection_status', '/rpc/ai_connection_status/',
     '/rpc/ai_connection_status/../pages', '/rpc/AI_CONNECTION_STATUS', '/ai_connection_status', '/pages?x=/rpc/ai_connection_status']) as p
   where pg_temp.guard(p) <> pg_temp.no()),
  null, 'ni una dirección parecida a la permitida');
select is(pg_temp.guard('/rpc/ai_connection_status'), 'pasa', 'lo permitido pasa');
select is(public.ai_connection_status() ->> 'world', 'Mundo IA', 'y dice a qué mundo está conectada');
-- Aunque el portero faltara, las funciones de las conexiones miran la marca por su cuenta
select throws_ok(pg_temp.connect('otra-ia'), '42501', 'NOT_ALLOWED', 'una IA no conecta otra IA');
select throws_ok($$ select public.disconnect_agent(gen_random_uuid()) $$, '42501', 'NOT_ALLOWED', 'ni desconecta');
select is((select count(*)::int from public.my_agent_connections()), 0, 'ni ve la lista');

-- ── Lo que no pasa por PostgREST ──
select is((select count(*)::int from public.roll_events), 0, 'la IA no recibe los avisos en vivo');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.roll_events where world_id = 'a0000000-0000-4000-8000-000000000001'), 1,
  'la persona sí');
reset role;
select is(
  (select array_agg(t.schemaname || '.' || t.tablename) from pg_publication_tables t
   where t.pubname = 'supabase_realtime' and not exists (
     select 1 from pg_policies p
     where p.schemaname = t.schemaname and p.tablename = t.tablename and p.permissive = 'RESTRICTIVE' and p.cmd = 'ALL'
       and p.qual like '%is_ai_request%' and p.with_check like '%is_ai_request%')),
  null, 'toda tabla que avisa en vivo tiene su regla no_ai');
select is(
  (select count(*)::int from pg_policies where schemaname = 'storage' and tablename = 'objects' and permissive = 'RESTRICTIVE'
     and cmd = 'ALL' and qual like '%is_ai_request%' and with_check like '%is_ai_request%'), 1, 'y los archivos también');

-- ── Una llave aprobada en Supabase pero sin conexión, o de otra IA ──
select pg_temp.act_as('22222222-2222-2222-2222-222222222222', 'nunca-conectada');
select is(pg_temp.guard('/rpc/ai_connection_status'), pg_temp.no(), 'sin conexión no pasa nada');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222', 'ia-gm');
select is(pg_temp.guard('/rpc/ai_connection_status'), pg_temp.no(), 'ni con la conexión de otra persona');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222', '');
select is(pg_temp.guard('/pages'), pg_temp.no(), 'una marca vacía también es una IA');

-- ── Cortar ──
reset role;
create temp table ids as select id, client_id from public.agent_connections;
grant select on ids to authenticated;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(public.disconnect_agent((select id from ids where client_id = 'ia-gm')), null, 'nadie corta la de otro');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(public.disconnect_agent((select id from ids where client_id = 'ia-gm')), 'ia-gm', 'el GM corta la suya');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'ia-gm');
select is(pg_temp.guard('/rpc/ai_connection_status'), pg_temp.no(), 'y no sirve desde el pedido siguiente');

-- ── Vencer ──
select pg_temp.act_as('22222222-2222-2222-2222-222222222222', 'ia-ana');
select is(pg_temp.guard('/rpc/ai_connection_status'), 'pasa', 'la de Ana sigue');
reset role;
select isnt((select last_used_at from public.agent_connections where client_id = 'ia-ana'), null, 'queda anotado cuándo se usó');
select is((select provolatile::text from pg_proc where oid = 'public.ai_connection_status()'::regprocedure), 'v',
  'no es «stable»: PostgREST la correría en solo lectura y no se anotaría el uso');
update public.agent_connections set created_at = now() - interval '10 days', expires_at = now() - interval '1 second'
where client_id = 'ia-ana';
select pg_temp.act_as('22222222-2222-2222-2222-222222222222', 'ia-ana');
select is(pg_temp.guard('/rpc/ai_connection_status'), pg_temp.no(), 'vencida no pasa');

-- ── Salir del mundo ──
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.guard('/rpc/connect_agent'), 'pasa', 'Ana vuelve a conectar');
select lives_ok(pg_temp.connect('ia-ana'), 'la misma IA: reemplaza la vencida');
reset role;
delete from public.world_members where user_id = '22222222-2222-2222-2222-222222222222';
insert into public.world_members (world_id, user_id, role) values
  ('a0000000-0000-4000-8000-000000000001', '22222222-2222-2222-2222-222222222222', 'player');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222', 'ia-ana');
select is(pg_temp.guard('/rpc/ai_connection_status'), pg_temp.no(), 'salir del mundo la corta, aunque después vuelva');
reset role;
select lives_ok($$ delete from public.worlds where id = 'a0000000-0000-4000-8000-000000000001' $$,
  'borrar el mundo se lleva las conexiones');
select is((select count(*)::int from public.agent_connections where client_id in ('ia-ana', 'ia-gm')), 0, 'y no queda ninguna');

select * from finish();
rollback;
