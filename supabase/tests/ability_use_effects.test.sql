-- Tests pgTAP del efecto temporal que crea el uso de una habilidad (FM parte 4): los tres modos, los topes,
-- el nombre de las ocultas y Deshacer.
begin;
select plan(32);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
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
create function pg_temp.count_temps_named(p_name text) returns bigint language sql as $$
  select count(*) from jsonb_array_elements(public.get_sheet_effects(pg_temp.lyra()) -> 'temps') t
  where t ->> 'name' = p_name;
$$;
-- Los temporales que salieron de una habilidad: cuántos, y «rondas + activo» de cada uno (2+ = 2 rondas, activo)
create function pg_temp.temp_count(p_name text) returns bigint language sql security definer as $$
  select count(*) from public.sheet_temp_effects where ability_id = pg_temp.ability(p_name);
$$;
create function pg_temp.temps_of(p_name text) returns text language sql security definer as $$
  select string_agg(coalesce(rounds_left::text, '-') || case when is_active then '+' else '-' end, ','
                    order by position, created_at)
  from public.sheet_temp_effects where ability_id = pg_temp.ability(p_name);
$$;
create function pg_temp.line_vals(p_name text) returns text language sql security definer as $$
  select string_agg(l.value::text, ',' order by t.position, t.created_at)
  from public.effect_lines l join public.sheet_temp_effects t on t.id = l.temp_id
  where t.ability_id = pg_temp.ability(p_name);
$$;
create function pg_temp.uses_left(p_name text) returns integer language sql security definer as $$
  select uses_current from public.sheet_abilities where id = pg_temp.ability(p_name);
$$;
create function pg_temp.fill_temps() returns void language sql security definer as $$
  insert into public.sheet_temp_effects (world_id, sheet_id, name, duration_kind, rounds_left)
  select pg_temp.world(), pg_temp.lyra(), 'Relleno ' || g, 'rounds', 1
  from generate_series(1, 50 - (select count(*) from public.sheet_temp_effects where sheet_id = pg_temp.lyra())::integer) g;
$$;
create function pg_temp.drop_temps(p_name text) returns void language sql security definer as $$
  delete from public.sheet_temp_effects where ability_id = pg_temp.ability(p_name);
$$;
-- Crea una habilidad con duración en rondas y un renglón «al usar» sobre fuerza
create function pg_temp.setup(p_name text, p_mode text, p_rounds integer, p_value numeric default 3,
                              p_extra jsonb default '{}') returns void language plpgsql as $$
begin
  perform public.create_sheet_ability(pg_temp.lyra(), p_name);
  perform public.update_sheet_ability(pg_temp.ability(p_name),
    jsonb_build_object('useKind', 'rounds', 'useRounds', p_rounds, 'useMode', p_mode) || p_extra);
  perform public.set_effect_lines('ability_use', pg_temp.ability(p_name),
    jsonb_build_array(jsonb_build_object('target', 'fuerza', 'step', 'sumar', 'value', p_value)));
end;
$$;
create function pg_temp.use(p_name text) returns text language sql as $$
  select public.use_sheet_ability(pg_temp.ability(p_name), true) ->> 'status';
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-ability-use-effects', '11111111-1111-1111-1111-111111111111');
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

-- ── Renovar ─────────────────────────────────────────────────────────────
select pg_temp.as_ana();
select pg_temp.setup('Escudo R', 'renew', 2);
select pg_temp.use('Escudo R');
select pg_temp.use('Escudo R');
select is(pg_temp.temp_count('Escudo R'), 1::bigint, 'renovar: dos usos dejan un solo temporal');
select is(pg_temp.temps_of('Escudo R'), '2+', 'con 2 rondas');
select public.advance_sheet_round(pg_temp.lyra());
select is(pg_temp.temps_of('Escudo R'), '1+', 'pasa una ronda: queda 1');
select pg_temp.use('Escudo R');
select is(pg_temp.temps_of('Escudo R'), '2+', 'otro uso lo vuelve a 2');
select public.advance_sheet_round(pg_temp.lyra());
select public.advance_sheet_round(pg_temp.lyra());
select is(pg_temp.temps_of('Escudo R'), '0-', 'pasan dos rondas: termina');
select pg_temp.use('Escudo R');
select is(pg_temp.temps_of('Escudo R'), '2+', 'un uso reactiva el terminado');
select is(pg_temp.temp_count('Escudo R'), 1::bigint, 'en vez de crear otro');

-- ── Apilar ──────────────────────────────────────────────────────────────
select pg_temp.setup('Escudo A', 'stack', 2);
select pg_temp.use('Escudo A');
select pg_temp.use('Escudo A');
select is(pg_temp.temps_of('Escudo A'), '2+,2+', 'apilar: dos usos dejan dos temporales');
select is(pg_temp.count_lines('@.sourceKind == "temp" && @.sourceName == "Escudo A" && @.active == true'), 2::bigint,
  'y los dos suman en los efectos');
select public.advance_sheet_round(pg_temp.lyra());
select pg_temp.use('Escudo A');
select is(pg_temp.temps_of('Escudo A'), '1+,1+,2+', 'cada uno con su propia duración');

