-- Tests pgTAP del retrato: cada jugador sube a su carpeta, y lo ven quienes corresponde.
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno). Carla es del mundo, pero juega otra partida.
begin;
select plan(17);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('55555555-5555-5555-5555-555555555555', 'carla@test.local', '{"full_name": "Carla"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.identity_module() returns uuid language sql security definer as $$
  select m.id from public.sheet_modules m join public.character_sheets s on s.id = m.sheet_id
  where s.participation_id = 'f1000000-0000-0000-0000-000000000000' and m.key = 'identidad';
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-portrait', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333'),
  ('a0000000-0000-0000-0000-000000000000', '55555555-5555-5555-5555-555555555555');
insert into public.campaigns (id, world_id, name)
  values ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Arena');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333'),
  ('e3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Zara', '55555555-5555-5555-5555-555555555555');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'),
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e3000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');

-- Una imagen del GM, que nadie más ve
insert into public.assets (id, world_id, storage_path, mime, size_bytes, uploaded_by) values
  ('ab000000-0000-0000-0000-000000000009', 'a0000000-0000-0000-0000-000000000000',
   'a0000000-0000-0000-0000-000000000000/secreto.webp', 'image/webp', 10, '11111111-1111-1111-1111-111111111111');

-- Ana sube a su carpeta
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('world-assets',
  'a0000000-0000-0000-0000-000000000000/portraits/22222222-2222-2222-2222-222222222222/uno.webp',
  '22222222-2222-2222-2222-222222222222') $$, 'Ana guarda el archivo en su carpeta');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('world-assets',
  'a0000000-0000-0000-0000-000000000000/portraits/33333333-3333-3333-3333-333333333333/otro.webp',
  '22222222-2222-2222-2222-222222222222') $$, '42501', null, 'no en la de Bruno');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('world-assets',
  'a0000000-0000-0000-0000-000000000000/portada.webp', '22222222-2222-2222-2222-222222222222') $$,
  '42501', null, 'ni entre las imágenes del mundo');
select lives_ok($$ insert into public.assets (id, world_id, storage_path, thumb_path, mime, size_bytes) values
  ('ab000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000',
   'a0000000-0000-0000-0000-000000000000/portraits/22222222-2222-2222-2222-222222222222/uno.webp',
   'a0000000-0000-0000-0000-000000000000/portraits/22222222-2222-2222-2222-222222222222/uno_thumb.webp',
   'image/webp', 10) $$, 'y registra la imagen');
select throws_ok($$ insert into public.assets (id, world_id, storage_path, mime, size_bytes) values
  ('ab000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000',
   'a0000000-0000-0000-0000-000000000000/portraits/33333333-3333-3333-3333-333333333333/otro.webp', 'image/webp', 10) $$,
  '42501', null, 'no registra una imagen en la carpeta de otro');
select ok(public.can_read_asset('ab000000-0000-0000-0000-000000000001'), 'lee lo que subió');

-- La pone de retrato
select throws_ok($$ select public.set_character_portrait('e1000000-0000-0000-0000-000000000000', 'ab000000-0000-0000-0000-000000000009') $$,
  '22023', null, 'no puede usar una imagen del GM');
select throws_ok($$ select public.set_character_portrait('e2000000-0000-0000-0000-000000000000', 'ab000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'no puede cambiar el retrato de otro personaje');
select lives_ok($$ select public.set_character_portrait('e1000000-0000-0000-0000-000000000000', 'ab000000-0000-0000-0000-000000000001') $$,
  'pone su retrato');

-- Quién lo ve
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select ok(not public.can_read_asset('ab000000-0000-0000-0000-000000000001'), 'Bruno no lo ve mientras la identidad es privada');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select ok(public.can_read_asset('ab000000-0000-0000-0000-000000000001'), 'el GM siempre');
select public.set_sheet_module_public(pg_temp.identity_module(), true);
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select ok(public.can_read_asset('ab000000-0000-0000-0000-000000000001'), 'con la identidad pública, Bruno lo ve');
select ok(public.can_read_world_object('a0000000-0000-0000-0000-000000000000/portraits/22222222-2222-2222-2222-222222222222/uno.webp'),
  'también el archivo');
select ok(not public.can_read_asset('ab000000-0000-0000-0000-000000000009'), 'pero no las imágenes del GM');
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select ok(not public.can_read_asset('ab000000-0000-0000-0000-000000000001'), 'Carla juega otra partida: no lo ve');

-- El GM puede ponerle retrato a cualquiera, y sacarlo
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.set_character_portrait('e1000000-0000-0000-0000-000000000000', 'ab000000-0000-0000-0000-000000000009') $$,
  'el GM usa una imagen suya');
select lives_ok($$ select public.set_character_portrait('e1000000-0000-0000-0000-000000000000', null) $$, 'y lo saca');

select * from finish();
rollback;
