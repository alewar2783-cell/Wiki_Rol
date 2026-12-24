-- Tests pgTAP de A8a: tope de mundos y de archivos por DM, uso a la vista y aviso de DM ausente.
-- Alma administra; Dora, Eli y Fran son DM invitados; Juan juega con Dora; Nora no está en ninguna lista.
begin;
select plan(65);

insert into auth.users (id, email, email_confirmed_at) values
  ('11111111-1111-1111-1111-111111111111', 'alma@test.local', now()),
  ('22222222-2222-2222-2222-222222222222', 'dora@test.local', now()),
  ('33333333-3333-3333-3333-333333333333', 'eli@test.local', now()),
  ('44444444-4444-4444-4444-444444444444', 'juan@test.local', now()),
  ('55555555-5555-5555-5555-555555555555', 'nora@test.local', now()),
  ('66666666-6666-6666-6666-666666666666', 'fran@test.local', now());
insert into public.world_creators (user_id, is_admin) values ('11111111-1111-1111-1111-111111111111', true);
insert into public.world_creators (email) values ('dora@test.local'), ('eli@test.local'), ('fran@test.local');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.alma() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
create function pg_temp.dora() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.eli() returns void language sql as $$ select pg_temp.act_as('33333333-3333-3333-3333-333333333333'); $$;
create function pg_temp.juan() returns void language sql as $$ select pg_temp.act_as('44444444-4444-4444-4444-444444444444'); $$;
create function pg_temp.nora() returns void language sql as $$ select pg_temp.act_as('55555555-5555-5555-5555-555555555555'); $$;
create function pg_temp.root() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
-- Mundos: d1, d2… son de Dora
create function pg_temp.w(p_n text) returns uuid language sql immutable as $$
  select ('d0000000-0000-4000-8000-0000000000' || p_n)::uuid;
$$;
create function pg_temp.new_world(p_n text, p_user uuid default '22222222-2222-2222-2222-222222222222') returns text
language sql as $$
  select format('insert into public.worlds (id, name, slug, owner_id) values (%L, %L, %L, %L)',
                pg_temp.w(p_n), 'SECRETO ' || p_n, 'cupo-' || p_n, p_user);
$$;
-- Un archivo ya guardado, como lo deja el almacenamiento
create function pg_temp.store(p_world uuid, p_name text, p_mb numeric) returns void language sql as $$
  insert into storage.objects (bucket_id, name, metadata)
  values ('world-assets', p_world::text || '/' || p_name,
          jsonb_build_object('size', (p_mb * 1048576)::bigint, 'mimetype', 'image/webp'));
$$;
-- Lo que hace la app al pedir permiso para subir, y al registrar lo subido
create function pg_temp.ask_upload(p_world uuid, p_name text) returns text language sql as $$
  select format('insert into storage.objects (bucket_id, name) values (''world-assets'', %L)', p_world::text || '/' || p_name);
$$;
create function pg_temp.register(p_world uuid, p_name text) returns text language sql as $$
  select format('insert into public.assets (world_id, storage_path, mime, size_bytes) values (%L, %L, ''image/webp'', 0)',
                p_world, p_world::text || '/' || p_name);
$$;
create function pg_temp.limits(p_email text, p_worlds int, p_mb int) returns int language sql as $$
  with done as (update public.world_creators set max_worlds = p_worlds, max_bytes = p_mb * 1048576::bigint
                where email = p_email returning 1)
  select count(*)::int from done;
$$;

create temp table mine (id uuid);
grant all on mine to authenticated;

-- ── Tope de mundos ──
select pg_temp.dora();
select throws_ok($$ insert into public.worlds (name, slug, owner_id)
  select 'x', 'cupo-junto-' || n, '22222222-2222-2222-2222-222222222222' from generate_series(1, 3) n $$,
  'WC001', null, 'tres mundos en un solo pedido no pasan');
