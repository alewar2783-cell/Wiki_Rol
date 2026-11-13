-- Tests pgTAP de F8b (Mapas): el bloque `map_embed` es solo del GM, igual que el de audio.
-- Los jugadores escriben bloques en sus diarios y notas; sin el disparador uno podría pegar un bloque `map_embed`
-- con el id de un mapa oculto que alguna vez vio. Se prueba por el camino REAL del cliente (rol `authenticated` +
-- apply_block_ops) en la página de objeto de Ana: con el rol `postgres` el disparador ya no mira a nadie (solo bloquea las
-- escrituras del cliente; las copias hechas por funciones security definer siguen funcionando), así que las pruebas
-- negativas exigen el mensaje exacto del disparador `blocks_audio_gm_only`.
begin;
select plan(8);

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
create function pg_temp.lyra() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.catalog(p_name text) returns uuid language sql security definer as $$
  select id from public.world_items where world_id = 'a0000000-0000-0000-0000-000000000000' and name = p_name;
$$;
-- La página de objeto que Ana recibe al tomar la Poción (la dueña puede escribir bloques en ella)
create function pg_temp.ana_page() returns uuid language sql security definer as $$
  select page_id from public.sheet_items where sheet_id = pg_temp.lyra() and name = 'Poción' order by created_at, id limit 1;
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-embed', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');
insert into public.campaigns (id, world_id, name)
  values ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name)
  values ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id)
  values ('71000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222');
insert into public.participations (id, world_id, playthrough_id, character_id)
  values ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', '71000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');
select pg_temp.as_gm();
select public.create_catalog_item('a0000000-0000-0000-0000-000000000000', 'Poción');
select public.set_catalog_item_public(pg_temp.catalog('Poción'), true);
select public.ensure_catalog_page(pg_temp.catalog('Poción'));
select pg_temp.as_ana();
select public.take_catalog_item(pg_temp.lyra(), pg_temp.catalog('Poción'), 1);

-- ── Jugador (Ana) ──
select throws_ok(format($$ select public.apply_block_ops(%L,
  '[{"op": "insert", "id": "c0000000-0000-0000-0000-000000000299", "type": "map_embed",
     "content": {"map_id": "b1000000-0000-0000-0000-000000000001"}, "position": "z0"}]') $$, pg_temp.ana_page()),
  '42501', 'solo el GM puede poner audios, mapas e imágenes', 'un jugador no puede crear un bloque de mapa');

-- un bloque de texto que ya existe (lo crea Ana) no se puede convertir en mapa
select lives_ok(format($$ select public.apply_block_ops(%L,
  '[{"op": "insert", "id": "c0000000-0000-0000-0000-000000000300", "type": "paragraph", "content": {}, "position": "z2"}]') $$,
  pg_temp.ana_page()), 'pero sí uno de texto (el disparador no es una barrera general)');
select throws_ok(format($$ select public.apply_block_ops(%L,
  '[{"op": "update", "id": "c0000000-0000-0000-0000-000000000300", "type": "map_embed"}]') $$, pg_temp.ana_page()),
  '42501', 'solo el GM puede poner audios, mapas e imágenes', 'ni convertir uno de texto en mapa');

-- ni cambiarle el contenido a uno de mapa que ya existe y no apunta a ningún mapa
select pg_temp.as_server();
insert into public.blocks (id, world_id, page_id, type, content, position) values
  ('c0000000-0000-0000-0000-000000000301', 'a0000000-0000-0000-0000-000000000000', pg_temp.ana_page(), 'map_embed', '{}', 'z3');
select pg_temp.as_ana();
select throws_ok(format($$ select public.apply_block_ops(%L,
  '[{"op": "update", "id": "c0000000-0000-0000-0000-000000000301", "content": {"map_id": "b1000000-0000-0000-0000-000000000001"}}]') $$,
  pg_temp.ana_page()), '42501', 'solo el GM puede poner audios, mapas e imágenes', 'ni cambiar el mapa de un bloque de mapa');

-- el audio sigue restringido igual
select throws_ok(format($$ select public.apply_block_ops(%L,
  '[{"op": "insert", "id": "c0000000-0000-0000-0000-000000000302", "type": "audio", "content": {}, "position": "z4"}]') $$,
  pg_temp.ana_page()), '42501', 'solo el GM puede poner audios, mapas e imágenes', 'un jugador sigue sin poder crear un bloque de audio');

-- ── GM ──
select pg_temp.as_gm();
select lives_ok(format($$ select public.apply_block_ops(%L,
  '[{"op": "insert", "id": "c0000000-0000-0000-0000-000000000303", "type": "map_embed", "content": {}, "position": "z1"}]') $$,
  pg_temp.ana_page()), 'el GM sí puede crear un bloque de mapa');
select lives_ok(format($$ select public.apply_block_ops(%L,
  '[{"op": "insert", "id": "c0000000-0000-0000-0000-000000000304", "type": "audio", "content": {}, "position": "z6"}]') $$,
  pg_temp.ana_page()), 'y uno de audio');

-- ── Servidor (sin sesión: seed y migraciones) ──
select pg_temp.as_server();
select lives_ok(format($$
  insert into public.blocks (world_id, page_id, type, content, position)
  values ('a0000000-0000-0000-0000-000000000000', %L, 'map_embed', '{}', 'z7')
$$, pg_temp.ana_page()), 'el propio servidor (auth.uid() nulo) no queda bloqueado');

select * from finish();
rollback;
