-- Tests pgTAP de la parte de combate de las habilidades (simulador, entrega 1): guardar con los permisos de la habilidad,
-- el control de forma, que un compañero no la reciba y que todos los caminos de copia la conserven.
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno, compañero de Lyra). Partida La Otra: una copia de la ficha de Lyra.
begin;
select plan(27);
-- El seed trae mini-fichas y un modelo de ejemplo (para los e2e): este test busca por nombre, así que parte sin ellos
delete from public.character_sheets where kind in ('mini', 'model');

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'zoe@test.local', '{"full_name": "Zoe"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.as_bruno() returns void language sql as $$ select pg_temp.act_as('33333333-3333-3333-3333-333333333333'); $$;
create function pg_temp.as_zoe() returns void language sql as $$ select pg_temp.act_as('44444444-4444-4444-4444-444444444444'); $$;
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.world() returns uuid language sql as $$ select 'a0000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.pt() returns uuid language sql as $$ select 'd1000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.sheet(p_part text) returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = (p_part || '000000-0000-0000-0000-000000000000')::uuid;
$$;
create function pg_temp.lyra() returns uuid language sql as $$ select pg_temp.sheet('f1'); $$;
create function pg_temp.otra() returns uuid language sql as $$ select pg_temp.sheet('f3'); $$;
create function pg_temp.ability(p_name text, p_sheet uuid) returns uuid language sql security definer as $$
  select id from public.sheet_abilities where name = p_name and sheet_id = p_sheet order by created_at, id limit 1;
$$;
create function pg_temp.cat(p_name text) returns uuid language sql security definer as $$
  select id from public.world_abilities where world_id = pg_temp.world() and name = p_name order by created_at, id limit 1;
$$;
create function pg_temp.model(p_name text) returns uuid language sql security definer as $$
  select id from public.character_sheets where kind = 'model' and name = p_name order by created_at limit 1;
$$;
create function pg_temp.tpl(p_preset text) returns uuid language sql security definer as $$
  select id from public.sheet_templates where world_id = 'a0000000-0000-0000-0000-000000000000' and preset = p_preset;
$$;
-- La parte de combate guardada de una habilidad de ficha o del catálogo
create function pg_temp.sheet_combat(p_id uuid) returns jsonb language sql security definer as $$
  select combat from public.sheet_abilities where id = p_id;
$$;
create function pg_temp.cat_combat(p_id uuid) returns jsonb language sql security definer as $$
  select combat from public.world_abilities where id = p_id;
$$;
-- Cómo ve una habilidad de ficha quien la mira como 'gm', 'owner' o 'mate'
create function pg_temp.seen_as(p_id uuid, p_viewer text) returns jsonb language sql security definer as $$
  select public.sheet_ability_json(a, p_viewer) from public.sheet_abilities a where a.id = p_id;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-combat-abilities', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name)
  values ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'La Otra');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'),
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f2000000-0000-0000-0000-000000000000');

-- ── Guardar en una habilidad de ficha ──────────────────────────────────────
select pg_temp.as_ana();
select public.create_sheet_ability(pg_temp.lyra(), 'Batido');
select lives_ok($$ select public.set_sheet_ability_combat(pg_temp.ability('Batido', pg_temp.lyra()),
  '{"type": "attack", "target": "enemy", "attack": "melee"}') $$, 'la dueña guarda la parte de combate');
select is(pg_temp.sheet_combat(pg_temp.ability('Batido', pg_temp.lyra())) ->> 'attack', 'melee', 'y queda guardada');
select pg_temp.as_gm();
select lives_ok($$ select public.set_sheet_ability_combat(pg_temp.ability('Batido', pg_temp.lyra()),
  '{"type": "buff", "target": "self"}') $$, 'el GM también');
select is(pg_temp.sheet_combat(pg_temp.ability('Batido', pg_temp.lyra())) ->> 'type', 'buff', 'y la cambia');
select pg_temp.as_bruno();
select throws_ok($$ select public.set_sheet_ability_combat(pg_temp.ability('Batido', pg_temp.lyra()), '{"type": "attack"}') $$,
  '42501', null, 'un compañero de partida no la guarda');
select pg_temp.as_zoe();
select throws_ok($$ select public.set_sheet_ability_combat(pg_temp.ability('Batido', pg_temp.lyra()), '{"type": "attack"}') $$,
  '42501', null, 'alguien ajeno al mundo tampoco');

-- ── La forma ───────────────────────────────────────────────────────────────
select pg_temp.as_ana();
select throws_ok($$ select public.set_sheet_ability_combat(pg_temp.ability('Batido', pg_temp.lyra()), '{"type": "heal"}') $$,
  '22023', null, 'un tipo desconocido no es válido');
select throws_ok($$ select public.set_sheet_ability_combat(pg_temp.ability('Batido', pg_temp.lyra()), '{"target": "enemy"}') $$,
  '22023', null, 'sin tipo tampoco');
select throws_ok($$ select public.set_sheet_ability_combat(pg_temp.ability('Batido', pg_temp.lyra()), '[1, 2]') $$,
  '22023', null, 'ni una lista');
select throws_ok($$ select public.set_sheet_ability_combat(pg_temp.ability('Batido', pg_temp.lyra()),
  jsonb_build_object('type', 'attack', 'text', repeat('x', 8000))) $$, '22023', null, 'ni demasiado texto');
select pg_temp.as_admin();
select throws_ok($$ update public.sheet_abilities set combat = '{"type": "heal"}' where name = 'Batido' $$, '23514', null,
  'y la tabla lo impide aunque se la toque directo');
