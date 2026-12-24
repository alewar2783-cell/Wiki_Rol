-- Tests pgTAP de A8b: los archivos de un mundo borrado del todo se limpian, y nada más que esos; las tiradas de quien borra
-- su cuenta quedan sin nombre. Alma administra; Dora y Eli son DM invitados; Juan y Mora juegan con Dora.
begin;
select plan(37);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'alma@test.local', now(), '{"full_name": "Alma"}'),
  ('22222222-2222-2222-2222-222222222222', 'dora@test.local', now(), '{"full_name": "Dora"}'),
  ('33333333-3333-3333-3333-333333333333', 'eli@test.local', now(), '{"full_name": "Eli"}'),
  ('44444444-4444-4444-4444-444444444444', 'juan@test.local', now(), '{"full_name": "Juan"}'),
  ('55555555-5555-5555-5555-555555555555', 'mora@test.local', now(), '{"full_name": "Mora"}');
insert into public.world_creators (user_id, is_admin) values ('11111111-1111-1111-1111-111111111111', true);
insert into public.world_creators (email) values ('dora@test.local'), ('eli@test.local');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.alma() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
create function pg_temp.dora() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.eli() returns void language sql as $$ select pg_temp.act_as('33333333-3333-3333-3333-333333333333'); $$;
create function pg_temp.juan() returns void language sql as $$ select pg_temp.act_as('44444444-4444-4444-4444-444444444444'); $$;
create function pg_temp.root() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
-- 01, 02 y 04 son de Dora; 05, de Eli; 99 se borró antes de que se llevara la lista
create function pg_temp.w(p_n text) returns uuid language sql immutable as $$
  select ('d0000000-0000-4000-8000-0000000000' || p_n)::uuid;
$$;
create function pg_temp.store(p_n text, p_name text) returns void language sql as $$
  insert into storage.objects (bucket_id, name, metadata)
  values ('world-assets', pg_temp.w(p_n)::text || '/' || p_name, '{"size": 1000, "mimetype": "image/webp"}');
$$;
-- Lo que hace el almacenamiento cuando la app le pide borrar la carpeta de un mundo: cuántos se borraron
create function pg_temp.wipe(p_n text) returns int language sql as $$
  select set_config('storage.operation', 'storage.object.delete_many', true), set_config('storage.allow_delete_query', 'true', true);
  with gone as (delete from storage.objects
                where bucket_id = 'world-assets' and split_part(name, '/', 1) = pg_temp.w(p_n)::text returning 1)
  select count(*)::int from gone;
$$;
-- Y cuando alguien quiere abrir uno: cuántos ve
create function pg_temp.opens(p_n text) returns int language sql as $$
  select set_config('storage.operation', 'storage.object.get_authenticated', true);
  select count(*)::int from storage.objects
  where bucket_id = 'world-assets' and split_part(name, '/', 1) = pg_temp.w(p_n)::text;
$$;
create function pg_temp.left_in(p_n text) returns int language sql as $$
  select count(*)::int from public.leftover_files(pg_temp.w(p_n));
$$;

insert into public.worlds (id, name, slug, owner_id) values
  (pg_temp.w('01'), 'Uno', 'limpia-01', '22222222-2222-2222-2222-222222222222'),
  (pg_temp.w('02'), 'Dos', 'limpia-02', '22222222-2222-2222-2222-222222222222'),
  (pg_temp.w('05'), 'Cinco', 'limpia-05', '33333333-3333-3333-3333-333333333333');
insert into public.world_members (world_id, user_id) values
  (pg_temp.w('01'), '44444444-4444-4444-4444-444444444444');
select pg_temp.store('01', 'a.webp');
select pg_temp.store('01', 'thumbs/a.webp');
select pg_temp.store('02', 'b.webp');
select pg_temp.store('05', 'c.webp');
select pg_temp.store('99', 'viejo.webp');
insert into storage.objects (bucket_id, name, metadata) values ('world-assets', 'otra-cosa/x.webp', '{"size": 1000}');

