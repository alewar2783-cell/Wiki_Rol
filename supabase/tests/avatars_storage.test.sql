-- Tests pgTAP del bucket "avatars" (PERMISSIONS §6).
begin;
select plan(6);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'ana@test.local', '{"full_name": "Ana"}'),
  ('22222222-2222-2222-2222-222222222222', 'bruno@test.local', '{"full_name": "Bruno"}');

select is(
  (select public from storage.buckets where id = 'avatars'),
  false,
  'el bucket avatars es privado'
);

-- Actuar como Ana
set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('avatars', '11111111-1111-1111-1111-111111111111/avatar.webp', '11111111-1111-1111-1111-111111111111') $$,
  'Ana puede subir a su carpeta'
);

select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('avatars', '22222222-2222-2222-2222-222222222222/avatar.webp', '11111111-1111-1111-1111-111111111111') $$,
  '42501',
  null,
  'Ana NO puede subir a la carpeta de Bruno'
);

select is(
  (select count(*)::int from storage.objects where bucket_id = 'avatars'),
  1,
  'Ana ve su propia foto'
);

-- Actuar como Bruno
set local request.jwt.claims = '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';

select is(
  (select count(*)::int from storage.objects where bucket_id = 'avatars'),
  0,
  'Bruno NO ve la foto de Ana'
);

-- Un visitante sin sesión no ve nada
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select is(
  (select count(*)::int from storage.objects where bucket_id = 'avatars'),
  0,
  'un visitante anónimo no ve fotos'
);

select * from finish();
rollback;
