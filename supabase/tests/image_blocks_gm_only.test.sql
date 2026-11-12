-- Tests pgTAP de F9a (editor de imágenes): los bloques `image`, `audio` y `map_embed` son solo del GM cuando los escribe
-- el cliente (un jugador). Excepciones inofensivas: editar el pie u otros campos sin cambiar el archivo o el mapa al que
-- apunta el bloque, y deshacer un borrado (operación restore) de una fila idéntica.
-- Aquí se prueba por el camino REAL del cliente (rol `authenticated` + apply_block_ops): con el rol `postgres`
-- el disparador no mira a nadie (current_user ya no es `authenticated`), y un insert directo como `authenticated` falla
-- antes por permisos (un 42501 vacío). Por eso todas las pruebas negativas exigen el MENSAJE exacto del disparador.
-- Las copias hechas por funciones security definer (copy_item_page, take_catalog_item, etc.) de bloques escritos por el
-- GM tienen que seguir funcionando para los jugadores.
begin;
select plan(31);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
create function pg_temp.as_server() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.world() returns uuid language sql as $$ select 'a0000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.lyra() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.catalog(p_name text) returns uuid language sql security definer as $$
  select id from public.world_items where world_id = pg_temp.world() and name = p_name;
$$;
create function pg_temp.page_of(p_item uuid) returns uuid language sql security definer as $$
  select page_id from public.world_items where id = p_item;
$$;
-- La página de objeto que Ana recibe al tomar la Poción (la dueña puede escribir bloques en ella)
create function pg_temp.ana_page() returns uuid language sql security definer as $$
  select page_id from public.sheet_items where sheet_id = pg_temp.lyra() and name = 'Poción' order by created_at, id limit 1;
$$;
create function pg_temp.blocks_on(p_page uuid, p_type text) returns bigint language sql security definer as $$
  select count(*) from public.blocks where page_id = p_page and type = p_type and deleted_at is null;
$$;
-- el id del bloque de ese tipo que Ana recibió en su copia (vivo o en la papelera)
create function pg_temp.ana_block(p_type text) returns uuid language sql security definer as $$
  select id from public.blocks where page_id = pg_temp.ana_page() and type = p_type order by position limit 1;
$$;
create function pg_temp.caption_of(p_type text) returns text language sql security definer as $$
  select content ->> 'caption' from public.blocks where id = pg_temp.ana_block(p_type);
$$;
-- Modela copy_item_page: una función security definer (dueña = quien corre el test) que inserta un bloque `image`
-- mientras los claims del JWT siguen siendo los de Ana
create function pg_temp.definer_insert_image(p_page uuid, p_id uuid) returns void language sql security definer as $$
  insert into public.blocks (id, world_id, page_id, type, content, position)
  values (p_id, pg_temp.world(), p_page, 'image', '{}', 'z9');
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-image-blocks', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');
insert into public.campaigns (id, world_id, name)
  values ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name)
  values ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id)
  values ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222');
insert into public.participations (id, world_id, playthrough_id, character_id)
  values ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');

-- ── El GM arma una Poción pública con una imagen, un audio y un mapa en su página ──
select pg_temp.as_gm();
select public.create_catalog_item(pg_temp.world(), 'Poción');
select public.set_catalog_item_public(pg_temp.catalog('Poción'), true);
select public.ensure_catalog_page(pg_temp.catalog('Poción'));
select lives_ok($$
  select public.apply_block_ops(pg_temp.page_of(pg_temp.catalog('Poción')),
    '[{"op": "insert", "id": "b1000000-0000-0000-0000-000000000001", "type": "image",
       "content": {"asset_id": "b1000000-0000-0000-0000-0000000000a1", "caption": "Frasco"}, "position": "a0"},
      {"op": "insert", "id": "b1000000-0000-0000-0000-000000000002", "type": "paragraph", "content": {"text": "Cura."}, "position": "a1"},
      {"op": "insert", "id": "b1000000-0000-0000-0000-000000000003", "type": "audio",
       "content": {"asset_id": "b1000000-0000-0000-0000-0000000000b1", "cover_asset_id": "b1000000-0000-0000-0000-0000000000b2", "caption": "Burbujeo"}, "position": "a2"},
      {"op": "insert", "id": "b1000000-0000-0000-0000-000000000004", "type": "map_embed",
       "content": {"map_id": "b1000000-0000-0000-0000-0000000000c1", "caption": "Donde crece"}, "position": "a3"}]')