-- ── Un mundo que existe no se limpia ──
select pg_temp.dora();
select is(public.leftover_usage(), null, 'sin mundos borrados, Dora no tiene nada para limpiar');
select is(pg_temp.left_in('01'), 0, 'los archivos de su mundo no sobran');
select pg_temp.alma();
select is(pg_temp.wipe('01'), 0, 'el administrador no borra los de un mundo que existe');
select is(pg_temp.left_in('01'), 0, 'ni le salen como sobrantes');

select pg_temp.dora();
select public.trash_world(pg_temp.w('01'));
select is((select files || '/' || bytes from public.list_trashed_worlds()), '2/2000', 'la papelera dice qué se iría con él');
select is(pg_temp.left_in('01'), 0, 'en la papelera tampoco sobran');
select is(pg_temp.wipe('01'), 0, 'ni su dueña los puede borrar');
select pg_temp.alma();
select is(pg_temp.wipe('01'), 0, 'ni el administrador');
select pg_temp.root();
insert into public.world_restores (world_id, user_id, source, expected)
  values (pg_temp.w('01'), '22222222-2222-2222-2222-222222222222', 'huella', '{}');
select pg_temp.alma();
select is(pg_temp.wipe('01'), 0, 'ni los de uno a medio restaurar');
select is(pg_temp.left_in('01'), 0, 'que tampoco sobran');
select pg_temp.root();
delete from public.world_restores where world_id = pg_temp.w('01');

-- ── Borrado del todo ──
select pg_temp.dora();
select public.purge_world(pg_temp.w('01'));
select is(public.leftover_usage(), '{"files": 2, "bytes": 2000}'::jsonb, 'borrado del todo, Dora ve cuántos quedaron y cuánto ocupan');
select is((select string_agg(split_part(f, '/', 2), ',' order by f) from public.leftover_files() f), 'a.webp,thumbs',
  'también los de las carpetas de adentro');
select pg_temp.eli();
select is(public.leftover_usage(), null, 'otro DM no se entera');
select is(pg_temp.wipe('01'), 0, 'ni los borra');
select pg_temp.juan();
select is(public.leftover_usage(), null, 'un jugador tampoco se entera');
select is(pg_temp.wipe('01'), 0, 'ni los borra');
select is(pg_temp.opens('01'), 0, 'ni los abre');
select is(public.can_clean_file(pg_temp.w('01')::text || '/a.webp'), false, 'pregunte como pregunte');
select pg_temp.alma();
select is(pg_temp.left_in('01'), 2, 'el administrador los ve en la cuenta');
select is(pg_temp.opens('01'), 0, 'pero no los abre');
select is(pg_temp.left_in('99'), 1, 've también los que quedaron de antes');
select is((select count(*)::int from public.leftover_files() f where f like 'otra-cosa/%'), 0, 'lo que no se reconoce no se toca');

select pg_temp.eli();
select public.trash_world(pg_temp.w('05'));
select throws_ok($$ insert into public.worlds (id, name, slug, owner_id)
  values (pg_temp.w('01'), 'Uno', 'limpia-robo', '33333333-3333-3333-3333-333333333333') $$, '42501', 'Ese número de mundo ya se usó',
  'nadie se queda con los archivos creando un mundo con el mismo número');
select throws_ok($$ insert into public.worlds (id, name, slug, owner_id)
  values (pg_temp.w('99'), 'Viejo', 'limpia-robo', '33333333-3333-3333-3333-333333333333') $$, '42501', 'Ese número de mundo ya se usó',
  'tampoco con los de antes');

select pg_temp.dora();
select is(pg_temp.wipe('01'), 2, 'su dueña los borra');
select is(public.leftover_usage(), null, 'y no queda nada');
select is((public.my_world_usage() ->> 'bytes')::bigint, 1000::bigint, 'el lugar queda libre: solo cuenta su otro mundo');
select pg_temp.alma();
select is(pg_temp.wipe('99'), 1, 'el administrador limpia los de antes');
select pg_temp.root();
select is((select string_agg(split_part(name, '/', 2), ',' order by name) from storage.objects
           where bucket_id = 'world-assets' and (name like 'd0000000-0000-4000-8000-%' or name like 'otra-cosa/%')),
  'b.webp,c.webp,x.webp', 'los de los demás mundos siguen todos');

