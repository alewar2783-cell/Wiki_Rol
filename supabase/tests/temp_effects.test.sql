-- Tests pgTAP de los efectos temporales (FM parte 3): crear, descontar rondas, descansar y quién escribe.
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno).
begin;
select plan(37);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'ext@test.local', '{"full_name": "Extraño"}');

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
create function pg_temp.item(p_name text) returns uuid language sql security definer as $$
  select id from public.sheet_items where sheet_id = pg_temp.lyra() and name = p_name;
$$;
create function pg_temp.field(p_key text) returns uuid language sql security definer as $$
  select id from public.sheet_fields where sheet_id = pg_temp.lyra() and key = p_key;
$$;
create function pg_temp.catalog(p_name text) returns uuid language sql security definer as $$
  select id from public.world_items where world_id = pg_temp.world() and name = p_name;
$$;
-- Los renglones de Lyra tal como los recibe quien mira
create function pg_temp.lines() returns jsonb language sql as $$
  select coalesce(public.get_sheet_effects(pg_temp.lyra()) -> 'lines', '[]'::jsonb);
$$;
create function pg_temp.line_count(p_filter text default '1 == 1') returns bigint language sql as $$
  select count(*) from jsonb_path_query(pg_temp.lines(), ('$[*] ? (' || p_filter || ')')::jsonpath);
$$;
create function pg_temp.stored(p_filter text default 'true') returns bigint language plpgsql security definer as $$
declare v_count bigint;
begin
  execute format('select count(*) from public.effect_lines where world_id = %L and %s', pg_temp.world(), p_filter) into v_count;
  return v_count;
end;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-efectos', '11111111-1111-1111-1111-111111111111');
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


-- Ayudantes propios: un temporal por nombre y su estado guardado
create function pg_temp.temp(p_name text) returns uuid language sql security definer as $$
  select id from public.sheet_temp_effects where sheet_id = pg_temp.lyra() and name = p_name;
$$;
create function pg_temp.temp_row(p_name text) returns text language sql security definer as $$
  select coalesce(rounds_left::text, 'null') || '/' || is_active::text from public.sheet_temp_effects
  where sheet_id = pg_temp.lyra() and name = p_name;
$$;

-- ── Ana crea un efecto de 2 rondas con un renglón ────────────────────
select pg_temp.as_ana();
select lives_ok($$ select public.add_temp_effect(pg_temp.lyra(), 'Bendición', 'rounds', 2,
  '[{"target": "fuerza", "step": "sumar", "value": 2}]') $$, 'Ana crea un efecto temporal con un renglón');
select is(pg_temp.temp_row('Bendición'), '2/true', 'empieza activo con sus dos rondas');
select is(jsonb_array_length(public.get_sheet_effects(pg_temp.lyra()) -> 'temps'), 1, 'la ficha lo lista entre los temporales');
select is(pg_temp.line_count('@.sourceKind == "temp" && @.sourceName == "Bendición" && @.active == true'), 1::bigint,
  'y su renglón llega con el origen, activo');

-- ── Las rondas ────────────────────────────────────────────────────────
select is(public.advance_sheet_round(pg_temp.lyra()) -> 'expired', '[]'::jsonb, 'la primera ronda no vence nada');
select is(pg_temp.temp_row('Bendición'), '1/true', 'le queda una ronda');
select is(public.advance_sheet_round(pg_temp.lyra()) -> 'expired', '["Bendición"]'::jsonb, 'la segunda lo vence y devuelve su nombre');
select is(pg_temp.temp_row('Bendición'), '0/false', 'queda en 0 y apagado');
select is(public.advance_sheet_round(pg_temp.lyra()) -> 'expired', '[]'::jsonb, 'una tercera ronda no lo vuelve a nombrar');
select is(pg_temp.temp_row('Bendición'), '0/false', 'y nunca baja de 0');
select is(pg_temp.line_count('@.sourceName == "Bendición" && @.active == false'), 1::bigint,
  'su renglón sigue ahí pero inactivo');

-- ── «Hasta descansar» ─────────────────────────────────────────────────
select public.add_temp_effect(pg_temp.lyra(), 'Furia', 'rest', 5, '[]');
select is(pg_temp.temp_row('Furia'), 'null/true', 'un efecto hasta descansar no lleva rondas (se ignora el 5)');
select public.advance_sheet_round(pg_temp.lyra());
select is(pg_temp.temp_row('Furia'), 'null/true', 'las rondas no lo tocan');
select is((public.rest_sheet(pg_temp.lyra()) ->> 'ended')::integer, 1, 'descansar apaga uno');
select is(pg_temp.temp_row('Furia'), 'null/false', 'el de hasta descansar');
select is(pg_temp.temp_row('Bendición'), '0/false', 'y no toca a los de rondas');
select is((public.rest_sheet(pg_temp.lyra()) ->> 'ended')::integer, 0, 'descansar otra vez no apaga nada');