$$, 'el GM pone bloques de imagen, audio y mapa por apply_block_ops');

-- ── Copia hecha por una función security definer en nombre de un jugador (copy_item_page) ──
select pg_temp.as_ana();
select lives_ok($$ select public.take_catalog_item(pg_temp.lyra(), pg_temp.catalog('Poción'), 1) $$,
  'Ana toma la Poción: la copia de la imagen, el audio y el mapa del GM no se bloquea');
select is(pg_temp.blocks_on(pg_temp.ana_page(), 'image'), 1::bigint, 'y la imagen llegó a su página');
select is(pg_temp.blocks_on(pg_temp.ana_page(), 'audio') + pg_temp.blocks_on(pg_temp.ana_page(), 'map_embed'), 2::bigint,
  'y también el audio y el mapa');
select lives_ok(format($$ select pg_temp.definer_insert_image(%L, 'b1000000-0000-0000-0000-000000000010') $$, pg_temp.ana_page()),
  'una función security definer inserta una imagen con los claims de Ana');

-- ── Jugador (Ana) por el camino del cliente ──
select lives_ok(format($$ select public.apply_block_ops(%L,
  '[{"op": "insert", "id": "b1000000-0000-0000-0000-000000000020", "type": "paragraph", "content": {"text": "Mía."}, "position": "b0"}]') $$,
  pg_temp.ana_page()), 'control: Ana sí inserta un párrafo en su página');
select throws_ok(format($$ select public.apply_block_ops(%L,
  '[{"op": "insert", "id": "b1000000-0000-0000-0000-000000000021", "type": "image", "content": {}, "position": "b1"}]') $$,
  pg_temp.ana_page()), '42501', 'solo el GM puede poner audios, mapas e imágenes', 'Ana no inserta un bloque de imagen');
select throws_ok(format($$ select public.apply_block_ops(%L,
  '[{"op": "restore", "id": "b1000000-0000-0000-0000-000000000022", "type": "image", "content": {}, "position": "b2"}]') $$,
  pg_temp.ana_page()), '42501', 'solo el GM puede poner audios, mapas e imágenes', 'ni lo mete por la operación restore');
select throws_ok(format($$ select public.apply_block_ops(%L,
  '[{"op": "update", "id": "b1000000-0000-0000-0000-000000000020", "type": "image"}]') $$,
  pg_temp.ana_page()), '42501', 'solo el GM puede poner audios, mapas e imágenes', 'Ana no convierte un párrafo en imagen');

-- ── Editar lo copiado: el pie de foto sí, el archivo no ──
select lives_ok(format($$ select public.apply_block_ops(%L, jsonb_build_array(jsonb_build_object(
  'op', 'update', 'id', pg_temp.ana_block('image'), 'content',
  '{"asset_id": "b1000000-0000-0000-0000-0000000000a1", "caption": "Mi frasco"}'::jsonb))) $$, pg_temp.ana_page()),
  'Ana edita el pie de la imagen del GM copiada a su página (no se rompe su guardado)');
select is(pg_temp.caption_of('image'), 'Mi frasco', 'y el pie quedó guardado');
select lives_ok(format($$ select public.apply_block_ops(%L, jsonb_build_array(jsonb_build_object(
  'op', 'update', 'id', pg_temp.ana_block('audio'), 'content',
  '{"asset_id": "b1000000-0000-0000-0000-0000000000b1", "cover_asset_id": "b1000000-0000-0000-0000-0000000000b2", "caption": "Mío"}'::jsonb))) $$,
  pg_temp.ana_page()), 'lo mismo con el pie de un audio copiado');
