-- Tests pgTAP de las tiradas hechas sin internet (T6d, receive_offline_roll): la base comprueba la fórmula, los dados y la fecha,
-- pone ella la marca, no repite un envío, y una privada no se le nota a nadie más.
begin;
select plan(34);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.send(
  p_n int, p_expression text, p_dice jsonb, p_at timestamptz default now(), p_visibility public.roll_visibility default 'all',
  p_part uuid default 'f1000000-0000-0000-0000-000000000000'
) returns void language sql as $$
  select public.receive_offline_roll(('60000000-0000-4000-8000-' || lpad(p_n::text, 12, '0'))::uuid,
    p_part, p_at, p_expression, p_dice, '1d20 + @fuerza', 'Tirada ' || p_n, '[]', p_visibility);
$$;
-- El registro que ve el usuario actual: "etiqueta[visibilidad]", y «!» si lleva la marca
create function pg_temp.log() returns text language sql as $$
  select coalesce(string_agg(source_label || '[' || visibility || ']' || case when offline then '!' else '' end,
                             ',' order by created_at, id), '')
  from public.get_roll_log('a0000000-0000-0000-0000-000000000000');
$$;
create function pg_temp.notices() returns int language sql security definer as $$
  select count(*)::int from public.roll_events where world_id = 'a0000000-0000-0000-0000-000000000000';
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');
update public.world_members set active_participation_id = 'f1000000-0000-0000-0000-000000000000'
  where user_id = '22222222-2222-2222-2222-222222222222';
update public.world_members set active_participation_id = 'f2000000-0000-0000-0000-000000000000'
  where user_id = '33333333-3333-3333-3333-333333333333';
update public.world_members set current_playthrough_id = 'd1000000-0000-0000-0000-000000000000'
  where user_id = '11111111-1111-1111-1111-111111111111';
-- Una sesión de anteayer, ya terminada
insert into public.game_sessions (id, world_id, playthrough_id, number, title, started_at, ended_at, last_activity_at) values
  ('ab000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 1,
   'La cripta', now() - interval '50 hours', now() - interval '46 hours', now() - interval '46 hours');

-- ── La fórmula y los dados ──────────────────────────────────────────────
select is((select array_agg(f) from unnest(array[
    '1d20', 'D6', '2d20kh1 + 3', '4D6KL3', '-1d4 - -2', '2 × (1d6 + 1,5)', 'floor((1d8 - 10) / 2)', 'max(1d6, 2, 3) ^ 2',
    'if(1d20 >= 15, 2, 1)', '((1d6))', '1d20 + (-3)', 'round (1d6 ÷ 2)']) as f
  where not public.is_valid_roll(f, (case when f ilike '2d20%' then '[[1, 2]]' when f ilike '4d6%' then '[[1, 2, 3, 4]]' else '[[1]]' end)::jsonb)),
  null, 'acepta lo mismo que el motor de la app');
select is((select array_agg(f) from unnest(array[
    '', '1d20 +', '1d20 1', '(1d20', '1d20)', '1d20 + @fuerza', '1d20; drop', 'foo(1d20)', 'floor(1d20, 2)', 'if(1d20 > 1, 2)',
    '1d20 < 2 < 3', '#', '1d20 #', 'max()+1d20', '1d20kh2', '1d20kh0', '0d20', '1d1', '1d1001', '101d6', '1d20 ! 2', '1d20..2']) as f
  where public.is_valid_roll(f, '[[1]]')), null, 'rechaza lo que el motor no sabe leer, y los dados imposibles');
select ok(not public.is_valid_roll('1d20', '[[21]]'), 'un d20 no saca 21');
select ok(not public.is_valid_roll('1d20', '[[0]]'), 'ni 0');
select ok(not public.is_valid_roll('1d20', '[[2.5]]'), 'ni medio');
select ok(not public.is_valid_roll('1d20', '[["20"]]'), 'ni un texto');
select ok(not public.is_valid_roll('2d20', '[[20]]'), 'faltan dados');
select ok(not public.is_valid_roll('1d20', '[[20, 20]]'), 'sobran dados');
select ok(not public.is_valid_roll('1d20', '[[20], [3]]'), 'sobra un término');
select ok(not public.is_valid_roll('1d20', '[20]'), 'cada término es una lista');
select ok(not public.is_valid_roll('5 + 3', '[]'), 'sin dados no es una tirada');
select ok(not public.is_valid_roll('6' || repeat(' + 100d6', 6), '[]'), 'más de 500 dados, tampoco');

