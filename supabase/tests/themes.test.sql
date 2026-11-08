-- Tests pgTAP de los temas (F7): quién lee y quién escribe, las validaciones de save_theme, volver a heredar, los
-- borrados en cascada y el interruptor personal.
begin;
select plan(30);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.as_bruno() returns void language sql as $$ select pg_temp.act_as('33333333-3333-3333-3333-333333333333'); $$;
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.world() returns uuid language sql as $$ select 'a0000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.other_world() returns uuid language sql as $$ select 'a1000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.north() returns uuid language sql as $$ select 'c1000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.south() returns uuid language sql as $$ select 'c2000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.foreign_campaign() returns uuid language sql as $$ select 'c9000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.image() returns uuid language sql as $$ select 'b1000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.foreign_image() returns uuid language sql as $$ select 'b2000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.sound() returns uuid language sql as $$ select 'b3000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.themes_in(p_world uuid) returns bigint language sql security definer as $$
  select count(*) from public.themes where world_id = p_world;
$$;
create function pg_temp.theme_of(p_campaign uuid) returns public.themes language sql security definer as $$
  select t from public.themes t where t.world_id = pg_temp.world() and t.campaign_id is not distinct from p_campaign;
$$;
create function pg_temp.themes_visible() returns bigint language sql as $$ select count(*) from public.themes; $$;
create function pg_temp.uses_themes(p_user uuid) returns boolean language sql security definer as $$
  select use_world_themes from public.profiles where id = p_user;
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-themes', '11111111-1111-1111-1111-111111111111'),
  ('a1000000-0000-0000-0000-000000000000', 'Otro', 'otro-themes', '33333333-3333-3333-3333-333333333333');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte'),
  ('c2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Sur'),
  ('c9000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000', 'Ajena');
insert into public.assets (id, world_id, storage_path, kind, mime, size_bytes) values
  ('b1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000',
   'a0000000-0000-0000-0000-000000000000/b1000000-0000-0000-0000-000000000000.webp', 'image', 'image/webp', 100),
  ('b2000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000',
   'a1000000-0000-0000-0000-000000000000/b2000000-0000-0000-0000-000000000000.webp', 'image', 'image/webp', 100),
  ('b3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000',
   'a0000000-0000-0000-0000-000000000000/b3000000-0000-0000-0000-000000000000.mp3', 'audio', 'audio/mpeg', 100);

-- ── El GM guarda el tema del mundo ────────────────────────────────────────
select pg_temp.as_gm();
select lives_ok($$select public.save_theme(pg_temp.world(), null,
  '{"accent": "#c9a24a", "bg": "#14161c"}', '{"display": "lora", "body": "inter"}',
  '{"radius": 4, "borderWidth": 2, "shadow": "soft"}', '{"assetId": null, "fit": "cover", "veil": 60, "fixed": true}',
  'fantasia-oscura')$$, 'el GM guarda el tema del mundo');
select pg_temp.as_admin();
select is(pg_temp.themes_in(pg_temp.world()), 1::bigint, 'queda una sola fila');
select pg_temp.as_gm();
select public.save_theme(pg_temp.world(), null, '{"accent": "#112233"}', '{}', '{}', '{}');
select pg_temp.as_admin();
select is(pg_temp.themes_in(pg_temp.world()), 1::bigint, 'guardar otra vez no duplica');
select is((pg_temp.theme_of(null)).colors ->> 'accent', '#112233', 'y cambia el valor');

-- ── El tema de una campaña guarda solo lo que cambia ─────────────────────
select pg_temp.as_gm();
select public.save_theme(pg_temp.world(), pg_temp.north(), '{"accent": "#aa0000"}', '{}', '{}', '{}');
select pg_temp.as_admin();
select is((pg_temp.theme_of(pg_temp.north())).colors, '{"accent": "#aa0000"}'::jsonb, 'la campaña guarda solo el acento');
select is((pg_temp.theme_of(pg_temp.north())).fonts, '{}'::jsonb, 'y nada de fuentes');

-- ── Quién lee ─────────────────────────────────────────────────────────────
select pg_temp.as_ana();
select is(pg_temp.themes_visible(), 2::bigint, 'Ana, miembro, lee el tema del mundo y el de la campaña');
select pg_temp.as_bruno();
select is(pg_temp.themes_visible(), 0::bigint, 'Bruno, de afuera, no lee ningún tema de este mundo');

-- ── Quién escribe ─────────────────────────────────────────────────────────
select pg_temp.as_ana();
select throws_ok($$select public.save_theme(pg_temp.world(), null, '{"accent": "#ffffff"}', '{}', '{}', '{}')$$,
  '42501', null, 'Ana no puede guardar el tema');