select lives_ok(format($$ select public.apply_block_ops(%L, jsonb_build_array(jsonb_build_object(
  'op', 'update', 'id', pg_temp.ana_block('map_embed'), 'content',
  '{"map_id": "b1000000-0000-0000-0000-0000000000c1", "caption": "Mío"}'::jsonb))) $$, pg_temp.ana_page()),
  'y con el de un mapa copiado');
select throws_ok(format($$ select public.apply_block_ops(%L, jsonb_build_array(jsonb_build_object(
  'op', 'update', 'id', pg_temp.ana_block('image'), 'content',
  '{"asset_id": "b1000000-0000-0000-0000-0000000000ff", "caption": "Mi frasco"}'::jsonb))) $$, pg_temp.ana_page()),
  '42501', 'solo el GM puede poner audios, mapas e imágenes', 'pero no cambia el archivo de la imagen');
select throws_ok(format($$ select public.apply_block_ops(%L, jsonb_build_array(jsonb_build_object(
  'op', 'update', 'id', pg_temp.ana_block('image'), 'content', '{"caption": "Mi frasco"}'::jsonb))) $$, pg_temp.ana_page()),
  '42501', 'solo el GM puede poner audios, mapas e imágenes', 'ni se lo quita');
select throws_ok(format($$ select public.apply_block_ops(%L, jsonb_build_array(jsonb_build_object(
  'op', 'update', 'id', pg_temp.ana_block('audio'), 'content',
  '{"asset_id": "b1000000-0000-0000-0000-0000000000b1", "cover_asset_id": "b1000000-0000-0000-0000-0000000000ff"}'::jsonb))) $$,
  pg_temp.ana_page()), '42501', 'solo el GM puede poner audios, mapas e imágenes', 'ni cambia la portada de un audio');
select throws_ok(format($$ select public.apply_block_ops(%L, jsonb_build_array(jsonb_build_object(
  'op', 'update', 'id', pg_temp.ana_block('audio'), 'content',
  '{"asset_id": "b1000000-0000-0000-0000-0000000000ff", "cover_asset_id": "b1000000-0000-0000-0000-0000000000b2"}'::jsonb))) $$,
  pg_temp.ana_page()), '42501', 'solo el GM puede poner audios, mapas e imágenes', 'ni el archivo de un audio');
select throws_ok(format($$ select public.apply_block_ops(%L, jsonb_build_array(jsonb_build_object(
  'op', 'update', 'id', pg_temp.ana_block('map_embed'), 'content', '{"map_id": "b1000000-0000-0000-0000-0000000000ff"}'::jsonb))) $$,
  pg_temp.ana_page()), '42501', 'solo el GM puede poner audios, mapas e imágenes', 'ni el mapa de un bloque de mapa');
select throws_ok(format($$ select public.apply_block_ops(%L, jsonb_build_array(jsonb_build_object(
  'op', 'update', 'id', pg_temp.ana_block('image'), 'type', 'audio'))) $$, pg_temp.ana_page()),
  '42501', 'solo el GM puede poner audios, mapas e imágenes', 'ni cambia el tipo de un bloque restringido por otro restringido');

-- ── Borrar y deshacer (operación restore) ──
select lives_ok(format($$ select public.apply_block_ops(%L, jsonb_build_array(jsonb_build_object(
  'op', 'delete', 'id', pg_temp.ana_block('image')))) $$, pg_temp.ana_page()), 'Ana borra la imagen copiada');
select is(pg_temp.blocks_on(pg_temp.ana_page(), 'image'), 1::bigint, 'y ya no está viva (queda solo la que insertó la función definer)');
select throws_ok(format($$ select public.apply_block_ops(%L, jsonb_build_array(jsonb_build_object(
  'op', 'restore', 'id', pg_temp.ana_block('image'), 'type', 'image', 'position', 'a0',
  'content', '{"asset_id": "b1000000-0000-0000-0000-0000000000ff", "caption": "Mi frasco"}'::jsonb))) $$, pg_temp.ana_page()),
  '42501', 'solo el GM puede poner audios, mapas e imágenes', 'deshacer con OTRO archivo falla');
