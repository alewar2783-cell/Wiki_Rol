-- Tests pgTAP de las fichas modulares: quién recibe qué (lo oculto no viaja).
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno). Partida Halcones: Mira (Carla).
-- Ficha de Lyra: módulo "recursos" público con vida, módulo "atributos" no público con fuerza y
-- corrupcion (oculta), y módulo "viejo" archivado.
begin;
select plan(17);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'carla@test.local', '{"full_name": "Carla"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-sheet-system', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'player'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333', 'player'),
  ('a0000000-0000-0000-0000-000000000000', '44444444-4444-4444-4444-444444444444', 'player')
on conflict do nothing;
insert into public.campaigns (id, world_id, name)
  values ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Halcones');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333'),
  ('e3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Mira', '44444444-4444-4444-4444-444444444444');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'),
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e3000000-0000-0000-0000-000000000000');
insert into public.pages (id, world_id, playthrough_id, title, visibility, visible_to, position) values
  ('b0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000',
   'Ficha de Lyra', 'custom', array['f1000000-0000-0000-0000-000000000000']::uuid[], 'a0');
insert into public.character_sheets (id, world_id, participation_id, page_id) values
  ('50000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000',
   'f1000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000000');
insert into public.sheet_modules (id, world_id, sheet_id, key, label, "group", hud, is_public, position, archived_at) values
  ('60000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', '50000000-0000-0000-0000-000000000000', 'recursos', 'Recursos', 'hud', true, true, 'a0', null),
  ('60000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', '50000000-0000-0000-0000-000000000000', 'atributos', 'Atributos', 'stats', false, false, 'a1', null),
  ('60000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', '50000000-0000-0000-0000-000000000000', 'viejo', 'Viejo', 'stats', false, true, 'a2', now());
insert into public.sheet_fields (id, world_id, sheet_id, page_id, module_id, key, label, kind, value, is_hidden, position, archived_at) values
  ('70000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', '50000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000000', '60000000-0000-0000-0000-000000000001', 'vida', 'Vida', 'resource', '{"current": 9, "max": 10}', false, 'a0', null),
  ('70000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', '50000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000000', '60000000-0000-0000-0000-000000000002', 'fuerza', 'Fuerza', 'number', '{"number": 16}', false, 'a0', null),
  ('70000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', '50000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000000', '60000000-0000-0000-0000-000000000002', 'corrupcion', 'Corrupción', 'number', '{"number": 4}', true, 'a1', null),
  ('70000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000000', '50000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000000', '60000000-0000-0000-0000-000000000001', 'antes', 'Antes', 'number', '{"number": 1}', false, 'a1', now()),
  ('70000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000000', '50000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000000', '60000000-0000-0000-0000-000000000003', 'dentro_viejo', 'Dentro', 'number', '{"number": 1}', false, 'a0', null);

-- Las claves que llegan a quien mira (get_sheet), en orden
create function pg_temp.keys(p_as uuid default null) returns text language sql as $$
  select string_agg(field ->> 'key', ',' order by field ->> 'key')
  from jsonb_array_elements(public.get_sheet('50000000-0000-0000-0000-000000000000', p_as) -> 'fields') as field;
$$;

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(pg_temp.keys(), 'corrupcion,fuerza,vida', 'el GM recibe todo lo no archivado');
select is(public.get_sheet('50000000-0000-0000-0000-000000000000') ->> 'viewer', 'gm', 'y se lo reconoce como GM');
select is(pg_temp.keys('f1000000-0000-0000-0000-000000000000'), 'fuerza,vida', '«Ver como» Lyra aplica sus reglas');
select is(pg_temp.keys('f2000000-0000-0000-0000-000000000000'), 'vida', '«Ver como» Tork, las de un compañero');
select is(public.get_sheet('50000000-0000-0000-0000-000000000000', 'f3000000-0000-0000-0000-000000000000'), null,
  '«Ver como» alguien de otra partida no recibe nada');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.keys(), 'fuerza,vida', 'la dueña no recibe lo oculto');
select is(public.get_sheet('50000000-0000-0000-0000-000000000000') ->> 'viewer', 'owner', 'y es la dueña');
select is((select string_agg(key, ',' order by key) from public.sheet_fields), 'fuerza,vida', 'las tablas tampoco le dan lo oculto');
select throws_ok($$ update public.sheet_fields set value = '{"number": 99}' where key = 'fuerza' $$,
  '42501', null, 'el jugador no escribe directamente en la tabla');

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.keys(), 'vida', 'un compañero recibe solo módulos públicos');
select is(public.get_sheet('50000000-0000-0000-0000-000000000000', 'f1000000-0000-0000-0000-000000000000') ->> 'viewer', 'mate',
  'un jugador no puede usar «Ver como»');
select is((select string_agg(key, ',' order by key) from public.sheet_fields), 'vida', 'tampoco directo en la tabla');
select is((select string_agg(key, ',') from public.sheet_modules), 'recursos', 'ni módulos no públicos');

select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is(public.get_sheet('50000000-0000-0000-0000-000000000000'), null, 'otra partida no recibe nada');
select is((select count(*)::int from public.character_sheets), 0, 'ni ve que la ficha existe');

-- Los avisos en tiempo real: llegan a un compañero si hay módulo público; a otra partida, no
select pg_temp.as_admin();
update public.sheet_fields set value = '{"current": 8, "max": 10}' where key = 'vida';
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is((select count(*)::int from public.sheet_events where page_id = 'b0000000-0000-0000-0000-000000000000'), 1,
  'un compañero recibe el aviso de una ficha con módulo público');
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is((select count(*)::int from public.sheet_events where page_id = 'b0000000-0000-0000-0000-000000000000'), 0,
  'otra partida no');

select * from finish();
rollback;