-- ── Alguien borra su cuenta ──
insert into public.campaigns (id, world_id, name) values ('c1000000-0000-4000-8000-000000000000', pg_temp.w('02'), 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-4000-8000-000000000000', pg_temp.w('02'), 'c1000000-0000-4000-8000-000000000000', 'Los Lobos');
insert into public.world_members (world_id, user_id) values
  (pg_temp.w('02'), '44444444-4444-4444-4444-444444444444'), (pg_temp.w('02'), '55555555-5555-5555-5555-555555555555');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-4000-8000-000000000000', pg_temp.w('02'), 'Lyra', '44444444-4444-4444-4444-444444444444'),
  ('e2000000-0000-4000-8000-000000000000', pg_temp.w('02'), 'Tork', '55555555-5555-5555-5555-555555555555');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-4000-8000-000000000000', pg_temp.w('02'), 'd1000000-0000-4000-8000-000000000000', 'e1000000-0000-4000-8000-000000000000'),
  ('f2000000-0000-4000-8000-000000000000', pg_temp.w('02'), 'd1000000-0000-4000-8000-000000000000', 'e2000000-0000-4000-8000-000000000000');
insert into public.roll_log (world_id, playthrough_id, user_id, participation_id, source_label, expression, dice, visibility)
select pg_temp.w('02'), 'd1000000-0000-4000-8000-000000000000', '44444444-4444-4444-4444-444444444444',
       'f1000000-0000-4000-8000-000000000000', label, '1d20', '[[7]]', seen::public.roll_visibility
from (values ('Ataque', 'all'), ('Privada', 'private')) t (label, seen);
-- Con un archivo suyo: la documentación de Supabase dice que eso impide borrar la cuenta
insert into storage.objects (bucket_id, name, owner, owner_id, metadata) values
  ('world-assets', pg_temp.w('02')::text || '/portraits/juan.webp', '44444444-4444-4444-4444-444444444444',
   '44444444-4444-4444-4444-444444444444', '{"size": 1000}');

select throws_ok($$ delete from auth.users where id = '22222222-2222-2222-2222-222222222222' $$, '23503', null,
  'la cuenta de quien tiene mundos no se puede borrar');
select lives_ok($$ delete from auth.users where id = '44444444-4444-4444-4444-444444444444' $$,
  'la de un jugador sí, aunque haya subido archivos');
create function pg_temp.log() returns text language sql as $$
  select coalesce(string_agg(source_label || ':' || character_name || ':' || coalesce(player_name, '-') || ':' || mine, ','
                             order by source_label), '')
  from public.get_roll_log(pg_temp.w('02'), 'd1000000-0000-4000-8000-000000000000');
$$;
select is((select player_user_id from public.characters where id = 'e1000000-0000-4000-8000-000000000000'), null,
  'su personaje queda, sin jugador');
select pg_temp.dora();
select is(pg_temp.log(), 'Ataque:Lyra:-:false,Privada:Lyra:-:false', 'y sus tiradas, sin su nombre');
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select public.set_active_participation('f2000000-0000-4000-8000-000000000000');
select is(pg_temp.log(), 'Ataque:Lyra:-:false', 'las privadas siguen siendo privadas');

-- Se va un DM: primero sus mundos, después su cuenta. Lo que haya quedado lo limpia el administrador
select pg_temp.eli();
select public.purge_world(pg_temp.w('05'));
select pg_temp.root();
select lives_ok($$ delete from auth.users where id = '33333333-3333-3333-3333-333333333333' $$,
  'sin mundos, la cuenta de un DM se puede borrar');
select pg_temp.alma();
select is(pg_temp.left_in('05'), 1, 'sus archivos quedan para el administrador');
select is(pg_temp.wipe('05'), 1, 'que los puede borrar');

select * from finish();
rollback;