select throws_ok(format($$ select public.apply_block_ops(%L, jsonb_build_array(jsonb_build_object(
  'op', 'restore', 'id', 'b1000000-0000-0000-0000-000000000099', 'type', 'image', 'position', 'a0',
  'content', '{"asset_id": "b1000000-0000-0000-0000-0000000000a1"}'::jsonb))) $$, pg_temp.ana_page()),
  '42501', 'solo el GM puede poner audios, mapas e imágenes', 'deshacer con un id que no existe (una imagen nueva) falla');
select lives_ok(format($$ select public.apply_block_ops(%L, jsonb_build_array(jsonb_build_object(
  'op', 'restore', 'id', pg_temp.ana_block('image'), 'type', 'image', 'position', 'a0',
  'content', '{"asset_id": "b1000000-0000-0000-0000-0000000000a1", "caption": "Mi frasco"}'::jsonb))) $$, pg_temp.ana_page()),
  'deshacer el borrado con el mismo archivo funciona');
select is(pg_temp.blocks_on(pg_temp.ana_page(), 'image'), 2::bigint, 'y la imagen vuelve');
select lives_ok(format($$ select public.apply_block_ops(%L, jsonb_build_array(
  jsonb_build_object('op', 'delete', 'id', pg_temp.ana_block('audio')),
  jsonb_build_object('op', 'delete', 'id', pg_temp.ana_block('map_embed')))) $$, pg_temp.ana_page()),
  'Ana borra el audio y el mapa copiados');
select lives_ok(format($$ select public.apply_block_ops(%L, jsonb_build_array(
  jsonb_build_object('op', 'restore', 'id', pg_temp.ana_block('audio'), 'type', 'audio', 'position', 'a2',
    'content', '{"asset_id": "b1000000-0000-0000-0000-0000000000b1", "cover_asset_id": "b1000000-0000-0000-0000-0000000000b2"}'::jsonb),
  jsonb_build_object('op', 'restore', 'id', pg_temp.ana_block('map_embed'), 'type', 'map_embed', 'position', 'a3',
    'content', '{"map_id": "b1000000-0000-0000-0000-0000000000c1"}'::jsonb))) $$, pg_temp.ana_page()),
  'y los restaura con deshacer');
select is(pg_temp.blocks_on(pg_temp.ana_page(), 'audio') + pg_temp.blocks_on(pg_temp.ana_page(), 'map_embed'), 2::bigint,
  'el audio y el mapa vuelven');

-- una imagen que ya existe en su página (la pone el servidor): no puede cambiarle el contenido
select pg_temp.as_server();
insert into public.blocks (id, world_id, page_id, type, content, position)
  values ('b1000000-0000-0000-0000-000000000030', pg_temp.world(), pg_temp.ana_page(), 'image', '{}', 'c0');
select pg_temp.as_ana();
select throws_ok(format($$ select public.apply_block_ops(%L,
  '[{"op": "update", "id": "b1000000-0000-0000-0000-000000000030", "content": {"asset_id": "b1000000-0000-0000-0000-0000000000aa"}}]') $$,
  pg_temp.ana_page()), '42501', 'solo el GM puede poner audios, mapas e imágenes', 'ni cambia el contenido de una imagen existente');

-- ── GM ──
select pg_temp.as_gm();
select lives_ok(format($$ select public.apply_block_ops(%L,
  '[{"op": "insert", "id": "b1000000-0000-0000-0000-000000000040", "type": "image", "content": {}, "position": "d0"},
    {"op": "update", "id": "b1000000-0000-0000-0000-000000000030", "content": {"asset_id": "b1000000-0000-0000-0000-0000000000aa"}}]') $$,
  pg_temp.ana_page()), 'el GM sí inserta y cambia imágenes (también en la página de Ana)');

-- ── Servidor (sin sesión: seed y migraciones) ──
select pg_temp.as_server();
select lives_ok(format($$
  insert into public.blocks (world_id, page_id, type, content, position)
  values (pg_temp.world(), %L, 'image', '{}', 'e0')
$$, pg_temp.ana_page()), 'el propio servidor (auth.uid() nulo) no queda bloqueado');

select * from finish();
rollback;
