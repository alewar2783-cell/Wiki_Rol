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
  ('e1d00000-0000-4000-8000-0000000000a3', 'e1d00000-0000-4000-8000-000000000001', 'Kael', 'aaaaaaaa-0000-4000-8000-000000000003');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('e1d00000-0000-4000-8000-0000000000f1', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000d1', 'e1d00000-0000-4000-8000-0000000000a1'), -- Lyra · Los Lobos
  ('e1d00000-0000-4000-8000-0000000000f2', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000d2', 'e1d00000-0000-4000-8000-0000000000a1'), -- Lyra · Solo de Ana
  ('e1d00000-0000-4000-8000-0000000000f3', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000d1', 'e1d00000-0000-4000-8000-0000000000a2'), -- Tork · Los Lobos
  ('e1d00000-0000-4000-8000-0000000000f4', 'e1d00000-0000-4000-8000-000000000001', 'e1d00000-0000-4000-8000-0000000000d3', 'e1d00000-0000-4000-8000-0000000000a3'); -- Kael · Arena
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
