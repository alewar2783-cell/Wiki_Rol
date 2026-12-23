-- Tests pgTAP del acomodo de la ficha, la forma «casillas» y el cambio de tipo de un campo.
begin;
select plan(22);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}');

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
create function pg_temp.field(p_key text) returns uuid language sql security definer as $$
  select id from public.sheet_fields where sheet_id = pg_temp.lyra() and key = p_key;
$$;
create function pg_temp.seen(p_key text) returns text language sql security definer as $$
  select kind::text || ' ' || value::text from public.sheet_fields where id = pg_temp.field(p_key);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-layout', '11111111-1111-1111-1111-111111111111');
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

insert into public.sheet_modules (id, world_id, sheet_id, page_id, key, label, "group")
  select 'b0000000-0000-0000-0000-000000000000', s.world_id, s.id, s.page_id, 'pruebas', 'Pruebas', 'hud'
  from public.character_sheets s where s.id = pg_temp.lyra();
insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, config, value, formula, is_hidden)
  select s.world_id, s.id, s.page_id, 'b0000000-0000-0000-0000-000000000000', x.key, x.key,
         x.kind::public.sheet_field_kind, x.config::jsonb, x.value::jsonb, x.formula, x.hidden
  from public.character_sheets s,
       (values ('aguante', 'resource', '{"display": "bar"}', '{"current": 3, "max": 5}', null, false),
               ('usado', 'number', '{}', '{"number": 2}', null, false),
               ('doble', 'number', '{}', '{}', '@usado * 2', false),
               ('secreto_base', 'number', '{}', '{"number": 4}', null, false),
               ('secreto', 'number', '{}', '{}', '@secreto_base', true),
               ('nota', 'text', '{}', '{"text": "algo largo"}', null, false))
         as x (key, kind, config, value, formula, hidden)
  where s.id = pg_temp.lyra();

-- El acomodo: dueño y GM
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok($$ select public.set_sheet_layout(pg_temp.lyra(), '{"moduleOrder": ["x"]}') $$,
  'la dueña guarda su acomodo');
select is(public.get_sheet_layout(pg_temp.lyra()), '{"moduleOrder": ["x"]}'::jsonb, 'y lo lee');
select throws_ok($$ select public.set_sheet_layout(pg_temp.lyra(), '[]') $$, '22023', null,
  'algo que no es un objeto no vale');

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(public.get_sheet_layout(pg_temp.lyra()), '{}'::jsonb, 'un compañero recibe uno vacío');
select throws_ok($$ select public.set_sheet_layout(pg_temp.lyra(), '{}') $$, '42501', null,
  'y no puede escribirlo');
select throws_ok($$ select public.convert_sheet_field(pg_temp.field('aguante'), 'number') $$, '42501', null,
  'ni cambiar un tipo');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(public.get_sheet_layout(pg_temp.lyra()), '{"moduleOrder": ["x"]}'::jsonb, 'el GM lo ve');

-- Casillas
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok($$ select public.add_sheet_field('b0000000-0000-0000-0000-000000000000', 'trucos', 'Trucos',
  'resource', '{"display": "boxes"}') $$, '«boxes» es una forma válida');
select throws_ok($$ select public.add_sheet_field('b0000000-0000-0000-0000-000000000000', 'otro', 'Otro',
  'resource', '{"display": "cubos"}') $$, '22023', null, 'otra cosa no');

-- Cambiar el tipo
select lives_ok($$ select public.convert_sheet_field(pg_temp.field('aguante'), 'training') $$,
  'un recurso pasa a entrenamiento');
select is(pg_temp.seen('aguante'), 'training {"target": 5, "current": 3}', 'con su valor y su máximo');
select lives_ok($$ select public.convert_sheet_field(pg_temp.field('aguante'), 'text') $$, 'y a texto');
select is(pg_temp.seen('aguante'), 'text {"text": "3/5"}', 'sin perder nada');
select lives_ok($$ select public.convert_sheet_field(pg_temp.field('aguante'), 'resource') $$, 'y de vuelta');
select is(pg_temp.seen('aguante'), 'resource {"max": 5, "current": 3}', 'igual que al principio');
select throws_ok($$ select public.convert_sheet_field(pg_temp.field('nota'), 'number') $$, '22000', null,
  'un texto cualquiera no se vuelve número');
select throws_ok($$ select public.convert_sheet_field(pg_temp.field('aguante'), 'checkbox') $$, '22000', null,
  'un 3 no cabe en una casilla');
select throws_ok($$ select public.convert_sheet_field(pg_temp.field('usado'), 'text') $$, '55006', null,
  'una fórmula depende de él');
select throws_ok($$ select public.convert_sheet_field(pg_temp.field('doble'), 'text') $$, '55006', null,
  'él tiene fórmula');
select lives_ok($$ select public.convert_sheet_field(pg_temp.field('secreto_base'), 'resource') $$,
  'algo oculto no le avisa a la dueña que depende de este campo');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.convert_sheet_field(pg_temp.field('secreto_base'), 'text') $$, '55006', null,
  'al GM sí se lo dice');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.convert_sheet_field(pg_temp.field('secreto'), 'text') $$, '42501', null,
  'un campo oculto no existe para la dueña');

select * from finish();
rollback;
