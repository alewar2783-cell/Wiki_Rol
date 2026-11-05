-- Tests pgTAP de la revisión final de las Habilidades (FM parte 4): editar a mano una barra en negativo, deshacer
-- sobre un máximo de fórmula, nombres largos con efecto al usar, ocultar después de usar y los moldes con un módulo
-- «habilidades» propio.
begin;
select plan(10);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
create function pg_temp.lyra() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.ability(p_name text) returns uuid language sql security definer as $$
  select id from public.sheet_abilities where sheet_id = pg_temp.lyra() and name = p_name;
$$;
create function pg_temp.field(p_key text) returns uuid language sql security definer as $$
  select id from public.sheet_fields where sheet_id = pg_temp.lyra() and key = p_key;
$$;
create function pg_temp.current_of(p_key text) returns numeric language sql security definer as $$
  select (value ->> 'current')::numeric from public.sheet_fields where id = pg_temp.field(p_key);
$$;
create function pg_temp.log_visibility(p_name text) returns text language sql security definer as $$
  select r.visibility::text from public.roll_log r join public.sheet_ability_uses u on u.log_id = r.id
  where u.ability_id = pg_temp.ability(p_name);
$$;
create function pg_temp.temp_name(p_name text) returns text language sql security definer as $$
  select name from public.sheet_temp_effects where ability_id = pg_temp.ability(p_name);
$$;
create function pg_temp.set_current(p_key text, p_value numeric) returns void language sql security definer as $$
  update public.sheet_fields set value = jsonb_set(value, '{current}', to_jsonb(p_value)) where id = pg_temp.field(p_key);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-ability-review', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');
insert into public.campaigns (id, world_id, name)
  values ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name)
  values ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');

insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, config, value, formula, origin, position)
select s.world_id, s.id, s.page_id, m.id, x.key, x.label, 'resource', x.config::jsonb, x.value::jsonb, x.formula, 'template', x.position
from public.character_sheets s
join public.sheet_modules m on m.sheet_id = s.id and m.key = 'identidad'
cross join (values
  ('mana', 'Maná', '{"display": "bar", "negative": true}', '{"current": 10, "max": 100}', null, 'z1'),
  ('vigor', 'Vigor', '{"display": "bar", "negative": true}', '{"current": -1}', '2', 'z3'),
  ('furia', 'Furia', '{"display": "bar"}', '{"current": 1}', '2', 'z4')) as x (key, label, config, value, formula, position)
where s.id = pg_temp.lyra();

-- ── I2: editar a mano una barra en negativo no se come la deuda ────────────────
select pg_temp.as_ana();
select pg_temp.set_current('mana', -140); -- deuda que dejó un uso con un máximo calculado de 150
select public.change_sheet_field(pg_temp.field('mana'), '{"current": -139}');
select is(pg_temp.current_of('mana'), -139::numeric, 'editar una barra más allá de su piso guardado no trunca la deuda');
select public.change_sheet_field(pg_temp.field('mana'), '{"current": -500}');
select is(pg_temp.current_of('mana'), -139::numeric, 'pero tampoco deja bajar más de lo que ya había');
select public.change_sheet_field(pg_temp.field('vigor'), '{"current": -1}');
select is(pg_temp.current_of('vigor'), -1::numeric, 'una barra con fórmula en negativo conserva su valor al editarla');
select public.change_sheet_field(pg_temp.field('mana'), '{"current": 3}');
select is(pg_temp.current_of('mana'), 3::numeric, 'y subir sigue valiendo');

-- ── I3: deshacer no pasa el máximo de una barra con fórmula ───────────────────
select public.create_sheet_ability(pg_temp.lyra(), 'Furioso');
select public.update_sheet_ability(pg_temp.ability('Furioso'),
  '{"costs": [{"kind": "resource", "key": "furia", "amount": 1}]}'::jsonb);
select public.use_sheet_ability(pg_temp.ability('Furioso'), true, '{"furia": 2}');
select is(pg_temp.current_of('furia'), 0::numeric, 'usar gasta 1 de Furia (1 → 0)');
select pg_temp.set_current('furia', 2); -- se curó hasta el máximo calculado (2) mientras tanto
select public.undo_sheet_ability_use(pg_temp.lyra());
select is(pg_temp.current_of('furia'), 2::numeric, 'deshacer no pasa lo que tenía antes del uso');

-- ── I4: un nombre largo con efecto al usar se puede usar ──────────────────────
select public.create_sheet_ability(pg_temp.lyra(), repeat('L', 100));
select public.update_sheet_ability(pg_temp.ability(repeat('L', 100)),
  '{"useKind": "rounds", "useRounds": 2}'::jsonb);
select public.set_effect_lines('ability_use', pg_temp.ability(repeat('L', 100)),
  '[{"target": "fuerza", "step": "sumar", "value": 1}]'::jsonb);
select is(public.use_sheet_ability(pg_temp.ability(repeat('L', 100)), true) ->> 'status', 'used',
  'un nombre de 100 letras con efecto al usar se puede usar');

-- ── I5: ocultar después de usar esconde el aviso y el nombre del temporal ─────
select public.create_sheet_ability(pg_temp.lyra(), 'Bola');
select public.update_sheet_ability(pg_temp.ability('Bola'), '{"useKind": "rounds", "useRounds": 2}'::jsonb);
select public.set_effect_lines('ability_use', pg_temp.ability('Bola'),
  '[{"target": "fuerza", "step": "sumar", "value": 1}]'::jsonb);
select public.use_sheet_ability(pg_temp.ability('Bola'), true);
select pg_temp.as_gm();
select public.set_sheet_ability_hidden(pg_temp.ability('Bola'), true);
select is(pg_temp.log_visibility('Bola'), 'private', 'el aviso de un uso anterior pasa a ser solo del GM');
select is(pg_temp.temp_name('Bola'), 'Efecto',
  'y el temporal ya no lleva su nombre');

reset role;
-- ── I1: un molde con un módulo «habilidades» propio no hace fallar la migración ─
select is(
  public.sheet_merge_abilities(
    '{"modules":[{"key":"habilidades","label":"Habilidades","group":"stats","fields":[{"key":"x","label":"X","kind":"number"}]}]}'::jsonb,
    'dnd_simplificado'),
  '{"modules":[{"key":"habilidades","label":"Habilidades","group":"stats","fields":[{"key":"x","label":"X","kind":"number"}]}]}'::jsonb,
  'si sumar las habilidades dejaría un molde inválido, se deja como estaba');

select * from finish();
rollback;