-- ── Cambiar un temporal ───────────────────────────────────────────────
select lives_ok($$ select public.update_temp_effect(pg_temp.temp('Bendición'),
  '{"roundsLeft": 3, "isActive": true, "name": "Bendición mayor"}') $$, 'Ana lo reactiva con rondas nuevas y lo renombra');
select is(pg_temp.temp_row('Bendición mayor'), '3/true', 'ahora tiene tres rondas y está activo');
select throws_ok($$ select public.update_temp_effect(pg_temp.temp('Bendición mayor'), '{"roundsLeft": -1}') $$,
  '22023', null, 'unas rondas negativas se rechazan');
select throws_ok($$ select public.update_temp_effect(pg_temp.temp('Bendición mayor'), '{"inventado": 1}') $$,
  '22023', null, 'y una clave desconocida también');

-- ── Validación al crear ───────────────────────────────────────────────
select throws_ok($$ select public.add_temp_effect(pg_temp.lyra(), 'X', 'siempre', 1, '[]') $$,
  '22023', null, 'una duración desconocida se rechaza');
select throws_ok($$ select public.add_temp_effect(pg_temp.lyra(), 'X', 'rounds', 10000, '[]') $$,
  '22023', null, 'más de 9999 rondas, no');
select throws_ok($$ select public.add_temp_effect(pg_temp.lyra(), '  ', 'rounds', 1, '[]') $$,
  '22023', null, 'un nombre vacío, no');
select throws_ok($$ select public.add_temp_effect(pg_temp.lyra(), 'X', 'rounds', 1,
  '[{"target": "nada", "step": "sumar", "value": 1}]') $$, '22023', null, 'un renglón con objetivo inválido, no');
select is(pg_temp.temp_row('X'), null, 'y el efecto no queda a medias');

-- ── Quién escribe ─────────────────────────────────────────────────────
select pg_temp.as_bruno();
select throws_ok($$ select public.add_temp_effect(pg_temp.lyra(), 'Ajeno', 'rest', null, '[]') $$,
  '42501', null, 'Bruno no crea efectos en la ficha de Ana');
select throws_ok($$ select public.update_temp_effect(pg_temp.temp('Bendición mayor'), '{"isActive": false}') $$,
  '42501', null, 'ni los cambia');
select throws_ok($$ select public.remove_temp_effect(pg_temp.temp('Bendición mayor')) $$,
  '42501', null, 'ni los borra');
select throws_ok($$ select public.advance_sheet_round(pg_temp.lyra()) $$, '42501', null, 'ni pasa la ronda');
select throws_ok($$ select public.rest_sheet(pg_temp.lyra()) $$, '42501', null, 'ni la hace descansar');

-- Un compañero con un módulo público no recibe los temporales
select pg_temp.as_admin();
update public.sheet_modules set is_public = true where sheet_id = pg_temp.lyra() and key = 'atributos';
select pg_temp.as_bruno();
select is(public.get_sheet_effects(pg_temp.lyra()) -> 'temps', '[]'::jsonb, 'el compañero no recibe los temporales');
select is(pg_temp.line_count('@.id == null && @.sourceKind == null'), 1::bigint,
  'pero el renglón activo de Bendición mayor le llega anónimo');

-- ── El GM y «ver como» ────────────────────────────────────────────────
select pg_temp.as_gm();
select lives_ok($$ select public.add_temp_effect(pg_temp.lyra(), 'Maldición', 'rest', null, '[]') $$,
  'el GM crea un efecto en la ficha de Ana');
select public.apply_view_as(pg_temp.world(), 'f1000000-0000-0000-0000-000000000000');
select throws_ok($$ select public.rest_sheet(pg_temp.lyra()) $$, '42501', null, '«Ver como» no escribe');
select public.apply_view_as(pg_temp.world(), null);

-- ── Borrar ────────────────────────────────────────────────────────────
select pg_temp.as_ana();
select public.remove_temp_effect(pg_temp.temp('Bendición mayor'));
select is(pg_temp.temp_row('Bendición mayor'), null, 'Ana borra un temporal');
select is(pg_temp.stored('temp_id is not null'), 0::bigint, 'y sus renglones se van con él');

select * from finish();
rollback;
