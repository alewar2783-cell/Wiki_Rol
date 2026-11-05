-- Tests pgTAP de los efectos pasivos de las habilidades (FM parte 4): quién los lee, quién los escribe y qué se
-- oculta.
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno). Lyra tiene la habilidad «Piel» con un renglón pasivo sobre
-- «fuerza», y el campo oculto «corrupcion».
begin;
select plan(21);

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
create function pg_temp.world() returns uuid language sql as $$ select 'a0000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.lyra() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.ability(p_name text) returns uuid language sql security definer as $$
  select id from public.sheet_abilities where sheet_id = pg_temp.lyra() and name = p_name;
$$;
-- Los renglones de efecto de Lyra tal como los recibe quien mira, y cuántos cumplen un filtro
create function pg_temp.lines() returns jsonb language sql as $$
  select coalesce(public.get_sheet_effects(pg_temp.lyra()) -> 'lines', '[]'::jsonb);
$$;
create function pg_temp.count_lines(p_filter text) returns bigint language sql as $$
  select count(*) from jsonb_path_query(pg_temp.lines(), ('$[*] ? (' || p_filter || ')')::jsonpath);
$$;
-- Los renglones pasivos que el editor de Lyra recibe
create function pg_temp.editor(p_name text, p_part text default 'passiveLines') returns jsonb language sql as $$
  select e -> p_part from jsonb_array_elements(public.get_sheet_abilities(pg_temp.lyra()) -> 'abilities') as e
  where e ->> 'name' = p_name;
$$;
create function pg_temp.stored(p_filter text) returns bigint language plpgsql security definer as $$
declare v_count bigint;
begin
  execute format('select count(*) from public.effect_lines where world_id = %L and %s', pg_temp.world(), p_filter) into v_count;
  return v_count;
end;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-ability-effects', '11111111-1111-1111-1111-111111111111');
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

-- Un campo oculto («corrupcion») en la ficha de Lyra
insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, config, value, origin, is_hidden, position)
select s.world_id, s.id, s.page_id, m.id, 'corrupcion', 'Corrupción', 'number', '{}', '{"number": 4}', 'template', true, 'z0'
from public.character_sheets s
join public.sheet_modules m on m.sheet_id = s.id and m.key = 'atributos'
where s.id = pg_temp.lyra();

select pg_temp.as_ana();
select public.create_sheet_ability(pg_temp.lyra(), 'Piel');

-- ── Escribir y leer los renglones pasivos ───────────────────────────────
select pg_temp.as_gm();
select lives_ok($$ select public.set_effect_lines('ability_passive', pg_temp.ability('Piel'),
  '[{"target": "fuerza", "step": "sumar", "value": 2}]') $$, 'el GM guarda un renglón pasivo «fuerza sumar 2»');
select public.update_sheet_ability(pg_temp.ability('Piel'), '{"isActive": false}');
select is(pg_temp.count_lines('@.sourceKind == "ability" && @.active == false'), 1::bigint,
  'con la habilidad apagada, el renglón llega como inactivo');
select public.update_sheet_ability(pg_temp.ability('Piel'), '{"isActive": true}');
select is(pg_temp.count_lines('@.sourceKind == "ability" && @.active == true'), 1::bigint, 'y prendida, como activo');
select pg_temp.as_ana();
select is(pg_temp.count_lines('@.sourceName == "Piel" && @.target == "fuerza"'), 1::bigint,
  'Ana recibe el renglón con el nombre de la habilidad');
select is(jsonb_array_length(pg_temp.editor('Piel')), 1, 'y su editor lo trae');
select pg_temp.as_gm();
select public.set_effect_lines('ability_use', pg_temp.ability('Piel'), '[{"target": "fuerza", "step": "sumar", "value": 5}]');
select is(pg_temp.count_lines('@.value == 5'), 0::bigint, 'los renglones «al usar» no son efectos activos: no salen de get_sheet_effects');
select is(jsonb_array_length(pg_temp.editor('Piel', 'useLines')), 1, 'pero el editor sí los trae');

