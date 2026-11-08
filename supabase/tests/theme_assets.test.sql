-- Tests pgTAP de las imágenes de los temas (F7): quién puede leer el fondo de un tema y el ícono de imagen de una
-- página, y el formato `asset:<uuid>` de pages.icon.
begin;
select plan(13);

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
create function pg_temp.back() returns uuid language sql as $$ select 'b1000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.icon_a() returns uuid language sql as $$ select 'b2000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.icon_b() returns uuid language sql as $$ select 'b3000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.icon_c() returns uuid language sql as $$ select 'b4000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.can(p_asset uuid) returns boolean language sql as $$ select public.can_read_asset(p_asset); $$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-theme-assets', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');
insert into public.assets (id, world_id, storage_path, kind, mime, size_bytes) values
  ('b1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000',
   'a0000000-0000-0000-0000-000000000000/b1.webp', 'image', 'image/webp', 100),
  ('b2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000',
   'a0000000-0000-0000-0000-000000000000/b2.webp', 'image', 'image/webp', 100),
  ('b3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000',
   'a0000000-0000-0000-0000-000000000000/b3.webp', 'image', 'image/webp', 100),
  ('b4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000',
   'a0000000-0000-0000-0000-000000000000/b4.webp', 'image', 'image/webp', 100);
insert into public.pages (id, world_id, title, visibility, icon) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Visible', 'all',
   'asset:b2000000-0000-0000-0000-000000000000'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Secreta', 'gm',
   'asset:b3000000-0000-0000-0000-000000000000'),
  ('e3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Borrada', 'all',
   'asset:b4000000-0000-0000-0000-000000000000');
update public.pages set deleted_at = now() where id = 'e3000000-0000-0000-0000-000000000000';

-- ── El fondo de un tema lo leen los miembros del mundo ───────────────────
select pg_temp.as_gm();
select public.save_theme(pg_temp.world(), null, '{}', '{}', '{}', jsonb_build_object('assetId', pg_temp.back()));
select pg_temp.as_ana();
select ok(pg_temp.can(pg_temp.back()), 'Ana, miembro, puede leer el fondo del tema');
select pg_temp.as_bruno();
select ok(not pg_temp.can(pg_temp.back()), 'alguien de afuera no');

-- ── El ícono de imagen de una página: solo si se ve la página ────────────
select pg_temp.as_ana();
select ok(pg_temp.can(pg_temp.icon_a()), 'Ana lee el ícono de una página que ve');
select ok(not pg_temp.can(pg_temp.icon_b()), 'y no el de una página solo del GM');
select ok(not pg_temp.can(pg_temp.icon_c()), 'ni el de una página en la papelera');
select pg_temp.as_bruno();
select ok(not pg_temp.can(pg_temp.icon_a()), 'alguien de afuera no lee ningún ícono');
select pg_temp.as_gm();
select ok(pg_temp.can(pg_temp.icon_b()), 'el GM lee todo como siempre');

-- ── Un ícono que apunta a la imagen de OTRO mundo no la abre ──────────────
select pg_temp.as_admin();
insert into public.worlds (id, name, slug, owner_id) values
  ('a9000000-0000-0000-0000-000000000000', 'Otro', 'otro-theme-assets', '11111111-1111-1111-1111-111111111111');
insert into public.assets (id, world_id, storage_path, kind, mime, size_bytes) values
  ('b5000000-0000-0000-0000-000000000000', 'a9000000-0000-0000-0000-000000000000',
   'a9000000-0000-0000-0000-000000000000/b5.webp', 'image', 'image/webp', 100);
update public.pages set icon = 'asset:b5000000-0000-0000-0000-000000000000' where id = 'e1000000-0000-0000-0000-000000000000';
select pg_temp.as_ana();
select ok(not pg_temp.can('b5000000-0000-0000-0000-000000000000'), 'la imagen de otro mundo no se lee por el ícono de una página de este');

-- ── El formato de pages.icon ──────────────────────────────────────────────
select pg_temp.as_admin();
select lives_ok($$update public.pages set icon = '🏰' where id = 'e1000000-0000-0000-0000-000000000000'$$, 'un emoji sigue valiendo');
select lives_ok($$update public.pages set icon = 'asset:b2000000-0000-0000-0000-000000000000' where id = 'e1000000-0000-0000-0000-000000000000'$$,
  'asset:<uuid> vale');
select throws_ok($$update public.pages set icon = 'asset:no-es-un-uuid' where id = 'e1000000-0000-0000-0000-000000000000'$$,
  '23514', null, 'asset:<otra cosa> no vale');
select throws_ok($$update public.pages set icon = 'un texto de diecisiete' where id = 'e1000000-0000-0000-0000-000000000000'$$,
  '23514', null, 'un texto de 17 letras tampoco');
select lives_ok($$update public.pages set icon = null where id = 'e1000000-0000-0000-0000-000000000000'$$, 'y se puede quitar');

select * from finish();
rollback;