-- ── Acumular ────────────────────────────────────────────────────────────
select pg_temp.setup('Escudo C', 'accumulate', 2);
select pg_temp.use('Escudo C');
select pg_temp.use('Escudo C');
select is(pg_temp.temp_count('Escudo C'), 1::bigint, 'acumular: dos usos dejan uno');
select is(pg_temp.temps_of('Escudo C'), '4+', 'con 4 rondas');
select is(pg_temp.line_vals('Escudo C'), '6', 'y +6');

-- ── Recorte ─────────────────────────────────────────────────────────────
select pg_temp.setup('Escudo Max', 'accumulate', 9999, 600000);
select pg_temp.use('Escudo Max');
select is(pg_temp.use('Escudo Max'), 'used', 'acumular pasado de los topes igual vale');
select is(pg_temp.temps_of('Escudo Max'), '9999+', 'las rondas se recortan a 9.999');
select is(pg_temp.line_vals('Escudo Max'), '1000000', 'y el valor a 1.000.000');

-- ── Una habilidad oculta ────────────────────────────────────────────────
select pg_temp.as_gm();
select pg_temp.setup('Secreta', 'renew', 2, 1);
select pg_temp.setup('Secreta 2', 'renew', 2, 1, '{"useName": "Aura"}');
select public.set_sheet_ability_hidden(pg_temp.ability('Secreta'), true);
select public.set_sheet_ability_hidden(pg_temp.ability('Secreta 2'), true);
select pg_temp.use('Secreta');
select pg_temp.use('Secreta 2');
select pg_temp.as_ana();
select is(pg_temp.count_temps_named('Efecto'), 1::bigint, 'el temporal de una habilidad oculta se llama «Efecto»');
select is(pg_temp.count_temps_named('Aura'), 1::bigint, 'o como el GM quiso');
select is(position('Secreta' in public.get_sheet_effects(pg_temp.lyra())::text)
          + position('Secreta' in public.get_sheet_abilities(pg_temp.lyra())::text), 0,
  'y el nombre real no aparece en nada de lo que recibe Ana');

-- ── Deshacer ────────────────────────────────────────────────────────────
select pg_temp.setup('U Crear', 'renew', 2);
select pg_temp.use('U Crear');
select is(pg_temp.temp_count('U Crear'), 1::bigint, 'deshacer: el uso creó el temporal');
select public.undo_sheet_ability_use(pg_temp.lyra());
select is(pg_temp.temp_count('U Crear'), 0::bigint, 'deshacer un uso que creó lo borra');

select pg_temp.setup('U Renovar', 'renew', 2);
select pg_temp.use('U Renovar');
select public.advance_sheet_round(pg_temp.lyra());
select pg_temp.use('U Renovar');
select is(pg_temp.temps_of('U Renovar'), '2+', 'renovar: vuelve a 2');
select public.undo_sheet_ability_use(pg_temp.lyra());
select is(pg_temp.temps_of('U Renovar'), '1+', 'deshacer una renovación lo deja como estaba');
select public.undo_sheet_ability_use(pg_temp.lyra());
select is(pg_temp.temp_count('U Renovar'), 0::bigint, 'y el primer uso se lleva el temporal');

select pg_temp.setup('U Apilar', 'stack', 2);
select pg_temp.use('U Apilar');
select pg_temp.use('U Apilar');
select public.undo_sheet_ability_use(pg_temp.lyra());
select is(pg_temp.temps_of('U Apilar'), '2+', 'deshacer apilar quita solo el último');

select pg_temp.setup('U Acum', 'accumulate', 2);
select pg_temp.use('U Acum');
select pg_temp.use('U Acum');
select public.undo_sheet_ability_use(pg_temp.lyra());
select is(pg_temp.temps_of('U Acum') || '/' || pg_temp.line_vals('U Acum'), '2+/3', 'acumular: deshacer resta lo sumado');
select public.undo_sheet_ability_use(pg_temp.lyra());
select is(pg_temp.temp_count('U Acum'), 0::bigint, 'y el primero lo borra');

select pg_temp.setup('U Reactivar', 'renew', 2);
select pg_temp.use('U Reactivar');
select public.advance_sheet_round(pg_temp.lyra());
select public.advance_sheet_round(pg_temp.lyra());
select pg_temp.use('U Reactivar');
select public.undo_sheet_ability_use(pg_temp.lyra());
select is(pg_temp.temps_of('U Reactivar'), '0-', 'deshacer una reactivación lo deja terminado');

select pg_temp.setup('U Borrado', 'renew', 2);
select pg_temp.use('U Borrado');
select pg_temp.drop_temps('U Borrado');
select matches(public.undo_sheet_ability_use(pg_temp.lyra()) ->> 'message', 'No se pudo devolver: U Borrado',
  'si el temporal ya no existe, se avisa y se sigue');

-- ── El tope de 50 ───────────────────────────────────────────────────────
select pg_temp.setup('Escudo T', 'stack', 2, 3, '{"usesMax": 3, "usesCurrent": 3}');
select pg_temp.fill_temps();
select throws_ok($$ select pg_temp.use('Escudo T') $$, 'P0001', 'ability_effects_full',
  'con 50 temporales, apilar bloquea');
select is(pg_temp.uses_left('Escudo T'), 3, 'y no gasta nada');
select is(pg_temp.temp_count('Escudo T'), 0::bigint, 'ni crea el temporal');

select * from finish();
rollback;
