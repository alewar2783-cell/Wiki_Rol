-- Tests pgTAP de las direcciones legibles (/p/titulo-f5270756): buscar por id corto respeta RLS.
begin;
select plan(5);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-cortas', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id)
  values ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into public.pages (id, world_id, title, visibility) values
  ('b0000000-0000-0000-0000-0000aaaa0001', 'a0000000-0000-0000-0000-000000000000', 'Puerto Niebla', 'all'),
  ('b0000000-0000-0000-0000-0000bbbb0002', 'a0000000-0000-0000-0000-000000000000', 'El traidor', 'gm');

select is(public.resolve_page_short_id('eldoria-cortas', 'bbbb0002'),
  'b0000000-0000-0000-0000-0000bbbb0002'::uuid, 'el GM encuentra su página secreta por el id corto');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(public.resolve_page_short_id('eldoria-cortas', 'AAAA0001'),
  'b0000000-0000-0000-0000-0000aaaa0001'::uuid, 'Ana encuentra una página que ve (sin importar mayúsculas)');
select is(public.resolve_page_short_id('eldoria-cortas', 'bbbb0002'), null,
  'pero no una que no ve: el id corto no revela que existe');
select is(public.resolve_page_short_id('otro-mundo', 'aaaa0001'), null,
  'ni la busca en otro mundo');

select set_config('role', 'anon', true);
select throws_ok($$ select public.resolve_page_short_id('eldoria-cortas', 'aaaa0001') $$,
  '42501', null, 'sin sesión no se puede buscar');

select * from finish();
rollback;
