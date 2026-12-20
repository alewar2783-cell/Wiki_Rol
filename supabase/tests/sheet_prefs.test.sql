-- Tests pgTAP de los recordatorios de la ficha: los ve y cambia el dueño y el GM; nadie más.
begin;
select plan(16);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'ext@test.local', '{"full_name": "Extraño"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.lyra() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-prefs', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name)
  values ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name)
  values ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');

-- Ana guarda y lee sus recordatorios
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok($$ select public.set_sheet_reminders(pg_temp.lyra(), '["1 punto de inspiración"]') $$,
  'la dueña guarda sus recordatorios');
select is(public.get_sheet_reminders(pg_temp.lyra()), '["1 punto de inspiración"]'::jsonb, 'y los lee');
select throws_ok($$ select public.set_sheet_reminders(pg_temp.lyra(), '["   "]') $$, '22023', null,
  'un recordatorio vacío no vale');
select throws_ok($$ select public.set_sheet_reminders(pg_temp.lyra(), '[1]') $$, '22023', null,
  'tampoco algo que no es texto');
select throws_ok($$ select public.set_sheet_reminders(pg_temp.lyra(), '{"a":1}') $$, '22023', null,
  'ni algo que no es una lista');

-- Las pestañas propias
select lives_ok($$ select public.set_sheet_tabs(pg_temp.lyra(), '[{"id":"x","name":"Invocaciones","blocks":[]}]') $$,
  'la dueña guarda sus pestañas');
select is(jsonb_array_length(public.get_sheet_tabs(pg_temp.lyra())), 1, 'y las lee');
select throws_ok($$ select public.set_sheet_tabs(pg_temp.lyra(), '{"a":1}') $$, '22023', null,
  'una pestaña que no es lista no vale');
select throws_ok($$ select public.set_sheet_tabs(pg_temp.lyra(),
  (select jsonb_agg(jsonb_build_object('id', g)) from generate_series(1, 13) g)) $$, '22023', null,
  'no más de 12 pestañas');

-- Bruno es compañero de partida: no ve nada ni puede escribir
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(public.get_sheet_reminders(pg_temp.lyra()), '[]'::jsonb, 'un compañero recibe una lista vacía');
select throws_ok($$ select public.set_sheet_reminders(pg_temp.lyra(), '["hackeado"]') $$, '42501', null,
  'y no puede escribir');
select is(public.get_sheet_tabs(pg_temp.lyra()), '[]'::jsonb, 'tampoco ve las pestañas propias');
select throws_ok($$ select public.set_sheet_tabs(pg_temp.lyra(), '[]') $$, '42501', null,
  'ni puede cambiarlas');

-- Un ajeno al mundo, igual
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is(public.get_sheet_reminders(pg_temp.lyra()), '[]'::jsonb, 'un ajeno recibe una lista vacía');

-- El GM sí los ve
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(public.get_sheet_reminders(pg_temp.lyra()), '["1 punto de inspiración"]'::jsonb, 'el GM los ve');
select is(jsonb_array_length(public.get_sheet_tabs(pg_temp.lyra())), 1, 'y ve las pestañas propias');

select * from finish();
rollback;
