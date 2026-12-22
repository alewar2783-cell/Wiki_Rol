-- Tests pgTAP: quién puede crear mundos. Dueño (administrador), Dora (invitada por email), Zoe (nadie la habilitó).
begin;
select plan(19);

insert into auth.users (id, email, email_confirmed_at) values
  ('11111111-1111-1111-1111-111111111111', 'duena@test.local', now()),
  ('22222222-2222-2222-2222-222222222222', 'Dora@test.local', now()),
  ('33333333-3333-3333-3333-333333333333', 'zoe@test.local', now()),
  ('44444444-4444-4444-4444-444444444444', 'sinconfirmar@test.local', null);
insert into public.world_creators (user_id, is_admin) values ('11111111-1111-1111-1111-111111111111', true);

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.new_world(p_user uuid, p_slug text) returns text language sql as $$
  select format('insert into public.worlds (name, slug, owner_id) values (%L, %L, %L)', p_slug, p_slug, p_user);
$$;

-- ── Sin habilitar ──
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(public.can_create_worlds(), false, 'sin habilitar no puede');
select throws_ok(pg_temp.new_world('22222222-2222-2222-2222-222222222222', 'wc-dora-antes'), '42501', null,
  'y la base se lo impide, aunque saltee la pantalla');
select throws_ok($$ insert into public.world_creators (email) values ('dora@test.local') $$, '42501', null,
  'no se puede habilitar sola');
select is((select count(*)::int from public.world_creators), 0, 'ni ver la lista');

-- ── El administrador ──
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(public.is_app_admin(), true, 'el dueño administra');
select lives_ok(pg_temp.new_world('11111111-1111-1111-1111-111111111111', 'wc-duena'), 'y crea mundos');
select lives_ok($$ insert into public.world_creators (email) values ('dora@test.local'), ('sinconfirmar@test.local') $$,
  'habilita por email');
select throws_ok($$ insert into public.world_creators (email) values ('dora@test.local') $$, '23505', null,
  'una sola vez cada uno');
select throws_ok($$ insert into public.world_creators (email) values ('Dora@Test.local') $$, '23514', null,
  'siempre en minúsculas');
select throws_ok($$ insert into public.world_creators (user_id, is_admin) values ('33333333-3333-3333-3333-333333333333', true) $$,
  '42501', null, 'desde la app no se nombran administradores');
delete from public.world_creators where is_admin;
select is(public.is_app_admin(), true, 'ni se quitan');

-- ── La invitada ──
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(public.can_create_worlds(), true, 'habilitada puede, sin importar las mayúsculas del email');
select lives_ok(pg_temp.new_world('22222222-2222-2222-2222-222222222222', 'wc-dora'), 'y crea el suyo');
select throws_ok(pg_temp.new_world('33333333-3333-3333-3333-333333333333', 'wc-ajeno'), '42501', null,
  'pero no a nombre de otra persona');
select is(public.is_app_admin(), false, 'no administra');
select is((select count(*)::int from public.world_creators), 0, 'no ve quién más está habilitado');

select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is(public.can_create_worlds(), false, 'un email sin confirmar no alcanza');

-- ── Se la quita: su mundo sigue, no crea más ──
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
delete from public.world_creators where email = 'dora@test.local';
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok(pg_temp.new_world('22222222-2222-2222-2222-222222222222', 'wc-dora-dos'), '42501', null,
  'quitada, no crea otro');
select is((select count(*)::int from public.worlds where slug = 'wc-dora'), 1, 'y conserva el que tenía');

select * from finish();
rollback;
