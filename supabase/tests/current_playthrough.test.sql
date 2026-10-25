-- Tests pgTAP de F1.8: partida en curso del GM (HIER-09) y ajustes del mundo.
begin;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.current() returns uuid language sql as $$
  select current_playthrough_id from public.world_members
  where world_id = 'a0000000-0000-0000-0000-000000000000' and user_id = '11111111-1111-1111-1111-111111111111';
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111'),
  ('a9000000-0000-0000-0000-000000000000', 'Otro', 'otro-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte'),
  ('c9000000-0000-0000-0000-000000000000', 'a9000000-0000-0000-0000-000000000000', 'Ajena');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d9000000-0000-0000-0000-000000000000', 'a9000000-0000-0000-0000-000000000000', 'c9000000-0000-0000-0000-000000000000', 'De otro mundo');

-- ── Partida en curso ─────────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok(
  $$ select public.set_current_playthrough('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000') $$,
  'el GM elige su partida en curso'
);
select is(pg_temp.current(), 'd1000000-0000-0000-0000-000000000000'::uuid, 'queda guardada');
select throws_ok(
  $$ select public.set_current_playthrough('a0000000-0000-0000-0000-000000000000', 'd9000000-0000-0000-0000-000000000000') $$,
  '23503', null,
  'no puede elegir una partida de otro mundo'
);

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok(
  $$ select public.set_current_playthrough('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000') $$,
  '42501', null,
  'un jugador no elige partida en curso'
);
select is(pg_temp.current(), 'd1000000-0000-0000-0000-000000000000'::uuid,
  'la jugadora ve qué partida está en curso (las partidas no son secretas, W-06)');

-- ── Ajustes: lo que la jugadora no puede tocar ───────────────────────
update public.worlds set name = 'Hackeado' where id = 'a0000000-0000-0000-0000-000000000000';
update public.playthroughs set status = 'finished' where id = 'd1000000-0000-0000-0000-000000000000';
delete from public.world_members where world_id = 'a0000000-0000-0000-0000-000000000000';
select is(
  (select name || '/' || (select status::text from public.playthroughs where id = 'd1000000-0000-0000-0000-000000000000')
     || '/' || (select count(*) from public.world_members where world_id = 'a0000000-0000-0000-0000-000000000000')
   from public.worlds where id = 'a0000000-0000-0000-0000-000000000000'),
  'Eldoria/active/2',
  'la jugadora no puede renombrar el mundo, cambiar estados ni echar a nadie'
);

-- ── El GM quita a la jugadora; no puede quitarse a sí mismo ──────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
delete from public.world_members where world_id = 'a0000000-0000-0000-0000-000000000000';
select is(
  (select string_agg(role::text, ',') from public.world_members where world_id = 'a0000000-0000-0000-0000-000000000000'),
  'gm',
  'el GM quita a la jugadora, pero la fila del GM se queda'
);

-- ── Borrar la partida deja al GM sin partida en curso ────────────────
reset role;
delete from public.playthroughs where id = 'd1000000-0000-0000-0000-000000000000';
select is(pg_temp.current(), null, 'si se borra la partida, la partida en curso queda vacía');
select is(
  (select role::text from public.world_members
   where world_id = 'a0000000-0000-0000-0000-000000000000' and user_id = '11111111-1111-1111-1111-111111111111'),
  'gm',
  'y el GM sigue siendo GM del mundo'
);

select * from finish();
rollback;
