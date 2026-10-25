-- Tests pgTAP de la tabla profiles (PERMISSIONS §9.1).
-- Se ejecutan con: pnpm db:test
begin;
select plan(6);

-- Dos usuarios de prueba (el trigger les crea el perfil)
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'ana@test.local', '{"full_name": "Ana"}'),
  ('22222222-2222-2222-2222-222222222222', 'bruno@test.local', '{}');

select is(
  (select count(*)::int from public.profiles
    where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')),
  2,
  'el trigger crea un perfil por cada usuario nuevo'
);

select is(
  (select display_name from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  'bruno',
  'sin nombre en Google, usa la parte del email antes de @'
);

-- Actuar como Ana
set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

select is((select count(*)::int from public.profiles), 1, 'Ana solo ve un perfil');
select is((select display_name from public.profiles), 'Ana', 'y es el suyo');

-- Ana intenta cambiar el perfil de Bruno: RLS lo ignora (0 filas)
update public.profiles set display_name = 'Hackeado'
  where id = '22222222-2222-2222-2222-222222222222';

reset role;
select is(
  (select display_name from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  'bruno',
  'Ana no puede cambiar el perfil de Bruno'
);

-- Alguien sin sesión no ve ningún perfil
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select is((select count(*)::int from public.profiles), 0, 'un visitante anónimo no ve perfiles');

select * from finish();
rollback;
