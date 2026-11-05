-- Tests pgTAP de la revisión final de los efectos (FM parte 3): lo que la configuración de un estado
-- le cuenta a quien no ve el campo al que apunta, y los renglones sobre un campo oculto que se archiva.
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno). Lyra tiene el campo oculto «corrupcion» y un estado
-- «furia» cuyo molde le pone efectos sobre «fuerza» (a la vista) y sobre «corrupcion» (oculto).
begin;
select plan(9);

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
create function pg_temp.item(p_name text) returns uuid language sql security definer as $$
  select id from public.sheet_items where sheet_id = pg_temp.lyra() and name = p_name;
$$;
-- Cuántos efectos de «furia» le llegan a quien mira a través de get_sheet
create function pg_temp.furia_effects() returns integer language sql as $$
  select coalesce(jsonb_array_length(
    jsonb_path_query_first(public.get_sheet(pg_temp.lyra()), '$.fields[*] ? (@.key == "furia")') -> 'config' -> 'effects'), -1);
$$;
create function pg_temp.line_count(p_filter text) returns bigint language sql as $$
  select count(*) from jsonb_path_query(
    coalesce(public.get_sheet_effects(pg_temp.lyra()) -> 'lines', '[]'::jsonb), ('$[*] ? (' || p_filter || ')')::jsonpath);
$$;
create function pg_temp.stored(p_filter text) returns bigint language plpgsql security definer as $$
declare v_count bigint;
begin
  execute format('select count(*) from public.effect_lines where world_id = %L and %s', pg_temp.world(), p_filter) into v_count;
  return v_count;
end;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-revision', '11111111-1111-1111-1111-111111111111');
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

-- Un campo oculto («corrupcion») y un estado visible con efectos sobre «fuerza» y sobre ese campo oculto
insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, config, value, origin, is_hidden, position)
select s.world_id, s.id, s.page_id, m.id, x.key, x.label, x.kind::public.sheet_field_kind, x.config::jsonb, x.value::jsonb,
       'template', x.hidden, x.position
from public.character_sheets s
cross join (values
  ('atributos', 'corrupcion', 'Corrupción', 'number', '{}', '{"number": 4}', true, 'z0'),
  ('estados', 'furia', 'Furia', 'status',
    '{"effects": [{"target": "fuerza", "step": "sumar", "value": 2}, {"target": "corrupcion", "step": "sumar", "value": -2}]}',
    '{"on": true}', false, 'z1')
) as x (module, key, label, kind, config, value, hidden, position)
join public.sheet_modules m on m.sheet_id = s.id and m.key = x.module
where s.participation_id = 'f1000000-0000-0000-0000-000000000000';

-- ── La configuración de un estado no delata un campo oculto ─────────────
select pg_temp.as_gm();
select is(pg_temp.furia_effects(), 2, 'el GM recibe los dos efectos del estado');
select pg_temp.as_ana();
select is(pg_temp.furia_effects(), 1, 'Ana recibe solo el de «fuerza»: el que apunta a un campo oculto no viaja');

-- Un compañero ve el estado solo si su módulo es público, y sus efectos solo sobre campos públicos
select pg_temp.as_admin();
update public.sheet_modules set is_public = true where sheet_id = pg_temp.lyra() and key = 'estados';
select pg_temp.as_bruno();
select is(pg_temp.furia_effects(), 0, 'Bruno no recibe efectos sobre «fuerza»: ese módulo no es público');
select pg_temp.as_admin();
update public.sheet_modules set is_public = true where sheet_id = pg_temp.lyra() and key = 'atributos';
select pg_temp.as_bruno();
select is(pg_temp.furia_effects(), 1, 'con «atributos» público recibe el de «fuerza» y nunca el del campo oculto');

-- ── Un campo oculto que se archiva sigue siendo oculto ──────────────────
select pg_temp.as_ana();
select public.create_sheet_item(pg_temp.lyra(), 'Anillo');
select pg_temp.as_gm();
select public.set_effect_lines('item', pg_temp.item('Anillo'), '[
  {"target": "fuerza", "step": "sumar", "value": 1},
  {"target": "corrupcion", "step": "sumar", "value": 3}]');
select pg_temp.as_admin();
update public.sheet_fields set archived_at = now() where sheet_id = pg_temp.lyra() and key = 'corrupcion';
select pg_temp.as_ana();
select is(pg_temp.line_count('@.target == "corrupcion"'), 0::bigint,
  'archivado el campo oculto, Ana sigue sin recibir los renglones que apuntan a él');
select is(pg_temp.line_count('@.target == "fuerza"'), 1::bigint, 'y los demás le siguen llegando');
select public.set_effect_lines('item', pg_temp.item('Anillo'), '[{"target": "fuerza", "step": "sumar", "value": 1}]');
select is(pg_temp.stored('target = ''corrupcion'''), 1::bigint,
  'cuando Ana guarda sus renglones, el del campo oculto archivado se conserva');
select pg_temp.as_gm();
select is(pg_temp.line_count('@.target == "corrupcion"'), 1::bigint, 'y el GM lo sigue viendo');
select is(pg_temp.stored('target = ''fuerza'''), 1::bigint, 'sin duplicar los de «fuerza»');

select * from finish();
rollback;
