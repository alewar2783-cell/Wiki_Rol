-- Tests pgTAP de F1.1: mundos, miembros, campañas, partidas, personajes y participaciones.
-- Personas: gm (crea el mundo), ana (jugadora), bruno (no miembro, luego crea su propio mundo).
begin;
select plan(18);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}');
-- Estas personas pueden crear mundos (quién puede y quién no lo prueba world_creators.test.sql)
insert into public.world_creators (user_id, is_admin) select id, true from auth.users
on conflict do nothing;

-- Helpers para cambiar de persona dentro del test
create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

-- ── El GM crea un mundo ──────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');

select lives_ok(
  $$ insert into public.worlds (id, name, slug, owner_id)
     values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111') $$,
  'quien está habilitado puede crear un mundo'
);

select is(
  (select role::text from public.world_members
    where world_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and user_id = '11111111-1111-1111-1111-111111111111'),
  'gm',
  'el creador queda como GM automáticamente'
);

select throws_ok(
  $$ insert into public.worlds (name, slug, owner_id)
     values ('Robado', 'robado', '22222222-2222-2222-2222-222222222222') $$,
  '42501', null,
  'no se puede crear un mundo a nombre de otra persona'
);

-- ── Ana todavía no es miembro ────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.worlds), 0, 'un no miembro no ve el mundo');

-- ── El GM invita a Ana y arma la estructura ──────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');

select lives_ok(
  $$ insert into public.world_members (world_id, user_id, role)
     values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'player') $$,
  'el GM añade a Ana como jugadora'
);

select throws_ok(
  $$ insert into public.world_members (world_id, user_id, role)
     values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'gm') $$,
  '42501', null,
  'el GM no puede nombrar a otro GM (R-01)'
);

select lives_ok(
  $$ insert into public.campaigns (id, world_id, name)
       values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'La guerra del norte');
     insert into public.playthroughs (id, world_id, campaign_id, name)
       values ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
               'cccccccc-cccc-cccc-cccc-cccccccccccc', 'Los Lobos');
     insert into public.characters (id, world_id, name, player_user_id)
       values ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Lyra',
               '22222222-2222-2222-2222-222222222222');
     insert into public.participations (id, world_id, playthrough_id, character_id)
       values ('ffffffff-ffff-ffff-ffff-ffffffffffff', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
               'dddddddd-dddd-dddd-dddd-dddddddddddd', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee') $$,
  'el GM crea campaña, partida, personaje y participación'
);

-- ── Lo que ve y puede hacer Ana ──────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');

select is((select count(*)::int from public.worlds), 1, 'Ana ve el mundo');
select is(
  (select count(*)::int from public.campaigns) + (select count(*)::int from public.playthroughs)
    + (select count(*)::int from public.characters) + (select count(*)::int from public.participations),
  4,
  'Ana ve la campaña, la partida, el personaje y la participación (W-06)'
);
select is(
  public.my_participation_ids(),
  array['ffffffff-ffff-ffff-ffff-ffffffffffff']::uuid[],
  'my_participation_ids devuelve la participación de Ana'
);
select is((select count(*)::int from public.profiles), 2, 'Ana ve su perfil y el del GM (compañeros de mundo)');

select throws_ok(
  $$ insert into public.campaigns (world_id, name) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Pirata') $$,
  '42501', null,
  'Ana no puede crear campañas'
);

update public.worlds set name = 'Hackeado' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
update public.world_members set role = 'gm'
  where world_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and user_id = '22222222-2222-2222-2222-222222222222';

-- ── Bruno, que no es miembro ─────────────────────────────────────────
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(
  (select count(*)::int from public.worlds) + (select count(*)::int from public.campaigns)
    + (select count(*)::int from public.characters),
  0,
  'un no miembro no ve mundos, campañas ni personajes'
);
select is((select count(*)::int from public.profiles), 1, 'un no miembro solo ve su propio perfil');

-- Bruno crea su propio mundo con un personaje
insert into public.worlds (id, name, slug, owner_id)
  values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Arenas', 'arenas', '33333333-3333-3333-3333-333333333333');
insert into public.characters (id, world_id, name)
  values ('99999999-9999-9999-9999-999999999999', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Kael');

-- ── Comprobaciones como administrador (sin RLS) ──────────────────────
reset role;

select is(
  (select name from public.worlds where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  'Eldoria',
  'Ana no pudo cambiar el nombre del mundo'
);
select is(
  (select role::text from public.world_members
    where world_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and user_id = '22222222-2222-2222-2222-222222222222'),
  'player',
  'Ana no pudo convertirse en GM'
);

select throws_ok(
  $$ insert into public.participations (world_id, playthrough_id, character_id)
     values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'dddddddd-dddd-dddd-dddd-dddddddddddd',
             '99999999-9999-9999-9999-999999999999') $$,
  '23503', null,
  'no se puede meter en una partida un personaje de otro mundo'
);

select throws_ok(
  $$ insert into public.world_members (world_id, user_id, role)
     values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'gm') $$,
  '23505', null,
  'la base de datos impide un segundo GM en el mismo mundo'
);

select * from finish();
rollback;
