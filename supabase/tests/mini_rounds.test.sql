-- Tests pgTAP de la ronda, el descanso y la duración de las mini-fichas (FM parte 5).
begin;
select plan(21);
-- El seed trae mini-fichas y un modelo de ejemplo (para los e2e): este test cuenta y busca por nombre, así que parte sin ellos
delete from public.character_sheets where kind in ('mini', 'model');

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
create function pg_temp.tpl(p_preset text) returns uuid language sql security definer as $$
  select id from public.sheet_templates where world_id = 'a0000000-0000-0000-0000-000000000000' and preset = p_preset;
$$;
create function pg_temp.sheet(p_name text) returns uuid language sql security definer as $$
  select id from public.character_sheets where name = p_name;
$$;
create function pg_temp.lyra() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.pt() returns uuid language sql as $$ select 'd1000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.owner() returns uuid language sql as $$ select 'f1000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.rounds(p_name text) returns integer language sql security definer as $$
  select rounds_left from public.character_sheets where name = p_name;
$$;
create function pg_temp.dismissed(p_name text) returns boolean language sql security definer as $$
  select dismissed_at is not null from public.character_sheets where name = p_name;
$$;
create function pg_temp.temp_active(p_sheet text, p_name text) returns boolean language sql security definer as $$
  select is_active from public.sheet_temp_effects where sheet_id = pg_temp.sheet(p_sheet) and name = p_name;
$$;
create function pg_temp.ability_uses(p_sheet text, p_name text) returns integer language sql security definer as $$
  select uses_current from public.sheet_abilities where sheet_id = pg_temp.sheet(p_sheet) and name = p_name;
$$;
create function pg_temp.ability_id(p_sheet text, p_name text) returns uuid language sql security definer as $$
  select id from public.sheet_abilities where sheet_id = pg_temp.sheet(p_sheet) and name = p_name;
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-mini-rounds', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name) values
  ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f2000000-0000-0000-0000-000000000000');

-- Ana tiene un Lobo gris (2 rondas), un Búho (sin duración, con un temporal de 1 ronda y una habilidad que se recupera por
-- ronda), una Piedra (hasta descansar, con un temporal «hasta descansar») y un Ratón (3 rondas). El GM tiene una Sombra suelta.
select pg_temp.as_ana();
select public.create_mini_sheet(pg_temp.pt(), 'Lobo gris', pg_temp.tpl('mini_companero'), pg_temp.owner());
select public.update_mini_sheet(pg_temp.sheet('Lobo gris'), '{"durationKind": "rounds", "roundsLeft": 2}');
select public.create_mini_sheet(pg_temp.pt(), 'Búho', pg_temp.tpl('mini_invocacion'), pg_temp.owner());
select public.add_temp_effect(pg_temp.sheet('Búho'), 'Vuelo', 'rounds', 1, '[]');
select public.create_sheet_ability(pg_temp.sheet('Búho'), 'Graznido');
select public.update_sheet_ability(pg_temp.ability_id('Búho', 'Graznido'),
  '{"usesMax": 1, "usesCurrent": 1, "recovery": "round"}');
select public.update_sheet_ability(pg_temp.ability_id('Búho', 'Graznido'), '{"usesCurrent": 0}');
select public.create_mini_sheet(pg_temp.pt(), 'Piedra', pg_temp.tpl('mini_objeto'), pg_temp.owner());
select public.update_mini_sheet(pg_temp.sheet('Piedra'), '{"durationKind": "rest"}');
select public.add_temp_effect(pg_temp.sheet('Piedra'), 'Calma', 'rest', null, '[]');
select public.create_mini_sheet(pg_temp.pt(), 'Ratón', pg_temp.tpl('mini_invocacion'), pg_temp.owner());
select public.update_mini_sheet(pg_temp.sheet('Ratón'), '{"durationKind": "rounds", "roundsLeft": 3}');
select pg_temp.as_gm();
select public.create_mini_sheet(pg_temp.pt(), 'Sombra', pg_temp.tpl('mini_invocacion'));
select public.update_mini_sheet(pg_temp.sheet('Sombra'), '{"durationKind": "rounds", "roundsLeft": 2}');

