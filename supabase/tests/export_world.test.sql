-- Tests pgTAP de F12a: export_world_count / export_world_rows (solo el GM; solo tablas permitidas; filas completas).
begin;
select plan(12);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-export', '11111111-1111-1111-1111-111111111111'),
  ('a1000000-0000-0000-0000-000000000000', 'Otro', 'otro-export', '22222222-2222-2222-2222-222222222222');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');
insert into public.pages (id, world_id, title, visibility) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Visible', 'all'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Secreta', 'gm'),
  ('e3000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000', 'Ajena', 'all');

select pg_temp.as_gm();
select is(public.export_world_count('a0000000-0000-0000-0000-000000000000', 'pages'), 2::bigint, 'el GM cuenta las páginas de su mundo');
select is(public.export_world_count('a0000000-0000-0000-0000-000000000000', 'worlds'), 1::bigint, 'worlds se filtra por id');
select is(jsonb_array_length(public.export_world_rows('a0000000-0000-0000-0000-000000000000', 'pages', array['id'], 0, 1000)), 2,
          'el GM lee las filas completas de pages');
select ok((public.export_world_rows('a0000000-0000-0000-0000-000000000000', 'pages', array['id'], 0, 1000) -> 1) ? 'visibility',
          'las filas traen columnas sin permiso directo (visibility)');
select is(jsonb_array_length(public.export_world_rows('a0000000-0000-0000-0000-000000000000', 'pages', array['id'], 1, 1000)), 1,
          'respeta el offset');
select throws_ok($$ select public.export_world_rows('a1000000-0000-0000-0000-000000000000', 'pages', array['id'], 0, 10) $$,
                 '42501', null, 'el GM no lee un mundo que no es suyo');
select throws_ok($$ select public.export_world_count('a0000000-0000-0000-0000-000000000000', 'audit_log') $$,
                 '22023', null, 'audit_log no se exporta');
select throws_ok($$ select public.export_world_count('a0000000-0000-0000-0000-000000000000', 'profiles') $$,
                 '22023', null, 'profiles no se exporta');
select throws_ok($$ select public.export_world_rows('a0000000-0000-0000-0000-000000000000', 'pages', array['no_existe'], 0, 10) $$,
                 '22023', null, 'una columna de orden inventada se rechaza');
select throws_ok($$ select public.export_world_rows('a0000000-0000-0000-0000-000000000000', 'pages; drop table pages', array['id'], 0, 10) $$,
                 '22023', null, 'un nombre de tabla raro se rechaza');

select pg_temp.as_ana();
select throws_ok($$ select public.export_world_count('a0000000-0000-0000-0000-000000000000', 'pages') $$,
                 '42501', null, 'un jugador no puede contar');
select throws_ok($$ select public.export_world_rows('a0000000-0000-0000-0000-000000000000', 'pages', array['id'], 0, 10) $$,
                 '42501', null, 'un jugador no puede leer');

select * from finish();
rollback;
