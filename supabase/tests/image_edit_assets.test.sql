-- Tests pgTAP de F9a (Editor de imágenes): quién puede leer el archivo RESULTADO de una edición (can_read_asset).
-- El resultado de «Aplicar» es un archivo nuevo del mundo. No tiene visibilidad propia ni cláusula nueva en
-- can_read_asset: se lee si lo usa algo que quien pregunta puede ver (un bloque de imagen, la base de un mapa o una
-- capa), exactamente igual que cualquier otra imagen. Aquí se comprueba que sigue siendo así: el que está oculto sigue
-- oculto, «Volver a la original» (apuntar de nuevo a la fuente) cierra el resultado a los jugadores y el original se
-- abre solo mientras algo visible lo use. Los archivos de un mundo no se abren a miembros de otro.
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
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.as_carla() returns void language sql as $$ select pg_temp.act_as('44444444-4444-4444-4444-444444444444'); $$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
-- archivos: c0…, mapas: b1…, capas: b2…, bloques: b4…
create function pg_temp.aid(p_n int) returns uuid language sql as $$ select ('c0000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.can(p_asset int) returns boolean language sql as $$ select public.can_read_asset(pg_temp.aid(p_asset)); $$;

-- Eldoria (GM, Ana) y Ajeno (otro GM, Carla): Carla no es miembro de Eldoria
insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-edit-assets', '11111111-1111-1111-1111-111111111111'),
  ('a1000000-0000-0000-0000-000000000000', 'Ajeno', 'ajeno-edit-assets', '44444444-4444-4444-4444-444444444444');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');

-- Originales (impares) y resultados (pares), todos de 1000 × 800:
--   1 → 2  imagen de un bloque VISIBLE      3 → 4  imagen de un bloque OCULTO
--   5 → 6  base de un mapa VISIBLE          7 → 8  base de un mapa OCULTO
--   9 → 10 capa VISIBLE de un mapa visible  11 → 12 capa OCULTA de un mapa visible
insert into public.assets (id, world_id, storage_path, kind, mime, size_bytes, width, height)
select pg_temp.aid(n), 'a0000000-0000-0000-0000-000000000000',
       'a0000000-0000-0000-0000-000000000000/ie' || n || '.webp',
       (case when n between 5 and 8 then 'map' else 'image' end)::public.asset_kind, 'image/webp', 100, 1000, 800
from generate_series(1, 12) as n;
insert into public.image_edits (asset_id, world_id, source_asset_id, width, height)
select pg_temp.aid(n + 1), 'a0000000-0000-0000-0000-000000000000', pg_temp.aid(n), 1000, 800
from generate_series(1, 11, 2) as n;

-- Todo lo prepara el servidor (el rol de la base; las políticas no cuentan aquí)
select pg_temp.as_admin();
insert into public.pages (id, world_id, title, visibility) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Visible', 'all');
insert into public.blocks (id, world_id, page_id, type, content, position, visibility) values
  ('b4000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000',
   'image', jsonb_build_object('asset_id', pg_temp.aid(2)), 'a0', 'all'),
  ('b4000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000',
   'image', jsonb_build_object('asset_id', pg_temp.aid(4)), 'a1', 'gm');
insert into public.maps (id, world_id, name, base_asset_id, width, height, visibility) values
  ('b1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Visible', pg_temp.aid(6), 1000, 800, 'all'),
  ('b1000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'Oculto', pg_temp.aid(8), 1000, 800, 'gm');
insert into public.map_layers (id, world_id, map_id, name, asset_id, visibility) values
  ('b2000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001',
   'Visible', pg_temp.aid(10), 'all'),
  ('b2000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001',
   'Oculta', pg_temp.aid(12), 'gm');

-- ── Con las ediciones aplicadas: lo visible se lee, lo oculto no ─────────
select pg_temp.as_ana();
select ok(pg_temp.can(2), 'Ana lee el resultado usado por un bloque de imagen visible');
select ok(not pg_temp.can(4), 'no el de un bloque de imagen oculto (solo del GM)');
select ok(pg_temp.can(6) and not pg_temp.can(8), 'lee la base resultado de un mapa visible y no la de un mapa oculto');
select ok(pg_temp.can(10) and not pg_temp.can(12), 'lee la capa resultado visible y no la capa oculta');
select ok(not (pg_temp.can(1) or pg_temp.can(3) or pg_temp.can(5) or pg_temp.can(9)),
  'tener una edición no abre la original: nadie la usa, Ana no la lee');
select pg_temp.as_carla();
select ok(not (pg_temp.can(2) or pg_temp.can(6) or pg_temp.can(10)),
  'alguien de otro mundo no lee ningún resultado, aunque lo use algo visible');

-- ── «Volver a la original»: el bloque, la base y la capa vuelven a apuntar a la fuente ──
select pg_temp.as_admin();
update public.blocks set content = jsonb_build_object('asset_id', pg_temp.aid(1))
  where id = 'b4000000-0000-0000-0000-000000000001';
update public.maps set base_asset_id = pg_temp.aid(5) where id = 'b1000000-0000-0000-0000-000000000001';
update public.map_layers set asset_id = pg_temp.aid(9) where id = 'b2000000-0000-0000-0000-000000000001';

select pg_temp.as_ana();
select ok(not (pg_temp.can(2) or pg_temp.can(6) or pg_temp.can(10)),
  'al volver a la original, Ana ya no lee los resultados (nadie visible los usa)');
select ok(pg_temp.can(1) and pg_temp.can(5) and pg_temp.can(9), 'y sí las originales, que ahora usa lo visible');
select pg_temp.as_gm();
select ok(pg_temp.can(2) and pg_temp.can(4) and pg_temp.can(6) and pg_temp.can(8) and pg_temp.can(10) and pg_temp.can(12),
  'el GM lee todos los resultados de su mundo, los use algo o no');
select pg_temp.as_carla();
select ok(not (pg_temp.can(1) or pg_temp.can(5) or pg_temp.can(9)), 'alguien de otro mundo tampoco lee las originales');
select pg_temp.as_ana();
select ok(not (pg_temp.can(3) or pg_temp.can(7) or pg_temp.can(11)),
  'las originales de lo que sigue oculto tampoco se abren a Ana');

select * from finish();
rollback;
