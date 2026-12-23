-- Tests pgTAP: una imagen solo se abre desde contenido de su propio mundo (can_read_asset).
--
-- Eldoria (GM y Ana) y Ajeno (Carla, GM de Ajeno). Carla no es miembro de Eldoria.
begin;
select plan(11);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('44444444-4444-4444-4444-444444444444', 'carla@test.local', '{"full_name": "Carla"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.as_carla() returns void language sql as $$ select pg_temp.act_as('44444444-4444-4444-4444-444444444444'); $$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.eldoria() returns uuid language sql as $$ select 'a0000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.ajeno() returns uuid language sql as $$ select 'a1000000-0000-0000-0000-000000000000'::uuid; $$;
-- archivos de Eldoria: 1 bloque, 2 infobox, 3 propiedad, 4 fondo del tema
create function pg_temp.aid(p_n int) returns uuid language sql as $$ select ('c0000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.can(p_n int) returns boolean language sql as $$ select public.can_read_asset(pg_temp.aid(p_n)); $$;

insert into public.worlds (id, name, slug, owner_id) values
  (pg_temp.eldoria(), 'Eldoria', 'eldoria-same-world', '11111111-1111-1111-1111-111111111111'),
  (pg_temp.ajeno(), 'Ajeno', 'ajeno-same-world', '44444444-4444-4444-4444-444444444444');
insert into public.world_members (world_id, user_id) values
  (pg_temp.eldoria(), '22222222-2222-2222-2222-222222222222');
insert into public.assets (id, world_id, storage_path, kind, mime, size_bytes)
select pg_temp.aid(n), pg_temp.eldoria(), pg_temp.eldoria() || '/sw' || n || '.webp', 'image', 'image/webp', 100
from generate_series(1, 4) as n;
insert into public.pages (id, world_id, title, visibility) values
  ('e0000000-0000-0000-0000-000000000000', pg_temp.eldoria(), 'De Eldoria', 'all'),
  ('e1000000-0000-0000-0000-000000000000', pg_temp.ajeno(), 'De Ajeno', 'all');

-- ── Desde otro mundo no se abre nada ──────────────────────────────────────
select pg_temp.as_carla();
select lives_ok($$
  insert into public.blocks (world_id, page_id, type, content, position)
    values (pg_temp.ajeno(), 'e1000000-0000-0000-0000-000000000000', 'image', jsonb_build_object('asset_id', pg_temp.aid(1)), 'a0');
  insert into public.property_definitions (id, world_id, page_id, key, label, type) values
    ('d1000000-0000-0000-0000-000000000000', pg_temp.ajeno(), 'e1000000-0000-0000-0000-000000000000', 'escudo', 'Escudo', 'image');
  insert into public.page_property_values (world_id, page_id, property_id, value) values
    (pg_temp.ajeno(), 'e1000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', jsonb_build_object('asset_id', pg_temp.aid(3)));
$$, 'Carla arma una página en su mundo');
select ok(not pg_temp.can(1), 'un bloque de imagen no abre la imagen de otro mundo');
select ok(not pg_temp.can(3), 'una propiedad de tipo imagen tampoco');
select is((select count(*)::int from public.assets where id in (pg_temp.aid(1), pg_temp.aid(3))), 0,
  'y la tabla de archivos no le devuelve esas filas');
select throws_ok($$
  insert into public.infobox_images (world_id, page_id, label, asset_id)
    values (pg_temp.ajeno(), 'e1000000-0000-0000-0000-000000000000', 'Retrato', pg_temp.aid(2))
$$, '23503', null, 'la infobox no acepta la imagen de otro mundo');

-- El fondo se escribe con save_theme, que lo rechaza; aquí se pone a mano para probar solo la lectura
select pg_temp.as_admin();
insert into public.themes (world_id, background) values (pg_temp.ajeno(), jsonb_build_object('assetId', pg_temp.aid(4)));
select pg_temp.as_carla();
select ok(not pg_temp.can(4), 'el fondo de un tema no abre la imagen de otro mundo');

-- ── Dentro del mismo mundo todo sigue igual ───────────────────────────────
select pg_temp.as_admin();
insert into public.blocks (world_id, page_id, type, content, position, visibility) values
  (pg_temp.eldoria(), 'e0000000-0000-0000-0000-000000000000', 'image', jsonb_build_object('asset_id', pg_temp.aid(1)), 'a0', 'all');
insert into public.infobox_images (world_id, page_id, label, asset_id) values
  (pg_temp.eldoria(), 'e0000000-0000-0000-0000-000000000000', 'Retrato', pg_temp.aid(2));
insert into public.property_definitions (id, world_id, page_id, key, label, type) values
  ('d0000000-0000-0000-0000-000000000000', pg_temp.eldoria(), 'e0000000-0000-0000-0000-000000000000', 'escudo', 'Escudo', 'image');
insert into public.page_property_values (world_id, page_id, property_id, value) values
  (pg_temp.eldoria(), 'e0000000-0000-0000-0000-000000000000', 'd0000000-0000-0000-0000-000000000000', jsonb_build_object('asset_id', pg_temp.aid(3)));
insert into public.themes (world_id, background) values (pg_temp.eldoria(), jsonb_build_object('assetId', pg_temp.aid(4)));
select pg_temp.as_ana();
select ok(pg_temp.can(1), 'Ana lee la imagen de un bloque que ve');
select ok(pg_temp.can(2), 'la de la infobox');
select ok(pg_temp.can(3), 'la de una propiedad');
select ok(pg_temp.can(4), 'y el fondo del tema');
select pg_temp.as_carla();
select ok(not (pg_temp.can(1) or pg_temp.can(2) or pg_temp.can(3) or pg_temp.can(4)), 'Carla sigue sin leer ninguna');

select * from finish();
rollback;
