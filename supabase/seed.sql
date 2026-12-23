-- Datos de prueba para el desarrollo LOCAL (se cargan con: pnpm db:reset).
-- ⚠ Solo para tu PC: estas cuentas y contraseñas nunca deben existir en producción.
--
-- Cuentas de prueba (contraseña de todas: wiki-local-1234):
--   gm@wiki.local     → el Creador / GM
--   ana@wiki.local    → jugadora
--   bruno@wiki.local  → jugador
--   intruso@wiki.local → no es miembro de ningún mundo
--
-- Mundo demo "Eldoria" (PERMISSIONS §9.1), al final de este archivo.

-- Crea una cuenta de email y contraseña igual que lo haría Supabase Auth.
-- (Los campos de texto vacíos '' son necesarios: Supabase Auth falla si están en NULL.)
create function pg_temp.create_test_user(p_id uuid, p_email text, p_name text)
returns void
language sql
as $$
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new
  ) values (
    '00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email,
    extensions.crypt('wiki-local-1234', extensions.gen_salt('bf')), now(),
    '{"provider": "email", "providers": ["email"]}', jsonb_build_object('full_name', p_name),
    now(), now(), '', '', '', ''
  );

  insert into auth.identities (
    id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
  ) values (
    gen_random_uuid(), p_id, p_id::text,
    jsonb_build_object('sub', p_id::text, 'email', p_email, 'email_verified', true),
    'email', now(), now(), now()
  );
$$;

select pg_temp.create_test_user('aaaaaaaa-0000-4000-8000-000000000001', 'gm@wiki.local', 'GM');
select pg_temp.create_test_user('aaaaaaaa-0000-4000-8000-000000000002', 'ana@wiki.local', 'Ana');
select pg_temp.create_test_user('aaaaaaaa-0000-4000-8000-000000000003', 'bruno@wiki.local', 'Bruno');
select pg_temp.create_test_user('aaaaaaaa-0000-4000-8000-000000000004', 'intruso@wiki.local', 'Intruso');

-- El GM de prueba administra quién puede crear mundos
insert into public.world_creators (user_id, is_admin) values ('aaaaaaaa-0000-4000-8000-000000000001', true);

-- ── Mundo demo Eldoria (PERMISSIONS §9.1) ─────────────────────────────
--   Campaña "La guerra del norte" → partidas "Los Lobos" (Ana como Lyra, Bruno como Tork)
--                                    y "Solo de Ana" (Ana como Lyra)
--   Campaña "El desierto"          → partida "Arena" (Bruno como Kael)
-- Los textos CANARIO-… son cosas que Ana NUNCA debe recibir: el test canario (e2e/canary.spec.ts)
-- falla si aparecen en cualquier respuesta que le llegue.
insert into public.worlds (id, name, slug, description, owner_id) values
  ('e1d00000-0000-4000-8000-000000000001', 'Eldoria', 'eldoria',
   'Mundo de ejemplo para probar la wiki.', 'aaaaaaaa-0000-4000-8000-000000000001');
insert into public.world_members (world_id, user_id, role) values
  ('e1d00000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000002', 'player'),
  ('e1d00000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000003', 'player')
on conflict do nothing;

