-- Tests pgTAP de las escrituras en la ficha: quién puede cambiar qué, y qué queda registrado.
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno). Ficha de Lyra con el molde D&D, más campos de prueba.
begin;
select plan(34);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.field(p_key text) returns uuid language sql security definer as $$
  select f.id from public.sheet_fields f join public.character_sheets s on s.id = f.sheet_id
  where s.participation_id = 'f1000000-0000-0000-0000-000000000000' and f.key = p_key;
$$;
create function pg_temp.module(p_key text) returns uuid language sql security definer as $$
  select m.id from public.sheet_modules m join public.character_sheets s on s.id = m.sheet_id
  where s.participation_id = 'f1000000-0000-0000-0000-000000000000' and m.key = p_key;
$$;
create function pg_temp.sheet() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.value(p_key text) returns jsonb language sql security definer as $$
  select value from public.sheet_fields where id = pg_temp.field(p_key);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-writes', '11111111-1111-1111-1111-111111111111');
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

-- Campos de prueba: oculto, entrenamiento, y fórmulas que dependen de cosas que no todos ven
update public.sheet_modules set is_public = true where id = pg_temp.module('recursos');
insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, value, formula, origin, is_hidden, position)
select s.world_id, s.id, s.page_id, m.id, x.key, x.label, x.kind::public.sheet_field_kind, x.value::jsonb, x.formula, 'template', x.hidden, x.position
from public.character_sheets s
join public.sheet_modules m on m.sheet_id = s.id
join (values
  ('atributos', 'corrupcion', 'Corrupción', 'number', '{"number": 4}', null, true, 'z0'),
  ('atributos', 'resistencia', 'Resistencia', 'number', '{}', '10 - @corrupcion', false, 'z1'),
  ('atributos', 'ent_x', 'Entrenamiento', 'training', '{"current": 0, "target": null}', null, false, 'z2'),
  ('recursos', 'publico', 'Público', 'number', '{}', '@fuerza + 1', false, 'z3')
) as x (module_key, key, label, kind, value, formula, hidden, position) on x.module_key = m.key
where s.participation_id = 'f1000000-0000-0000-0000-000000000000';

-- ── La dueña cambia su ficha ─────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok($$ select public.change_sheet_field(pg_temp.field('fuerza'), '{"number": 17}') $$, 'la dueña cambia su stat');
select throws_ok($$ select public.change_sheet_field((select pg_temp.field('corrupcion')), '{"number": 0}') $$,
  '42501', null, 'la dueña no cambia lo oculto');
select throws_ok($$ select public.change_sheet_field(pg_temp.field('fuerza'), '{"text": "x"}') $$,
  '22023', null, 'valor del tipo incorrecto');
select throws_ok($$ select public.change_sheet_field(pg_temp.field('fuerza'), '{"number": "x"}') $$,
  '22023', null, 'texto en lugar de número');
select throws_ok($$ select public.change_sheet_field(pg_temp.field('fuerza'), '{"number": 1000001}') $$,
  '22023', null, 'número fuera de rango');
select lives_ok($$ select public.change_sheet_field(pg_temp.field('armadura'), '{"number": null}') $$, 'vacío es sin valor');
select is(public.change_sheet_field(pg_temp.field('vida'), '{"current": 99, "max": 10}') ->> 'current', '10', 'no pasa del máximo fijo');
select is(public.change_sheet_field(pg_temp.field('vida'), '{"current": -3}') ->> 'current', '0', 'ni baja de cero');
select is(public.change_sheet_field(pg_temp.field('vida'), '{"current": 8}') ->> 'max', '10', 'y conserva lo que no cambió');
select lives_ok($$ select public.change_sheet_field(pg_temp.field('ent_x'), '{"current": 0.6, "target": null}') $$,
  'decimales y objetivo desconocido');
select lives_ok($$ select public.change_sheet_field(pg_temp.field('mod_fuerza'), '{"override": 9}') $$, 'corrección manual');
select is(public.change_sheet_field(pg_temp.field('mod_fuerza'), '{"override": null}'), '{}'::jsonb, 'que se puede quitar');
select is(public.change_sheet_field(pg_temp.field('envenenado'), '{"on": true}') ->> 'on', 'true', 'un estado');

