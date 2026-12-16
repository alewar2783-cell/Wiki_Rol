-- Borrar una campaña, partida, personaje o participación que está nombrada en una audiencia
-- "custom" no debe fallar (antes: 23514). El id borrado sale de la audiencia, y nadie ve de más.
begin;
select plan(14);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('44444444-4444-4444-4444-444444444444', 'carla@test.local', '{"full_name": "Carla"}');
insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-ad', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '44444444-4444-4444-4444-444444444444');
insert into public.campaigns (id, world_id, name)
  values ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Cuervos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Cira', '44444444-4444-4444-4444-444444444444');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e4000000-0000-0000-0000-000000000000');
insert into public.calendars (id, world_id, name, config) values
  ('ca000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Eldorio', '{}');
insert into public.timelines (id, world_id, calendar_id, name, visibility)
  values ('b1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'ca000000-0000-0000-0000-000000000000', 'Historia', 'all');
insert into public.timeline_lanes (id, world_id, timeline_id, name, color, position)
  values ('b2000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', 'Norte', 'azul', 'a0');

-- Un objeto de cada tipo, nombrando a Los Lobos (d1) y a Los Cuervos (d2)
insert into public.pages (id, world_id, title, visibility, visible_to) values
  ('f9000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'P-partida', 'custom',
   array['d1000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000']::uuid[]),
  ('f9000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'P-particip', 'custom',
   array['f1000000-0000-0000-0000-000000000000', 'f4000000-0000-0000-0000-000000000000']::uuid[]),
  ('f9000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', 'P-personaje', 'custom',
   array['e1000000-0000-0000-0000-000000000000', 'e4000000-0000-0000-0000-000000000000']::uuid[]),
  ('f9000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000000', 'P-campania', 'custom',
   array['c1000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000']::uuid[]);
insert into public.timelines (id, world_id, calendar_id, name, visibility, visible_to) values
  ('b1000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'ca000000-0000-0000-0000-000000000000', 'L-custom', 'custom',
   array['d1000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000']::uuid[]);
insert into public.timeline_events (id, world_id, timeline_id, lane_id, title, start_day, precision, visibility, visible_to) values
  ('b3000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001',
   'b2000000-0000-0000-0000-000000000001', 'E-custom', 1, 'day', 'custom',
   array['d1000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000']::uuid[]);

-- 1) Borrar la participación de Ana
select lives_ok($$ delete from public.participations where id = 'f1000000-0000-0000-0000-000000000000' $$,
  'borrar una participación nombrada en audiencias no falla');
select is((select visible_to from public.pages where title = 'P-particip'),
  array['f4000000-0000-0000-0000-000000000000']::uuid[], 'la página sigue solo con la otra participación');

-- 2) Borrar el personaje de Carla (su participación cae en cascada)
select lives_ok($$ delete from public.characters where id = 'e4000000-0000-0000-0000-000000000000' $$,
  'borrar un personaje nombrado en audiencias no falla');
select is((select visible_to from public.pages where title = 'P-personaje'),
  array['e1000000-0000-0000-0000-000000000000']::uuid[], 'la página de personajes pierde solo al borrado');

-- 3) Borrar Los Lobos (partida) en la que ya nadie participa
select lives_ok($$ delete from public.playthroughs where id = 'd1000000-0000-0000-0000-000000000000' $$,
  'borrar una partida nombrada en páginas, líneas y eventos no falla');
select is((select visible_to from public.pages where title = 'P-partida'),
  array['d2000000-0000-0000-0000-000000000000']::uuid[], 'la página conserva solo Los Cuervos');
select is((select visible_to from public.timelines where name = 'L-custom'),
  array['d2000000-0000-0000-0000-000000000000']::uuid[], 'la línea conserva solo Los Cuervos');
select is((select visible_to from public.timeline_events where title = 'E-custom'),
  array['d2000000-0000-0000-0000-000000000000']::uuid[], 'el evento conserva solo Los Cuervos');

-- 4) Borrar la campaña: arrastra sus partidas y participaciones
select lives_ok($$ delete from public.campaigns where id = 'c1000000-0000-0000-0000-000000000000' $$,
  'borrar una campaña (con partidas y participaciones) nombrada en audiencias no falla');
select is((select visible_to from public.pages where title = 'P-campania'), '{}'::uuid[],
  'la página queda sin audiencia');
select is((select eff_visible_to from public.pages where title = 'P-campania'), '{}'::uuid[],
  'y sin nadie con acceso salvo el GM');
select is((select visible_to from public.timelines where name = 'L-custom'), '{}'::uuid[],
  'la línea queda sin audiencia (solo el GM)');
select is((select visibility::text from public.timelines where name = 'L-custom'), 'custom',
  'la visibilidad NO se abre: sigue custom (más cerrada, nunca más abierta)');
select is((select eff_visible_to from public.timeline_events where title = 'E-custom'), '{}'::uuid[],
  'el evento queda sin nadie con acceso salvo el GM');

select * from finish();
rollback;
