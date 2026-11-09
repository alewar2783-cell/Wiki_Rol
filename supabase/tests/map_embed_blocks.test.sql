-- Tests pgTAP de F8b (Mapas): el bloque `map_embed` es solo del GM, igual que el de audio.
-- Los jugadores escriben bloques en sus diarios y notas; sin el disparador uno podría pegar un bloque `map_embed`
-- con el id de un mapa oculto que alguna vez vio. Se prueba con el rol de la base (que se salta RLS) y la identidad
-- real del usuario: así falla el disparador `blocks_audio_gm_only`, no las políticas.
begin;
select plan(8);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}');

create function pg_temp.as_ana() returns void language sql as $$
  select set_config('role', 'postgres', true),
         set_config('request.jwt.claims', json_build_object('sub', '22222222-2222-2222-2222-222222222222', 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_gm() returns void language sql as $$
  select set_config('role', 'postgres', true),
         set_config('request.jwt.claims', json_build_object('sub', '11111111-1111-1111-1111-111111111111', 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_server() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-embed', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');
insert into public.pages (id, world_id, title, visibility) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Visible', 'all');

-- ── Jugador (Ana) ──
select pg_temp.as_ana();
select throws_ok($$
  insert into public.blocks (world_id, page_id, type, content, position)
  values ('a0000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000', 'map_embed',
          jsonb_build_object('map_id', 'b1000000-0000-0000-0000-000000000001'), 'z0')
$$, '42501', null, 'un jugador no puede crear un bloque de mapa');

-- un bloque de texto que ya existe (lo crea el servidor) no se puede convertir en mapa
select pg_temp.as_server();
insert into public.blocks (id, world_id, page_id, type, content, position) values
  ('c0000000-0000-0000-0000-000000000300', 'a0000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000', 'paragraph', '{}', 'z2');
select pg_temp.as_ana();
select throws_ok($$
  update public.blocks set type = 'map_embed' where id = 'c0000000-0000-0000-0000-000000000300'
$$, '42501', null, 'ni convertir uno de texto en mapa');

-- ni cambiarle el contenido a uno de mapa que ya existe
select pg_temp.as_server();
insert into public.blocks (id, world_id, page_id, type, content, position) values
  ('c0000000-0000-0000-0000-000000000301', 'a0000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000', 'map_embed', '{}', 'z3');
select pg_temp.as_ana();
select throws_ok($$
  update public.blocks set content = '{"map_id": "b1000000-0000-0000-0000-000000000001"}'::jsonb
  where id = 'c0000000-0000-0000-0000-000000000301'
$$, '42501', null, 'ni cambiar el contenido de un bloque de mapa');

-- el audio sigue restringido igual
select throws_ok($$
  insert into public.blocks (world_id, page_id, type, content, position)
  values ('a0000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000', 'audio', '{}', 'z4')
$$, '42501', null, 'un jugador sigue sin poder crear un bloque de audio');

-- un jugador sigue pudiendo crear bloques de otros tipos (el disparador no es una barrera general)
select lives_ok($$
  insert into public.blocks (world_id, page_id, type, content, position)
  values ('a0000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000', 'paragraph', '{}', 'z5')
$$, 'pero sí uno de texto');

-- ── GM ──
select pg_temp.as_gm();
select lives_ok($$
  insert into public.blocks (world_id, page_id, type, content, position)
  values ('a0000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000', 'map_embed', '{}', 'z1')
$$, 'el GM sí puede crear un bloque de mapa');
select lives_ok($$
  insert into public.blocks (world_id, page_id, type, content, position)
  values ('a0000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000', 'audio', '{}', 'z6')
$$, 'y uno de audio');

-- ── Servidor (sin sesión: seed y migraciones) ──
select pg_temp.as_server();
select lives_ok($$
  insert into public.blocks (world_id, page_id, type, content, position)
  values ('a0000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000', 'map_embed', '{}', 'z7')
$$, 'el propio servidor (auth.uid() nulo) no queda bloqueado');

select * from finish();
rollback;
