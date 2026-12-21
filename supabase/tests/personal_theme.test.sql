-- Tests pgTAP de «Tu tema» (tanda 5 del rediseño): cada persona escribe solo el suyo y la base rechaza ids raros.
begin;
select plan(6);

insert into auth.users (id, email, raw_user_meta_data) values
  ('41111111-1111-1111-1111-111111111111', 'ana-tema@test.local', '{"full_name": "Ana"}'),
  ('42222222-2222-2222-2222-222222222222', 'bruno-tema@test.local', '{"full_name": "Bruno"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.theme_of(p_user uuid) returns text language sql security definer as $$
  select personal_theme from public.profiles where id = p_user;
$$;

select pg_temp.act_as('41111111-1111-1111-1111-111111111111');
select lives_ok($$select public.set_personal_theme('pergamino')$$, 'Ana elige su tema');
select pg_temp.as_admin();
select is(pg_temp.theme_of('41111111-1111-1111-1111-111111111111'), 'pergamino', 'y su perfil lo recuerda');
select is(pg_temp.theme_of('42222222-2222-2222-2222-222222222222'), null, 'el de Bruno no cambia');

select pg_temp.act_as('41111111-1111-1111-1111-111111111111');
select throws_ok($$select public.set_personal_theme('<script>')$$, '23514', null,
  'un id que no es de estilo no entra');
select lives_ok($$select public.set_personal_theme('')$$, 'vacío vuelve al estándar');
select pg_temp.as_admin();
select is(pg_temp.theme_of('41111111-1111-1111-1111-111111111111'), null, 'y queda nulo');

select * from finish();
rollback;