insert into public.campaigns (id, world_id, name, status, position) values
  ('e1d00000-0000-4000-8000-0000000000c1', 'e1d00000-0000-4000-8000-000000000001', 'La guerra del norte', 'active', 'a0'),
  ('e1d00000-0000-4000-8000-0000000000c2', 'e1d00000-0000-4000-8000-000000000001', 'El desierto', 'active', 'a1');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('e1d00000-0000-4000-8000-0000000000d1', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000c1', 'Los Lobos'),
  ('e1d00000-0000-4000-8000-0000000000d2', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000c1', 'Solo de Ana'),
  ('e1d00000-0000-4000-8000-0000000000d3', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000c2', 'Arena');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1d00000-0000-4000-8000-0000000000a1', 'e1d00000-0000-4000-8000-000000000001', 'Lyra', 'aaaaaaaa-0000-4000-8000-000000000002'),
  ('e1d00000-0000-4000-8000-0000000000a2', 'e1d00000-0000-4000-8000-000000000001', 'Tork', 'aaaaaaaa-0000-4000-8000-000000000003'),
  ('e1d00000-0000-4000-8000-0000000000a3', 'e1d00000-0000-4000-8000-000000000001', 'Kael', 'aaaaaaaa-0000-4000-8000-000000000003'),
  ('e1d00000-0000-4000-8000-0000000000a4', 'e1d00000-0000-4000-8000-000000000001', 'CANARIO-sin-jugador', null);
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('e1d00000-0000-4000-8000-0000000000f1', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000d1', 'e1d00000-0000-4000-8000-0000000000a1'), -- Lyra · Los Lobos
  ('e1d00000-0000-4000-8000-0000000000f2', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000d2', 'e1d00000-0000-4000-8000-0000000000a1'), -- Lyra · Solo de Ana
  ('e1d00000-0000-4000-8000-0000000000f3', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000d1', 'e1d00000-0000-4000-8000-0000000000a2'), -- Tork · Los Lobos
  ('e1d00000-0000-4000-8000-0000000000f4', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000d3', 'e1d00000-0000-4000-8000-0000000000a3'), -- Kael · Arena
  -- Un personaje que el GM preparó y todavía no tiene jugador: ni su nombre ni su enlace pueden llegarle a Ana ni a Bruno
  ('e1d00000-0000-4000-8000-0000000000f5', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000d1', 'e1d00000-0000-4000-8000-0000000000a4'); -- CANARIO-sin-jugador · Los Lobos
insert into public.playthrough_invites (world_id, playthrough_id, character_id, code, max_uses, expires_at) values
  ('e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000d1', 'e1d00000-0000-4000-8000-0000000000a4', 'CANARIO-enlace-personaje', 1, now() + interval '3650 days');
update public.world_members set active_participation_id = 'e1d00000-0000-4000-8000-0000000000f1'
  where user_id = 'aaaaaaaa-0000-4000-8000-000000000002';
update public.world_members set active_participation_id = 'e1d00000-0000-4000-8000-0000000000f3'
  where user_id = 'aaaaaaaa-0000-4000-8000-000000000003';

insert into public.pages (id, world_id, parent_id, kind, title, visibility, visible_to, position, created_by) values
  -- Lugares
  ('e1d00000-0000-4000-8000-000000000101', 'e1d00000-0000-4000-8000-000000000001', null, 'folder', 'Lugares', 'all', '{}', 'a0', 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('e1d00000-0000-4000-8000-000000000102', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000101', 'page', 'Puerto Niebla', 'all', '{}', 'a0', 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('e1d00000-0000-4000-8000-000000000103', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000101', 'page', 'Fortaleza de Hierro', 'custom', '{e1d00000-0000-4000-8000-0000000000d1}', 'a1', 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('e1d00000-0000-4000-8000-000000000104', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000101', 'page', 'Oasis de Sal CANARIO-5d1f0c2e-arena', 'custom', '{e1d00000-0000-4000-8000-0000000000d3}', 'a2', 'aaaaaaaa-0000-4000-8000-000000000001'),
  -- Personajes
  ('e1d00000-0000-4000-8000-000000000105', 'e1d00000-0000-4000-8000-000000000001', null, 'folder', 'Personajes', 'all', '{}', 'a1', 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('e1d00000-0000-4000-8000-000000000106', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000105', 'page', 'Aldric III', 'all', '{}', 'a0', 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('e1d00000-0000-4000-8000-000000000107', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000105', 'page', 'El pasado de Lyra', 'custom', '{e1d00000-0000-4000-8000-0000000000a1}', 'a1', 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('e1d00000-0000-4000-8000-000000000108', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000105', 'page', 'La deuda de Tork CANARIO-8a3b71d4-tork', 'custom', '{e1d00000-0000-4000-8000-0000000000f3}', 'a2', 'aaaaaaaa-0000-4000-8000-000000000001'),
  -- Sueltas
  ('e1d00000-0000-4000-8000-000000000109', 'e1d00000-0000-4000-8000-000000000001', null, 'page', 'Rumores de la guerra', 'custom', '{e1d00000-0000-4000-8000-0000000000c1}', 'a2', 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('e1d00000-0000-4000-8000-000000000110', 'e1d00000-0000-4000-8000-000000000001', null, 'page', 'La cueva de Lyra', 'custom', '{e1d00000-0000-4000-8000-0000000000d2}', 'a3', 'aaaaaaaa-0000-4000-8000-000000000001'),
  -- Carpeta oculta con una página revelada dentro (→ ??? en la ruta)
  ('e1d00000-0000-4000-8000-000000000111', 'e1d00000-0000-4000-8000-000000000001', null, 'folder', 'Secretos CANARIO-1c9e44b0-carpeta', 'gm', '{}', 'a4', 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('e1d00000-0000-4000-8000-000000000112', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000111', 'page', 'El traidor CANARIO-b27d90e5-oculta', 'gm', '{}', 'a0', 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('e1d00000-0000-4000-8000-000000000113', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000111', 'page', 'Profecía revelada', 'all', '{}', 'a1', 'aaaaaaaa-0000-4000-8000-000000000001');
-- Una página para todos, pero en la papelera
insert into public.pages (id, world_id, kind, title, visibility, position, created_by, deleted_at) values
  ('e1d00000-0000-4000-8000-000000000114', 'e1d00000-0000-4000-8000-000000000001', 'page', 'Borrador CANARIO-f40a6c13-papelera', 'all', 'a5', 'aaaaaaaa-0000-4000-8000-000000000001', now());

-- ── Página de NPC del DoD de la F2 (docs/guias/F2-editor.md, F2.9) ────
-- "Capitana Vesna": bloques en 2 columnas, un panel "Trasfondo oscuro" oculto y una propiedad
-- "Verdadera lealtad" revelada solo a Lyra · Los Lobos. Ana ve lo suyo (con ⚠ en lo que conoce
-- por "Solo de Ana"); lo que no le toca lleva CANARIO-… para el test canario.
insert into public.pages (id, world_id, parent_id, kind, title, visibility, visible_to, position, created_by) values
  ('e1d00000-0000-4000-8000-000000000115', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000105', 'page', 'Capitana Vesna', 'all', '{}', 'a3', 'aaaaaaaa-0000-4000-8000-000000000001');

-- Contenido de un bloque de texto: documento de TipTap con un solo párrafo (src/lib/blocks/rich-text.ts)
create function pg_temp.rich(p_text text)
returns jsonb
language sql
as $$
  select jsonb_build_object('rich', jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
    jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
      jsonb_build_object('type', 'text', 'text', p_text))))));
$$;

-- Lo mismo con varios nodos inline (texto y menciones, F3)
create function pg_temp.rich_nodes(p_nodes jsonb)
returns jsonb
language sql
as $$
  select jsonb_build_object('rich', jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
    jsonb_build_object('type', 'paragraph', 'content', p_nodes))));
$$;
create function pg_temp.txt(p_text text) returns jsonb language sql as $$
  select jsonb_build_object('type', 'text', 'text', p_text);
$$;
-- Mención a una página: solo guarda su id (el título se pone al leer, F3.1)
create function pg_temp.mention(p_page uuid) returns jsonb language sql as $$
  select jsonb_build_object('type', 'mention', 'attrs', jsonb_build_object('page_id', p_page));
$$;

-- Los bloques van por niveles: el trigger calcula la visibilidad efectiva con la del padre
insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, position, visibility, visible_to) values
  ('e1d00000-0000-4000-8000-000000000b01', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', null, 'paragraph',
   pg_temp.rich_nodes(jsonb_build_array(pg_temp.txt('Capitana de la guardia de '),
     pg_temp.mention('e1d00000-0000-4000-8000-000000000102'),
     pg_temp.txt('. Todo el puerto la conoce por su voz de trueno.'))), 'a0', 'all', '{}'),
  ('e1d00000-0000-4000-8000-000000000b02', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', null, 'columns', '{}', 'a1', 'all', '{}'),
  ('e1d00000-0000-4000-8000-000000000b0b', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', null, 'panel',
   '{"title": "Trasfondo oscuro CANARIO-3f6b8d21-panel", "variant": "danger"}', 'a2', 'gm', '{}');
insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, position, visibility, visible_to) values
  ('e1d00000-0000-4000-8000-000000000b03', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'e1d00000-0000-4000-8000-000000000b02', 'column', '{}', 'a0', 'all', '{}'),
  ('e1d00000-0000-4000-8000-000000000b04', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'e1d00000-0000-4000-8000-000000000b02', 'column', '{}', 'a1', 'all', '{}'),
  -- "como su panel": queda oculto con él (un hijo nunca es más visible que su padre)
  ('e1d00000-0000-4000-8000-000000000b0c', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'e1d00000-0000-4000-8000-000000000b0b', 'paragraph',
   pg_temp.rich('CANARIO-9c41e7a0-trasfondo Fue espía del Imperio y vendió a su propio hermano.'), 'a0', 'all', '{}');
insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, position, visibility, visible_to) values
  ('e1d00000-0000-4000-8000-000000000b05', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'e1d00000-0000-4000-8000-000000000b03', 'heading_2',
   pg_temp.rich('Apariencia'), 'a0', 'all', '{}'),
  ('e1d00000-0000-4000-8000-000000000b06', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'e1d00000-0000-4000-8000-000000000b03', 'paragraph',
   pg_temp.rich('Alta, pelo gris recogido y una cicatriz que le cruza la mejilla.'), 'a1', 'all', '{}'),
  ('e1d00000-0000-4000-8000-000000000b07', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'e1d00000-0000-4000-8000-000000000b04', 'heading_2',
   pg_temp.rich('Lo que se rumorea'), 'a0', 'all', '{}'),
  ('e1d00000-0000-4000-8000-000000000b08', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'e1d00000-0000-4000-8000-000000000b04', 'paragraph',
   pg_temp.rich('Dicen que nunca ha perdido un duelo.'), 'a1', 'all', '{}'),
  -- F3: un párrafo que todos ven con una mención a una página oculta → Ana ve "???"
  ('e1d00000-0000-4000-8000-000000000b0d', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'e1d00000-0000-4000-8000-000000000b04', 'paragraph',
   pg_temp.rich_nodes(jsonb_build_array(pg_temp.txt('La han visto hablando con '),
     pg_temp.mention('e1d00000-0000-4000-8000-000000000112'), pg_temp.txt(' en el muelle.'))), 'a15', 'all', '{}'),
  ('e1d00000-0000-4000-8000-000000000b09', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'e1d00000-0000-4000-8000-000000000b04', 'paragraph',
   pg_temp.rich('Lyra la vio salir de la cueva de noche, con un mapa del puerto.'), 'a2', 'custom', '{e1d00000-0000-4000-8000-0000000000f2}'), -- Lyra · Solo de Ana
  ('e1d00000-0000-4000-8000-000000000b0a', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'e1d00000-0000-4000-8000-000000000b04', 'paragraph',
   pg_temp.rich('CANARIO-52d0a9f3-tork Tork le debe una mano de cartas que nunca pagó.'), 'a3', 'custom', '{e1d00000-0000-4000-8000-0000000000f3}'); -- Tork · Los Lobos

-- ── Enlaces del DoD de la F3 (docs/guias/F3-enlaces.md) ───────────────
-- Puerto Niebla menciona a Vesna (backlink que todos ven); Aldric la menciona en un bloque
-- oculto (backlink que Ana NO debe recibir). Alias para el selector y la búsqueda.
insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, position, visibility, visible_to) values
  ('e1d00000-0000-4000-8000-000000000b0e', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000102', null, 'paragraph',
   pg_temp.rich_nodes(jsonb_build_array(pg_temp.txt('La guardia del puerto la manda '),
     pg_temp.mention('e1d00000-0000-4000-8000-000000000115'), pg_temp.txt(', desde la torre del faro.'))), 'a0', 'all', '{}'),
  ('e1d00000-0000-4000-8000-000000000b0f', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000106', null, 'paragraph',
   pg_temp.rich_nodes(jsonb_build_array(pg_temp.txt('CANARIO-7e2c94b1-backlink El rey planea deshacerse de '),
     pg_temp.mention('e1d00000-0000-4000-8000-000000000115'), pg_temp.txt(' antes del invierno.'))), 'a0', 'gm', '{}');
update public.pages set aliases = '{Rey Aldric}' where id = 'e1d00000-0000-4000-8000-000000000106';
update public.pages set aliases = '{La Capitana}' where id = 'e1d00000-0000-4000-8000-000000000115';

-- Infobox: propiedades por sección y una pestaña de imagen oculta
insert into public.property_definitions (id, world_id, page_id, key, label, type, section, position, visibility, visible_to) values
  ('e1d00000-0000-4000-8000-000000000e01', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'raza', 'Raza', 'text', 'Datos', 'a0', 'all', '{}'),
  ('e1d00000-0000-4000-8000-000000000e02', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'cargo', 'Cargo', 'text', 'Datos', 'a1', 'all', '{}'),
  ('e1d00000-0000-4000-8000-000000000e03', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'nombre_real', 'Nombre real', 'text', 'Datos', 'a2', 'all', '{}'),
  ('e1d00000-0000-4000-8000-000000000e04', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'verdadera_lealtad', 'Verdadera lealtad', 'text', 'Secretos', 'a3', 'custom', '{e1d00000-0000-4000-8000-0000000000f1}'), -- Lyra · Los Lobos
  ('e1d00000-0000-4000-8000-000000000e05', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'deuda', 'Deuda CANARIO-c8e1f064-tork', 'text', 'Secretos', 'a4', 'custom', '{e1d00000-0000-4000-8000-0000000000a2}'), -- Tork
  ('e1d00000-0000-4000-8000-000000000e06', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'plan', 'Plan CANARIO-0b7d3e95-oculta', 'text', 'Secretos', 'a5', 'gm', '{}');
insert into public.page_property_values (world_id, page_id, property_id, value, visibility) values
  ('e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'e1d00000-0000-4000-8000-000000000e01', '{"text": "Humana"}', 'all'),
  ('e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'e1d00000-0000-4000-8000-000000000e02', '{"text": "Capitana de la guardia"}', 'all'),
  -- La fila se ve, pero el valor oculto no viaja
  ('e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'e1d00000-0000-4000-8000-000000000e03', '{"text": "Vesna Draskova CANARIO-6a2f5b17-valor"}', 'gm'),
  ('e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'e1d00000-0000-4000-8000-000000000e04', '{"text": "Sirve en secreto a la Resistencia del Norte"}', 'all'),
  ('e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'e1d00000-0000-4000-8000-000000000e05', '{"text": "100 coronas CANARIO-d4a09c2b-tork"}', 'all'),
  ('e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'e1d00000-0000-4000-8000-000000000e06', '{"text": "Abrir la puerta del puerto CANARIO-e7f15a38-oculta"}', 'all');
insert into public.infobox_images (id, world_id, page_id, label, caption, position, visibility) values
  ('e1d00000-0000-4000-8000-000000000e21', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', 'Forma real CANARIO-1f8c', 'CANARIO-a93e6d02-pestana Su cara sin el disfraz', 'a0', 'gm');

-- ── Ficha modular de Lyra en Los Lobos (molde D&D Simplificado del mundo) ─
-- Ana cambia sus valores; "Recursos" es público, así que Bruno ve su vida cambiar en directo y el
-- resto no. "Corrupción" está oculta: Ana ve 🔒 en la fórmula que la usa, y nunca su valor ni su
-- nombre (CANARIO-…). Tork aún no tiene ficha: la crea el GM.
select public.build_participation_sheet('e1d00000-0000-4000-8000-0000000000f1');
update public.sheet_fields f set value = x.value::jsonb
  from public.character_sheets s,
       (values ('nivel', '{"number": 3}'), ('fuerza', '{"number": 16}'),
               ('vida', '{"current": 9, "max": 10}'), ('envenenado', '{"on": true}')) as x (key, value)
  where s.participation_id = 'e1d00000-0000-4000-8000-0000000000f1' and f.sheet_id = s.id and f.key = x.key;
update public.sheet_modules m set is_public = true
  from public.character_sheets s
  where s.participation_id = 'e1d00000-0000-4000-8000-0000000000f1' and m.sheet_id = s.id and m.key = 'recursos';
insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, value, formula, origin, is_hidden, position)
select s.world_id, s.id, s.page_id, m.id, x.key, x.label, 'number', x.value::jsonb, x.formula, 'player', x.hidden, x.position
from public.character_sheets s
join public.sheet_modules m on m.sheet_id = s.id and m.key = 'atributos'
cross join (values
  ('corrupcion', 'Corrupción CANARIO-4b8e2f19-ficha', '{"number": 4}', null, true, 'b0'),
  ('resistencia_oscuridad', 'Resistencia a la oscuridad', '{}', '10 - @corrupcion', false, 'b1')
) as x (key, label, value, formula, hidden, position)
where s.participation_id = 'e1d00000-0000-4000-8000-0000000000f1';

-- FM parte 3 (Efectos): lo oculto de los efectos. Un estado oculto de Lyra, apagado, con un efecto
-- sobre su Fuerza (todo inventado): Ana y Bruno nunca reciben ni el campo ni su nombre (CANARIO-…);
-- a lo sumo, un renglón anónimo. Apagado, no cambia ningún número de la ficha.
insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, config, value, origin, is_hidden, position)
select s.world_id, s.id, s.page_id, m.id, 'maldito', 'Maldito CANARIO-a7d2e1f5-efecto', 'status',
       '{"effects": [{"target": "fuerza", "step": "sumar", "value": 2}]}'::jsonb, '{"on": false}'::jsonb, 'player', true, 'z0'
from public.character_sheets s
join public.sheet_modules m on m.sheet_id = s.id and m.key = 'estados'
where s.participation_id = 'e1d00000-0000-4000-8000-0000000000f1';

-- FM parte 4 (Habilidades), todo inventado: un recurso «Maná» de Lyra (puede quedar en negativo) y dos habilidades.
-- «Chispa» es visible y cuesta 1 de Maná. La otra la oculta el GM: su nombre (CANARIO-…) no puede llegarles a Ana ni a
-- Bruno, y al usarla (la usa el GM) deja un efecto temporal que no la nombra. Apagada, su efecto pasivo no cambia
-- ningún número de la ficha.
insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, config, value, origin, is_hidden, position)
select s.world_id, s.id, s.page_id, m.id, 'mana', 'Maná', 'resource', '{"display": "bar", "negative": true}'::jsonb,
       '{"current": 10, "max": 10}'::jsonb, 'player', false, 'z1'
from public.character_sheets s
join public.sheet_modules m on m.sheet_id = s.id and m.key = 'recursos'
where s.participation_id = 'e1d00000-0000-4000-8000-0000000000f1';
insert into public.sheet_abilities (world_id, sheet_id, name, category, description, costs, is_hidden, is_active, use_kind,
                                    use_rounds, use_mode, position)
select s.world_id, s.id, x.name, 'Hechizos', x.description, x.costs::jsonb, x.hidden, not x.hidden, x.use_kind, x.use_rounds,
       'renew', x.position
from public.character_sheets s
cross join (values
  ('Chispa', 'Una chispa que ilumina.', '[{"kind": "resource", "key": "mana", "amount": 1}]', false, null, null, 'a0'),
  ('Susurro CANARIO-d3f7a1c8-habilidad', 'Un susurro que solo oye el GM.', '[]', true, 'rounds', 2, 'a1')
) as x (name, description, costs, hidden, use_kind, use_rounds, position)
where s.participation_id = 'e1d00000-0000-4000-8000-0000000000f1';
insert into public.effect_lines (world_id, ability_id, ability_part, target, step, value, is_hidden, position)
select a.world_id, a.id, p.part, 'fuerza', 'sumar', 1, false, 'a0'
from public.sheet_abilities a
cross join (values ('passive'), ('use')) as p (part)
where a.name = 'Susurro CANARIO-d3f7a1c8-habilidad';

-- ── FM parte 5 (Mini-fichas), todo inventado ──────────────────────────
-- «Lobo gris», el compañero de Lyra (molde Compañero) con la vida 12/20 y un campo OCULTO de Instinto cuyo nombre lleva
-- CANARIO-…: Ana ve a «Lobo gris» sin ese campo. Una mini-ficha SUELTA del GM («Sombra…») y un modelo NO público
-- («Modelo…»): ni Ana ni Bruno pueden recibir sus nombres. Se crean como el GM, que es quien puede.
select set_config('request.jwt.claims', '{"sub": "aaaaaaaa-0000-4000-8000-000000000001", "role": "authenticated"}', false);
select public.create_mini_sheet('e1d00000-0000-4000-8000-0000000000d1', 'Lobo gris',
  (select id from public.sheet_templates where world_id = 'e1d00000-0000-4000-8000-000000000001' and preset = 'mini_companero'),
  'e1d00000-0000-4000-8000-0000000000f1');
select public.create_mini_sheet('e1d00000-0000-4000-8000-0000000000d1', 'Sombra CANARIO-5a1d8f30-suelta',
  (select id from public.sheet_templates where world_id = 'e1d00000-0000-4000-8000-000000000001' and preset = 'mini_invocacion'), null);
select public.create_world_mini('e1d00000-0000-4000-8000-000000000001', 'Modelo CANARIO-e4f60b92-modelo',
  (select id from public.sheet_templates where world_id = 'e1d00000-0000-4000-8000-000000000001' and preset = 'mini_invocacion'));
select set_config('request.jwt.claims', '', false);
update public.sheet_fields f set value = '{"current": 12, "max": 20}'::jsonb
  from public.character_sheets s
  where s.kind = 'mini' and s.name = 'Lobo gris' and f.sheet_id = s.id and f.key = 'vida';
update public.sheet_fields f set label = 'Instinto CANARIO-9b2c4e71-campo', is_hidden = true
  from public.character_sheets s
  where s.kind = 'mini' and s.name = 'Lobo gris' and f.sheet_id = s.id and f.key = 'instinto';

-- A10, todo inventado: un pendiente de Lyra (lo ven Ana y el GM) y una nota secreta del GM sobre su ficha. Ni el título ni el
-- texto de la nota (CANARIO-…) pueden llegarles a Ana ni a Bruno.
insert into public.sheet_todos (world_id, sheet_id, group_name, body)
select s.world_id, s.id, 'Magia', 'Practicar la chispa sin quemar nada'
from public.character_sheets s where s.participation_id = 'e1d00000-0000-4000-8000-0000000000f1';
insert into public.sheet_gm_notes (world_id, sheet_id, title, body)
select s.world_id, s.id, 'Origen CANARIO-8c3e5d17-nota-titulo', 'CANARIO-8c3e5d17-nota-texto: su linterna es la llave del faro.'
from public.character_sheets s where s.participation_id = 'e1d00000-0000-4000-8000-0000000000f1';

-- F6.1: el diario de Tork en Los Lobos (dentro de la carpeta "Diarios" del mundo), con una
-- sección compartida con Lyra (FP.5) y una privada (solo Bruno y el GM: lleva CANARIO-…).
-- La compartida tiene además un bloque privado (F6.2).
-- Lyra aún no tiene diario: Ana lo abre con "Mi diario".
insert into public.pages (id, world_id, playthrough_id, parent_id, kind, title, icon, visibility, owner_user_id,
                          journal_participation_id, position, created_by) values
  ('e1d00000-0000-4000-8000-000000000130', 'e1d00000-0000-4000-8000-000000000001', null, null,
   'folder', 'Diarios', '📔', 'all', null, null, 'a8', 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('e1d00000-0000-4000-8000-000000000131', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000d1',
   'e1d00000-0000-4000-8000-000000000130', 'folder', 'Diario de Tork · Los Lobos', '📔', 'all',
   'aaaaaaaa-0000-4000-8000-000000000003', 'e1d00000-0000-4000-8000-0000000000f3', 'a0', 'aaaaaaaa-0000-4000-8000-000000000003'),
  ('e1d00000-0000-4000-8000-000000000132', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000d1',
   'e1d00000-0000-4000-8000-000000000131', 'page', 'La puerta de la fortaleza', null, 'private',
   'aaaaaaaa-0000-4000-8000-000000000003', 'e1d00000-0000-4000-8000-0000000000f3', 'a0', 'aaaaaaaa-0000-4000-8000-000000000003'),
  ('e1d00000-0000-4000-8000-000000000133', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000d1',
   'e1d00000-0000-4000-8000-000000000131', 'page', 'Lo que no le cuento a nadie', null, 'private',
   'aaaaaaaa-0000-4000-8000-000000000003', 'e1d00000-0000-4000-8000-0000000000f3', 'a1', 'aaaaaaaa-0000-4000-8000-000000000003');
-- FP.5: el diario nunca es público; Bruno compartió "La puerta de la fortaleza" con Lyra (Ana)
update public.pages set visibility = 'custom',
  visible_to = array['e1d00000-0000-4000-8000-0000000000f3', 'e1d00000-0000-4000-8000-0000000000f1']::uuid[]
  where id = 'e1d00000-0000-4000-8000-000000000132';
update public.worlds set journals_folder_id = 'e1d00000-0000-4000-8000-000000000130'
  where id = 'e1d00000-0000-4000-8000-000000000001';
update public.participations set journal_page_id = 'e1d00000-0000-4000-8000-000000000131'
  where id = 'e1d00000-0000-4000-8000-0000000000f3';
insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, position, visibility, visible_to) values
  ('e1d00000-0000-4000-8000-000000000d20', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000132', null, 'paragraph',
   pg_temp.rich('Rompí la puerta de un golpe. Lyra dice que fue suerte.'), 'a0', 'all', '{}'),
  ('e1d00000-0000-4000-8000-000000000d21', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000133', null, 'paragraph',
   pg_temp.rich('CANARIO-5e8b3f61-diario Le debo dinero al gremio y no se lo he dicho a nadie.'), 'a0', 'all', '{}'),
  -- F6.2: un bloque PRIVADO dentro de la entrada pública (solo Bruno y el GM), que menciona a la
  -- Capitana Vesna: ese backlink no le llega a Ana
  ('e1d00000-0000-4000-8000-000000000d22', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000132', null, 'paragraph',
   pg_temp.rich_nodes(jsonb_build_array(pg_temp.txt('CANARIO-0c7e5a92-privado Creo que '),
     pg_temp.mention('e1d00000-0000-4000-8000-000000000115'), pg_temp.txt(' me reconoció.'))), 'a1', 'private', '{}');

-- F5.3: botones de tirada en el texto de la ficha (usan sus variables) y un registro de tiradas
-- en Los Lobos con una tirada pública de Tork y una secreta del GM (Ana solo ve "El GM tiró en
-- secreto": su etiqueta lleva CANARIO-…)
insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, position, visibility, visible_to) values
  ('e1d00000-0000-4000-8000-000000000d0a', 'e1d00000-0000-4000-8000-000000000001',
   (select sheet_page_id from public.participations where id = 'e1d00000-0000-4000-8000-0000000000f1'), null, 'paragraph',
   pg_temp.rich_nodes(jsonb_build_array(pg_temp.txt('En combate: '),
     '{"type": "dice_button", "attrs": {"label": "Ataque con espada", "formula": "1d20 + @nivel + @mod_fuerza"}}'::jsonb,
     pg_temp.txt(' y luego '),
     '{"type": "dice_button", "attrs": {"label": "Daño", "formula": "1d8 + @mod_fuerza"}}'::jsonb,
     pg_temp.txt('.'))), 'a9', 'all', '{}');
-- F5.4: Los Lobos ya jugaron la "Sesión 1: El camino al norte" (terminada), y esas dos tiradas
-- son de ella. Su resumen está revelado a todos; la carpeta de sesiones sigue oculta.
insert into public.pages (id, world_id, playthrough_id, parent_id, kind, title, icon, visibility, position, created_by) values
  ('e1d00000-0000-4000-8000-000000000120', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000d1',
   null, 'folder', 'Sesiones · Los Lobos', '🎲', 'gm', 'a7', 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('e1d00000-0000-4000-8000-000000000121', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000d1',
   'e1d00000-0000-4000-8000-000000000120', 'page', 'Sesión 1: El camino al norte', '📜', 'all', 'a0', 'aaaaaaaa-0000-4000-8000-000000000001');
update public.playthroughs set sessions_folder_id = 'e1d00000-0000-4000-8000-000000000120'
  where id = 'e1d00000-0000-4000-8000-0000000000d1';
insert into public.game_sessions (id, world_id, playthrough_id, number, title, started_at, ended_at, summary_page_id, created_by) values
  ('e1d00000-0000-4000-8000-0000000005a1', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000d1',
   1, 'El camino al norte', now() - interval '3 hours', now() - interval '1 minute',
   'e1d00000-0000-4000-8000-000000000121', 'aaaaaaaa-0000-4000-8000-000000000001');

insert into public.roll_log (world_id, playthrough_id, user_id, participation_id, source_label, expression,
                             original_formula, modifiers, dice, visibility, created_at, session_id) values
  ('e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000d1', 'aaaaaaaa-0000-4000-8000-000000000003',
   'e1d00000-0000-4000-8000-0000000000f3', 'Romper la puerta', '1d20 + 4', '1d20 + 4', '[]', '[[15]]', 'all', now() - interval '5 minutes',
   'e1d00000-0000-4000-8000-0000000005a1'),
  ('e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000d1', 'aaaaaaaa-0000-4000-8000-000000000001',
   null, 'Emboscada CANARIO-6d3a9e57-tirada', '2d6 + 1', '2d6 + 1', '[]', '[[3, 5]]', 'gm', now() - interval '2 minutes',
   'e1d00000-0000-4000-8000-0000000005a1');

-- ── Bestiario del DoD de la F4 (docs/guias/F4-colecciones.md) ─────────
-- La carpeta "Bestiario" es una colección con 300 criaturas generadas (20 tipos × 15 apellidos).
-- Una de cada 25 está oculta; la columna "Debilidad secreta" solo la ve el GM y la celda
-- "Notas" de la primera criatura también está oculta (CANARIO-… para el test canario).
insert into public.pages (id, world_id, kind, title, icon, visibility, position, created_by) values
  ('e1d00000-0000-4000-8000-000000000201', 'e1d00000-0000-4000-8000-000000000001', 'folder', 'Bestiario', '🐉', 'all', 'a6', 'aaaaaaaa-0000-4000-8000-000000000001');
insert into public.collections (id, world_id, root_page_id) values
  ('e1d00000-0000-4000-8000-000000000c01', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000201');
insert into public.property_definitions (id, world_id, collection_id, key, label, type, config, position, visibility) values
  ('e1d00000-0000-4000-8000-000000000c11', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000c01', 'tipo', 'Tipo', 'select',
   '{"options": [{"id": "bestia", "label": "Bestia"}, {"id": "dragon", "label": "Dragón"}, {"id": "no_muerto", "label": "No muerto"},
                 {"id": "aberracion", "label": "Aberración"}, {"id": "humanoide", "label": "Humanoide"}, {"id": "elemental", "label": "Elemental"}]}', 'a0', 'all'),
  ('e1d00000-0000-4000-8000-000000000c12', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000c01', 'nivel', 'Nivel', 'number', '{}', 'a1', 'all'),
  ('e1d00000-0000-4000-8000-000000000c13', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000c01', 'habitat', 'Hábitat', 'multi_select',
   '{"options": [{"id": "bosque", "label": "Bosque"}, {"id": "montana", "label": "Montaña"}, {"id": "pantano", "label": "Pantano"},
                 {"id": "costa", "label": "Costa"}, {"id": "subterraneo", "label": "Subterráneo"}, {"id": "desierto", "label": "Desierto"}]}', 'a2', 'all'),
  ('e1d00000-0000-4000-8000-000000000c14', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000c01', 'peligrosa', 'Peligrosa', 'checkbox', '{}', 'a3', 'all'),
  ('e1d00000-0000-4000-8000-000000000c15', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000c01', 'aparece_en', 'Aparece en', 'relation', '{}', 'a4', 'all'),
  ('e1d00000-0000-4000-8000-000000000c16', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000c01', 'notas', 'Notas', 'text', '{}', 'a5', 'all'),
  ('e1d00000-0000-4000-8000-000000000c17', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000c01', 'debilidad', 'Debilidad secreta CANARIO-3e8a0f61-columna', 'text', '{}', 'a6', 'gm');

-- Las 300 criaturas: n = 0..299 → tipo base (n % 20) y apellido (n / 20)
create temporary table bestiary as
select n,
       (array['Lobo', 'Oso', 'Araña', 'Serpiente', 'Cuervo', 'Jabalí', 'Grifo', 'Wyvern', 'Esqueleto', 'Espectro',
              'Gólem', 'Trasgo', 'Ogro', 'Troll', 'Basilisco', 'Mantícora', 'Quimera', 'Hidra', 'Elemental', 'Murciélago'])[n % 20 + 1]
       || ' ' ||
       (array['de hielo', 'de las cenizas', 'de pantano', 'de las dunas', 'de cristal', 'de tormenta', 'de hierro', 'de la niebla',
              'del abismo', 'de fuego', 'de piedra', 'de sangre', 'del norte', 'de las cavernas', 'de plata'])[n / 20 + 1] as title,
       (array['bestia', 'bestia', 'bestia', 'bestia', 'bestia', 'bestia', 'aberracion', 'dragon', 'no_muerto', 'no_muerto',
              'elemental', 'humanoide', 'humanoide', 'humanoide', 'aberracion', 'aberracion', 'aberracion', 'dragon', 'elemental', 'bestia'])[n % 20 + 1] as tipo,
       (n * 7) % 20 + 1 as nivel,
       gen_random_uuid() as id
from generate_series(0, 299) as n;

insert into public.pages (id, world_id, parent_id, collection_id, title, icon, visibility, position, created_by)
select b.id, 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000201', 'e1d00000-0000-4000-8000-000000000c01',
       case when b.n = 299 then 'Devorador CANARIO-7b5d2c90-bestiario' else b.title end,
       (array['🐾', '🐉', '💀', '👁', '🪓', '🔥'])[array_position(array['bestia', 'dragon', 'no_muerto', 'aberracion', 'humanoide', 'elemental'], b.tipo)],
       case when b.n % 25 = 24 then 'gm' else 'all' end::public.visibility_level,
       'a0', 'aaaaaaaa-0000-4000-8000-000000000001'
from bestiary b;

insert into public.page_property_values (world_id, page_id, property_id, value, visibility)
select 'e1d00000-0000-4000-8000-000000000001', b.id, x.property_id, x.value, x.visibility
from bestiary b
cross join lateral (values
  ('e1d00000-0000-4000-8000-000000000c11'::uuid, jsonb_build_object('option_id', b.tipo), 'all'::public.visibility_level),
  ('e1d00000-0000-4000-8000-000000000c12', jsonb_build_object('number', b.nivel), 'all'),
  ('e1d00000-0000-4000-8000-000000000c13', jsonb_build_object('option_ids',
     case when b.n % 3 = 0 then jsonb_build_array((array['bosque', 'montana', 'pantano', 'costa', 'subterraneo', 'desierto'])[b.n % 6 + 1])
          else jsonb_build_array((array['bosque', 'montana', 'pantano', 'costa', 'subterraneo', 'desierto'])[b.n % 6 + 1],
                                 (array['bosque', 'montana', 'pantano', 'costa', 'subterraneo', 'desierto'])[(b.n + 2) % 6 + 1]) end), 'all'),
  ('e1d00000-0000-4000-8000-000000000c14', jsonb_build_object('checked', b.nivel > 12), 'all'),
  -- Puerto Niebla (todos), Fortaleza de Hierro (solo Los Lobos) u Oasis de Sal (solo Arena → ??? para Ana)
  ('e1d00000-0000-4000-8000-000000000c15', jsonb_build_object('page_ids', jsonb_build_array(
     (array['e1d00000-0000-4000-8000-000000000102', 'e1d00000-0000-4000-8000-000000000103', 'e1d00000-0000-4000-8000-000000000104'])[b.n % 3 + 1])), 'all'),
  ('e1d00000-0000-4000-8000-000000000c16',
     jsonb_build_object('text', case when b.n = 0 then 'Es el espía del rey CANARIO-91c4e7a2-celda' else 'Suele cazar en grupo.' end),
     case when b.n = 0 then 'gm' else 'all' end::public.visibility_level),
  ('e1d00000-0000-4000-8000-000000000c17', jsonb_build_object('text', 'Teme a la plata CANARIO-5f0b8d13-debilidad'), 'all')
) as x(property_id, value, visibility);

-- ── Vistas y bloque incrustado del DoD de la F4 (F4.3) ───────────────
-- "Dragones" (galería) y "Criaturas del puerto" (tabla) las ven todos. "Notas del GM" filtra por
-- la columna oculta: a Ana le llega sin ese filtro (su valor lleva CANARIO-… para el canario).
insert into public.collection_views (id, world_id, collection_id, name, kind, config, position) values
  ('e1d00000-0000-4000-8000-000000000c21', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000c01', 'Dragones', 'gallery',
   '{"filter": {"columnId": "e1d00000-0000-4000-8000-000000000c11", "value": "dragon"},
     "sort": {"by": "e1d00000-0000-4000-8000-000000000c12", "dir": "desc"},
     "cardColumns": ["e1d00000-0000-4000-8000-000000000c12", "e1d00000-0000-4000-8000-000000000c13"]}', 'a0'),
  ('e1d00000-0000-4000-8000-000000000c22', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000c01', 'Criaturas del puerto', 'table',
   '{"filter": {"columnId": "e1d00000-0000-4000-8000-000000000c15", "value": "Puerto Niebla"},
     "hidden": ["e1d00000-0000-4000-8000-000000000c16"]}', 'a1'),
  ('e1d00000-0000-4000-8000-000000000c23', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000c01', 'Notas del GM', 'table',
   '{"filter": {"columnId": "e1d00000-0000-4000-8000-000000000c17", "value": "plata CANARIO-2d71b5e8-vista"},
     "groupBy": "e1d00000-0000-4000-8000-000000000c11"}', 'a2');
insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, position, visibility, visible_to) values
  ('e1d00000-0000-4000-8000-000000000b10', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000102', null, 'collection_view',
   '{"collection_id": "e1d00000-0000-4000-8000-000000000c01", "view_id": "e1d00000-0000-4000-8000-000000000c22"}', 'a5', 'all', '{}');

-- ── Expansiones del DoD de la F4 (F4.5) ──────────────────────────────
-- "Magia oscura": habilitada en La guerra del norte y activa solo en Los Lobos. Trae 20 criaturas
-- nuevas al Bestiario y la columna "Corrupción". Ana y Bruno las ven (con ⚠ si su personaje
-- activo juega en otra partida); quien solo juega en Arena, no.
-- "El abismo": habilitada en El desierto y activa solo en Arena. Ana no juega en Arena: no debe
-- recibir ni su nombre ni su criatura (CANARIO-… para el test canario).
insert into public.expansions (id, world_id, name, description, icon) values
  ('e1d00000-0000-4000-8000-0000000000e1', 'e1d00000-0000-4000-8000-000000000001', 'Magia oscura',
   'No muertos y rituales prohibidos.', '🌑'),
  ('e1d00000-0000-4000-8000-0000000000e2', 'e1d00000-0000-4000-8000-000000000001', 'El abismo CANARIO-4c9e1a77-expansion',
   'Lo que vive bajo las dunas.', '🕳');
insert into public.campaign_expansions (campaign_id, expansion_id, world_id) values
  ('e1d00000-0000-4000-8000-0000000000c1', 'e1d00000-0000-4000-8000-0000000000e1', 'e1d00000-0000-4000-8000-000000000001'),
  ('e1d00000-0000-4000-8000-0000000000c2', 'e1d00000-0000-4000-8000-0000000000e2', 'e1d00000-0000-4000-8000-000000000001');
insert into public.playthrough_expansions (playthrough_id, expansion_id, world_id) values
  ('e1d00000-0000-4000-8000-0000000000d1', 'e1d00000-0000-4000-8000-0000000000e1', 'e1d00000-0000-4000-8000-000000000001'),
  ('e1d00000-0000-4000-8000-0000000000d3', 'e1d00000-0000-4000-8000-0000000000e2', 'e1d00000-0000-4000-8000-000000000001');

insert into public.property_definitions (id, world_id, collection_id, key, label, type, config, position, visibility, expansion_id) values
  ('e1d00000-0000-4000-8000-000000000c18', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000c01',
   'corrupcion', 'Corrupción', 'number', '{}', 'a7', 'all', 'e1d00000-0000-4000-8000-0000000000e1');

create temporary table dark as
select n,
       (array['Liche', 'Sombra', 'Necrófago', 'Espectro', 'Banshee', 'Ghoul', 'Momia', 'Vampiro', 'Caballero', 'Gárgola'])[n % 10 + 1]
       || ' ' || (array['del eclipse', 'de la noche eterna'])[n / 10 + 1] as title,
       gen_random_uuid() as id
from generate_series(0, 19) as n;

insert into public.pages (id, world_id, parent_id, collection_id, expansion_id, title, icon, visibility, position, created_by)
select d.id, 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000201',
       'e1d00000-0000-4000-8000-000000000c01', 'e1d00000-0000-4000-8000-0000000000e1', d.title, '💀', 'all', 'a0',
       'aaaaaaaa-0000-4000-8000-000000000001'
from dark d;
insert into public.page_property_values (world_id, page_id, property_id, value)
select 'e1d00000-0000-4000-8000-000000000001', d.id, x.property_id, x.value
from dark d
cross join lateral (values
  ('e1d00000-0000-4000-8000-000000000c11'::uuid, '{"option_id": "no_muerto"}'::jsonb),
  ('e1d00000-0000-4000-8000-000000000c12', jsonb_build_object('number', d.n % 10 + 8)),
  ('e1d00000-0000-4000-8000-000000000c18', jsonb_build_object('number', (d.n * 3) % 10 + 1))
) as x(property_id, value);

insert into public.pages (id, world_id, parent_id, collection_id, expansion_id, title, icon, visibility, position, created_by) values
  ('e1d00000-0000-4000-8000-000000000202', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000201',
   'e1d00000-0000-4000-8000-000000000c01', 'e1d00000-0000-4000-8000-0000000000e2', 'Horror del abismo CANARIO-a1f3c5e9-abismo',
   '🕳', 'all', 'a0', 'aaaaaaaa-0000-4000-8000-000000000001');

-- ── Lore de campaña (F4.6, HIER-10) ───────────────────────────────────
-- "Rumores de la guerra" es lore de La guerra del norte: común a sus partidas.
update public.pages set campaign_id = 'e1d00000-0000-4000-8000-0000000000c1'
  where id = 'e1d00000-0000-4000-8000-000000000109';

-- ── Solicitudes de conocimiento (F6.3, REQ) ──────────────────────────
-- Bruno (Tork · Los Lobos) pidió más sobre la Capitana Vesna. Ana nunca ve las solicitudes de
-- sus compañeros (K-04): el motivo lleva CANARIO-… para el test canario.
insert into public.knowledge_requests (id, world_id, participation_id, requester_user_id, page_id, message) values
  ('e1d00000-0000-4000-8000-000000000a01', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000f3',
   'aaaaaaaa-0000-4000-8000-000000000003', 'e1d00000-0000-4000-8000-000000000115',
   'CANARIO-2b9f6d41-solicitud Tork la vio pagar a unos contrabandistas en el muelle.');

-- ── Menciones a bloques (F6.5, NAV-09) ───────────────────────────────
-- En Puerto Niebla, una mención a la parte «Apariencia» de la Capitana Vesna (todos la ven) y otra
-- a su panel oculto «Trasfondo oscuro»: Ana ve "???" (su título lleva CANARIO-…) y desde ahí
-- puede pedir información con clic derecho (REQ-01c).
insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, position, visibility, visible_to) values
  ('e1d00000-0000-4000-8000-000000000b20', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000102', null, 'paragraph',
   pg_temp.rich_nodes(jsonb_build_array(pg_temp.txt('Su aspecto: '),
     jsonb_build_object('type', 'mention', 'attrs', jsonb_build_object('page_id', 'e1d00000-0000-4000-8000-000000000115',
       'block_id', 'e1d00000-0000-4000-8000-000000000b05')),
     pg_temp.txt('. Su pasado: '),
     jsonb_build_object('type', 'mention', 'attrs', jsonb_build_object('page_id', 'e1d00000-0000-4000-8000-000000000115',
       'block_id', 'e1d00000-0000-4000-8000-000000000b0b')),
     pg_temp.txt('.'))), 'a2', 'all', '{}');

-- ── Avisos (F6.6, NOTIF) ──────────────────────────────────────────────
-- Ana pidió información desde el "???" de la Capitana Vesna (apunta a «El traidor», oculta) y el
-- GM la rechazó: su aviso dice «Tu solicitud sobre «???» fue rechazada», nunca el título
-- (lleva CANARIO-…). Y un "nueva información" de esa página (revelada y vuelta a ocultar): no se
-- muestra. El GM tiene los avisos de las solicitudes nuevas (los crea el trigger).
insert into public.knowledge_requests (id, world_id, participation_id, requester_user_id, page_id, source_block_id, message) values
  ('e1d00000-0000-4000-8000-000000000a02', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000f1',
   'aaaaaaaa-0000-4000-8000-000000000002', 'e1d00000-0000-4000-8000-000000000112', 'e1d00000-0000-4000-8000-000000000b0d',
   'Lyra vio a Vesna hablar con alguien en el muelle.');
update public.knowledge_requests set status = 'rejected', gm_message = 'Estaba demasiado lejos para verle la cara.',
  resolved_by = 'aaaaaaaa-0000-4000-8000-000000000001', resolved_at = now()
  where id = 'e1d00000-0000-4000-8000-000000000a02';
insert into public.notifications (world_id, user_id, kind, page_id) values
  ('e1d00000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000002', 'revealed', 'e1d00000-0000-4000-8000-000000000112');

-- ── Temas e íconos de página (F7, THEME) ──────────────────────────────
-- El mundo Eldoria tiene un tema con acento dorado (#c9a24a; el resto, de fábrica) y «La guerra del norte» solo cambia
-- el acento a rojo (#b04a4a) y el redondeo a 2 px. Una imagen falsa (sin archivo en Storage) es el ícono de «El traidor»
-- (oculta, con una mención en una página visible): Ana y Bruno nunca pueden recibir su id ni pedirla con éxito (canario).
insert into public.themes (world_id, campaign_id, colors, shape) values
  ('e1d00000-0000-4000-8000-000000000001', null, '{"accent": "#c9a24a"}', '{}'),
  ('e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000c1', '{"accent": "#b04a4a"}', '{"radius": 2}');

insert into public.assets (id, world_id, storage_path, mime, size_bytes, uploaded_by) values
  ('e1d00000-0000-4000-8000-000000000f77', 'e1d00000-0000-4000-8000-000000000001',
   'e1d00000-0000-4000-8000-000000000001/CANARIO-icono-oculto.webp', 'image/webp', 10, 'aaaaaaaa-0000-4000-8000-000000000001');
update public.pages set icon = 'asset:e1d00000-0000-4000-8000-000000000f77'
  where id = 'e1d00000-0000-4000-8000-000000000112';

-- F8a (audio): un audio OCULTO en la página del NPC (canario). Es un asset falso (sin archivo en Storage): lo que
-- importa es que Ana y Bruno nunca reciban su título ni su id, y que pedir /w/eldoria/audio/<id> les dé 404.
insert into public.assets (id, world_id, storage_path, kind, mime, size_bytes, duration_s, uploaded_by) values
  ('e1d00000-0000-4000-8000-000000000f90', 'e1d00000-0000-4000-8000-000000000001',
   'e1d00000-0000-4000-8000-000000000001/CANARIO-audio-oculto.mp3', 'audio', 'audio/mpeg', 10, 30, 'aaaaaaaa-0000-4000-8000-000000000001');
insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, position, visibility, visible_to) values
  ('e1d00000-0000-4000-8000-000000000b90', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', null, 'audio',
   '{"asset_id": "e1d00000-0000-4000-8000-000000000f90", "title": "CANARIO-audio-oculto"}', 'a3', 'gm', '{}');

-- F8b (mapas): un mapa OCULTO con una capa y un pin ocultos (canario) y un mapa VISIBLE con tres pines. Los assets son
-- falsos (sin archivo en Storage, como el audio y el ícono de F7): lo que importa es que Ana y Bruno nunca reciban sus
-- nombres ni sus ids, y que pedir /w/eldoria/mapa/<id> les dé 404. Los pines visibles prueban el enmascarado: el de la
-- «Fortaleza» lleva a una página oculta ("Oasis de Sal CANARIO-…") y el último, al mapa oculto: Ana los ve como «???».
-- Las columnas eff_* las calculan los disparadores.
insert into public.assets (id, world_id, storage_path, kind, mime, size_bytes, uploaded_by) values
  ('e1d00000-0000-4000-8000-000000000f93', 'e1d00000-0000-4000-8000-000000000001',
   'e1d00000-0000-4000-8000-000000000001/CANARIO-mapa-oculto.webp', 'map', 'image/webp', 10, 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('e1d00000-0000-4000-8000-000000000f94', 'e1d00000-0000-4000-8000-000000000001',
   'e1d00000-0000-4000-8000-000000000001/CANARIO-capa-oculta.webp', 'map', 'image/webp', 10, 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('e1d00000-0000-4000-8000-000000000f95', 'e1d00000-0000-4000-8000-000000000001',
   'e1d00000-0000-4000-8000-000000000001/mapa-de-eldoria.webp', 'map', 'image/webp', 10, 'aaaaaaaa-0000-4000-8000-000000000001');
insert into public.maps (id, world_id, name, base_asset_id, width, height, visibility) values
  ('e1d00000-0000-4000-8000-000000000e90', 'e1d00000-0000-4000-8000-000000000001', 'CANARIO-mapa-oculto',
   'e1d00000-0000-4000-8000-000000000f93', 800, 600, 'gm'),
  ('e1d00000-0000-4000-8000-000000000e93', 'e1d00000-0000-4000-8000-000000000001', 'Mapa de Eldoria',
   'e1d00000-0000-4000-8000-000000000f95', 1000, 700, 'all');
insert into public.map_layers (id, world_id, map_id, name, asset_id, position, visibility) values
  ('e1d00000-0000-4000-8000-000000000e91', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000e90',
   'CANARIO-capa-oculta', 'e1d00000-0000-4000-8000-000000000f94', 'a0', 'gm');
insert into public.map_pins (id, world_id, map_id, layer_id, x, y, label, target_page_id, target_map_id, visibility) values
  ('e1d00000-0000-4000-8000-000000000e92', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000e90',
   'e1d00000-0000-4000-8000-000000000e91', 100, 100, 'CANARIO-pin-oculto', null, null, 'gm'),
  ('e1d00000-0000-4000-8000-000000000e94', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000e93',
   null, 300, 200, 'Capitana Vesna', 'e1d00000-0000-4000-8000-000000000115', null, 'all'),
  ('e1d00000-0000-4000-8000-000000000e95', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000e93',
   null, 600, 350, 'Fortaleza', 'e1d00000-0000-4000-8000-000000000104', null, 'all'),
  ('e1d00000-0000-4000-8000-000000000e96', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000e93',
   null, 800, 500, 'Entrada secreta', null, 'e1d00000-0000-4000-8000-000000000e90', 'all');

-- F9b (niebla de guerra): la niebla de la partida ARENA en el mapa visible (…e93). Es información del GM de esa
-- partida: Ana (Los Lobos) no debe recibirla jamás (canario). La máscara EMPIEZA con el base64 de
-- «CANARIO-niebla-de-Arena» (más un byte 0, para que el texto no necesite «=» a mitad de la máscara) y el resto
-- son ceros (todo oculto), salvo tres bits: la celda de cada uno de los pines del mapa, para que Bruno (Arena) siga
-- viéndolos como hasta ahora (los e2e de la F8b cuentan sus pines).
-- La grilla, a mano con `gridFor` (mapa de 1000 × 700): celda = ceil(max(1000, 700) / 512) = 2,
-- cols = ceil(1000 / 2) = 500, rows = ceil(700 / 2) = 350 → 175000 celdas = 21875 bytes →
-- 4 × ceil(21875 / 3) = 29168 caracteres base64 (acaba en «=»: 21875 deja resto 2 al dividir entre 3).
-- Celda de cada pin (índice = fila × 500 + columna; el bit i vive en el byte i >> 3): Capitana Vesna (300, 200) → 50150,
-- Fortaleza (600, 350) → 87800 y Entrada secreta (800, 500) → 125400.
-- (`encode` parte el texto en líneas cada 76 caracteres: se quitan los saltos.)
insert into public.map_fog (map_id, playthrough_id, world_id, cols, rows, cell, mask) values
  ('e1d00000-0000-4000-8000-000000000e93', 'e1d00000-0000-4000-8000-0000000000d3', 'e1d00000-0000-4000-8000-000000000001',
   500, 350, 2,
   replace(
     encode(
       set_bit(set_bit(set_bit(
         overlay(decode(repeat('00', 21875), 'hex') placing 'CANARIO-niebla-de-Arena'::bytea from 1),
         50150, 1), 87800, 1), 125400, 1),
       'base64'),
     E'\n', ''));

-- F9a (editor de imágenes): una edición OCULTA (canario). Dos assets falsos (sin archivo en Storage): el original (…f96) y
-- el resultado (…f97), con las mismas medidas, y una `image_edits` cuya anotación de texto lleva CANARIO-anotacion-oculta.
-- Un bloque `image` oculto del GM en la página del NPC apunta al resultado. Solo el GM lee `image_edits`: ni Ana ni Bruno
-- deben recibir ese texto, el id del bloque ni los de los archivos; pedir /w/eldoria/imagen/<id>/editar les da 404.
insert into public.assets (id, world_id, storage_path, kind, mime, size_bytes, width, height, uploaded_by) values
  ('e1d00000-0000-4000-8000-000000000f96', 'e1d00000-0000-4000-8000-000000000001',
   'e1d00000-0000-4000-8000-000000000001/CANARIO-imagen-original.webp', 'image', 'image/webp', 10, 800, 600, 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('e1d00000-0000-4000-8000-000000000f97', 'e1d00000-0000-4000-8000-000000000001',
   'e1d00000-0000-4000-8000-000000000001/CANARIO-imagen-editada.webp', 'image', 'image/webp', 10, 800, 600, 'aaaaaaaa-0000-4000-8000-000000000001');
insert into public.image_edits (asset_id, world_id, source_asset_id, annotations, filters, width, height) values
  ('e1d00000-0000-4000-8000-000000000f97', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000f96',
   '[{"id": "e1d00000-0000-4000-8000-000000000f98", "type": "text", "x": 100, "y": 100, "text": "CANARIO-anotacion-oculta", "fontSize": 24, "color": "#ef4444"}]',
   '{}', 800, 600);
insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, position, visibility, visible_to) values
  ('e1d00000-0000-4000-8000-000000000b91', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115', null, 'image',
   '{"asset_id": "e1d00000-0000-4000-8000-000000000f97", "caption": "CANARIO-imagen-oculta"}', 'a4', 'gm', '{}');

-- F10a (grafo de conexiones): no hace falta sembrar nada nuevo; el grafo se arma con los enlaces que ya existen y
-- cada caso del canario (e2e/graph.spec.ts y e2e/canary.spec.ts) usa una de estas aristas, que Ana y Bruno nunca deben recibir:
--   · Mención hacia una página oculta: «Capitana Vesna» → «El traidor CANARIO-b27d90e5-oculta» (párrafo visible, destino oculto).
--   · Relación hacia una página oculta: criaturas del Bestiario → «Oasis de Sal CANARIO-5d1f0c2e-arena» (solo Arena; propiedad «Aparece en»).
--   · Mención en un bloque `gm` entre dos páginas visibles: «Aldric III» → «Capitana Vesna» (bloque CANARIO-7e2c94b1-backlink;
--     las dos páginas se ven, pero la arista no debe llegar).
--   · Nodos que no existen para Ana: la carpeta «Secretos CANARIO-1c9e44b0-carpeta», la papelera «Borrador CANARIO-f40a6c13-papelera»
--     y la criatura «Devorador CANARIO-7b5d2c90-bestiario»; el diario de Tork (con su bloque privado) no entra en el grafo.

-- Mazmorras, etapa 1 (editor del GM). Solo el GM las lee: Ana y Bruno no deben recibir nada de esto (canario).
-- 1) «Cripta de prueba» (…d80): dos pisos, cuatro salas (Entrada, Sala de los sarcófagos, Tesoro y la Guarida del jefe),
--    un pasillo, dos puertas y pines (enemigos, trampa, botín, un NPC enlazado a «Capitana Vesna» y dos escaleras).
--    Piso 1 (20 × 14): Entrada (2,2 · 4×4) → puerta → Pasillo (6,3 · 4×2) → puerta → Sarcófagos (10,1 · 6×6); el Tesoro (10,7 · 4×4)
--    queda pegado a los sarcófagos, sin puerta. Piso 2 (12 × 10): la Guarida (2,2 · 6×5).
-- 2) Mazmorra CANARIO (…d90): el nombre, el nombre de una sala, sus notas del GM y la etiqueta de un pin llevan
--    «CANARIO-mazmorra»; ninguna respuesta que llegue a un jugador puede contenerlo y abrir su dirección da 404.
-- Orden: mazmorra → pisos → salas → puertas → pines (los disparadores revisan que cada fila encaje con las anteriores).
insert into public.dungeons (id, world_id, name, description) values
  ('e1d00000-0000-4000-8000-000000000d80', 'e1d00000-0000-4000-8000-000000000001', 'Cripta de prueba',
   'Una cripta de dos pisos para probar el editor de mazmorras.'),
  ('e1d00000-0000-4000-8000-000000000d90', 'e1d00000-0000-4000-8000-000000000001', 'CANARIO-mazmorra',
   'Mazmorra oculta del seed: solo el GM la ve.');
insert into public.dungeon_floors (id, world_id, dungeon_id, name, position, cols, rows) values
  ('e1d00000-0000-4000-8000-000000000d81', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d80',
   'Planta baja', 'a0', 20, 14),
  ('e1d00000-0000-4000-8000-000000000d82', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d80',
   'Subsuelo', 'a1', 12, 10),
  ('e1d00000-0000-4000-8000-000000000d91', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d90',
   'Piso 1', 'a0', 12, 8);
insert into public.dungeon_rooms (id, world_id, floor_id, x, y, w, h, name, room_type, danger, light,
                                  length_text, width_text, height_text, read_aloud, description, gm_notes) values
  ('e1d00000-0000-4000-8000-000000000d83', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d81',
   2, 2, 4, 4, 'Entrada', 'entrance', 'safe', 'dim', '6 m', '6 m', '3 m',
   'Una escalera de piedra baja a un salón frío; el aire huele a humedad.', 'El vestíbulo de la cripta.', ''),
  ('e1d00000-0000-4000-8000-000000000d84', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d81',
   6, 3, 4, 2, 'Pasillo', 'corridor', 'low', 'dark', '6 m', '3 m', '', '', '', ''),
  ('e1d00000-0000-4000-8000-000000000d85', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d81',
   10, 1, 6, 6, 'Sala de los sarcófagos', 'chamber', 'medium', 'dark', '9 m', '9 m', '4 m',
   'Seis sarcófagos de piedra, con las tapas corridas.', 'Hay polvo y telarañas por todos lados.', 'Los esqueletos se levantan si alguien toca un sarcófago.'),
  ('e1d00000-0000-4000-8000-000000000d86', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d81',
   10, 7, 4, 4, 'Tesoro', 'treasure', 'low', 'lit', '6 m', '6 m', '3 m', '', 'Una cámara con un cofre.', 'El cofre está cerrado con llave.'),
  ('e1d00000-0000-4000-8000-000000000d87', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d82',
   2, 2, 6, 5, 'Guarida del jefe', 'boss', 'deadly', 'dim', '9 m', '7 m', '5 m',
   'Una figura encapuchada se vuelve hacia ustedes.', 'La cámara más profunda de la cripta.', 'El liche huye si le quedan menos de 20 puntos de vida.'),
  ('e1d00000-0000-4000-8000-000000000d92', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d91',
   1, 1, 4, 4, 'Sala CANARIO-mazmorra', 'chamber', 'medium', 'dim', '', '', '',
   'Para leer en voz alta: CANARIO-mazmorra-revelada', '', 'Notas del GM: CANARIO-mazmorra'),
  ('e1d00000-0000-4000-8000-000000000d93', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d91',
   5, 1, 4, 4, 'Sala vecina CANARIO-mazmorra-oculta', 'chamber', 'safe', 'dim', '', '', '',
   'Para leer en voz alta: CANARIO-mazmorra-oculta', 'Descripción: CANARIO-mazmorra-oculta', 'Notas del GM: CANARIO-mazmorra-oculta');
insert into public.dungeon_doors (id, world_id, floor_id, x, y, side, kind) values
  ('e1d00000-0000-4000-8000-000000000d88', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d81',
   6, 3, 'w', 'normal'), -- Entrada ↔ Pasillo
  ('e1d00000-0000-4000-8000-000000000d89', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d81',
   10, 3, 'w', 'locked'), -- Pasillo ↔ Sala de los sarcófagos
  ('e1d00000-0000-4000-8000-000000000d94', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d91',
   5, 2, 'w', 'secret');
insert into public.dungeon_pins (id, world_id, room_id, dx, dy, kind, label, quantity, notes, target_page_id, target_floor_id) values
  ('e1d00000-0000-4000-8000-000000000d8a', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d83',
   1, 1, 'npc', 'Capitana Vesna', 1, 'Espera a los aventureros en la entrada.', 'e1d00000-0000-4000-8000-000000000115', null),
  ('e1d00000-0000-4000-8000-000000000d8b', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d85',
   2, 2, 'enemy', 'Esqueletos', 3, 'Se levantan de los sarcófagos.', null, null),
  ('e1d00000-0000-4000-8000-000000000d8c', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d85',
   4, 4, 'trap', 'Trampa de pinchos', 1, 'Prueba de Destreza CD 13.', null, null),
  ('e1d00000-0000-4000-8000-000000000d8d', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d85',
   5, 0, 'stairs', 'Escalera al subsuelo', 1, '', null, 'e1d00000-0000-4000-8000-000000000d82'),
  ('e1d00000-0000-4000-8000-000000000d8e', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d86',
   1, 1, 'loot', 'Cofre antiguo', 1, '120 coronas de plata.', null, null),
  ('e1d00000-0000-4000-8000-000000000d8f', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d87',
   2, 2, 'enemy', 'Liche menor', 1, '', null, null),
  ('e1d00000-0000-4000-8000-000000000d9a', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d87',
   0, 0, 'stairs', 'Escalera de subida', 1, '', null, 'e1d00000-0000-4000-8000-000000000d81'),
  ('e1d00000-0000-4000-8000-000000000d95', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d92',
   1, 1, 'note', 'Pin CANARIO-mazmorra', 1, '', null, null);

-- Mazmorras, etapa 2a (estado por partida). El estado es de la partida «Los Lobos» (…d1, la de Ana y Bruno/Tork).
-- 1) «Cripta de prueba»: Entrada revelada y visitada, Pasillo revelado (sin visitar); la puerta Entrada ↔ Pasillo abierta;
--    «Capitana Vesna» resuelta y visible para los jugadores; el grupo en la Entrada. Los sarcófagos, el Tesoro y la Guarida
--    quedan ocultos. En el piso 1 son 4 salas: la pantalla del GM dice «Reveladas 2/4». Es lo único que los jugadores de
--    «Los Lobos» ven (etapa 3: la vista de jugadores, recortada a lo revelado).
-- 2) Mazmorra CANARIO: NADA revelado para ninguna partida y sin grupo: ni la «Sala CANARIO-mazmorra» ni la «Sala vecina…» (con
--    su nombre, texto para leer, descripción y notas con CANARIO-mazmorra-oculta), que tiene un pin marcado como visible: ni
--    las salas ni el pin deben llegarle a ningún jugador, y la mazmorra entera ni aparece en su lista (abrirla da 404). La
--    puerta secreta entre las dos salas no tiene estado (oculta). El pin de la primera sala NO es visible para jugadores.
update public.dungeon_pins set player_visible = true where id = 'e1d00000-0000-4000-8000-000000000d8a';
insert into public.dungeon_pins (id, world_id, room_id, dx, dy, kind, label, quantity, notes, target_page_id, target_floor_id, player_visible) values
  ('e1d00000-0000-4000-8000-000000000d96', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d93',
   1, 1, 'note', 'Pin oculto CANARIO-mazmorra-oculta', 1, 'Notas: CANARIO-mazmorra-oculta', null, null, true);
insert into public.dungeon_room_states (playthrough_id, room_id, world_id, revealed, visited) values
  ('e1d00000-0000-4000-8000-0000000000d1', 'e1d00000-0000-4000-8000-000000000d83', 'e1d00000-0000-4000-8000-000000000001', true, true),  -- Entrada
  ('e1d00000-0000-4000-8000-0000000000d1', 'e1d00000-0000-4000-8000-000000000d84', 'e1d00000-0000-4000-8000-000000000001', true, false); -- Pasillo
insert into public.dungeon_door_states (playthrough_id, door_id, world_id, state) values
  ('e1d00000-0000-4000-8000-0000000000d1', 'e1d00000-0000-4000-8000-000000000d88', 'e1d00000-0000-4000-8000-000000000001', 'open'); -- Entrada ↔ Pasillo
insert into public.dungeon_pin_states (playthrough_id, pin_id, world_id, resolved) values
  ('e1d00000-0000-4000-8000-0000000000d1', 'e1d00000-0000-4000-8000-000000000d8a', 'e1d00000-0000-4000-8000-000000000001', true); -- Capitana Vesna
insert into public.dungeon_parties (playthrough_id, dungeon_id, world_id, room_id) values
  ('e1d00000-0000-4000-8000-0000000000d1', 'e1d00000-0000-4000-8000-000000000d80', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000d83');

-- Mazmorras, etapa 2b (niebla pintada y fichas de jugadores). Ana y Bruno no leen estas tablas: solo ven lo que les da la
-- vista de jugadores (etapa 3), es decir, de la «Cripta de prueba» lo revelado, lo pintado con «Mostrar» y las fichas encima.
-- 1) «Cripta de prueba», planta baja (20 × 14), partida «Los Lobos»: un pincel «Mostrar» sobre las casillas (11–13, 2–3),
--    dentro de la Sala de los sarcófagos (que sigue sin revelar), y un pincel «Tapar» sobre las casillas (4–5, 4–5), dentro
--    de la Entrada (que sí está revelada). La niebla es un símbolo por casilla, fila mayor primero: 0 sin pincelar,
--    1 mostrada, 2 tapada.
-- 2) Fichas de «Los Lobos» en esa planta: Lyra (participación …f1) en la casilla (3, 2), en la Entrada, y Tork (…f3) en la
--    (7, 3), en el Pasillo. Una ficha por participación y partida.
-- 3) Mazmorra CANARIO: una ficha SUELTA (sin participación) cuya etiqueta lleva «CANARIO-mazmorra»; como el resto de esa
--    mazmorra (que sigue sin nada visible), no debe llegarle a ningún jugador (el canario y los e2e vigilan que su texto no
--    salga en ninguna respuesta).
insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
select 'e1d00000-0000-4000-8000-0000000000d1', 'e1d00000-0000-4000-8000-000000000d81', 'e1d00000-0000-4000-8000-000000000001',
       'e1d00000-0000-4000-8000-000000000d80', 20, 14,
       string_agg(case when c between 11 and 13 and r between 2 and 3 then '1'
                       when c between 4 and 5 and r between 4 and 5 then '2'
                       else '0' end, '' order by r, c)
from generate_series(0, 13) as r, generate_series(0, 19) as c;
insert into public.dungeon_tokens (id, world_id, playthrough_id, dungeon_id, floor_id, participation_id, label, col, "row") values
  ('e1d00000-0000-4000-8000-000000000d97', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000d1',
   'e1d00000-0000-4000-8000-000000000d80', 'e1d00000-0000-4000-8000-000000000d81', 'e1d00000-0000-4000-8000-0000000000f1', 'Lyra', 3, 2),
  ('e1d00000-0000-4000-8000-000000000d98', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000d1',
   'e1d00000-0000-4000-8000-000000000d80', 'e1d00000-0000-4000-8000-000000000d81', 'e1d00000-0000-4000-8000-0000000000f3', 'Tork', 7, 3),
  ('e1d00000-0000-4000-8000-000000000d99', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000d1',
   'e1d00000-0000-4000-8000-000000000d90', 'e1d00000-0000-4000-8000-000000000d91', null, 'Ficha CANARIO-mazmorra', 8, 6);

-- Mazmorras, etapa 3 (vista de jugadores): lo que NO debe llegarle a Ana ni a Bruno de la «Cripta de prueba», que sí ven
-- recortada a lo revelado. Texto con «CANARIO-mazmorra…» en lo que la vista de jugadores no entrega: la descripción de la
-- mazmorra, las notas del GM (también de las salas reveladas), la descripción y el texto de las salas ocultas, y las notas
-- de los pines (también del pin visible de la Entrada). Los nombres y el texto para leer en voz alta de las salas reveladas,
-- y la etiqueta del pin visible, NO llevan el marcador: esos sí los ve el jugador.
update public.dungeons set description = description || ' CANARIO-mazmorra-descripcion'
  where id = 'e1d00000-0000-4000-8000-000000000d80';
update public.dungeon_rooms set gm_notes = 'Notas del GM: CANARIO-mazmorra-notas-entrada'
  where id = 'e1d00000-0000-4000-8000-000000000d83'; -- Entrada (revelada)
update public.dungeon_rooms set description = 'Descripción: CANARIO-mazmorra-descripcion-pasillo', gm_notes = 'Notas del GM: CANARIO-mazmorra-notas-pasillo'
  where id = 'e1d00000-0000-4000-8000-000000000d84'; -- Pasillo (revelado)
update public.dungeon_rooms set read_aloud = read_aloud || ' CANARIO-mazmorra-voz-sarcofagos',
       description = description || ' CANARIO-mazmorra-descripcion-sarcofagos', gm_notes = gm_notes || ' CANARIO-mazmorra-notas-sarcofagos'
  where id = 'e1d00000-0000-4000-8000-000000000d85'; -- Sala de los sarcófagos (oculta; con un pincel «Mostrar» encima)
update public.dungeon_rooms set read_aloud = 'CANARIO-mazmorra-voz-tesoro', description = description || ' CANARIO-mazmorra-descripcion-tesoro',
       gm_notes = gm_notes || ' CANARIO-mazmorra-notas-tesoro'
  where id = 'e1d00000-0000-4000-8000-000000000d86'; -- Tesoro (oculta)
update public.dungeon_rooms set read_aloud = read_aloud || ' CANARIO-mazmorra-voz-guarida', gm_notes = gm_notes || ' CANARIO-mazmorra-notas-guarida'
  where id = 'e1d00000-0000-4000-8000-000000000d87'; -- Guarida del jefe (piso 2, oculta)
update public.dungeon_pins set notes = 'Notas: CANARIO-mazmorra-notas-pin-vesna'
  where id = 'e1d00000-0000-4000-8000-000000000d8a'; -- Capitana Vesna (visible)
update public.dungeon_pins set notes = notes || ' CANARIO-mazmorra-notas-pin'
  where id in ('e1d00000-0000-4000-8000-000000000d8b', 'e1d00000-0000-4000-8000-000000000d8c', 'e1d00000-0000-4000-8000-000000000d8e',
               'e1d00000-0000-4000-8000-000000000d8f'); -- Esqueletos, Trampa, Cofre, Liche (pines sin «Visible para jugadores»)

-- Grafo, etapa 10b (conexiones manuales y posiciones fijas). Lo que NO debe llegarle a Ana ni a Bruno:
-- 1) Una conexión manual `gm` entre dos páginas que sí ven («Puerto Niebla» y «Araña de pantano»), con CANARIO- en la etiqueta:
--    no debe salir ni en el lienzo, ni en la lista, ni en ninguna respuesta (ni contar en `degree`).
-- 2) «Nodo solo-conexion»: una página visible para todos cuya ÚNICA conexión es una manual `gm` (desde «Puerto Niebla», con
--    CANARIO- en la etiqueta). Para Ana y Bruno es una página sin conexiones: no es un nodo del grafo (la conexión oculta no
--    la salva de ser huérfana); el GM sí la ve. (Su título no lleva CANARIO-: el árbol de páginas sí se la entrega.)
-- Y lo que SÍ ven: una conexión manual revelada a «todos» («Aliados», entre «Puerto Niebla» y una criatura que ya son nodos, para no mover
-- nada más; no entre dos criaturas: el Bestiario no tiene enlaces internos) y dos posiciones fijas del GM (dos criaturas) a nivel de mundo.
insert into public.pages (id, world_id, parent_id, kind, title, visibility, visible_to, position, created_by) values
  ('e1d00000-0000-4000-8000-000000000f50', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000101', 'page',
   'Nodo solo-conexion', 'all', '{}', 'a9', 'aaaaaaaa-0000-4000-8000-000000000001');
insert into public.links (world_id, kind, source_page_id, target_page_id, label, color, directed, created_by, visibility, visible_to)
select 'e1d00000-0000-4000-8000-000000000001', 'manual', s.id, t.id, v.label, v.color, v.directed,
       'aaaaaaaa-0000-4000-8000-000000000001', v.visibility::public.visibility_level, '{}'
from (values
  ('Puerto Niebla', 'Araña de pantano', 'CANARIO-conexion-oculta', 'red', true, 'gm'),
  ('Puerto Niebla', 'Nodo solo-conexion', 'CANARIO-conexion-huerfana', 'purple', false, 'gm'),
  ('Puerto Niebla', 'Araña de sangre', 'Aliados', 'green', false, 'all')
) as v (source_title, target_title, label, color, directed, visibility)
join public.pages s on s.world_id = 'e1d00000-0000-4000-8000-000000000001' and s.title = v.source_title
join public.pages t on t.world_id = 'e1d00000-0000-4000-8000-000000000001' and t.title = v.target_title;
insert into public.graph_positions (world_id, campaign_id, page_id, x, y, pinned)
select 'e1d00000-0000-4000-8000-000000000001', null, p.id, v.x, v.y, true
from (values ('Araña de sangre', -300, 150), ('Araña de tormenta', 300, 150)) as v (title, x, y)
join public.pages p on p.world_id = 'e1d00000-0000-4000-8000-000000000001' and p.title = v.title;

-- ── Calendario de ejemplo (F11a) ──────────────────────────────────────
-- El mismo ejemplo que la app propone al crear uno (src/engines/calendar/example.ts), con dos lunas: «Selene», que ven
-- todos, y la secreta «Ira», solo del GM. Su nombre lleva CANARIO-…: no puede llegarle a Ana ni a Bruno.
insert into public.calendars (id, world_id, name, epoch_day, config, is_default) values
  ('e1d00000-0000-4000-8000-000000000ca1', 'e1d00000-0000-4000-8000-000000000001', 'Calendario de Eldoria', 0,
   '{"months": [{"name": "Albor", "days": 30}, {"name": "Brumal", "days": 30}, {"name": "Cosecha", "days": 30},
                {"name": "Deshielo", "days": 30}, {"name": "Estío", "days": 30}, {"name": "Fulgor", "days": 30},
                {"name": "Germinal", "days": 30}, {"name": "Helada", "days": 30}, {"name": "Ígneo", "days": 30},
                {"name": "Jade", "days": 30}, {"name": "Luminar", "days": 30}, {"name": "Mistral", "days": 30}],
     "weekdays": ["Lunadía", "Fuegodía", "Aguadía", "Vientodía", "Tierradía", "Estrelladía", "Soldía"],
     "weekStyle": "continuous",
     "eras": [{"name": "Era de Hierro", "abbr": "E.H.", "startYear": 1}],
     "beforeEra": {"name": "Antes del Cataclismo", "abbr": "A.C."}}',
   true);
insert into public.calendar_moons (world_id, calendar_id, name, cycle_days, offset_days, color, secret, position) values
  ('e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000ca1', 'Selene', 29, 0, 'plata', false, 0),
  ('e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000ca1', 'Ira CANARIO-6b1d9f3a-luna', 41, 0, 'rojo', true, 1);

-- ── Línea de tiempo de ejemplo (F11b) ─────────────────────────────────
-- «Historia de Eldoria», con dos carriles y cinco eventos (el año 1 empieza en el día 0 y dura 360 días). Todo evento
-- nace oculto: cuatro se muestran a «todos» (uno enlaza a una página que Ana no ve y le llega como «???») y el quinto
-- sigue oculto. Ese y su carril llevan CANARIO-…: no pueden llegarle a Ana ni a Bruno.
insert into public.timelines (id, world_id, calendar_id, name, description) values
  ('e1d00000-0000-4000-8000-000000007100', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000ca1',
   'Historia de Eldoria', 'Lo que todo el mundo cuenta.');
insert into public.timeline_lanes (id, world_id, timeline_id, name, color, position) values
  ('e1d00000-0000-4000-8000-000000007101', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000007100',
   'Reino del Norte', 'azul', 'a0'),
  ('e1d00000-0000-4000-8000-000000007102', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000007100',
   'Archivo CANARIO-3d7a9c52-carril', 'rojo', 'a1');
insert into public.timeline_events (id, world_id, timeline_id, lane_id, title, summary, page_id, start_day, end_day, precision, visibility)
select v.id::uuid, 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000007100', v.lane::uuid, v.title,
       v.summary, v.page::uuid, v.start_day, v.end_day, v.precision, v.visibility::public.visibility_level
from (values
  ('e1d00000-0000-4000-8000-000000007111', null, 'El Cataclismo', 'Se partió el mundo.', null, -7200, null::int, 'year', 'all'),
  ('e1d00000-0000-4000-8000-000000007112', 'e1d00000-0000-4000-8000-000000007101', 'Fundación de Puerto Niebla', '',
   'e1d00000-0000-4000-8000-000000000102', 377640, null, 'year', 'all'),
  ('e1d00000-0000-4000-8000-000000007113', 'e1d00000-0000-4000-8000-000000007101', 'Guerra del Paso',
   'Siete años por un paso de montaña.', null, 413640, 416159, 'year', 'all'),
  ('e1d00000-0000-4000-8000-000000007114', null, 'Un pacto en las sombras', 'Nadie sabe quién firmó.',
   'e1d00000-0000-4000-8000-000000000112', 431640, null, 'year', 'all'),
  ('e1d00000-0000-4000-8000-000000007115', 'e1d00000-0000-4000-8000-000000007102', 'CANARIO-3d7a9c52-evento', '',
   null, 432000, null, 'year', 'gm')
) as v (id, lane, title, summary, page, start_day, end_day, precision, visibility);

-- ── Partidas en la línea de tiempo (F11c) ─────────────────────────────
-- «La guerra del norte» empieza el año 1201 (día 432360); «Los Lobos» va por el año 1202 y «Arena» (de «El desierto»,
-- donde Ana no juega) por el 1250. Los números 440137 (inicio de «El desierto») y 450211 (el «hoy» de Arena) son el
-- canario de las fechas: Ana no recibe ninguno de los dos. Los eventos de partida nacen visibles para «todos»: lo que
-- los esconde a quien no participa es el alcance (la partida), no la visibilidad. El de Arena enlaza a la misma página
-- que el de Los Lobos («Puerto Niebla»): Ana no lo ve en «En tu partida…» ni en la línea.
update public.campaigns set start_day = 432360 where id = 'e1d00000-0000-4000-8000-0000000000c1';
update public.campaigns set start_day = 440137 where id = 'e1d00000-0000-4000-8000-0000000000c2';
update public.playthroughs set current_day = 432720 where id = 'e1d00000-0000-4000-8000-0000000000d1';
update public.playthroughs set current_day = 450211 where id = 'e1d00000-0000-4000-8000-0000000000d3';
insert into public.timeline_events (id, world_id, timeline_id, lane_id, title, summary, page_id, start_day, end_day,
                                    precision, visibility, playthrough_id)
values
  ('e1d00000-0000-4000-8000-000000007116', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000007100',
   null, 'Los Lobos cruzan el paso', 'La partida de Los Lobos.', 'e1d00000-0000-4000-8000-000000000102',
   432600, null, 'year', 'all', 'e1d00000-0000-4000-8000-0000000000d1'),
  ('e1d00000-0000-4000-8000-000000007117', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000007100',
   null, 'CANARIO-7e5b1a94-arena', 'Solo de la partida Arena.', 'e1d00000-0000-4000-8000-000000000102',
   450000, null, 'year', 'all', 'e1d00000-0000-4000-8000-0000000000d3'),
  ('e1d00000-0000-4000-8000-000000007118', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000007100',
   null, 'Lyra vuelve sola', 'Solo de Ana.', null,
   432700, null, 'year', 'all', 'e1d00000-0000-4000-8000-0000000000d2');

-- ── Misiones y diario de misiones (F11d) ──────────────────────────────
-- Tres misiones en «La guerra del norte» (Los Lobos y Solo de Ana). Sin fila en playthrough_quests = oculta.
--   · «Escoltar a la Capitana Vesna»: en curso en «Los Lobos»; su página está oculta (Ana y Bruno la ven como «???»,
--     sin id ni título; desde ahí pueden pedir información). Lleva fechas sugeridas (436611…) que nunca les llegan.
--   · «Cartas para el norte»: disponible solo en «Solo de Ana» y oculta en «Los Lobos» (Bruno juega Los Lobos: nunca
--     la recibe). La requiere «Escoltar…»: el enlace no llega mientras una punta esté oculta en esa partida.
--   · «CANARIO-9d4f2a6e-mision»: oculta en las dos (sin fila), con una página oculta y fechas sugeridas (437123…).
--     Ni Ana ni Bruno pueden recibir su título, su página (título ni id 00000071a2) ni sus fechas.
insert into public.pages (id, world_id, kind, title, visibility, position, created_by) values
  ('e1d00000-0000-4000-8000-0000000071a1', 'e1d00000-0000-4000-8000-000000000001', 'page',
   'Bitácora de la escolta CANARIO-5c2e8b17-pagina-mision', 'gm', 'a6', 'aaaaaaaa-0000-4000-8000-000000000001'),
  ('e1d00000-0000-4000-8000-0000000071a2', 'e1d00000-0000-4000-8000-000000000001', 'page',
   'Plan secreto CANARIO-3b8e6f10-pagina-oculta', 'gm', 'a7', 'aaaaaaaa-0000-4000-8000-000000000001');
insert into public.quests (id, world_id, campaign_id, title, page_id, requirements, rewards,
                           suggested_start_day, suggested_end_day, position) values
  ('e1d00000-0000-4000-8000-000000007201', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000c1',
   'Escoltar a la Capitana Vesna', 'e1d00000-0000-4000-8000-0000000071a1',
   'Llegar a Puerto Niebla antes de que cierren las puertas.', '200 coronas y el favor de Vesna.',
   436611, 436999, 'a0'),
  ('e1d00000-0000-4000-8000-000000007202', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000c1',
   'Cartas para el norte', null, 'Un caballo y un sello real.', 'Un mapa del paso.', null, null, 'a1'),
  ('e1d00000-0000-4000-8000-000000007203', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000c1',
   'CANARIO-9d4f2a6e-mision', 'e1d00000-0000-4000-8000-0000000071a2',
   'Nadie debe saberlo.', 'Un secreto.', 437123, 437456, 'a2');
insert into public.quest_links (world_id, from_quest_id, to_quest_id, kind) values
  ('e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000007202',
   'e1d00000-0000-4000-8000-000000007201', 'requires');
insert into public.playthrough_quests (playthrough_id, quest_id, world_id, status) values
  ('e1d00000-0000-4000-8000-0000000000d1', 'e1d00000-0000-4000-8000-000000007201', 'e1d00000-0000-4000-8000-000000000001', 'active'),
  ('e1d00000-0000-4000-8000-0000000000d2', 'e1d00000-0000-4000-8000-000000007202', 'e1d00000-0000-4000-8000-000000000001', 'available');

-- NPC en capas: una capa de la partida «Arena» sobre una página que Ana ve. Aunque está revelada a
-- «todos», solo la reciben quienes juegan en Arena (una capa de partida no cruza a otras mesas):
-- Ana no juega en Arena, así que `CANARIO-capa-arena` nunca puede llegarle.
insert into public.page_layers (world_id, page_id, playthrough_id, body, visibility) values
  ('e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-000000000115',
   'e1d00000-0000-4000-8000-0000000000d3', 'CANARIO-capa-arena', 'all');

-- Bestiario por piezas: solo del GM. Una pieza y una combinación que ningún jugador debe recibir nunca (la pieza no es una
-- especie: el GM sigue viendo «Tu bestiario está vacío» y puede probar «Empezar con la base»).
insert into public.bestiary_pieces (id, world_id, kind, name, data, position) values
  ('e1d00000-0000-4000-8000-000000009001', 'e1d00000-0000-4000-8000-000000000001', 'ability',
   'CANARIO-bestiario-pieza', '{"icon": null, "text": "CANARIO-bestiario-texto"}', 'a0');
insert into public.bestiary_recipes (id, world_id, kind, name, data, position) values
  ('e1d00000-0000-4000-8000-000000009002', 'e1d00000-0000-4000-8000-000000000001', 'combo',
   'CANARIO-bestiario-combinacion',
   '{"items": [{"count": 1, "recipe": {"species": null, "mods": [], "gear": [], "abilities": ["e1d00000-0000-4000-8000-000000009001"], "adjust": {}, "name": "CANARIO-bestiario-combinacion", "fights": "", "loot": ""}}], "fights": "", "loot": ""}',
   'a0');

-- Plantillas de página: solo del GM. Una plantilla y su borrador abierto que ningún jugador debe recibir nunca (ni el nombre,
-- ni el id …9101, ni que «Puerto Niebla», que Ana ve, salió de ella).
insert into public.templates (id, world_id, name, kind, description, blocks, infobox) values
  ('e1d00000-0000-4000-8000-000000009101', 'e1d00000-0000-4000-8000-000000000001', 'CANARIO-plantilla-pagina', 'other',
   'CANARIO-plantilla-descripcion',
   '[{"id": "a", "parent_block_id": null, "type": "panel", "content": {"title": "CANARIO-plantilla-panel"}, "props": {}, "position": "a0", "visibility": "gm", "visible_to": []}]',
   '{"properties": [{"key": "secreto", "label": "CANARIO-plantilla-dato", "type": "text", "config": {}, "section": null, "position": "a0", "visibility": "all", "visible_to": [], "value": null}], "images": [], "cells": {}}');
update public.pages set template_id = 'e1d00000-0000-4000-8000-000000009101'
where id = 'e1d00000-0000-4000-8000-000000000102';
select set_config('request.jwt.claims', '{"sub": "aaaaaaaa-0000-4000-8000-000000000001", "role": "authenticated"}', false);
select public.open_template_draft('e1d00000-0000-4000-8000-000000009101');
select set_config('request.jwt.claims', '', false);
