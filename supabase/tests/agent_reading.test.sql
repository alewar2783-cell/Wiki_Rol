-- Tests pgTAP: lo que lee la IA conectada (T10b). Usa el mundo de ejemplo (seed), que esconde textos «CANARIO-…» en todo lo que
-- Ana no debe ver: es el canario de la IA (PERMISSIONS §9.2). La IA pide TODO con TODOS los ids que existen.
begin;
select plan(38);

\set eldoria '''e1d00000-0000-4000-8000-000000000001'''
create temp table who as
  select split_part(email, '@', 1) as name, id from auth.users where email in ('gm@wiki.local', 'ana@wiki.local', 'bruno@wiki.local');
select is((select count(*)::int from who), 3, 'está el mundo de ejemplo');

-- Otro mundo de Ana, con un texto que no puede aparecer en la conexión con Eldoria
insert into public.world_creators (user_id, is_admin) select id, true from who where name = 'ana' on conflict do nothing;
insert into public.worlds (id, name, slug, owner_id)
  select 'a1b00000-0000-4000-8000-000000000001', 'Otro mundo', 'otro-mundo-ia', id from who where name = 'ana';
insert into public.pages (id, world_id, kind, title, visibility, position) values
  ('a1b00000-0000-4000-8000-000000000002', 'a1b00000-0000-4000-8000-000000000001', 'page', 'Vesna de OTROMUNDO', 'all', 'a0');
insert into public.calendars (id, world_id, name, epoch_day, config)
  select 'a1b00000-0000-4000-8000-000000000003', 'a1b00000-0000-4000-8000-000000000001', 'OTROMUNDO', 0, config
  from public.calendars where world_id = :eldoria limit 1;
insert into public.timelines (id, world_id, calendar_id, name, visibility, position) values
  ('a1b00000-0000-4000-8000-000000000004', 'a1b00000-0000-4000-8000-000000000001', 'a1b00000-0000-4000-8000-000000000003', 'OTROMUNDO', 'all', 'a0');

insert into public.agent_connections (world_id, user_id, client_id, name, scopes, expires_at)
  select :eldoria, id, 'ia', 'Claude', '{read}', now() + interval '1 day' from who;

-- Todos los ids que existen, los vea o no: con ellos la IA prueba suerte
create temp table ids as
  select 'page' as kind, id from public.pages
  union all select 'collection', id from public.collections
  union all select 'timeline', id from public.timelines
  union all select 'sheet', id from public.character_sheets;
create temp table read_by (name text, tool text, id uuid, answer jsonb);
grant all on ids, read_by, who to authenticated;

create function pg_temp.act_as(p_name text, p_client text default 'ia') returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', (jsonb_build_object('sub', (select id from who where name = p_name), 'role', 'authenticated')
           || case when p_client is null then '{}' else jsonb_build_object('client_id', p_client) end)::text, true);
$$;
-- Todo lo que se puede pedir, entero (siguiendo cada `next`)
create function pg_temp.read_all(p_name text) returns void language plpgsql as $$
declare
  c record;
  v_from int;
  v_answer jsonb;
begin
  for c in
    select 'ai_connection_status' as tool, null::uuid as id
    union all select unnest(array['ai_rolls', 'ai_quests', 'ai_my_journal', 'ai_list_pages', 'ai_collections', 'ai_timelines', 'ai_my_sheet']), null
    union all select t.tool, i.id from ids i join (values ('page', 'ai_read_page'), ('page', 'ai_list_pages'), ('collection', 'ai_collections'),
                                                          ('timeline', 'ai_timelines'), ('sheet', 'ai_my_sheet')) as t(kind, tool) using (kind)
  loop
    v_from := 0;
    while v_from is not null loop
      execute format('select public.%I(%s)', c.tool, concat_ws(', ',
        case when c.id is not null then quote_literal(c.id) || '::uuid'
             when c.tool in ('ai_list_pages', 'ai_collections', 'ai_timelines', 'ai_my_sheet') then 'null' end,
        case when c.tool not in ('ai_connection_status', 'ai_rolls') then v_from end)) into v_answer;
      insert into read_by values (p_name, c.tool, c.id, v_answer);
      v_from := (v_answer ->> 'next')::int;
    end loop;
  end loop;
  insert into read_by select p_name, 'ai_search', null, public.ai_search(q)
  from unnest(array['CANARIO', 'Vesna', 'OTROMUNDO', 'Tork', 'gremio', 'rey', 'diario', 'plata', 'secreto', 'a', '', '???']) as q;