select throws_ok($$select public.reset_campaign_theme(pg_temp.world(), pg_temp.north())$$,
  '42501', null, 'ni volver a heredar');
select pg_temp.as_bruno();
select throws_ok($$select public.save_theme(pg_temp.world(), null, '{"accent": "#ffffff"}', '{}', '{}', '{}')$$,
  '42501', null, 'alguien de afuera tampoco');

-- ── Las validaciones ──────────────────────────────────────────────────────
select pg_temp.as_gm();
select throws_ok($$select public.save_theme(pg_temp.world(), null, '{"accent": "#12345"}', '{}', '{}', '{}')$$,
  '22023', null, 'un color de cinco dígitos se rechaza');
select throws_ok($$select public.save_theme(pg_temp.world(), null, '{"rojo": "#ff0000"}', '{}', '{}', '{}')$$,
  '22023', null, 'una clave de color desconocida se rechaza');
select throws_ok($$select public.save_theme(pg_temp.world(), null, '{}', '{"body": "comic-sans"}', '{}', '{}')$$,
  '22023', null, 'una fuente fuera de la lista se rechaza');
select throws_ok($$select public.save_theme(pg_temp.world(), null, '{}', '{}', '{"radius": 99}', '{}')$$,
  '22023', null, 'un radio de 99 se rechaza');
select throws_ok($$select public.save_theme(pg_temp.world(), null, '{}', '{}', '{"shadow": "xl"}', '{}')$$,
  '22023', null, 'una sombra desconocida se rechaza');
select throws_ok($$select public.save_theme(pg_temp.world(), null, '{}', '{}', '{}', '{"fit": "zoom"}')$$,
  '22023', null, 'un ajuste de fondo desconocido se rechaza');
select throws_ok($$select public.save_theme(pg_temp.world(), null, '{}', '{}', '{}', '{"veil": 101}')$$,
  '22023', null, 'una capa de 101 se rechaza');
select throws_ok($$select public.save_theme(pg_temp.world(), pg_temp.foreign_campaign(), '{}', '{}', '{}', '{}')$$,
  '22023', null, 'una campaña de otro mundo se rechaza');
select throws_ok($$select public.save_theme(pg_temp.world(), null, '{}', '{}', '{}',
  jsonb_build_object('assetId', pg_temp.foreign_image()))$$, '22023', null, 'un fondo de otro mundo se rechaza');
select throws_ok($$select public.save_theme(pg_temp.world(), null, '{}', '{}', '{}',
  jsonb_build_object('assetId', pg_temp.sound()))$$, '22023', null, 'un fondo que no es imagen se rechaza');
select lives_ok($$select public.save_theme(pg_temp.world(), null, '{}', '{}', '{}',
  jsonb_build_object('assetId', pg_temp.image(), 'fit', 'repeat', 'veil', 20, 'fixed', false))$$,
  'una imagen del mundo sí sirve de fondo');

-- ── Volver a heredar y los borrados ───────────────────────────────────────
select lives_ok($$select public.reset_campaign_theme(pg_temp.world(), pg_temp.north())$$, 'el GM vuelve a heredar una campaña');
select pg_temp.as_admin();
select is(pg_temp.themes_in(pg_temp.world()), 1::bigint, 'queda solo el tema del mundo');
select pg_temp.as_gm();
select public.save_theme(pg_temp.world(), pg_temp.south(), '{"accent": "#00aa00"}', '{}', '{}', '{}');
select pg_temp.as_admin();
delete from public.campaigns where id = pg_temp.south();
select is(pg_temp.themes_in(pg_temp.world()), 1::bigint, 'al borrar la campaña, su tema se va con ella');
select throws_ok($$insert into public.themes (world_id, campaign_id) values (pg_temp.world(), null)$$,
  '23505', null, 'no puede haber dos temas del mundo (la unicidad la asegura la base)');

-- ── El interruptor personal ───────────────────────────────────────────────
select pg_temp.as_ana();
select lives_ok($$select public.set_use_world_themes(false)$$, 'Ana apaga los temas para ella');
select pg_temp.as_admin();
select is(pg_temp.uses_themes('22222222-2222-2222-2222-222222222222'), false, 'y su perfil lo recuerda');
select is(pg_temp.uses_themes('33333333-3333-3333-3333-333333333333'), true, 'el de Bruno no cambia');

-- ── La auditoría ──────────────────────────────────────────────────────────
select cmp_ok((select count(*) from public.audit_log where table_name = 'themes' and world_id = pg_temp.world()), '>', 0::bigint,
  'guardar un tema queda en el historial');

select * from finish();
rollback;
