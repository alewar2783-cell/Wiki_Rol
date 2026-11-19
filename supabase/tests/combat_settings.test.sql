-- Tests pgTAP de la configuración de combate del mundo (simulador de combate, parte 1).
begin;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-combat', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');

select is((select combat_system from public.worlds where id = 'a0000000-0000-0000-0000-000000000000'), 'none',
  'por defecto no hay sistema de combate');
select is((select combat_stat_map from public.worlds where id = 'a0000000-0000-0000-0000-000000000000'), '{}'::jsonb,
  'por defecto el mapa de stats está vacío');

select pg_temp.as_ana();
select throws_ok($$ select public.set_world_combat_settings('a0000000-0000-0000-0000-000000000000', 'rolleandou', '{}') $$,
  '42501', null, 'Ana no cambia el combate');

select pg_temp.as_gm();
select lives_ok($$ select public.set_world_combat_settings('a0000000-0000-0000-0000-000000000000', 'rolleandou', '{"v": "rapidez", "hp": "vida"}') $$,
  'el GM guarda rolleandou y un mapa válido');
select pg_temp.as_admin();
select is((select combat_system from public.worlds where id = 'a0000000-0000-0000-0000-000000000000'), 'rolleandou',
  'queda el sistema');
select is((select combat_stat_map from public.worlds where id = 'a0000000-0000-0000-0000-000000000000'), '{"v": "rapidez", "hp": "vida"}'::jsonb,
  'queda el mapa');

select pg_temp.as_gm();
select throws_ok($$ select public.set_world_combat_settings('a0000000-0000-0000-0000-000000000000', 'dnd', '{}') $$,
  '22023', null, 'un sistema desconocido no vale');
select throws_ok($$ select public.set_world_combat_settings('a0000000-0000-0000-0000-000000000000', 'rolleandou', '{"suerte": "x"}') $$,
  '22023', null, 'una clave desconocida no vale');
select throws_ok($$ select public.set_world_combat_settings('a0000000-0000-0000-0000-000000000000', 'rolleandou', '{"v": "Velocidad!"}') $$,
  '22023', null, 'un valor con mayúsculas o signos no vale');

select * from finish();
rollback;
