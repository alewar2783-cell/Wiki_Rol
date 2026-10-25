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
