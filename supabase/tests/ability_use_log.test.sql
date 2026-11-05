-- Tests pgTAP del registro de usos, la política del mundo y las barras en negativo (FM parte 4).
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno). Lyra tiene dos recursos: «mana» (puede quedar en negativo)
-- y «vida» (no).
begin;
select plan(23);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.as_bruno() returns void language sql as $$ select pg_temp.act_as('33333333-3333-3333-3333-333333333333'); $$;
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.lyra() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.field(p_key text) returns uuid language sql security definer as $$
  select id from public.sheet_fields where sheet_id = pg_temp.lyra() and key = p_key;
$$;
create function pg_temp.current_of(p_key text) returns numeric language sql security definer as $$
  select (value ->> 'current')::numeric from public.sheet_fields where sheet_id = pg_temp.lyra() and key = p_key;
$$;
-- El texto de los avisos de uso que quien mira recibe
create function pg_temp.uses() returns text language sql as $$
  select coalesce(string_agg(message, ',' order by created_at, id), '')
  from public.get_roll_log('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 50) where kind = 'use';
$$;
-- Un aviso de uso, escrito por el administrador (la función que los escribe llega en la tarea siguiente)
create function pg_temp.add_use(p_user uuid, p_participation uuid, p_message text, p_visibility public.roll_visibility)
returns void language sql security definer as $$
  insert into public.roll_log (world_id, playthrough_id, user_id, participation_id, kind, message, visibility)
  values ('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', p_user, p_participation,
          'use', p_message, p_visibility);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-use-log', '11111111-1111-1111-1111-111111111111');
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
update public.world_members set active_participation_id = 'f1000000-0000-0000-0000-000000000000'
  where user_id = '22222222-2222-2222-2222-222222222222';
update public.world_members set active_participation_id = 'f2000000-0000-0000-0000-000000000000'
  where user_id = '33333333-3333-3333-3333-333333333333';
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f2000000-0000-0000-0000-000000000000');

insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, config, value, origin, position)
select s.world_id, s.id, s.page_id, m.id, x.key, x.label, 'resource', x.config::jsonb, x.value::jsonb, 'template', x.position
from public.character_sheets s
join public.sheet_modules m on m.sheet_id = s.id and m.key = 'identidad'
cross join (values
  ('mana', 'Maná', '{"display": "bar", "negative": true}', '{"current": 10, "max": 100}', 'z1'),
  ('aliento', 'Aliento', '{"display": "bar"}', '{"current": 10, "max": 100}', 'z2')) as x (key, label, config, value, position)
where s.id = pg_temp.lyra();

-- ── Una tirada de dados sigue igual ─────────────────────────────────────
select pg_temp.as_ana();
select public.roll_dice('a0000000-0000-0000-0000-000000000000', '1d20 + 3', '1d20 + @fuerza', 'Ataque');
select is((select kind from public.get_roll_log('a0000000-0000-0000-0000-000000000000', null, 50) limit 1), 'roll',
  'una tirada de dados sale con kind = roll');
select is((select expression from public.get_roll_log('a0000000-0000-0000-0000-000000000000', null, 50) limit 1), '1d20 + 3',
  'y conserva su expresión');

-- ── Los avisos de uso ───────────────────────────────────────────────────
select pg_temp.add_use('22222222-2222-2222-2222-222222222222', 'f1000000-0000-0000-0000-000000000000',
  'Lyra usó Bola de fuego', 'all');
select pg_temp.add_use('22222222-2222-2222-2222-222222222222', 'f1000000-0000-0000-0000-000000000000',
  'Lyra usó Truco en secreto', 'private');
select pg_temp.as_bruno();
select is(pg_temp.uses(), 'Lyra usó Bola de fuego', 'un compañero ve el aviso de todos, no el privado');
select pg_temp.as_ana();
select is(pg_temp.uses(), 'Lyra usó Bola de fuego,Lyra usó Truco en secreto', 'quien usó la habilidad ve los dos');
select pg_temp.as_gm();
select is(pg_temp.uses(), 'Lyra usó Bola de fuego,Lyra usó Truco en secreto', 'el GM ve los dos');
select is((select expression from public.get_roll_log('a0000000-0000-0000-0000-000000000000', null, 50)
           where kind = 'use' limit 1), null, 'un aviso de uso no lleva expresión');
select throws_ok($$ insert into public.roll_log (world_id, playthrough_id, user_id, kind)
  values ('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000',
          '11111111-1111-1111-1111-111111111111', 'use') $$, '42501', null, 'la tabla sigue sin escritura directa');
select pg_temp.as_admin();
select throws_ok($$ insert into public.roll_log (world_id, playthrough_id, user_id, kind)
  values ('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000',
          '11111111-1111-1111-1111-111111111111', 'use') $$, '23514', null, 'un uso sin mensaje no vale');
select pg_temp.as_gm();
select lives_ok($$ select public.clear_roll_log('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', null, true) $$,
  'el GM limpia el registro');
select is(pg_temp.uses(), '', 'y se van también los avisos de uso');

-- ── La política del mundo ───────────────────────────────────────────────
select is((select ability_use_policy from public.worlds where id = 'a0000000-0000-0000-0000-000000000000'), 'warn',
  'por defecto avisa');
select pg_temp.as_ana();
select throws_ok($$ select public.set_world_ability_policy('a0000000-0000-0000-0000-000000000000', 'block') $$,
  '42501', null, 'Ana no cambia la política');
select pg_temp.as_gm();
select lives_ok($$ select public.set_world_ability_policy('a0000000-0000-0000-0000-000000000000', 'block') $$, 'el GM sí');
select throws_ok($$ select public.set_world_ability_policy('a0000000-0000-0000-0000-000000000000', 'nunca') $$,
  '22023', null, 'una política desconocida no vale');

-- ── El piso de una barra ────────────────────────────────────────────────
select pg_temp.as_admin();
select is(public.sheet_resource_floor('{"display": "bar"}', '{"current": 5, "max": 100}'), 0::numeric, 'sin marca el piso es 0');
select is(public.sheet_resource_floor('{"negative": true}', '{"current": 5, "max": 100}'), -99::numeric, 'con marca y máximo 100: −99');
select is(public.sheet_resource_floor('{"negative": true}', '{"current": 5, "max": 100}', 200), -199::numeric, 'la pista de la app manda: máximo 200 da −199');
select is(public.sheet_resource_floor('{"negative": true}', '{"current": 5}'), 0::numeric, 'sin máximo, 0');
select is(public.sheet_resource_floor('{"negative": true}', '{"current": 5, "max": 0}'), 0::numeric, 'con máximo 0, 0');
select is(public.sheet_resource_floor('{"negative": true}', '{}', 5000000), -1000000::numeric, 'nunca baja de −1.000.000');

-- ── Cambiar a mano una barra ────────────────────────────────────────────
select pg_temp.as_ana();
select public.change_sheet_field(pg_temp.field('mana'), '{"current": -45}');
select is(pg_temp.current_of('mana'), -45::numeric, 'un recurso con la marca queda en −45');
select public.change_sheet_field(pg_temp.field('mana'), '{"current": -500}');
select is(pg_temp.current_of('mana'), -99::numeric, 'y se recorta en −99');
select public.change_sheet_field(pg_temp.field('aliento'), '{"current": -5}');
select is(pg_temp.current_of('aliento'), 0::numeric, 'uno sin la marca no baja de 0');

select * from finish();
rollback;
