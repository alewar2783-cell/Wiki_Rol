-- Tests pgTAP de F1.4: invitaciones, unirse a una partida y participación activa.
begin;
select plan(19);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}');
-- Estas personas pueden crear mundos (quién puede y quién no lo prueba world_creators.test.sql)
insert into public.world_creators (user_id, is_admin) select id, true from auth.users
on conflict do nothing;

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

-- El GM arma el mundo: una campaña con dos partidas, y una invitación para cada una
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into public.worlds (id, name, slug, owner_id)
  values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.campaigns (id, world_id, name)
  values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'Los Lobos'),
  ('d2222222-2222-2222-2222-222222222222', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'Solo de Ana');
insert into public.playthrough_invites (id, world_id, playthrough_id, code) values
  ('e1111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd1111111-1111-1111-1111-111111111111', 'LOBOS234'),
  ('e2222222-2222-2222-2222-222222222222', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'd2222222-2222-2222-2222-222222222222', 'SOLOANA5');

select matches(
  (select public.generate_invite_code()),
  '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$',
  'los códigos tienen 8 caracteres sin letras que se confunden'
);

select throws_ok(
  $$ select * from public.join_playthrough('LOBOS234', null, 'Yo') $$,
  '22023', null,
  'el GM no necesita usar una invitación de su propio mundo'
);

-- ── Ana todavía no es miembro ────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');

select is((select count(*)::int from public.playthrough_invites), 0, 'una jugadora no ve las invitaciones');
select is(
  (select playthrough_name from public.get_invite_preview('lobos234')),
  'Los Lobos',
  'con el código (en minúsculas también) se ve a qué partida invita'
);
select is(
  (select count(*)::int from public.get_invite_preview('NOEXISTE')),
  0,
  'un código inventado no muestra nada'
);

-- Ana entra a Los Lobos creando a Lyra
select is(
  (select world_slug from public.join_playthrough('LOBOS234', null, 'Lyra')),
  'eldoria-test',
  'Ana se une con un personaje nuevo'
);
select is((select count(*)::int from public.worlds), 1, 'ahora Ana ve el mundo');
select is(
  (select c.name from public.participations p join public.characters c on c.id = p.character_id
    where p.playthrough_id = 'd1111111-1111-1111-1111-111111111111'),
  'Lyra',
  'Lyra participa en Los Lobos'
);
select is(
  (select m.active_participation_id from public.world_members m
    where m.world_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and m.user_id = '22222222-2222-2222-2222-222222222222'),
  (select p.id from public.participations p where p.playthrough_id = 'd1111111-1111-1111-1111-111111111111'),
  'la primera participación queda como activa'
);

-- Ana entra a su partida en solitario con la MISMA Lyra (W-04)
select is(
  (select count(*)::int from public.join_playthrough(
     'SOLOANA5',
     (select id from public.characters where name = 'Lyra'),
     null)),
  1,
  'Ana entra a otra partida con el mismo personaje'
);
select is((select count(*)::int from public.characters where name = 'Lyra'), 1, 'no se duplicó el personaje');
select is((select count(*)::int from public.participations), 2, 'Lyra tiene dos participaciones');

select lives_ok(
  $$ select public.set_active_participation(
       (select id from public.participations where playthrough_id = 'd2222222-2222-2222-2222-222222222222')) $$,
  'Ana elige con qué participación está jugando'
);

-- ── Bruno intenta cosas que no debe ──────────────────────────────────
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok(
  $$ select * from public.join_playthrough('LOBOS234', (select '00000000-0000-0000-0000-000000000000'::uuid), null) $$,
  '42501', null,
  'no se puede entrar con un personaje ajeno'
);
select throws_ok(
  $$ select public.set_active_participation(
       (select id from public.participations where playthrough_id = 'd1111111-1111-1111-1111-111111111111')) $$,
  '42501', null,
  'no se puede activar la participación de otra persona'
);

-- El GM anula la invitación de Los Lobos
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.playthrough_invites set revoked_at = now() where code = 'LOBOS234';

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok(
  $$ select * from public.join_playthrough('LOBOS234', null, 'Tork') $$,
  'P0002', null,
  'una invitación anulada ya no sirve'
);
select is(
  (select count(*)::int from public.get_invite_preview('LOBOS234')),
  0,
  'una invitación anulada no muestra a qué partida invitaba'
);

-- ── Comprobaciones como administrador ────────────────────────────────
reset role;
select is(
  (select uses from public.playthrough_invites where code = 'LOBOS234'),
  1,
  'la invitación cuenta cuántas veces se usó'
);
select throws_ok(
  $$ update public.world_members set active_participation_id =
       (select id from public.participations where playthrough_id = 'd1111111-1111-1111-1111-111111111111')
     where user_id = '11111111-1111-1111-1111-111111111111' $$,
  '23514', null,
  'nadie puede tener como activa la participación de otro jugador'
);

select * from finish();
rollback;
