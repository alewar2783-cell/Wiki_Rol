-- Tests pgTAP de las habilidades de una ficha: permisos, límites, lo oculto y quién ve qué.
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno). Lyra tiene el recurso «mana» y el módulo «habilidades».
begin;
select plan(31);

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
create function pg_temp.tork() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f2000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.ability(p_name text) returns uuid language sql security definer as $$
  select id from public.sheet_abilities where sheet_id = pg_temp.lyra() and name = p_name;
$$;
-- Los nombres que quien mira recibe de la lista y de lo borrado
create function pg_temp.names(p_key text default 'abilities') returns text language sql as $$
  select coalesce(string_agg(e ->> 'name', ',' order by e ->> 'name'), '')
  from jsonb_array_elements(coalesce(public.get_sheet_abilities(pg_temp.lyra()) -> p_key, '[]')) as e;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-habilidades', '11111111-1111-1111-1111-111111111111');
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
select public.build_participation_sheet('f2000000-0000-0000-0000-000000000000');

-- El módulo de habilidades (el molde de fábrica ya lo trae) y un recurso «mana» en la ficha de Lyra; un objeto en cada ficha
insert into public.sheet_modules (world_id, sheet_id, key, label, "group", position)
select s.world_id, s.id, 'habilidades', 'Habilidades', 'habilidades', 'z9'
from public.character_sheets s where s.id in (pg_temp.lyra(), pg_temp.tork())
on conflict (sheet_id, key) do nothing;
insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, config, value, origin, position)
select s.world_id, s.id, s.page_id, m.id, 'mana', 'Maná', 'resource', '{"display": "bar"}',
       '{"current": 10, "max": 100}', 'template', 'z1'
from public.character_sheets s
join public.sheet_modules m on m.sheet_id = s.id and m.key = 'identidad'
where s.id = pg_temp.lyra();
insert into public.sheet_items (world_id, sheet_id, name) values
  ('a0000000-0000-0000-0000-000000000000', pg_temp.lyra(), 'Poción'),
  ('a0000000-0000-0000-0000-000000000000', pg_temp.tork(), 'Daga de Tork');