select pg_temp.as_ana();
select public.set_sheet_ability_combat(pg_temp.ability('Batido', pg_temp.lyra()), '{"type": "attack", "attack": "melee"}');
select public.set_sheet_ability_combat(pg_temp.ability('Batido', pg_temp.lyra()), null);
select is(pg_temp.sheet_combat(pg_temp.ability('Batido', pg_temp.lyra())), null, 'guardar nulo la borra');
select public.set_sheet_ability_combat(pg_temp.ability('Batido', pg_temp.lyra()), '{"type": "attack", "attack": "melee"}');

-- ── Un compañero no la recibe ──────────────────────────────────────────────
select pg_temp.as_admin();
select is(pg_temp.seen_as(pg_temp.ability('Batido', pg_temp.lyra()), 'mate') ? 'combat', false, 'un compañero no recibe la parte de combate');
select is(pg_temp.seen_as(pg_temp.ability('Batido', pg_temp.lyra()), 'owner') -> 'combat' ->> 'attack', 'melee', 'la dueña sí');
select is(pg_temp.seen_as(pg_temp.ability('Batido', pg_temp.lyra()), 'gm') -> 'combat' ->> 'attack', 'melee', 'y el GM');

-- ── El catálogo ────────────────────────────────────────────────────────────
select pg_temp.as_gm();
select public.create_world_ability(pg_temp.world(), 'Rayo');
select public.set_world_ability_public(pg_temp.cat('Rayo'), true);
select lives_ok($$ select public.set_world_ability_combat(pg_temp.cat('Rayo'), '{"type": "attack", "attack": "magic"}') $$,
  'el GM guarda la parte de combate de una habilidad del catálogo');
select throws_ok($$ select public.set_world_ability_combat(pg_temp.cat('Rayo'), '{"type": "heal"}') $$, '22023', null,
  'con la misma forma');
select pg_temp.as_admin();
select throws_ok($$ update public.world_abilities set combat = '{"type": "heal"}' $$, '23514', null,
  'y la tabla del catálogo también lo impide');
select pg_temp.as_gm();
select is((select a ->> 'combat' from jsonb_array_elements(public.get_world_abilities(pg_temp.world())) a where a ->> 'name' = 'Rayo'),
  '{"type": "attack", "attack": "magic"}', 'get_world_abilities la devuelve');
select pg_temp.as_ana();
select throws_ok($$ select public.set_world_ability_combat(pg_temp.cat('Rayo'), null) $$, '42501', null,
  'una jugadora no toca el catálogo');
select is((select a -> 'combat' ->> 'attack' from jsonb_array_elements(public.get_world_abilities(pg_temp.world())) a where a ->> 'name' = 'Rayo'),
  'magic', 'y lee la de una habilidad pública');

-- ── Las copias la conservan ────────────────────────────────────────────────
-- 1. Tomar del catálogo
select public.take_world_ability(pg_temp.lyra(), pg_temp.cat('Rayo'));
select is(pg_temp.sheet_combat(pg_temp.ability('Rayo', pg_temp.lyra())) ->> 'attack', 'magic', 'tomar del catálogo la conserva');
-- 2. Guardar en el catálogo
select pg_temp.as_gm();
select public.save_sheet_ability_to_catalog(pg_temp.ability('Batido', pg_temp.lyra()));
select is(pg_temp.cat_combat(pg_temp.cat('Batido')) ->> 'attack', 'melee', 'guardar en el catálogo la conserva');
-- 3. Armar la ficha de una participación copiando otra
select pg_temp.as_admin();
select public.build_participation_sheet('f3000000-0000-0000-0000-000000000000', null, 'f1000000-0000-0000-0000-000000000000');
select is(pg_temp.sheet_combat(pg_temp.ability('Batido', pg_temp.otra())) ->> 'attack', 'melee', 'copiar la ficha a otra partida la conserva');
-- 4. Invocar un modelo (y 5. guardar una mini-ficha como modelo): ambos pasan por la copia de contenido
select pg_temp.as_gm();
select public.create_world_mini(pg_temp.world(), 'Lobo modelo', pg_temp.tpl('mini_companero'));
select public.create_sheet_ability(pg_temp.model('Lobo modelo'), 'Mordisco');
select public.set_sheet_ability_combat(pg_temp.ability('Mordisco', pg_temp.model('Lobo modelo')), '{"type": "attack", "attack": "unarmed"}');
select public.set_world_mini_public(pg_temp.model('Lobo modelo'), true);
select pg_temp.as_ana();
select public.take_world_mini(pg_temp.pt(), pg_temp.model('Lobo modelo'));
select pg_temp.as_admin();
select is((select a.combat ->> 'attack' from public.sheet_abilities a join public.character_sheets s on s.id = a.sheet_id
           where s.kind = 'mini' and a.name = 'Mordisco'), 'unarmed', 'invocar un modelo la conserva');
select pg_temp.as_gm();
select public.save_mini_as_model((select s.id from public.character_sheets s where s.kind = 'mini' and s.name = 'Lobo modelo'));
select pg_temp.as_admin();
select is((select count(*) from public.sheet_abilities a join public.character_sheets s on s.id = a.sheet_id
           where s.kind = 'model' and a.name = 'Mordisco' and a.combat ->> 'attack' = 'unarmed'), 2::bigint,
  'guardar una mini-ficha como modelo también');
select pg_temp.as_admin();
select is((select count(*) from public.sheet_abilities a where a.name = 'Mordisco' and a.combat is null), 0::bigint,
  'ninguna copia perdió la parte de combate');

select * from finish();
rollback;
