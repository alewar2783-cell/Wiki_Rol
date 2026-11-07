-- Tests pgTAP de la recuperación de los usos de las habilidades (FM parte 4): pasar una ronda y descansar.
begin;
select plan(15);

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
create function pg_temp.lyra() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.ability(p_name text) returns uuid language sql security definer as $$
  select id from public.sheet_abilities where sheet_id = pg_temp.lyra() and name = p_name;
$$;
-- Los usos que le quedan a cada una, como «Rayo=3 Cura=0 Manual=0»
create function pg_temp.uses() returns text language sql security definer as $$
  select string_agg(name || '=' || coalesce(uses_current::text, '-'), ' ' order by name)
  from public.sheet_abilities where sheet_id = pg_temp.lyra() and name in ('Rayo', 'Cura', 'Manual');
$$;
create function pg_temp.temp_rounds(p_name text) returns integer language sql security definer as $$
  select rounds_left from public.sheet_temp_effects where sheet_id = pg_temp.lyra() and name = p_name;
$$;
-- Una habilidad con 3 usos, gastados todos
create function pg_temp.spent(p_name text, p_recovery text) returns void language plpgsql as $$
begin
  perform public.create_sheet_ability(pg_temp.lyra(), p_name);
  perform public.update_sheet_ability(pg_temp.ability(p_name),
    jsonb_build_object('usesMax', 3, 'usesCurrent', 3, 'recovery', p_recovery));
  perform public.update_sheet_ability(pg_temp.ability(p_name), '{"usesCurrent": 0}');
end;
$$;
create function pg_temp.spend_all() returns void language sql security definer as $$
  update public.sheet_abilities set uses_current = 0 where sheet_id = pg_temp.lyra() and uses_max is not null;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-ability-recovery', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name)
  values ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name)
  values ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');

select pg_temp.as_ana();
select pg_temp.spent('Rayo', 'round');
select pg_temp.spent('Cura', 'rest');
select pg_temp.spent('Manual', 'manual');
select public.add_temp_effect(pg_temp.lyra(), 'Furia', 'rest', null, '[]');
select public.add_temp_effect(pg_temp.lyra(), 'Bendición', 'rounds', 3, '[]');
select is(pg_temp.uses(), 'Cura=0 Manual=0 Rayo=0', 'se parte de todo gastado');

-- ── Pasar una ronda ─────────────────────────────────────────────────────
select is(public.advance_sheet_round(pg_temp.lyra()), '{"expired": [], "recovered": 3, "minisEnded": []}'::jsonb,
  'una ronda no vence nada y cuenta los 3 usos recuperados');
select is(pg_temp.uses(), 'Cura=0 Manual=0 Rayo=3', 'recupera solo las de «cada ronda»');
select is(pg_temp.temp_rounds('Bendición'), 2, 'y las rondas de los temporales bajan una vez por toque');
select is(public.advance_sheet_round(pg_temp.lyra()) ->> 'recovered', '0', 'otra ronda no recupera más: ya estaba al máximo');
select is(pg_temp.uses(), 'Cura=0 Manual=0 Rayo=3', 'nunca pasa de los usos máximos');
select is(pg_temp.temp_rounds('Bendición'), 1, 'y los temporales siguen bajando');

-- ── Descansar ───────────────────────────────────────────────────────────
select pg_temp.spend_all();
select is(public.rest_sheet(pg_temp.lyra()), '{"ended": 1, "recovered": 6, "minisEnded": []}'::jsonb,
  'descansar apaga el «hasta descansar» y recupera los usos de «al descansar» y de «cada ronda»');
select is(pg_temp.uses(), 'Cura=3 Manual=0 Rayo=3', 'las de «a mano» no cambian');
select is(public.rest_sheet(pg_temp.lyra()) ->> 'recovered', '0', 'descansar otra vez no suma nada');

-- ── Una habilidad oculta ────────────────────────────────────────────────
select pg_temp.as_gm();
select public.set_sheet_ability_hidden(pg_temp.ability('Rayo'), true);
select pg_temp.spend_all();
select pg_temp.as_ana();
select is(public.advance_sheet_round(pg_temp.lyra()) ->> 'recovered', '0',
  'lo que recupera una habilidad oculta no se cuenta para Ana');
select is(pg_temp.uses(), 'Cura=0 Manual=0 Rayo=3', 'aunque se recupera igual');
select pg_temp.as_gm();
select pg_temp.spend_all();
select is(public.advance_sheet_round(pg_temp.lyra()) ->> 'recovered', '3', 'al GM sí se le cuenta');

-- ── Quién puede ─────────────────────────────────────────────────────────
select pg_temp.as_bruno();
select throws_ok($$ select public.advance_sheet_round(pg_temp.lyra()) $$, '42501', null, 'un compañero no pasa la ronda');
select throws_ok($$ select public.rest_sheet(pg_temp.lyra()) $$, '42501', null, 'ni hace descansar');

select * from finish();
rollback;