-- ── Crear, editar, borrar, restaurar ────────────────────────────────────
select pg_temp.as_ana();
select isnt(public.create_sheet_ability(pg_temp.lyra(), 'Bola de fuego'), null, 'Ana crea una habilidad en su ficha');
select lives_ok($$ select public.update_sheet_ability(pg_temp.ability('Bola de fuego'),
  '{"category": "Hechizos", "level": 3, "rangeText": "30 m", "description": "Explota.", "recovery": "rest",
    "usesMax": 3, "notify": "gm"}') $$, 'edita sus datos');
select is(pg_temp.names(), 'Bola de fuego', 'y la lista la trae');
select is(public.get_sheet_abilities(pg_temp.lyra()) #>> '{abilities,0,usesCurrent}', '3', 'los usos propios empiezan llenos');
select lives_ok($$ select public.delete_sheet_ability(pg_temp.ability('Bola de fuego')) $$, 'la borra');
select is(pg_temp.names() || '|' || pg_temp.names('deleted'), '|Bola de fuego', 'sale de la lista y aparece en lo borrado');
select lives_ok($$ select public.restore_sheet_ability(pg_temp.ability('Bola de fuego')) $$, 'la restaura');
select is(pg_temp.names(), 'Bola de fuego', 'y vuelve a la lista');

-- ── Los límites ─────────────────────────────────────────────────────────
select throws_ok($$ select public.update_sheet_ability(pg_temp.ability('Bola de fuego'), '{"costs": [
  {"kind":"resource","key":"mana","amount":1},{"kind":"resource","key":"mana","amount":1},
  {"kind":"resource","key":"mana","amount":1},{"kind":"resource","key":"mana","amount":1},
  {"kind":"resource","key":"mana","amount":1},{"kind":"resource","key":"mana","amount":1}]}') $$,
  '22023', null, 'seis costos no se aceptan');
select throws_ok($$ select public.update_sheet_ability(pg_temp.ability('Bola de fuego'),
  '{"costs": [{"kind":"resource","key":"ki","amount":1}]}') $$, '22023', null, 'un recurso que no existe no se acepta');
select throws_ok(format($$ select public.update_sheet_ability(pg_temp.ability('Bola de fuego'),
  '{"costs": [{"kind":"item","itemId":"%s","amount":1}]}') $$,
  (select id from public.sheet_items where name = 'Daga de Tork')), '22023', null, 'un objeto de otra ficha no se acepta');
select throws_ok($$ select public.update_sheet_ability(pg_temp.ability('Bola de fuego'),
  '{"costs": [{"kind":"resource","key":"mana","amount":0}]}') $$, '22023', null, 'una cantidad de 0 no se acepta');
select throws_ok($$ select public.update_sheet_ability(pg_temp.ability('Bola de fuego'), '{"usesMax": 10000}') $$,
  '22023', null, 'usos de 10.000 no se aceptan');
select throws_ok($$ select public.update_sheet_ability(pg_temp.ability('Bola de fuego'), '{"usesMax": 0}') $$,
  '22023', null, 'usos de 0 no se aceptan');
select throws_ok($$ select public.update_sheet_ability(pg_temp.ability('Bola de fuego'), '{"poder": 1}') $$,
  '22023', null, 'una clave desconocida no se acepta');
select lives_ok(format($$ select public.update_sheet_ability(pg_temp.ability('Bola de fuego'),
  '{"costs": [{"kind":"resource","key":"mana","amount":3},{"kind":"item","itemId":"%s","amount":1}]}') $$,
  (select id from public.sheet_items where name = 'Poción')), 'un recurso y un objeto propios sí');

-- ── Quién escribe ───────────────────────────────────────────────────────
select pg_temp.as_bruno();
select throws_ok($$ select public.update_sheet_ability(pg_temp.ability('Bola de fuego'), '{"name": "X"}') $$,
  '42501', null, 'Bruno no escribe en la ficha de Ana');
select throws_ok($$ select public.create_sheet_ability(pg_temp.lyra(), 'Intruso') $$, '42501', null, 'ni crea');
select pg_temp.as_gm();
select lives_ok($$ select public.create_sheet_ability(pg_temp.lyra(), 'Aura del GM') $$, 'el GM crea en la ficha de Ana');

-- ── Lo oculto ───────────────────────────────────────────────────────────
select pg_temp.as_ana();
select throws_ok($$ select public.set_sheet_ability_hidden(pg_temp.ability('Aura del GM'), true) $$,
  '42501', null, 'Ana no oculta');
select pg_temp.as_gm();
select lives_ok($$ select public.set_sheet_ability_hidden(pg_temp.ability('Aura del GM'), true) $$, 'el GM oculta');
select is(pg_temp.names(), 'Aura del GM,Bola de fuego', 'el GM la recibe');
select pg_temp.as_ana();
select is(pg_temp.names(), 'Bola de fuego', 'Ana no la recibe');
select throws_ok($$ select public.update_sheet_ability(pg_temp.ability('Aura del GM'), '{"name": "Mía"}') $$,
  '42501', null, 'y no puede tocarla');

-- ── Compañeros ──────────────────────────────────────────────────────────
select pg_temp.as_bruno();
select is(public.get_sheet_abilities(pg_temp.lyra()), null, 'con el módulo privado, Bruno no recibe nada');
select pg_temp.as_admin();
update public.sheet_modules set is_public = true where sheet_id = pg_temp.lyra() and key = 'habilidades';
select pg_temp.as_bruno();
select is((select string_agg(k, ',' order by k)
           from jsonb_object_keys(public.get_sheet_abilities(pg_temp.lyra()) #> '{abilities,0}') as k),
          'category,description,id,level,name,nature,rangeText',
          'con el módulo público, Bruno recibe solo nombre, categoría, nivel, alcance, descripción y si es activa o pasiva');
select is(pg_temp.names(), 'Bola de fuego', 'sin las ocultas') ;

-- ── Categorías propias ──────────────────────────────────────────────────
select pg_temp.as_ana();
select lives_ok($$ select public.add_sheet_ability_category(pg_temp.lyra(), 'Rituales') $$, 'Ana suma una categoría');
select pg_temp.as_admin();
update public.character_sheets
set extra_ability_categories = (select array_agg('C' || n) from generate_series(1, 40) n)
where id = pg_temp.lyra();
select pg_temp.as_ana();
select throws_ok($$ select public.add_sheet_ability_category(pg_temp.lyra(), 'Una más') $$, '22023', null,
  'la categoría 41 no se acepta');

-- ── La forma del molde ──────────────────────────────────────────────────
select ok(public.sheet_definition_is_valid('{"modules": [{"key": "identidad", "label": "Identidad", "group": "hud", "fields": []},
  {"key": "habilidades", "label": "Habilidades", "group": "habilidades", "fields": []}],
  "abilityOptions": {"categories": ["Hechizos"]}}'), 'un molde con el módulo y las categorías vale');
select ok(not public.sheet_definition_is_valid('{"modules": [{"key": "identidad", "label": "Identidad", "group": "hud", "fields": []}],
  "abilityOptions": {"categories": ["A", "A"]}}'), 'categorías repetidas no valen');

select * from finish();
rollback;