end;
$$;
create function pg_temp.said(p_name text, p_text text) returns text language sql as $$
  select string_agg(distinct tool || ' ' || coalesce(id::text, ''), ', ') from read_by
  where name = p_name and answer::text ilike '%' || p_text || '%';
$$;

select pg_temp.act_as('ana'); select pg_temp.read_all('ana');
select pg_temp.act_as('bruno'); select pg_temp.read_all('bruno');
select pg_temp.act_as('gm'); select pg_temp.read_all('gm');
reset role;

-- ── El canario ──
select cmp_ok((select count(*)::int from read_by where name = 'ana'), '>', 300, 'la IA de Ana pidió todo');
select is(pg_temp.said('ana', 'CANARIO-'), null, 'y no le llegó ningún secreto');
select isnt(pg_temp.said('ana', 'voz de trueno'), null, 'lee lo que Ana ve');
select isnt(pg_temp.said('ana', 'Resistencia del Norte'), null, 'también lo revelado solo a su personaje');
select is(pg_temp.said('bruno', 'Resistencia del Norte'), null, 'que a la IA de Bruno no le llega');
select isnt(pg_temp.said('gm', 'CANARIO-'), null, 'la IA del GM lee los secretos (así lo decidió Tamara)');
select is(
  (select count(*)::int from read_by r where r.tool = 'ai_read_page' and r.answer is not null
     and not exists (select 1 from public.pages p where p.id = r.id and p.deleted_at is null and p.world_id = :eldoria)),
  0, 'nada de la papelera ni de otro mundo, tampoco al GM');

-- ── Un solo mundo ──
select is(pg_temp.said('ana', 'OTROMUNDO'), null, 'nada del otro mundo de la misma persona, ni con su id');

-- ── Lo oculto, lo ajeno y lo inexistente responden igual ──
select pg_temp.act_as('ana');
select is(public.ai_read_page('e1d00000-0000-4000-8000-000000000104'), null, 'una página oculta');
select is(public.ai_read_page('a1b00000-0000-4000-8000-000000000002'), null, 'una de otro mundo');
select is(public.ai_read_page('00000000-0000-4000-8000-00000000dead'), null, 'y una que no existe: la misma respuesta');
select is(public.ai_list_pages('e1d00000-0000-4000-8000-000000000111'), public.ai_list_pages('00000000-0000-4000-8000-00000000dead'),
  'una carpeta oculta y una que no existe');
select is(public.ai_timelines('a1b00000-0000-4000-8000-000000000004'), public.ai_timelines('00000000-0000-4000-8000-00000000dead'),
  'una línea de tiempo de otro mundo y una que no existe');
select is(public.ai_search('CANARIO'), public.ai_search('noexistexyz'), 'buscar algo oculto y algo que no existe');
select is((select count(*)::int from jsonb_array_elements(public.ai_rolls() -> 'items') r where r ->> 'expression' is null), 0,
  'una tirada secreta del GM ni se nombra');

-- ── Los diarios de los demás ──
select isnt((select title from public.pages where id = 'e1d00000-0000-4000-8000-000000000132'), null,
  'Ana ve en la web la sección que Bruno comparte con ella');
select is(public.ai_read_page('e1d00000-0000-4000-8000-000000000132'), null, 'su IA no la lee');
select is((select count(*)::int from public.ai_pages() a where a.journal_participation_id is not null
           and a.journal_participation_id <> all (public.my_participation_ids())), 0, 'ni ninguna otra');
