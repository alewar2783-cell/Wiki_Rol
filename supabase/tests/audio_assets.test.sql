-- Tests pgTAP de F8a: quién puede leer un archivo de audio (y la portada de su bloque) con can_read_asset.
-- El audio no tiene visibilidad propia: se lee si se ve el bloque `audio` o la propiedad `audio` que lo usa.
begin;
select plan(15);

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
create function pg_temp.id(p_n int) returns uuid language sql as $$
  select ('c0000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;
create function pg_temp.can(p_asset int) returns boolean language sql as $$ select public.can_read_asset(pg_temp.id(p_asset)); $$;

-- Mundo con GM y Ana (Bruno es de afuera); otro mundo del mismo GM
insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-audio', '11111111-1111-1111-1111-111111111111'),
  ('a1000000-0000-0000-0000-000000000000', 'Otro', 'otro-audio', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');

-- 1 audio de bloque visible · 2 su portada · 3 audio de bloque oculto · 4 audio de bloque en página oculta
-- 5 audio de bloque borrado · 6 audio de propiedad visible · 7 audio de propiedad oculta · 8 audio de OTRO mundo
insert into public.assets (id, world_id, storage_path, kind, mime, size_bytes, duration_s) values
  (pg_temp.id(1), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/c1.mp3', 'audio', 'audio/mpeg', 100, 60),
  (pg_temp.id(2), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/c2.webp', 'image', 'image/webp', 100, null),
  (pg_temp.id(3), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/c3.mp3', 'audio', 'audio/mpeg', 100, 60),
  (pg_temp.id(4), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/c4.mp3', 'audio', 'audio/mpeg', 100, 60),
  (pg_temp.id(5), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/c5.mp3', 'audio', 'audio/mpeg', 100, 60),
  (pg_temp.id(6), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/c6.mp3', 'audio', 'audio/mpeg', 100, 60),
  (pg_temp.id(7), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/c7.mp3', 'audio', 'audio/mpeg', 100, 60),
  (pg_temp.id(8), 'a1000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000/c8.mp3', 'audio', 'audio/mpeg', 100, 60);

insert into public.pages (id, world_id, title, visibility) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Visible', 'all'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Secreta', 'gm');

insert into public.blocks (id, world_id, page_id, type, content, position, visibility) values
  (pg_temp.id(101), 'a0000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000', 'audio',
   jsonb_build_object('asset_id', pg_temp.id(1), 'cover_asset_id', pg_temp.id(2)), 'a0', 'all'),
  (pg_temp.id(103), 'a0000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000', 'audio',
   jsonb_build_object('asset_id', pg_temp.id(3)), 'a1', 'gm'),
  (pg_temp.id(104), 'a0000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000', 'audio',
   jsonb_build_object('asset_id', pg_temp.id(4)), 'a0', 'all'),
  (pg_temp.id(105), 'a0000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000', 'audio',
   jsonb_build_object('asset_id', pg_temp.id(5)), 'a2', 'all'),
  (pg_temp.id(108), 'a0000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000', 'audio',
   jsonb_build_object('asset_id', pg_temp.id(8)), 'a3', 'all');
update public.blocks set deleted_at = now() where id = pg_temp.id(105);

-- Propiedades de tipo audio en la página visible: una visible y otra solo para el GM
insert into public.property_definitions (id, world_id, page_id, key, label, type, position) values
  (pg_temp.id(201), 'a0000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000', 'voz', 'Voz', 'audio', 'a0'),
  (pg_temp.id(202), 'a0000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000', 'voz_secreta', 'Voz secreta', 'audio', 'a1');
update public.property_definitions set visibility = 'gm' where id = pg_temp.id(202);
insert into public.page_property_values (world_id, page_id, property_id, value) values
  ('a0000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000', pg_temp.id(201),
   jsonb_build_object('asset_id', pg_temp.id(6))),
  ('a0000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000', pg_temp.id(202),
   jsonb_build_object('asset_id', pg_temp.id(7)));

-- ── Bloques de audio ─────────────────────────────────────────────────────
select pg_temp.as_ana();
select ok(pg_temp.can(1) and pg_temp.can(2), 'Ana lee el audio de un bloque visible y la portada de ese bloque');
select ok(not pg_temp.can(3), 'no lee el audio de un bloque solo del GM');
select ok(not pg_temp.can(4), 'ni el de un bloque en una página solo del GM');
select ok(not pg_temp.can(5), 'ni el de un bloque en la papelera');
select ok(not pg_temp.can(8), 'ni un audio de OTRO mundo aunque lo use un bloque visible');

-- ── Propiedades de audio ─────────────────────────────────────────────────
select ok(pg_temp.can(6), 'Ana lee el audio de una propiedad visible');
select ok(not pg_temp.can(7), 'y no el de una propiedad oculta');

-- ── Quien está afuera, el GM y las reglas de escritura ───────────────────
select pg_temp.as_bruno();
select ok(not pg_temp.can(1) and not pg_temp.can(6), 'alguien de afuera no lee ningún audio');
select pg_temp.as_gm();
select ok(pg_temp.can(3) and pg_temp.can(4) and pg_temp.can(7), 'el GM lee todo lo de su mundo');

select pg_temp.as_ana();
select throws_ok($$
  insert into public.assets (world_id, storage_path, kind, mime, size_bytes)
  values ('a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/hack.mp3', 'audio', 'audio/mpeg', 10)
$$, '42501', null, 'un jugador no puede registrar un audio');

select pg_temp.as_admin();
select throws_ok($$
  insert into public.assets (world_id, storage_path, kind, mime, size_bytes, duration_s)
  values ('a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/cero.mp3', 'audio', 'audio/mpeg', 10, 0)
$$, '23514', null, 'la duración no puede ser 0');


-- ── Solo el GM pone audios en los bloques (un jugador podría apuntar a un audio oculto cuyo id conoce) ──
-- Se prueba por el camino REAL del cliente (rol `authenticated` + apply_block_ops) en la página de objeto de Ana: con el
-- rol `postgres` el disparador ya no mira a nadie (solo bloquea las escrituras del cliente; las copias hechas por
-- funciones security definer tienen que seguir funcionando), así que se exige el mensaje exacto del disparador.
select pg_temp.as_admin();
insert into public.campaigns (id, world_id, name)
  values ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name)
  values ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id)
  values ('71000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222');
insert into public.participations (id, world_id, playthrough_id, character_id)
  values ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', '71000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');
create function pg_temp.lyra() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.catalog(p_name text) returns uuid language sql security definer as $$
  select id from public.world_items where world_id = 'a0000000-0000-0000-0000-000000000000' and name = p_name;
$$;
create function pg_temp.ana_page() returns uuid language sql security definer as $$
  select page_id from public.sheet_items where sheet_id = pg_temp.lyra() and name = 'Poción' order by created_at, id limit 1;
$$;
select pg_temp.as_gm();
select public.create_catalog_item('a0000000-0000-0000-0000-000000000000', 'Poción');
select public.set_catalog_item_public(pg_temp.catalog('Poción'), true);
select public.ensure_catalog_page(pg_temp.catalog('Poción'));
select pg_temp.as_ana();
select public.take_catalog_item(pg_temp.lyra(), pg_temp.catalog('Poción'), 1);

select lives_ok(format($$ select public.apply_block_ops(%L,
  '[{"op": "insert", "id": "c0000000-0000-0000-0000-000000000300", "type": "paragraph", "content": {}, "position": "z2"}]') $$,
  pg_temp.ana_page()), 'control: Ana sí crea un bloque de texto en su página');
select throws_ok(format($$ select public.apply_block_ops(%L,
  '[{"op": "insert", "id": "c0000000-0000-0000-0000-000000000301", "type": "audio",
     "content": {"asset_id": "c0000000-0000-0000-0000-000000000003"}, "position": "z0"}]') $$, pg_temp.ana_page()),
  '42501', 'solo el GM puede poner audios, mapas e imágenes', 'un jugador no puede crear un bloque de audio');
select throws_ok(format($$ select public.apply_block_ops(%L,
  '[{"op": "update", "id": "c0000000-0000-0000-0000-000000000300", "type": "audio"}]') $$, pg_temp.ana_page()),
  '42501', 'solo el GM puede poner audios, mapas e imágenes', 'ni convertir uno de texto en audio');
select pg_temp.as_gm();
select lives_ok(format($$ select public.apply_block_ops(%L,
  '[{"op": "insert", "id": "c0000000-0000-0000-0000-000000000302", "type": "audio", "content": {}, "position": "z1"}]') $$,
  pg_temp.ana_page()), 'el GM sí puede');

select * from finish();
rollback;
