-- Tests pgTAP de los renglones de efecto (FM parte 3): quién los lee, quién los escribe y qué se oculta.
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno). Lyra tiene un Anillo equipado con renglones a la vista,
-- uno oculto por el GM y otro sobre un campo oculto («corrupcion»).
begin;
select plan(38);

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

-- Campos de prueba en «atributos»: uno oculto y un dado
insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, value, origin, is_hidden, position)
select s.world_id, s.id, s.page_id, m.id, x.key, x.label, x.kind::public.sheet_field_kind, x.value::jsonb, 'template', x.hidden, x.position
from public.character_sheets s
join public.sheet_modules m on m.sheet_id = s.id and m.key = 'atributos'
join (values
  ('corrupcion', 'Corrupción', 'number', '{"number": 4}', true, 'z0'),
  ('dano', 'Daño', 'dice', '{"notation": "D34"}', false, 'z1')
) as x (key, label, kind, value, hidden, position) on true
where s.participation_id = 'f1000000-0000-0000-0000-000000000000';

-- Ana tiene un Anillo equipado
select pg_temp.as_ana();
select public.create_sheet_item(pg_temp.lyra(), 'Anillo');
select public.set_sheet_item_equipped(pg_temp.item('Anillo'), true);

-- ── El GM escribe: ve todo, con su origen ─────────────────────────────
select pg_temp.as_gm();
select lives_ok($$ select public.set_effect_lines('item', pg_temp.item('Anillo'), '[
  {"target": "fuerza", "step": "sumar", "value": 2},
  {"target": "fuerza", "step": "techo", "value": 18, "hidden": true},
  {"target": "vida_max", "step": "sumar", "value": 5},
  {"target": "corrupcion", "step": "sumar", "value": 1},
  {"target": "dano", "step": "sumar", "value": 2}]') $$,
  'el GM carga cinco renglones, uno oculto');
select is(pg_temp.line_count(), 5::bigint, 'el GM los recibe todos');
select is(pg_temp.line_count('@.hidden == true && @.sourceName == "Anillo"'), 1::bigint,
  'el oculto lleva su origen y la marca de oculto');
select is(pg_temp.line_count('@.active == true'), 5::bigint, 'y activos, porque el Anillo está equipado');

-- ── Ana (la dueña) ────────────────────────────────────────────────────
select pg_temp.as_ana();
select is(pg_temp.line_count(), 4::bigint, 'Ana recibe cuatro: no el del campo oculto, y el oculto por el GM sin origen');
select is(pg_temp.line_count('@.id == null'), 1::bigint, 'uno solo llega anónimo, sin id');
select is(pg_temp.line_count('@.id == null && @.sourceName == null && @.sourceId == null && @.sourceKind == null'), 1::bigint,
  'sin origen de ningún tipo');
select is(pg_temp.line_count('@.sourceName == "Anillo"'), 3::bigint, 'los otros tres llevan el nombre del Anillo');
select is(pg_temp.line_count('@.target == "corrupcion"'), 0::bigint, 'el renglón sobre un campo oculto no le llega');
select throws_ok($$ select count(*) from public.effect_lines $$, '42501', null, 'y no puede leer la tabla directamente');

-- Escribe: reemplaza lo que ve y conserva lo oculto
select lives_ok($$ select public.set_effect_lines('item', pg_temp.item('Anillo'),
  '[{"target": "fuerza", "step": "sumar", "value": 3, "hidden": true}]') $$, 'Ana cambia los renglones de su Anillo');
select is(pg_temp.stored('item_id = ' || quote_literal(pg_temp.item('Anillo')) || ' and is_hidden'), 1::bigint,
  'el oculto por el GM sigue ahí');
select is(pg_temp.stored('target = ''corrupcion'''), 1::bigint, 'y el que apunta a un campo que ella no ve también');
select is(pg_temp.stored('target = ''fuerza'' and step = ''sumar'' and value = 3 and not is_hidden'), 1::bigint,
  'lo nuevo entra, y el «oculto» que mandó se ignora');
select is(pg_temp.stored('target = ''vida_max'''), 0::bigint, 'lo que no mandó, se quitó');
select throws_ok($$ select public.set_effect_lines('item', pg_temp.item('Anillo'),
  '[{"target": "corrupcion", "step": "sumar", "value": 1}]') $$, '22023', null,
  'no puede apuntar a un campo que no ve');
select throws_ok(format($$ select public.set_effect_line_hidden(%L, true) $$,
  (select (l ->> 'id')::uuid from jsonb_array_elements(pg_temp.lines()) l where l ->> 'id' is not null limit 1)),
  '42501', null, 'Ana no oculta ni muestra renglones');

-- Validaciones
select throws_ok($$ select public.set_effect_lines('item', pg_temp.item('Anillo'), '[{"target": "nada", "step": "sumar", "value": 1}]') $$,
  '22023', null, 'un objetivo que no existe');
select throws_ok($$ select public.set_effect_lines('item', pg_temp.item('Anillo'), '[{"target": "cobre", "step": "sumar", "value": 1}]') $$,
  '22023', null, 'una moneda no es un objetivo');
select throws_ok($$ select public.set_effect_lines('item', pg_temp.item('Anillo'), '[{"target": "fuerza", "step": "inventado", "value": 1}]') $$,
  '22023', null, 'un paso que no está en la receta');