-- ── Pasar la ronda de Lyra llega a sus mini-fichas ─────────────────────────
select pg_temp.as_ana();
select is(public.advance_sheet_round(pg_temp.lyra()),
  '{"expired": ["Vuelo"], "recovered": 1, "minisEnded": []}'::jsonb,
  'la ronda vence el temporal del Búho, le recupera el uso y no termina ninguna mini-ficha');
select is(pg_temp.rounds('Lobo gris'), 1, 'al Lobo le queda una ronda');
select is(pg_temp.rounds('Ratón'), 2, 'y al Ratón, dos');
select is(pg_temp.temp_active('Búho', 'Vuelo'), false, 'el temporal del Búho se apagó');
select is(pg_temp.ability_uses('Búho', 'Graznido'), 1, 'y su habilidad recuperó el uso');
select is(pg_temp.rounds('Sombra'), 2, 'la suelta no se mueve con la ronda de Lyra');
select is(public.advance_sheet_round(pg_temp.lyra()) -> 'minisEnded', '["Lobo gris"]'::jsonb,
  'la segunda ronda termina al Lobo y dice su nombre');
select is(pg_temp.dismissed('Lobo gris'), true, 'el Lobo quedó despedido');
select is(pg_temp.rounds('Lobo gris'), 0, 'con 0 rondas');
select is(public.advance_sheet_round(pg_temp.lyra()) -> 'minisEnded', '["Ratón"]'::jsonb,
  'la tercera termina al Ratón y no vuelve a nombrar al Lobo, que ya estaba despedido');
select is(pg_temp.rounds('Lobo gris'), 0, 'y no cambia');
select is(pg_temp.rounds('Ratón'), 0, 'el Ratón venció en la tercera ronda');

-- ── Descansar ───────────────────────────────────────────────────────────────
select is(public.rest_sheet(pg_temp.lyra()) -> 'minisEnded', '["Piedra"]'::jsonb,
  'descansar despide la mini-ficha «hasta descansar»');
select is(pg_temp.temp_active('Piedra', 'Calma'), false, 'y apaga su temporal');
select is(pg_temp.dismissed('Búho'), false, 'una sin duración sigue');

-- ── Sobre una mini-ficha, sin cascada ───────────────────────────────────────
select public.restore_mini_sheet(pg_temp.sheet('Ratón'));
select public.update_mini_sheet(pg_temp.sheet('Ratón'), '{"roundsLeft": 5}');
select public.update_mini_sheet(pg_temp.sheet('Búho'), '{"durationKind": "rounds", "roundsLeft": 5}');
select public.advance_sheet_round(pg_temp.sheet('Búho'));
select is(pg_temp.rounds('Búho'), 4, 'la ronda de una mini-ficha baja su propia duración');
select is(pg_temp.rounds('Ratón'), 5, 'y no toca a las otras');
select is(public.advance_sheet_round(pg_temp.sheet('Ratón')) -> 'minisEnded', '[]'::jsonb, 'sin terminar, no dice nada');

-- ── Un modelo no pasa rondas ────────────────────────────────────────────────
select pg_temp.as_admin();
insert into public.pages (id, world_id, title) values
  ('99999999-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Modelo');
insert into public.character_sheets (id, world_id, kind, name, template_id, applied_version, page_id) values
  ('99999999-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'model', 'Modelo',
   pg_temp.tpl('mini_invocacion'), 1, '99999999-0000-0000-0000-000000000001');
select pg_temp.as_gm();
select throws_ok($$select public.advance_sheet_round('99999999-0000-0000-0000-000000000002')$$, '22023', null,
  'pasar la ronda de un modelo falla');
select throws_ok($$select public.rest_sheet('99999999-0000-0000-0000-000000000002')$$, '22023', null,
  'y descansar también');

-- ── Quién puede ─────────────────────────────────────────────────────────────
select pg_temp.as_bruno();
select throws_ok($$select public.advance_sheet_round(pg_temp.lyra())$$, '42501', null,
  'un compañero no pasa la ronda de Lyra');

select * from finish();
rollback;
