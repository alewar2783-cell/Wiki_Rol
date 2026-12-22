-- Tests pgTAP de «Poner en la partida» (place_beasts): solo el GM, todas o ninguna, y nada de eso llega a una jugadora.
begin;
select plan(18);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}');
insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Uno', 'poner-uno', '11111111-1111-1111-1111-111111111111'),
  ('b0000000-0000-0000-0000-000000000000', 'Dos', 'poner-dos', '33333333-3333-3333-3333-333333333333');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');
insert into public.campaigns (id, world_id, name) values
  ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Campaña');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000',
   'c0000000-0000-0000-0000-000000000000', 'Partida');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra',
   '22222222-2222-2222-2222-222222222222');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000',
   'd0000000-0000-0000-0000-000000000000', 'e0000000-0000-0000-0000-000000000000');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.place(p_beasts jsonb, p_pt uuid default 'd0000000-0000-0000-0000-000000000000')
returns integer language sql as $$ select public.place_beasts(p_pt, p_beasts); $$;
create function pg_temp.minis() returns bigint language sql as $$
  select count(*) from public.character_sheets
  where kind = 'mini' and playthrough_id = 'd0000000-0000-0000-0000-000000000000';
$$;

select ok(public.sheet_definition_is_valid(public.beast_template_definition()), 'el molde «Criatura» es válido');

-- ── Quién ───────────────────────────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select pg_temp.place('[{"name":"Goblin"}]') $$, '42501',
  'Solo el GM pone criaturas en la partida', 'una jugadora no puede');
select throws_ok($$ select pg_temp.place('[{"name":"Goblin"}]', gen_random_uuid()) $$, '42501',
  'Solo el GM pone criaturas en la partida', 'y si la partida no existe le dice lo mismo');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select pg_temp.place('[{"name":"Goblin"}]') $$, '42501',
  'Solo el GM pone criaturas en la partida', 'el GM de otro mundo tampoco');
select ok(not has_function_privilege('anon', 'public.place_beasts(uuid, jsonb)', 'execute'), 'sin sesión no se llama');
select ok(not has_function_privilege('authenticated', 'public.beast_template_definition()', 'execute'),
  'el molde es interno');

-- ── El GM ───────────────────────────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(pg_temp.place('[
  {"name": "Goblin 1", "fields": {"vida": {"current": 25, "max": 25}, "mana": {"current": 9, "max": 9},
     "velocidad": {"notation": "1d8"}, "no_existe": {"text": "x"}},
   "abilities": [{"name": "Rayo", "patch": {"description": "Pega de lejos",
     "costs": [{"kind": "resource", "key": "mana", "amount": 3}], "usesMax": 2}, "combat": null}]},
  {"name": "Goblin 2"}]'), 2, 'el GM pone dos');
select pg_temp.as_admin();
select is((select count(*) from public.sheet_templates where preset = 'mini_criatura'
             and world_id = 'a0000000-0000-0000-0000-000000000000'), 1::bigint, 'aparece el molde «Criatura»');
select is((select f.value from public.sheet_fields f join public.character_sheets s on s.id = f.sheet_id
           where s.name = 'Goblin 1' and f.key = 'vida'), '{"current": 25, "max": 25}'::jsonb, 'con su vida, llena');
select is((select f.value ->> 'notation' from public.sheet_fields f join public.character_sheets s on s.id = f.sheet_id
           where s.name = 'Goblin 1' and f.key = 'velocidad'), '1d8', 'y sus dados');
select is((select a.uses_current from public.sheet_abilities a join public.character_sheets s on s.id = a.sheet_id
           where s.name = 'Goblin 1' and a.name = 'Rayo'), 2, 'la habilidad entra con sus usos');
select is((select count(*) from public.character_sheets s join public.pages p on p.id = s.page_id
           where s.kind = 'mini' and s.owner_participation_id is null and p.visibility = 'gm'
             and s.playthrough_id = 'd0000000-0000-0000-0000-000000000000'), 2::bigint, 'sueltas y solo para el GM');

-- ── La jugadora no se entera ────────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*) from public.character_sheets where kind = 'mini'), 0::bigint, 'Ana no ve las criaturas');
select throws_ok('select count(*) from public.sheet_abilities', '42501', null, 'ni puede leer las habilidades');
select throws_ok($$ select public.get_playthrough_minis('d0000000-0000-0000-0000-000000000000') $$, '42501', null,
  'ni la lista de la partida');

-- ── Todas o ninguna ─────────────────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select pg_temp.place('[{"name": "Bien"}, {"name": ""}]') $$, '22023', null,
  'una mala frena todo');
select throws_ok($$ select pg_temp.place((select jsonb_agg('{"name": "Rata"}'::jsonb) from generate_series(1, 39))) $$,
  'P0001', 'mini_limit', 'no se pasa de 40 vivas');
select pg_temp.as_admin();
select is(pg_temp.minis(), 2::bigint, 'y no queda ninguna a medias');

select * from finish();
rollback;
