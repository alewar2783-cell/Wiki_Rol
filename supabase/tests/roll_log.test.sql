-- Tests pgTAP de F5.3: tiradas en el servidor (DICE-05) y registro de la partida (LOG-01, LOG-02).
--
-- Campaña Norte → partida Los Lobos (Lyra de Ana, Tork de Bruno); partida Arena (Zara de Carla).
begin;
select plan(26);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'intruso@test.local', '{"full_name": "Intruso"}'),
  ('55555555-5555-5555-5555-555555555555', 'carla@test.local', '{"full_name": "Carla"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
-- El registro que ve el usuario actual, en orden de tirada: "etiqueta[visibilidad]"
create function pg_temp.log(p_as uuid default null) returns text language sql as $$
  select coalesce(string_agg(coalesce(source_label, case when secret then '(secreta)' end) || '[' || visibility || ']',
                             ',' order by created_at, id), '')
  from public.get_roll_log('a0000000-0000-0000-0000-000000000000', null, 50, p_as);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333'),
  ('a0000000-0000-0000-0000-000000000000', '55555555-5555-5555-5555-555555555555');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Arena');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333'),
  ('e4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Zara', '55555555-5555-5555-5555-555555555555');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'),
  ('f5000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd3000000-0000-0000-0000-000000000000', 'e4000000-0000-0000-0000-000000000000');
update public.world_members set active_participation_id = 'f1000000-0000-0000-0000-000000000000'
  where user_id = '22222222-2222-2222-2222-222222222222';
update public.world_members set active_participation_id = 'f2000000-0000-0000-0000-000000000000'
  where user_id = '33333333-3333-3333-3333-333333333333';
update public.world_members set active_participation_id = 'f5000000-0000-0000-0000-000000000000'
  where user_id = '55555555-5555-5555-5555-555555555555';

-- ── El azar ───────────────────────────────────────────────────────────
create temp table d2 as select public.random_die(2) as v from generate_series(1, 200);
select is((select array_agg(distinct v order by v) from d2), '{1,2}'::int[],
  'un d2 da 1 y 2 (y nada más) en 200 tiradas');
create temp table d1000 as select public.random_die(1000) as v from generate_series(1, 500);
select ok((select min(v) >= 1 and max(v) <= 1000 and count(distinct v) > 300 from d1000),
  'un d1000 se queda entre 1 y 1000 y varía');
select is((select array_agg(count || 'd' || sides order by ord) from public.dice_terms('2d20kh1 + d6 - round(3D8 / 2) + 4')),
  '{2d20,1d6,3d8}'::text[], 'dice_terms lee los dados en orden, como el motor de la app');
select is((select count(*)::int from public.dice_terms('@d20 + max(1, 2)')), 0,
  'una variable o una función no son dados');

-- ── Ana tira ──────────────────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
create temp table ana_roll as
  select public.roll_dice('a0000000-0000-0000-0000-000000000000', '2d20kh1 + 3', '2d20kh1 + @fuerza',
                          'Ataque', '[{"op": "adv", "value": 1}]') as r;
select ok((select jsonb_array_length(r -> 'dice') = 1 and jsonb_array_length(r -> 'dice' -> 0) = 2
                  and (r -> 'dice' -> 0 ->> 0)::int between 1 and 20 from ana_roll),
  'roll_dice tira los dados de la fórmula y los devuelve');
select is(pg_temp.log(), 'Ataque[all]', 'Ana ve su tirada en el registro de Los Lobos');
select is((select character_name || ' / ' || player_name || ' / ' || mine from public.get_roll_log('a0000000-0000-0000-0000-000000000000')),
  'Lyra / Ana / true', 'con su personaje y su nombre');
select throws_ok($$ select public.roll_dice('a0000000-0000-0000-0000-000000000000', '0d6') $$,
  '22023', null, '0 dados no se pueden tirar');
select throws_ok($$ select public.roll_dice('a0000000-0000-0000-0000-000000000000', '1d1') $$,
  '22023', null, 'un dado de 1 cara tampoco');
select throws_ok($$ select public.roll_dice('a0000000-0000-0000-0000-000000000000', '100d6 + 100d6 + 100d6 + 100d6 + 100d6 + 1d6') $$,
  '22023', null, 'más de 500 dados en una tirada, tampoco');
select throws_ok($$
  insert into public.roll_log (world_id, playthrough_id, user_id, expression, dice)
  values ('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000',
          '22222222-2222-2222-2222-222222222222', '1d20', '[[20]]')
$$, '42501', null, 'nadie puede apuntar una tirada inventada (sin INSERT)');
select throws_ok($$ select * from public.roll_log $$, '42501', null, 'ni leer la tabla directamente');
select is((select count(*)::int from public.roll_events), 1, 'Ana ve el aviso de tiempo real de su partida');

-- Una tirada que pide ser "secreta de GM" se queda en privada (Ana + GM)
select public.roll_dice('a0000000-0000-0000-0000-000000000000', '1d20', null, 'Sigilo', '[]', null, 'gm');
select is(pg_temp.log(), 'Ataque[all],Sigilo[private]', 'un jugador no puede tirar en secreto de GM: queda privada');

-- ── El GM ─────────────────────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.roll_dice('a0000000-0000-0000-0000-000000000000', '1d20') $$,
  'P0001', 'no_playthrough', 'sin partida en curso, el GM no puede tirar');
update public.world_members set current_playthrough_id = 'd1000000-0000-0000-0000-000000000000'
  where user_id = '11111111-1111-1111-1111-111111111111';
select lives_ok($$
  select public.roll_dice('a0000000-0000-0000-0000-000000000000', '1d20 + 5', null, 'Emboscada CANARIO', '[]', null, 'gm')
$$, 'con Los Lobos en curso, el GM tira en secreto');
select is(pg_temp.log(), 'Ataque[all],Sigilo[private],Emboscada CANARIO[gm]', 'el GM lo ve todo');

-- ── Bruno (Tork, Los Lobos) ───────────────────────────────────────────
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.log(), 'Ataque[all],(secreta)[gm]',
  'Bruno ve la tirada de Ana y "el GM tiró en secreto"; no la privada de Ana');
select is((select count(*)::int from public.get_roll_log('a0000000-0000-0000-0000-000000000000')
           where secret and (expression is not null or dice is not null or modifiers is not null)),
  0, 'de la secreta no le llega ni la fórmula ni los dados');
select public.roll_dice('a0000000-0000-0000-0000-000000000000', '1d6', null, 'Engaño', '[]', null, 'private');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.log(), 'Ataque[all],Sigilo[private],(secreta)[gm]', 'Ana no ve la tirada privada de Bruno');

-- ── Otras partidas y gente de fuera ───────────────────────────────────
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select is(pg_temp.log(), '', 'Carla (Arena) no ve el registro de Los Lobos');
select is((select count(*)::int from public.roll_events), 0, 'ni sus avisos de tiempo real');
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select throws_ok($$ select public.roll_dice('a0000000-0000-0000-0000-000000000000', '1d20') $$,
  '42501', null, 'alguien de fuera del mundo no puede tirar');
select is(pg_temp.log(), '', 'ni leer el registro');

-- ── "Ver como…" (ROLE-08) ─────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(pg_temp.log('f2000000-0000-0000-0000-000000000000'), 'Ataque[all],(secreta)[gm],Engaño[private]',
  'el GM viendo como Tork ve lo mismo que Bruno');
select is(pg_temp.log(), 'Ataque[all],Sigilo[private],Emboscada CANARIO[gm],Engaño[private]',
  'y al dejar de ver como, vuelve a verlo todo');

select * from finish();
rollback;