-- ── Una habilidad oculta ────────────────────────────────────────────────
select public.set_sheet_ability_hidden(pg_temp.ability('Piel'), true);
select pg_temp.as_ana();
select is(pg_temp.count_lines('@.target == "fuerza" && @.sourceName == null && @.id == null && @.active == true'), 1::bigint,
  'el renglón de una habilidad oculta llega sin id ni nombre');
select is(position('Piel' in public.get_sheet_effects(pg_temp.lyra())::text), 0, 'y el nombre no aparece en ninguna parte de los efectos');
select is(position('Piel' in public.get_sheet_abilities(pg_temp.lyra())::text), 0, 'ni en la lista de habilidades');
select pg_temp.as_gm();
select is(pg_temp.count_lines('@.sourceName == "Piel"'), 1::bigint, 'el GM sí lo ve con su nombre');
select public.set_sheet_ability_hidden(pg_temp.ability('Piel'), false);

-- ── Un renglón oculto por el GM ─────────────────────────────────────────
select public.set_effect_lines('ability_passive', pg_temp.ability('Piel'),
  '[{"target": "fuerza", "step": "sumar", "value": 2}, {"target": "destreza", "step": "sumar", "value": 1, "hidden": true}]');
select pg_temp.as_ana();
select is(pg_temp.count_lines('@.target == "destreza" && @.id == null && @.sourceName == null'), 1::bigint,
  'el renglón oculto llega a Ana anónimo');
select is(jsonb_array_length(pg_temp.editor('Piel')), 1, 'y no está en su editor');
select public.set_effect_lines('ability_passive', pg_temp.ability('Piel'), '[{"target": "fuerza", "step": "sumar", "value": 3, "hidden": true}]');
select is(pg_temp.stored('target = ''destreza'' and is_hidden'), 1::bigint, 'cuando Ana guarda sus renglones, el oculto se conserva');
select is(pg_temp.stored('target = ''fuerza'' and ability_part = ''passive'' and is_hidden'), 0::bigint, 'y lo que Ana marca como oculto se ignora');

-- ── Lo que no se acepta ─────────────────────────────────────────────────
select throws_ok($$ select public.set_effect_lines('ability_passive', pg_temp.ability('Piel'),
  '[{"target": "inexistente", "step": "sumar", "value": 1}]') $$, '22023', null, 'un objetivo inexistente no vale');
select throws_ok($$ select public.set_effect_lines('ability_passive', pg_temp.ability('Piel'),
  '[{"target": "fuerza", "step": "nada", "value": 1}]') $$, '22023', null, 'un paso inexistente no vale');
select pg_temp.as_gm();
select public.set_effect_lines('ability_passive', pg_temp.ability('Piel'),
  '[{"target": "fuerza", "step": "sumar", "value": 2}, {"target": "corrupcion", "step": "sumar", "value": 1}]');
select pg_temp.as_ana();
select is(pg_temp.count_lines('@.target == "corrupcion"'), 0::bigint, 'un renglón sobre un campo oculto no le llega a Ana');
select pg_temp.as_bruno();
select throws_ok($$ select public.set_effect_lines('ability_passive', pg_temp.ability('Piel'), '[]') $$, '42501', null,
  'Bruno no escribe en la ficha de Ana');

-- ── Compañeros ──────────────────────────────────────────────────────────
select pg_temp.as_admin();
update public.sheet_modules set is_public = true where sheet_id = pg_temp.lyra() and key = 'atributos';
select pg_temp.as_bruno();
select is(pg_temp.count_lines('@.target == "fuerza" && @.sourceName == null && @.id == null'), 1::bigint,
  'con «atributos» público, Bruno recibe el renglón activo, anónimo');
select pg_temp.as_admin();
update public.sheet_abilities set is_active = false where id = pg_temp.ability('Piel');
select pg_temp.as_bruno();
select is(pg_temp.count_lines('@.value >= -1000000'), 0::bigint, 'apagada la habilidad, a Bruno no le llega nada');

select * from finish();
rollback;