select lives_ok(pg_temp.new_world('01'), 'el primero');
select lives_ok(pg_temp.new_world('02'), 'el segundo');
select throws_ok(pg_temp.new_world('03'), 'WC001', null, 'el tercero no');
select ok(exists (select 1 from pg_locks where locktype = 'advisory' and pid = pg_backend_pid() and granted),
  'otro pedido suyo a la vez espera a que este termine (e2e/dm-invitados.spec.ts lo prueba con dos de verdad)');
select public.trash_world(pg_temp.w('02'));
select throws_ok(pg_temp.new_world('03'), 'WC001', null, 'el de la papelera también cuenta');
select throws_ok($$ select public.start_world_restore('R', 'cupo-r', 'huella', '{}') $$, 'WC001', null,
  'restaurar tampoco saltea el tope');
select public.purge_world(pg_temp.w('02'));
select lives_ok(pg_temp.new_world('03'), 'borrado del todo, deja lugar para otro');
select throws_ok($$ update public.worlds set owner_id = '33333333-3333-3333-3333-333333333333' where slug = 'cupo-01' $$,
  '42501', null, 'no se saca un mundo de encima pasándoselo a otra persona');
select is(pg_temp.limits('dora@test.local', 50, 900), 0, 'no se cambia su propio tope');

select pg_temp.eli();
select throws_ok(pg_temp.new_world('09'), '42501', null,
  'a nombre de otra persona se rechaza como siempre: no dice si esa persona llegó a su tope');
select pg_temp.nora();
select throws_ok(pg_temp.new_world('09', '55555555-5555-5555-5555-555555555555'), '42501', null,
  'quien no está en la lista recibe el error de siempre');

select pg_temp.alma();
select lives_ok($$ insert into public.worlds (id, name, slug, owner_id)
  select ('a0000000-0000-4000-8000-00000000000' || n)::uuid, 'Alma ' || n, 'cupo-alma-' || n, '11111111-1111-1111-1111-111111111111'
  from generate_series(1, 4) n $$, 'el administrador no tiene tope');
select throws_ok($$ update public.world_creators set email = 'otra@test.local' where email = 'eli@test.local' $$, '42501', null,
  'desde la app solo se cambian los topes');
select is(pg_temp.limits('dora@test.local', 3, 200), 1, 'y cambia el de cada uno');
select pg_temp.dora();
select lives_ok($$ select public.start_world_restore('R', 'cupo-r', 'huella', '{}') $$, 'con tope 3, restaura');
select throws_ok(pg_temp.new_world('04'), 'WC001', null, 'lo que está a medio restaurar cuenta');

-- ── Restaurar: si los archivos no entran, el mundo no aparece ──
insert into mine select (public.my_world_restore() ->> 'world_id')::uuid;
select pg_temp.root();
select pg_temp.store((select id from mine), 'grande.webp', 201);
select pg_temp.dora();
select throws_ok(format('select public.advance_world_restore(%L)', (select id from mine)), 'WC002', null,
  'no termina una restauración que pasa el tope de archivos');
select is((select count(*)::int from public.worlds w join mine on mine.id = w.id), 0, 'y ese mundo no aparece');
select throws_ok(pg_temp.ask_upload((select id from mine), 'otro.webp'), '42501', null, 'ni se le sube nada más');
select public.discard_world_restore((select id from mine));
select is(public.world_has_room(pg_temp.w('01'), 1), false,
  'descartarla sin borrar sus archivos no libera el lugar');
select pg_temp.root();
-- (se corre a otra carpeta que no es de nadie, como si el almacenamiento los hubiera borrado)
update storage.objects set name = 'suelto/grande.webp' where name = (select id::text from mine) || '/grande.webp';

-- ── Tope de archivos ──
select pg_temp.store(pg_temp.w('01'), 'uno.webp', 150);
insert into public.world_members (world_id, user_id) values (pg_temp.w('03'), '44444444-4444-4444-4444-444444444444');
select pg_temp.juan();
select is(public.world_has_room(pg_temp.w('03'), 1000000000000), true,
  'un jugador no puede averiguar cuánto falta probando tamaños');
