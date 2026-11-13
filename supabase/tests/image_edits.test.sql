-- Tests pgTAP de F9a (Editor de imágenes): tabla image_edits, solo del GM.
-- Cada fila es el resultado de una edición: el archivo nuevo (asset_id), la original sobre la que se aplicó
-- (source_asset_id, siempre la raíz) y las anotaciones y filtros. Las anotaciones pueden llevar texto del GM,
-- así que un jugador no puede leer, insertar ni borrar nada. Los jugadores se prueban con la identidad real
-- (rol authenticated): cuentan las políticas, los permisos por columna y los disparadores.
begin;
select plan(30);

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

-- el error que da una sentencia, como «código mensaje» (para comprobar qué dice y qué no)
create function pg_temp.err(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'sin error';
exception when others then
  return sqlstate || ' ' || sqlerrm;
end;
$$;

-- archivos: c0…
create function pg_temp.aid(p_n int) returns uuid language sql as $$ select ('c0000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;

-- cuántas filas toca una sentencia (para probar que un jugador no borra nada sin que dé error)
create function pg_temp.changed(p_sql text) returns int language plpgsql as $$
declare n int;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end;
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-edits', '11111111-1111-1111-1111-111111111111'),
  ('a1000000-0000-0000-0000-000000000000', 'Otro', 'otro-edits', '11111111-1111-1111-1111-111111111111'),
  -- un mundo de OTRA persona: quien lo lleva es GM allí, pero no en Eldoria
  ('a2000000-0000-0000-0000-000000000000', 'Ajeno', 'ajeno-edits', '44444444-4444-4444-4444-444444444444');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');

-- Archivos: 1 = original de 1000×800 · 2, 4, 6, 7 = resultados de 1000×800 · 3 = de OTRO mundo
--           5 = sin medidas · 8 = de 5000×5000 (más grande que el tope del editor)
--           9 y 10 = de OTRO mundo, de 1234×567; el 10 es el resultado de una edición del 9 en ese mundo
insert into public.assets (id, world_id, storage_path, kind, mime, size_bytes, width, height) values
  (pg_temp.aid(1), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/e1.webp', 'image', 'image/webp', 100, 1000, 800),
  (pg_temp.aid(2), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/e2.webp', 'image', 'image/webp', 100, 1000, 800),
  (pg_temp.aid(3), 'a1000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000/e3.webp', 'image', 'image/webp', 100, 1000, 800),
  (pg_temp.aid(4), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/e4.webp', 'image', 'image/webp', 100, 1000, 800),
  (pg_temp.aid(5), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/e5.webp', 'image', 'image/webp', 100, null, null),
  (pg_temp.aid(6), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/e6.webp', 'image', 'image/webp', 100, 1000, 800),
  (pg_temp.aid(7), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/e7.webp', 'image', 'image/webp', 100, 1000, 800),
  (pg_temp.aid(8), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/e8.webp', 'image', 'image/webp', 100, 5000, 5000),
  (pg_temp.aid(9), 'a1000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000/e9.webp', 'image', 'image/webp', 100, 1234, 567),
  (pg_temp.aid(10), 'a1000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000/e10.webp', 'image', 'image/webp', 100, 1234, 567);
insert into public.image_edits (asset_id, world_id, source_asset_id, width, height) values
  (pg_temp.aid(10), 'a1000000-0000-0000-0000-000000000000', pg_temp.aid(9), 1234, 567);

-- ── El GM registra una edición y la lee ──────────────────────────────────
select pg_temp.as_gm();
select lives_ok($$
  insert into public.image_edits (asset_id, world_id, source_asset_id, annotations, filters, width, height)
  values (pg_temp.aid(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.aid(1),
          '[{"type": "rect", "x": 1, "y": 2, "width": 30, "height": 40, "color": "#ff0000", "strokeWidth": 4}]',
          '{"sepia": true}', 1000, 800)
$$, 'el GM registra una edición');
select is((select count(*)::int from public.image_edits where asset_id = pg_temp.aid(2)), 1,
  'el GM la lee');

-- ── Un jugador no ve ni escribe nada ─────────────────────────────────────
select pg_temp.as_ana();
select is((select count(*)::int from public.image_edits), 0, 'un jugador no lee ninguna edición');
select throws_ok($$
  insert into public.image_edits (asset_id, world_id, source_asset_id, width, height)
  values (pg_temp.aid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.aid(1), 1000, 800)
$$, '42501', null, 'un jugador no puede registrar una edición');
select is(pg_temp.changed($$ delete from public.image_edits where asset_id = pg_temp.aid(2) $$), 0,
  'un jugador no borra ninguna edición');
select pg_temp.as_admin();
select is((select count(*)::int from public.image_edits where asset_id = pg_temp.aid(2)), 1,
  'y la fila sigue ahí');

-- ── El GM de OTRO mundo tampoco (es GM en el suyo, no en Eldoria) ────────
select pg_temp.as_carla();
select is((select count(*)::int from public.image_edits), 0, 'el GM de otro mundo no lee las ediciones de Eldoria');
select throws_ok($$
  insert into public.image_edits (asset_id, world_id, source_asset_id, width, height)
  values (pg_temp.aid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.aid(1), 1000, 800)
$$, '42501', null, 'ni registrar una edición en Eldoria');

-- ── Reglas de la base (como GM) ──────────────────────────────────────────
select pg_temp.as_gm();
select throws_ok($$
  insert into public.image_edits (asset_id, world_id, source_asset_id, width, height)
  values (pg_temp.aid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.aid(3), 1000, 800)
$$, '23503', null, 'la original tiene que ser de este mundo');
select throws_ok($$
  insert into public.image_edits (asset_id, world_id, source_asset_id, width, height)
  values (pg_temp.aid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.aid(4), 1000, 800)
$$, '23514', null, 'la original no puede ser el propio resultado');
select throws_ok($$
  insert into public.image_edits (asset_id, world_id, source_asset_id, width, height)
  values (pg_temp.aid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.aid(2), 1000, 800)
$$, '23514', null, 'la original no puede ser el resultado de otra edición (siempre la raíz)');
select throws_ok($$
  insert into public.image_edits (asset_id, world_id, source_asset_id, annotations, width, height)
  values (pg_temp.aid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.aid(1),
          (select jsonb_agg('{"type": "rect"}'::jsonb) from generate_series(1, 401)), 1000, 800)
$$, '23514', null, 'como mucho 400 anotaciones');
select throws_ok($$
  insert into public.image_edits (asset_id, world_id, source_asset_id, annotations, width, height)
  values (pg_temp.aid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.aid(1),
          jsonb_build_array(repeat('a', 270000)), 1000, 800)
$$, '23514', null, 'las anotaciones pesan menos de 256 KB');
select throws_ok($$
  insert into public.image_edits (asset_id, world_id, source_asset_id, annotations, width, height)
  values (pg_temp.aid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.aid(1), '{}', 1000, 800)
$$, '23514', null, 'las anotaciones son un arreglo');
select throws_ok($$
  insert into public.image_edits (asset_id, world_id, source_asset_id, filters, width, height)
  values (pg_temp.aid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.aid(1), '[]', 1000, 800)
$$, '23514', null, 'los filtros son un objeto');
select throws_ok($$
  insert into public.image_edits (asset_id, world_id, source_asset_id, filters, width, height)
  values (pg_temp.aid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.aid(1),
          jsonb_build_object('k', repeat('a', 5000)), 1000, 800)
$$, '23514', null, 'los filtros pesan menos de 4 KB');
select throws_ok($$
  insert into public.image_edits (asset_id, world_id, source_asset_id, width, height)
  values (pg_temp.aid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.aid(1), 999, 800)
$$, '23514', null, 'el ancho tiene que coincidir con el del archivo');
select throws_ok($$
  insert into public.image_edits (asset_id, world_id, source_asset_id, width, height)
  values (pg_temp.aid(5), 'a0000000-0000-0000-0000-000000000000', pg_temp.aid(1), 1000, 800)
$$, '23514', null, 'un archivo sin medidas registradas no se acepta como resultado');
select throws_ok($$
  insert into public.image_edits (asset_id, world_id, source_asset_id, width, height)
  values (pg_temp.aid(8), 'a0000000-0000-0000-0000-000000000000', pg_temp.aid(1), 5000, 5000)
$$, '23514', null, 'más de 4096 px de lado no se acepta');

-- ── Lo que no se cuela por los mensajes de error ────────────────────────
select throws_ok($$
  insert into public.image_edits (asset_id, world_id, source_asset_id, width, height)
  values (pg_temp.aid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.aid(4), 1000, 800)
$$, '23514', null, 'el resultado no puede ser la original de otra edición (raíz en los dos sentidos)');
select throws_ok($$
  insert into public.image_edits (asset_id, world_id, source_asset_id, width, height, created_by)
  values (pg_temp.aid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.aid(1), 1000, 800,
          '22222222-2222-2222-2222-222222222222')
$$, '42501', null, 'el GM no puede fijar created_by (columna sin permiso)');
select throws_ok($$
  insert into public.image_edits (asset_id, world_id, source_asset_id, width, height)
  values (pg_temp.aid(4), null, pg_temp.aid(1), 1000, 800)
$$, '42501', 'Solo el GM puede registrar ediciones de imágenes', 'sin mundo: error limpio del GM, sin datos de archivos');
select alike(pg_temp.err($$
  insert into public.image_edits (asset_id, world_id, source_asset_id, width, height)
  values (pg_temp.aid(9), 'a0000000-0000-0000-0000-000000000000', pg_temp.aid(1), 1000, 800)
$$), '23503%'::text, 'un resultado de otro mundo falla por la clave foránea');
select unalike(pg_temp.err($$
  insert into public.image_edits (asset_id, world_id, source_asset_id, width, height)
  values (pg_temp.aid(9), 'a0000000-0000-0000-0000-000000000000', pg_temp.aid(1), 1000, 800)
$$), '%1234%'::text, 'y el mensaje no trae las medidas del archivo ajeno');
select alike(pg_temp.err($$
  insert into public.image_edits (asset_id, world_id, source_asset_id, width, height)
  values (pg_temp.aid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.aid(10), 1000, 800)
$$), '23503%'::text, 'una original de otro mundo no revela que allí es un resultado (falla por la clave foránea)');

-- ── Sin update; el GM borra; borrar el archivo borra la edición ──────────
select throws_ok($$
  update public.image_edits set annotations = '[]' where asset_id = pg_temp.aid(2)
$$, '42501', null, 'una edición no se modifica (se crea otra)');
select is(pg_temp.changed($$ delete from public.image_edits where asset_id = pg_temp.aid(2) $$), 1,
  'el GM puede borrar una edición');
select lives_ok($$
  insert into public.image_edits (asset_id, world_id, source_asset_id, width, height)
  values (pg_temp.aid(6), 'a0000000-0000-0000-0000-000000000000', pg_temp.aid(1), 1000, 800)
$$, 'el GM registra otra edición');
select pg_temp.as_admin();
delete from public.assets where id = pg_temp.aid(6);
select is((select count(*)::int from public.image_edits where asset_id = pg_temp.aid(6)), 0,
  'borrar el archivo resultado borra la edición');
-- (la auditoría anotó la edición borrada con el id del archivo)
select is((select count(*)::int from public.audit_log
           where table_name = 'image_edits' and row_id = pg_temp.aid(6)::text and op = 'insert'), 1,
  'la auditoría registra las ediciones');

select * from finish();
rollback;