select pg_temp.act_as('bruno');
select isnt(public.ai_read_page('e1d00000-0000-4000-8000-000000000132'), null, 'la IA de Bruno sí: es su diario');
select cmp_ok(jsonb_array_length(public.ai_my_journal() -> 'items'), '>', 0, 'y lo encuentra en «mi diario»');
select pg_temp.act_as('gm');
select is(public.ai_read_page('e1d00000-0000-4000-8000-000000000132'), null, 'la del GM tampoco lee los diarios de los jugadores');
select is(public.ai_my_sheet(), '{"sheets": []}', 'ni tiene ficha propia');

-- ── Una persona (sin la marca de IA) no saca nada por acá ──
select pg_temp.act_as('ana', null);
select is(public.ai_world_id(), null, 'sin conexión no hay mundo');
select is(public.ai_read_page('e1d00000-0000-4000-8000-000000000115'), null, 'ni páginas');

-- ── El interruptor de los secretos del GM ──
reset role;
create or replace function public.ai_gm_reads_secrets() returns boolean language sql stable set search_path = '' as 'select false';
update read_by set name = 'gm con secretos' where name = 'gm';
select pg_temp.act_as('gm'); select pg_temp.read_all('gm');
reset role;
select is(pg_temp.said('gm', 'CANARIO-'), null, 'apagado, a la IA del GM no le llega ningún secreto');
select isnt(pg_temp.said('gm', 'Puerto Niebla'), null, 'pero sigue leyendo lo que ven todos');
select pg_temp.act_as('gm', null);
select is((select count(*)::int from public.pages where id = 'e1d00000-0000-4000-8000-000000000104'), 1, 'y al GM en la web no le cambia nada');
reset role;
create or replace function public.ai_gm_reads_secrets() returns boolean language sql stable set search_path = '' as 'select true';

-- ── Con los permisos de la persona, y contadas ──
select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname = any (public.ai_allowed_functions()) and p.prosecdef),
  array['ai_connection_status', 'ai_propose_journal', 'ai_propose_sheet'],
  'toda herramienta que lee corre con la RLS de la persona (security invoker); las que proponen guardan en una tabla cerrada');
select is(
  (select array_agg(p.proname::text) from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname = any (public.ai_allowed_functions()) and p.provolatile <> 'v'),
  null, 'ninguna es «stable»: PostgREST la correría en solo lectura y el pedido no se podría contar');

-- ── Topes ──
create function pg_temp.guard() returns text language plpgsql as $$
begin
  perform set_config('request.path', '/rpc/ai_rolls', true);
  perform public.check_ai_request();
  return 'pasa';
exception when others then
  return sqlstate || ' ' || sqlerrm;
end;
$$;
select pg_temp.act_as('ana');
select is((select count(*)::int from generate_series(1, 60) where pg_temp.guard() = 'pasa'), 60, '60 pedidos en un minuto pasan');
select is(pg_temp.guard(), 'PT429 AI_TOO_FAST', 'el 61 no');
reset role;
update public.agent_connections set minute_started_at = now() - interval '61 seconds', conversation_requests = 299
where client_id = 'ia' and user_id = (select id from who where name = 'ana');
select pg_temp.act_as('ana');
select is(pg_temp.guard(), 'pasa', 'al minuto siguiente, sí');
select is(pg_temp.guard(), 'PT429 AI_CONVERSATION_LIMIT', 'hasta 300 seguidos');
reset role;
update public.agent_connections set last_used_at = now() - interval '31 minutes'
where client_id = 'ia' and user_id = (select id from who where name = 'ana');
select pg_temp.act_as('ana');
select is(pg_temp.guard(), 'pasa', 'después de media hora de pausa empieza otra conversación');

-- ── El tamaño ──
select cmp_ok((select max(length(answer::text)) from read_by where tool <> 'ai_my_sheet'), '<', 70000, 'ninguna respuesta es enorme');
select is(public.ai_slice(jsonb_build_array(repeat('x', 70000), 'dos'), 0), '{"items": [{"too_long": true}], "next": 1}',
  'algo demasiado largo se avisa, y se puede seguir con lo demás');
select is(public.ai_slice('["uno", "dos"]', 1), '{"items": ["dos"], "next": null}', 'seguir desde donde quedó');

select * from finish();
rollback;