select pg_temp.dora();
select is(public.world_has_room(pg_temp.w('03'), 50 * 1048576), true, 'el lugar es uno solo para todos sus mundos: entran 50 MB');
select is(public.world_has_room(pg_temp.w('03'), 50 * 1048576 + 1), false, 'y ni un byte más');
select lives_ok(pg_temp.ask_upload(pg_temp.w('03'), 'permiso.webp'), 'con lugar, puede subir');
select is((public.my_world_usage() ->> 'bytes')::bigint, 150 * 1048576::bigint, 've cuánto usa');

-- Dos subidas a la vez, las dos con permiso: cada una entra sola, juntas no
select pg_temp.root();
select pg_temp.store(pg_temp.w('03'), 'a.webp', 40);
select pg_temp.store(pg_temp.w('03'), 'b.webp', 40);
select pg_temp.dora();
select throws_ok(pg_temp.register(pg_temp.w('03'), 'a.webp'), '42501', null, 'dos a la vez que juntas no entran: la primera no se registra');
select throws_ok(pg_temp.register(pg_temp.w('03'), 'b.webp'), '42501', null, 'y la segunda tampoco');
select is((select count(*)::int from storage.objects where name like pg_temp.w('03')::text || '/_.webp'), 2,
  'ella ve esos archivos sin registrar, para que la app los pueda borrar');
select throws_ok(pg_temp.ask_upload(pg_temp.w('03'), 'c.webp'), '42501', null, 'lleno, no se sube nada más');
select lives_ok(format('insert into public.pages (world_id, title) values (%L, ''Sigue andando'')', pg_temp.w('03')),
  'pero se puede seguir escribiendo');

select pg_temp.juan();
select is(public.world_has_room(pg_temp.w('03'), 1), false, 'un jugador solo sabe que no entra');
select throws_ok(pg_temp.ask_upload(pg_temp.w('03'), 'portraits/44444444-4444-4444-4444-444444444444/yo.webp'), '42501', null,
  'su foto tampoco entra, con el mismo error que cualquier subida sin permiso');
select is(public.my_world_usage(), null, 'un jugador no recibe ningún número');
select is(public.app_usage(), null, 'ni el total');
select is(public.restore_space_used(), null, 'ni cuánto ocupan los archivos');
select is((select count(*)::int from public.world_creators), 0, 'ni los topes');
select throws_ok($$ select public.person_bytes('22222222-2222-2222-2222-222222222222') $$, '42501', null, 'ni preguntando por alguien');
select throws_ok($$ select * from public.world_leftovers $$, '42501', null, 'ni qué mundos se borraron');
select pg_temp.nora();
select is(public.world_has_room(pg_temp.w('03'), 1), true, 'a quien no es del mundo no le dice nada');

-- ── Borrar y volver a crear no saltea el tope de archivos ──
select pg_temp.dora();
select public.trash_world(pg_temp.w('01'));
select is(public.world_has_room(pg_temp.w('03'), 1), false, 'los archivos de un mundo en la papelera cuentan');
select public.purge_world(pg_temp.w('01'));
select lives_ok(pg_temp.new_world('05'), 'borra uno y crea otro');
select throws_ok(pg_temp.ask_upload(pg_temp.w('05'), 'nuevo.webp'), '42501', null,
  'los del mundo borrado siguen contando hasta que se limpien');
select is((public.my_world_usage() ->> 'bytes')::bigint, 230 * 1048576::bigint, 'y los ve en su uso');

-- ── Quién ve qué ──
select is(jsonb_array_length(public.my_world_usage() -> 'worlds'), 2, 'un DM ve solo sus mundos');
select is(public.app_usage(), null, 'y no el total ni lo de los demás');
select is(public.restore_space_used(), 230 * 1048576::bigint, 'al restaurar ve lo suyo, no lo de todos');
select pg_temp.alma();
create temp table seen as select public.app_usage() as j;
select unalike((select j::text from seen), '%SECRETO%', 'el administrador no ve nombres de mundos');
select unalike((select j::text from seen), '%d0000000-0000-4000-8000%', 'ni sus números');
select is((select (p ->> 'worlds') || '/' || (p ->> 'bytes') from seen, jsonb_array_elements(j -> 'people') p
           where p ->> 'email' = 'dora@test.local'), '2/' || (230 * 1048576::bigint), 've cuánto usa cada persona');