-- ── Ana manda lo suyo ───────────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok($$ select pg_temp.send(1, '1d20 + 3', '[[17]]', now() - interval '48 hours') $$, 'llega una tirada de anteayer');
select is(pg_temp.log(), 'Tirada 1[all]!', 'está en el registro, con la marca que puso la base');
select is((select created_at from public.get_roll_log('a0000000-0000-0000-0000-000000000000')), now() - interval '48 hours',
  'con su hora real');
select is((select session_title from public.get_roll_log('a0000000-0000-0000-0000-000000000000')), 'La cripta',
  'en la sesión que había a esa hora');
select lives_ok($$ select pg_temp.send(1, '1d20 + 3', '[[17]]', now() - interval '48 hours') $$, 'repetir el envío no es un error');
select is(pg_temp.log(), 'Tirada 1[all]!', 'y no crea otra');
select throws_ok($$ select pg_temp.send(2, '1d20', '[[21]]') $$, '22023', null, 'un resultado imposible se rechaza');
select throws_ok($$ select pg_temp.send(2, '1d20', '[[20]]', now() + interval '1 hour') $$, '22023', null, 'una fecha futura, también');
select throws_ok($$ select pg_temp.send(2, '1d20', '[[20]]', now() - interval '31 days') $$, '22023', null, 'y una de hace más de 30 días');
select lives_ok($$ select pg_temp.send(3, '1d20', '[[20]]', now() + interval '2 minutes') $$, 'un reloj 2 minutos adelantado se perdona');
select is((select max(created_at) from public.get_roll_log('a0000000-0000-0000-0000-000000000000')), now(), 'pero queda con la hora de ahora');
select is((select count(*)::int from public.game_sessions), 1, 'ninguna abre una sesión de juego');
select throws_ok($$ select pg_temp.send(4, '1d20', '[[20]]', now(), 'all', 'f2000000-0000-0000-0000-000000000000') $$, '42501', null,
  'no se tira con el personaje de otro');
select throws_ok($$ select pg_temp.send(4, '1d20', '[[20]]', now(), 'all', 'f9000000-0000-0000-0000-000000000000') $$, '42501', null,
  'y uno que no existe responde igual');
select throws_ok($$ insert into public.roll_log (world_id, playthrough_id, user_id, expression, dice)
  values ('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000',
          '22222222-2222-2222-2222-222222222222', '1d20', '[[20]]') $$, '42501', null, 'el registro sigue sin poder escribirse directo');

-- ── Una privada ─────────────────────────────────────────────────────────
create temp table before as select pg_temp.notices() as n;
select pg_temp.send(5, '1d20', '[[5]]', now() - interval '1 hour', 'private');
select pg_temp.send(6, '1d20', '[[6]]', now() - interval '30 minutes', 'gm');
select is(pg_temp.notices(), (select n from before), 'una privada no avisa a la partida que llegó algo');
select is(pg_temp.log(), 'Tirada 1[all]!,Tirada 5[private]!,Tirada 6[private]!,Tirada 3[all]!',
  'quien la tiró la ve; un jugador no hace secretas de GM: quedan privadas');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.log(), 'Tirada 1[all]!,Tirada 3[all]!', 'el compañero ve las de la partida, con la marca, y nada de las privadas');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(pg_temp.log(), 'Tirada 1[all]!,Tirada 5[private]!,Tirada 6[private]!,Tirada 3[all]!', 'el GM las ve todas');
select is((select public.get_session_report('ab000000-0000-0000-0000-000000000000') #>> '{rolls,0,offline}'), 'true',
  'y en el informe de la sesión también está la marca');

-- La IA conectada (T10b) también lee la marca
select pg_temp.as_admin();
insert into public.agent_connections (world_id, user_id, client_id, name, scopes, expires_at) values
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333', 'ia', 'Claude', '{read}', now() + interval '1 day');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb || '{"client_id": "ia"}')::text, true);
select is((select string_agg((r ->> 'label') || (r ->> 'offline'), ',') from jsonb_array_elements(public.ai_rolls() -> 'items') r),
  'Tirada 3true,Tirada 1true', 'la IA del compañero lee la marca, y nada de las privadas');

-- ── Ya no es del mundo ──────────────────────────────────────────────────
select pg_temp.as_admin();
delete from public.world_members where user_id = '22222222-2222-2222-2222-222222222222';
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select pg_temp.send(7, '1d20', '[[20]]') $$, '42501', null, 'quien ya no es del mundo no manda nada');

select * from finish();
rollback;