-- ── Campos propios y del molde ───────────────────────────────────────
select throws_ok($$ select public.update_sheet_field(pg_temp.field('fuerza'), 'Fuerzota') $$,
  '42501', null, 'la dueña no cambia campos del molde');
select throws_ok($$ select public.delete_sheet_field(pg_temp.field('fuerza')) $$,
  '42501', null, 'ni los borra');
select throws_ok($$ select public.add_sheet_field(pg_temp.module('atributos'), 'fuerza', 'Otra', 'number') $$,
  '23505', null, 'clave repetida');
select lives_ok($$ select public.add_sheet_field(pg_temp.module('atributos'), 'propio', 'Propio', 'resource') $$,
  'agrega un campo propio');
select is((select f -> 'config' from jsonb_array_elements(public.get_sheet(pg_temp.sheet()) -> 'fields') as f
           where f ->> 'key' = 'propio'), '{"display": "bar"}'::jsonb, 'un recurso nace como barra');
select lives_ok($$ select public.update_sheet_field(pg_temp.field('propio'), 'Mío', '@fuerza * 2') $$, 'cambia los propios');
select is((select label || '|' || formula from public.sheet_fields where key = 'propio'), 'Mío|@fuerza * 2', 'nombre y fórmula');
select isnt((select public.add_sheet_field(pg_temp.module('atributos'), 'corrupcion', 'Mi corrupción', 'number')), null,
  'una clave oculta no se delata: el campo se crea con otra');
select is((select count(*)::int from public.sheet_fields where label = 'Mi corrupción' and key like 'corrupcion\_%'), 1, 'con un sufijo');
select lives_ok($$ select public.delete_sheet_field(pg_temp.field('propio')) $$, 'borra los propios');
select is(public.get_sheet_locked_variables(pg_temp.sheet()), '{corrupcion}', '🔒: la variable oculta que usa una fórmula visible');
select throws_ok($$ select public.set_sheet_field_hidden(pg_temp.field('fuerza'), true) $$, '42501', null, 'ocultar es del GM');
select throws_ok($$ select public.set_sheet_module_public(pg_temp.module('atributos'), true) $$, '42501', null, 'y lo público también');

-- ── Sesión e historial ───────────────────────────────────────────────
select pg_temp.as_admin();
select is((select count(*)::int || ':' || bool_and(auto_created)
           from public.game_sessions where playthrough_id = 'd1000000-0000-0000-0000-000000000000' and ended_at is null),
  '1:true', 'cambiar la ficha sin sesión abre una automática');
select is((select count(*)::int from public.audit_log
           where table_name = 'sheet_fields' and op = 'update' and row_id = pg_temp.field('fuerza')::text), 1,
  'el cambio queda en el historial');

-- ── Otro jugador ─────────────────────────────────────────────────────
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select public.change_sheet_field(pg_temp.field('vida'), '{"current": 1, "max": 10}') $$,
  '42501', null, 'otro jugador no');
select is(public.get_sheet_locked_variables(pg_temp.sheet()), '{fuerza}',
  'un compañero solo recibe claves que usa una fórmula pública (no corrupcion)');

-- ── El GM ────────────────────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.set_sheet_field_hidden(pg_temp.field('fuerza'), true) $$, 'el GM oculta un campo');
select lives_ok($$ select public.delete_sheet_field(pg_temp.field('hit_dc')) $$, 'el GM archiva un campo del molde');
select is(public.get_sheet_locked_variables(pg_temp.sheet()), '{}', 'el GM no tiene nada bloqueado');
select ok((select public.get_session_report(s.id) -> 'sheet_changes' @> '[{"type": "sheet_field", "after": {"label": "STR"}}]'
           from public.game_sessions s where s.playthrough_id = 'd1000000-0000-0000-0000-000000000000' limit 1),
  'el informe de sesión lista el cambio');

select * from finish();
rollback;