select throws_ok($$ select public.set_effect_lines('item', pg_temp.item('Anillo'), '[{"target": "fuerza", "step": "sumar", "value": 1000001}]') $$,
  '22023', null, 'un valor fuera de rango');
select throws_ok(format($$ select public.set_effect_lines('item', pg_temp.item('Anillo'), %L) $$,
  (select jsonb_agg(jsonb_build_object('target', 'fuerza', 'step', 'sumar', 'value', n)) from generate_series(1, 21) n)::text),
  '22023', null, '21 renglones son demasiados');

-- Un estado de la ficha: la dueña le suma un renglón (está apagado)
select lives_ok($$ select public.set_effect_lines('status', pg_temp.field('envenenado'),
  '[{"target": "fuerza", "step": "sumar", "value": -2}]') $$, 'Ana suma un renglón a su estado Envenenado');
select is(pg_temp.line_count('@.sourceKind == "status" && @.active == false'), 1::bigint, 'que se ve apagado mientras el estado no esté prendido');

-- ── Bruno, un compañero ───────────────────────────────────────────────
select pg_temp.as_bruno();
select is(public.get_sheet_effects(pg_temp.lyra()), null, 'Bruno no recibe nada si ningún módulo es público');
select throws_ok($$ select public.set_effect_lines('item', pg_temp.item('Anillo'), '[]') $$,
  '42501', null, 'ni escribe en la ficha de Lyra');
select pg_temp.as_admin();
update public.sheet_modules set is_public = true where sheet_id = pg_temp.lyra() and key = 'atributos';
select pg_temp.as_bruno();
select is(pg_temp.line_count(), 2::bigint,
  'con «Atributos» público recibe lo activo de ese módulo: lo oculto por el GM y lo de Ana, sin el estado apagado');
select is(pg_temp.line_count('@.id == null && @.sourceName == null && @.hidden == false'), 2::bigint, 'todo anónimo, sin saber qué es oculto');
select is(jsonb_array_length(public.get_sheet_effects(pg_temp.lyra()) -> 'temps'), 0, 'y sin efectos temporales');

-- ── Un campo oculto de estado, con efectos en su configuración ────────
select pg_temp.as_admin();
insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, config, value, origin, is_hidden, position)
select s.world_id, s.id, s.page_id, m.id, 'maldito', 'Maldito', 'status', '{"effects": [{"target": "fuerza", "step": "sumar", "value": 1}]}', '{"on": true}', 'template', true, 'z2'
from public.character_sheets s join public.sheet_modules m on m.sheet_id = s.id and m.key = 'estados'
where s.id = pg_temp.lyra();
select pg_temp.as_ana();
select is(pg_temp.line_count('@.id == null && @.target == "fuerza" && @.value == 1'), 1::bigint,
  'los efectos de un estado oculto llegan a Ana anónimos: el número tiene que cuadrar');
select throws_ok($$ select public.set_effect_lines('status', pg_temp.field('maldito'), '[]') $$, '42501', null,
  'pero no puede escribir en un estado que no ve');

-- ── «Ver como» no escribe ─────────────────────────────────────────────
select pg_temp.as_gm();
select public.apply_view_as(pg_temp.world(), 'f1000000-0000-0000-0000-000000000000');
select throws_ok($$ select public.set_effect_lines('item', pg_temp.item('Anillo'), '[]') $$, '42501', null, '«Ver como» no escribe');
select public.apply_view_as(pg_temp.world(), null);

-- ── El catálogo ───────────────────────────────────────────────────────
select public.create_catalog_item(pg_temp.world(), 'Poción');
select public.set_catalog_item_public(pg_temp.catalog('Poción'), true);
select public.create_catalog_item(pg_temp.world(), 'Espada secreta');
select public.set_effect_lines('catalog', pg_temp.catalog('Poción'),
  '[{"target": "vida_max", "step": "sumar", "value": 5}, {"target": "fuerza", "step": "sumar", "value": 1, "hidden": true}]');
select public.set_effect_lines('catalog', pg_temp.catalog('Espada secreta'), '[{"target": "dano", "step": "sumar", "value": 3}]');
select is((select count(*) from jsonb_object_keys(public.get_catalog_effect_lines(pg_temp.world()))), 2::bigint,
  'el GM recibe los renglones de los dos objetos del catálogo');
select pg_temp.as_ana();
select is(public.get_catalog_effect_lines(pg_temp.world()) -> pg_temp.catalog('Poción')::text -> 0 ->> 'target', 'vida_max',
  'Ana recibe el renglón visible de la Poción pública');
select is(jsonb_array_length(public.get_catalog_effect_lines(pg_temp.world()) -> pg_temp.catalog('Poción')::text), 1,
  'pero no el oculto');
select ok(not (public.get_catalog_effect_lines(pg_temp.world()) ? pg_temp.catalog('Espada secreta')::text),
  'ni nada de un objeto privado');
select throws_ok($$ select public.set_effect_lines('catalog', pg_temp.catalog('Poción'), '[]') $$, '42501', null,
  'solo el GM escribe en el catálogo');
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is(public.get_catalog_effect_lines(pg_temp.world()), '{}'::jsonb, 'alguien de afuera no recibe nada');

select * from finish();
rollback;
