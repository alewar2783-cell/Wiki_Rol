-- Tests pgTAP de F2.5: imágenes del mundo (PERMISSIONS §6).
-- Mundo con una página para todos y un bloque de imagen que la usa.
begin;
select plan(14);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('44444444-4444-4444-4444-444444444444', 'intruso@test.local', '{"full_name": "Intruso"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.ana_sees() returns text language sql as $$
  select (select count(*) from public.assets)::text || '/' ||
         (select count(*) from storage.objects where bucket_id = 'world-assets')::text;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id)
  values ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');

select is((select public from storage.buckets where id = 'world-assets'), false,
  'el bucket world-assets es privado');

-- ── El GM sube una imagen ────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$
  insert into storage.objects (bucket_id, name, owner_id) values
    ('world-assets', 'a0000000-0000-0000-0000-000000000000/c0000000-0000-0000-0000-000000000001.webp', '11111111-1111-1111-1111-111111111111'),
    ('world-assets', 'a0000000-0000-0000-0000-000000000000/c0000000-0000-0000-0000-000000000001_thumb.webp', '11111111-1111-1111-1111-111111111111')
$$, 'el GM sube a la carpeta de su mundo');
select lives_ok($$
  insert into public.assets (id, world_id, storage_path, thumb_path, mime, size_bytes, width, height) values (
    'c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000',
    'a0000000-0000-0000-0000-000000000000/c0000000-0000-0000-0000-000000000001.webp',
    'a0000000-0000-0000-0000-000000000000/c0000000-0000-0000-0000-000000000001_thumb.webp',
    'image/webp', 1234, 800, 600)
$$, 'y registra el archivo');
select throws_ok($$
  insert into public.assets (world_id, storage_path, mime, size_bytes)
  values ('a0000000-0000-0000-0000-000000000000', 'otro-mundo/x.webp', 'image/webp', 1)
$$, '23514', null, 'un archivo tiene que estar en la carpeta de su mundo');

insert into public.pages (id, world_id, title, visibility)
  values ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Mapa', 'all');

-- ── Sin ningún bloque que la use, la jugadora no la ve ───────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.ana_sees(), '0/0', 'una imagen que no usa ningún bloque visible no se puede leer');
select throws_ok($$
  insert into storage.objects (bucket_id, name, owner_id) values
    ('world-assets', 'a0000000-0000-0000-0000-000000000000/hack.webp', '22222222-2222-2222-2222-222222222222')
$$, '42501', null, 'un jugador no puede subir archivos al mundo');
select throws_ok($$
  insert into public.assets (world_id, storage_path, mime, size_bytes)
  values ('a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/h.webp', 'image/webp', 1)
$$, '42501', null, 'ni registrar archivos');

-- ── El GM la pone en un bloque visible ───────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.apply_block_ops('b0000000-0000-0000-0000-000000000001', '[
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a1","type":"image","content":{"asset_id":"c0000000-0000-0000-0000-000000000001"},"position":"a0"}
]');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.ana_sees(), '1/2', 'con un bloque visible, la jugadora puede leer la imagen y su miniatura');

-- ── El GM esconde el bloque ──────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.apply_block_ops('b0000000-0000-0000-0000-000000000001', '[
  {"op":"setVisibility","id":"00000000-0000-0000-0000-0000000000a1","visibility":"gm","visible_to":[]}
]');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.ana_sees(), '0/0', 'si el bloque se oculta, el archivo deja de poder leerse');

-- ── Un bloque visible y otro oculto: gana el visible ─────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.apply_block_ops('b0000000-0000-0000-0000-000000000001', '[
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a2","type":"image","content":{"asset_id":"c0000000-0000-0000-0000-000000000001"},"position":"a1"}
]');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.ana_sees(), '1/2', 'usada por un bloque visible y otro oculto, se ve (PERMISSIONS §6)');

-- ── Página oculta o en la papelera ───────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.pages set visibility = 'gm' where id = 'b0000000-0000-0000-0000-000000000001';
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.ana_sees(), '0/0', 'si la página se oculta, sus imágenes tampoco se leen');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.pages set visibility = 'all' where id = 'b0000000-0000-0000-0000-000000000001';
select public.trash_page('b0000000-0000-0000-0000-000000000001');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.ana_sees(), '0/0', 'ni si está en la papelera');

-- ── El GM siempre; un no miembro nunca ───────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.assets), 1, 'el GM ve los archivos de su mundo aunque nadie los use');
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is((select count(*)::int from storage.objects where bucket_id = 'world-assets'), 0,
  'un no miembro no puede leer nada');

select * from finish();
rollback;
