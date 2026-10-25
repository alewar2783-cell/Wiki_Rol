-- Datos de prueba para el desarrollo LOCAL (se cargan con: pnpm db:reset).
-- ⚠ Solo para tu PC: estas cuentas y contraseñas nunca deben existir en producción.
--
-- Cuentas de prueba (contraseña de todas: wiki-local-1234):
--   gm@wiki.local     → el Creador / GM
--   ana@wiki.local    → jugadora
--   bruno@wiki.local  → jugador
--
-- En F1 se añadirán el mundo demo, campañas, partidas y secretos de prueba (PERMISSIONS §9).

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