select ok((select (j ->> 'files_bytes')::bigint >= 431 * 1048576::bigint and (j ->> 'db_bytes')::bigint > 0 from seen),
  'y el total de archivos y de la base');
select is(pg_temp.limits('dora@test.local', 0, 1024), 1, 'le da más lugar y le baja los mundos a 0');
select pg_temp.dora();
select is((select count(*)::int from public.worlds), 2, 'bajar el tope no toca lo que ya tiene');
select throws_ok(pg_temp.new_world('06'), 'WC001', null, 'solo le impide sumar');
select lives_ok(pg_temp.register(pg_temp.w('03'), 'a.webp'), 'con más lugar, vuelve a subir');
select pg_temp.alma();
delete from public.world_creators where email = 'dora@test.local';
select is((select p ->> 'role' from jsonb_array_elements(public.app_usage() -> 'people') p where p ->> 'email' = 'dora@test.local'),
  'removed', 'fuera de la lista, el administrador sigue viendo que ocupa lugar');
select pg_temp.root();
insert into public.world_leftovers (folder, owner_id) values (gen_random_uuid(), '55555555-5555-5555-5555-555555555555');
select pg_temp.alma();
select is((select count(*)::int from jsonb_array_elements(public.app_usage() -> 'people') p where p ->> 'email' = 'nora@test.local'),
  0, 'quien borró sus mundos y no dejó archivos no sale en la lista');
select pg_temp.root();
select pg_temp.store('a0000000-0000-4000-8000-000000000001', 'mapa.webp', 900);
select pg_temp.alma();
select lives_ok(pg_temp.register('a0000000-0000-4000-8000-000000000001', 'mapa.webp'), 'los archivos del administrador no tienen tope');

-- ── DM ausente ──
select throws_ok($$ select public.notice_absent_creators() $$, '42501', null, 'el aviso lo manda solo el robot');
select pg_temp.root();
update auth.users set last_sign_in_at = now() - interval '4 months' where email in ('eli@test.local', 'fran@test.local');
-- Fran ingresó hace mucho, pero sigue usando la app con la misma sesión
insert into auth.sessions (id, user_id, created_at, updated_at, refreshed_at) values
  (gen_random_uuid(), '66666666-6666-6666-6666-666666666666', now() - interval '4 months', now(), (now() at time zone 'utc') - interval '2 days');
select public.notice_absent_creators();
select public.notice_absent_creators();
select pg_temp.alma();
create function pg_temp.notices() returns text language sql as $$
  select coalesce(string_agg(who, ',' order by created_at), '') from public.my_notifications('a0000000-0000-4000-8000-000000000001')
  where kind = 'dm_absent';
$$;
select is(pg_temp.notices(), 'eli@test.local', 'avisa una sola vez, y no por quien sigue entrando');
select is((select p ->> 'absent' from jsonb_array_elements(public.app_usage() -> 'people') p where p ->> 'email' = 'eli@test.local'),
  'true', 'y queda marcado en la lista');
select pg_temp.eli();
select is(public.can_create_worlds(), true, 'no se bloquea nada');
select is((select count(*)::int from public.world_creators), 0, 'ni se entera de que se avisó');

-- Vuelve, y después falta otra vez
select pg_temp.root();
update auth.users set last_sign_in_at = now() where email = 'eli@test.local';
select public.notice_absent_creators();
select is((select count(*)::int from public.notifications where user_id = '11111111-1111-1111-1111-111111111111' and kind = 'dm_absent'), 1,
  'si vuelve, no avisa');
update auth.users set last_sign_in_at = now() - interval '4 months' where email = 'eli@test.local';
update public.world_creators set last_seen_at = now() - interval '4 months', absence_noticed_at = now() - interval '9 months'
where email = 'eli@test.local';
select public.notice_absent_creators();
select is((select count(*)::int from public.notifications where user_id = '11111111-1111-1111-1111-111111111111' and kind = 'dm_absent'), 2,
  'otra ausencia, otro aviso');

select * from finish();
rollback;
