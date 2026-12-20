-- Tests pgTAP de la sección `objetos` de la importación de fichas: nacen en el inventario con las reglas
-- de siempre (el espacio que no alcanza no se salta), el cuerpo es una página de solo texto, repetir el
-- `ref` actualiza y no duplica, y deshacer deja todo como estaba.
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno). Ficha de Lyra con el molde de siempre.
begin;
select plan(57);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'otro@test.local', '{"full_name": "Otro"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.sheet() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.page() returns uuid language sql security definer as $$
  select page_id from public.character_sheets where id = pg_temp.sheet();
$$;
create function pg_temp.field(p_key text) returns uuid language sql security definer as $$
  select id from public.sheet_fields where sheet_id = pg_temp.sheet() and key = p_key;
$$;
create function pg_temp.value(p_key text) returns jsonb language sql security definer as $$
  select value from public.sheet_fields where id = pg_temp.field(p_key);
$$;
create function pg_temp.by_label(p_label text) returns public.sheet_fields language sql security definer as $$
  select * from public.sheet_fields where sheet_id = pg_temp.sheet() and label = p_label order by created_at limit 1;
$$;
create function pg_temp.fields_named(p_label text) returns bigint language sql security definer as $$
  select count(*) from public.sheet_fields where sheet_id = pg_temp.sheet() and label = p_label;
$$;
create function pg_temp.field_count() returns bigint language sql security definer as $$
  select count(*) from public.sheet_fields where sheet_id = pg_temp.sheet();
$$;
create function pg_temp.notes() returns bigint language sql security definer as $$
  select count(*) from public.blocks where page_id = pg_temp.page() and deleted_at is null;
$$;
create function pg_temp.imports() returns bigint language sql security definer as $$
  select count(*) from public.sheet_imports where sheet_id = pg_temp.sheet();
$$;
-- La línea de una clave en la vista previa
create function pg_temp.line(p_plan jsonb, p_key text) returns jsonb language sql as $$
  select l from jsonb_array_elements(p_plan -> 'valores') as l where l ->> 'clave' = p_key;
$$;
-- El payload con «vistos» tomado de lo que hoy muestra la vista previa (como hará la pantalla)
create function pg_temp.seen(p_data jsonb) returns jsonb language sql as $$
  select p_data || jsonb_build_object('vistos', coalesce((
    select jsonb_object_agg(l ->> 'clave', l -> 'actual')
    from public.preview_sheet_import(pg_temp.sheet(), p_data) as p,
         jsonb_array_elements((p -> 'valores') || (p -> 'nuevos')) as l
    where l ? 'campo_id'), '{}'));
$$;
create function pg_temp.imp(p_id text, p_data jsonb) returns jsonb language sql as $$
  select public.import_sheet(pg_temp.sheet(), p_id::uuid, pg_temp.seen(p_data));
$$;
create function pg_temp.undo(p_id text) returns jsonb language sql as $$
  select public.undo_sheet_import(pg_temp.sheet(), p_id::uuid);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-import', '11111111-1111-1111-1111-111111111111');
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


-- Un espacio de equipo de 2 y un tipo de objeto "viejo" en las listas del mundo
insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, value, position)
select s.world_id, s.id, s.page_id, m.id, 'manos', 'Manos', 'slot', '{"capacity": 2}', 'z0'
from public.character_sheets s join public.sheet_modules m on m.sheet_id = s.id and m.key = 'objetos'
where s.participation_id = 'f1000000-0000-0000-0000-000000000000';
update public.sheet_templates t set definition = jsonb_set(t.definition, '{itemOptions}',
  '{"types": ["Arma", "Poli"], "rarities": ["Raro", "Común"]}')
where t.id = (select template_id from public.character_sheets where id = pg_temp.sheet());

create function pg_temp.items() returns bigint language sql security definer as $$
  select count(*) from public.sheet_items where sheet_id = pg_temp.sheet() and deleted_at is null;
$$;
create function pg_temp.refs() returns bigint language sql security definer as $$
  select count(*) from public.sheet_import_refs where sheet_id = pg_temp.sheet() and tipo = 'objeto';
$$;
create function pg_temp.run(p_sql text) returns void language plpgsql security definer as $$
begin execute p_sql; end;
$$;
create function pg_temp.count_of(p_sql text) returns bigint language plpgsql security definer as $$
declare v bigint; begin execute p_sql into v; return v; end;
$$;
create function pg_temp.item(p_name text) returns public.sheet_items language sql security definer as $$
  select * from public.sheet_items where sheet_id = pg_temp.sheet() and name = p_name and deleted_at is null limit 1;
$$;
create function pg_temp.oline(p_plan jsonb, p_ref text) returns jsonb language sql as $$
  select l from jsonb_array_elements(p_plan -> 'objetos') as l where l ->> 'ref' = p_ref;
$$;
-- «vistos» de campos y de objetos, tomados de la vista previa (como hace la pantalla)
create function pg_temp.seen_o(p_data jsonb) returns jsonb language sql as $$
  select p_data || jsonb_build_object('vistos', (pg_temp.seen(p_data) -> 'vistos') || coalesce((
    select jsonb_object_agg('objeto:' || (l ->> 'ref'), l -> 'actual')
    from public.preview_sheet_import(pg_temp.sheet(), p_data) as p, jsonb_array_elements(p -> 'objetos') as l
    where l ? 'item_id'), '{}'));
$$;
create function pg_temp.imp_o(p_id text, p_data jsonb) returns jsonb language sql as $$
  select public.import_sheet(pg_temp.sheet(), p_id::uuid, pg_temp.seen_o(p_data));
$$;

select ok(exists (select 1 from public.sheet_modules where sheet_id = pg_temp.sheet() and key = 'objetos' and archived_at is null),
  'la ficha tiene la tabla de objetos');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');

-- ── Vista previa ─────────────────────────────────────────────────────
create temp table p as select public.preview_sheet_import(pg_temp.sheet(), '{"objetos": [
  {"ref": "daga", "nombre": "Daga de ejemplo", "cantidad": 2, "tipos": ["Poli", "Arma"], "rareza": "Raro",
   "equipado": true, "usos": 5, "efectos": "Corta; +1 al ataque", "espacio": "manos", "costo_espacio": 1,
   "cuerpo": "Primer párrafo.\n\nSegundo párrafo.", "habilidades": ["golpe"]},
  {"ref": "escudo", "nombre": "Escudo", "equipado": true, "espacio": "manos", "costo_espacio": 1},
  {"ref": "arco", "nombre": "Arco", "equipado": true, "espacio": "manos", "costo_espacio": 1},
  {"ref": "anillo", "nombre": "Anillo", "equipado": true, "espacio": "dedos"},
  {"ref": "rareza_rara", "nombre": "Raro de verdad", "tipos": ["Mágico"], "rareza": "Mítico"},
  {"ref": "daga", "nombre": "Repetida"},
  {"nombre": "Sin ref"},
  {"ref": "malo", "nombre": "Malo", "cantidad": 2000000},
  {"ref": "extra", "nombre": "Con clave de más", "poder": 9}]}') as j;
select is(pg_temp.oline((select j from p), 'daga') ->> 'estado', 'entra', 'un objeto nuevo entra');
select is(pg_temp.oline((select j from p), 'daga') -> 'nuevo' ->> 'cantidad', '2', 'con la cantidad que trae');
select is(pg_temp.oline((select j from p), 'escudo') -> 'nuevo' ->> 'cantidad', '1', 'sin cantidad, 1');
select is((pg_temp.oline((select j from p), 'daga') -> 'nuevo' ->> 'equipado')::boolean, true, 'cabe en el espacio: equipado');
select is((pg_temp.oline((select j from p), 'escudo') -> 'nuevo' ->> 'equipado')::boolean, true, 'el segundo también');
select is((pg_temp.oline((select j from p), 'arco') -> 'nuevo' ->> 'equipado')::boolean, false, 'el tercero ya no cabe: sin equipar');
select ok(pg_temp.oline((select j from p), 'arco') -> 'avisos' ? 'espacio_lleno', 'y avisa que el espacio está lleno');
select ok(pg_temp.oline((select j from p), 'anillo') -> 'avisos' ? 'espacio_no_existe', 'un espacio que no existe: avisa');
select is((pg_temp.oline((select j from p), 'anillo') -> 'nuevo' ->> 'equipado')::boolean, false, 'y no se equipa');
select ok(pg_temp.oline((select j from p), 'rareza_rara') -> 'avisos' ? 'tipo_fuera_de_lista'
          and pg_temp.oline((select j from p), 'rareza_rara') -> 'avisos' ? 'rareza_fuera_de_lista',
  'un tipo y una rareza fuera de las listas del mundo se avisan, pero entran');
select is(pg_temp.oline((select j from p), 'rareza_rara') ->> 'estado', 'entra', 'y entran como texto');
select is((select count(*) from jsonb_array_elements((select j from p) -> 'objetos') l where l ->> 'ref' = 'daga'), 2::bigint,
  'dos líneas con el ref repetido');
select is((select l ->> 'motivo' from jsonb_array_elements((select j from p) -> 'objetos') l where l ->> 'nombre' = 'Repetida'),
  'ref_repetido', 'la segunda queda para revisar');
select is((select l ->> 'motivo' from jsonb_array_elements((select j from p) -> 'objetos') l where l ->> 'nombre' is null and l ->> 'indice' = '6'),
  'formato', 'sin ref: para revisar');
select is((select l ->> 'motivo' from jsonb_array_elements((select j from p) -> 'objetos') l where l ->> 'indice' = '7'),
  'formato', 'un tope pasado: para revisar');
select is((select l ->> 'motivo' from jsonb_array_elements((select j from p) -> 'objetos') l where l ->> 'indice' = '8'),
  'formato', 'una clave de más: para revisar');
select is(pg_temp.items(), 0::bigint, 'la vista previa no escribe nada');
select throws_ok($$ select public.import_sheet(pg_temp.sheet(), gen_random_uuid(),
  '{"objetos": [{"ref": "x", "nombre": "X"}, {"nombre": "Sin ref"}]}') $$, '22023', null,
  'todo o nada: una línea para revisar frena el guardado');
select is(pg_temp.items(), 0::bigint, 'y no se guardó ninguno');

-- ── Importar ─────────────────────────────────────────────────────────
select lives_ok($$ select pg_temp.imp_o('c1000000-0000-0000-0000-000000000001', '{"objetos": [
  {"ref": "daga", "nombre": "Daga de ejemplo", "cantidad": 2, "tipos": ["Poli", "Arma"], "rareza": "Raro",
   "equipado": true, "usos": 5, "efectos": "Corta; +1 al ataque", "espacio": "manos", "costo_espacio": 1,
   "cuerpo": "Primer párrafo.\n\nSegundo párrafo.", "habilidades": ["golpe"]},
  {"ref": "escudo", "nombre": "Escudo", "equipado": true, "espacio": "manos", "costo_espacio": 1},
  {"ref": "arco", "nombre": "Arco", "equipado": true, "espacio": "manos", "costo_espacio": 1}]}') $$, 'importa tres objetos');
select is(pg_temp.items(), 3::bigint, 'nacen tres');
select is((pg_temp.item('Daga de ejemplo')).types, array['Poli', 'Arma'], 'con sus tipos');
select is((pg_temp.item('Daga de ejemplo')).rarity, 'Raro', 'su rareza');
select is((pg_temp.item('Daga de ejemplo')).uses, 5, 'sus usos');
select is((pg_temp.item('Daga de ejemplo')).description, 'Corta; +1 al ataque', 'su efecto corto');
select is((pg_temp.item('Daga de ejemplo')).equipped, true, 'equipada');
select is((pg_temp.item('Arco')).equipped, false, 'el que no cabía, sin equipar');
select is((pg_temp.item('Escudo')).quantity, 1, 'cantidad por defecto: 1');
select is(pg_temp.refs(), 3::bigint,
  'cada uno guarda su ref');
select is(pg_temp.count_of(format($q$ select count(*) from public.pages p join public.sheet_items i on i.page_id = p.id
           where i.id = %L and p.kind = 'item' $q$, (pg_temp.item('Daga de ejemplo')).id)), 1::bigint, 'el cuerpo es una página de objeto');
select is(pg_temp.count_of(format('select count(*) from public.blocks where page_id = %L', (pg_temp.item('Daga de ejemplo')).page_id)), 3::bigint,
  'con dos párrafos y la línea de habilidades');
select is((pg_temp.item('Escudo')).page_id is null, true,
  'sin cuerpo no nace página');
select is(pg_temp.count_of(format($q$ select count(*) from public.pages where id = %L
  and visible_to = array['f1000000-0000-0000-0000-000000000000']::uuid[] $q$, (pg_temp.item('Daga de ejemplo')).page_id)), 1::bigint,
  'la página es de su dueña');

-- ── Repetir: actualiza, no duplica ───────────────────────────────────
create temp table p2 as select public.preview_sheet_import(pg_temp.sheet(), '{"objetos": [
  {"ref": "daga", "nombre": "Daga de ejemplo", "cantidad": 2, "tipos": ["Poli", "Arma"], "rareza": "Raro",
   "equipado": true, "usos": 5, "efectos": "Corta; +1 al ataque", "espacio": "manos", "costo_espacio": 1},
  {"ref": "escudo", "nombre": "Escudo", "cantidad": 4}]}') as j;
select is(pg_temp.oline((select j from p2), 'daga') ->> 'estado', 'igual', 'lo mismo: sin cambios');
select is(pg_temp.oline((select j from p2), 'escudo') ->> 'estado', 'pisa', 'una cantidad distinta se pisa');
select is(pg_temp.oline((select j from p2), 'escudo') -> 'actual' ->> 'cantidad', '1', 'mostrando lo de ahora');
select is(pg_temp.oline((select j from p2), 'escudo') -> 'nuevo' ->> 'rareza', null, 'lo que no trae queda como estaba');
select is(coalesce((public.import_sheet(pg_temp.sheet(), 'c1000000-0000-0000-0000-000000000002',
  pg_temp.seen_o('{"objetos": [{"ref": "daga", "nombre": "Daga de ejemplo", "cantidad": 2, "tipos": ["Poli", "Arma"],
  "rareza": "Raro", "equipado": true, "usos": 5, "efectos": "Corta; +1 al ataque", "espacio": "manos", "costo_espacio": 1}]}')) ->> 'objetos'), '0'),
  '0', 'importar lo mismo no cambia nada');
select is(pg_temp.imports(), 1::bigint, 'y no deja nada que deshacer');
select throws_ok($$ select public.import_sheet(pg_temp.sheet(), gen_random_uuid(),
  '{"objetos": [{"ref": "escudo", "nombre": "Escudo", "cantidad": 9}], "vistos": {"objeto:escudo": {"cantidad": 7}}}') $$,
  'P0001', 'sheet_import_changed', 'si el objeto cambió desde la vista previa, se rechaza');
select lives_ok($$ select pg_temp.imp_o('c1000000-0000-0000-0000-000000000003',
  '{"objetos": [{"ref": "escudo", "nombre": "Escudo", "cantidad": 4, "usos": 3}]}') $$, 'actualiza por ref');
select is(pg_temp.items(), 3::bigint, 'sin duplicar');
select is((pg_temp.item('Escudo')).quantity, 4, 'con la cantidad nueva');
select is((pg_temp.item('Escudo')).uses, 3, 'y los usos');
select is((pg_temp.item('Escudo')).equipped, true, 'lo que no trae, igual');

-- ── Deshacer, de la más nueva a la más vieja ─────────────────────────
select throws_ok($$ select pg_temp.undo('c1000000-0000-0000-0000-000000000001') $$, 'P0001', 'sheet_import_undo_rejected',
  'no se deshace la primera antes que la última');
select lives_ok($$ select pg_temp.undo('c1000000-0000-0000-0000-000000000003') $$, 'deshace la actualización');
select is(((pg_temp.item('Escudo')).quantity, (pg_temp.item('Escudo')).uses)::text, '(1,)', 'el objeto vuelve a como estaba');
-- Si la dueña cambió el objeto después, no se deshace
select lives_ok($$ select public.update_sheet_item((pg_temp.item('Arco')).id, '{"quantity": 6}') $$, 'cambio un objeto a mano');
select throws_ok($$ select pg_temp.undo('c1000000-0000-0000-0000-000000000001') $$, 'P0001', 'sheet_import_undo_rejected',
  'un objeto que cambió a mano frena el deshacer');
select lives_ok($$ select public.update_sheet_item((pg_temp.item('Arco')).id, '{"quantity": 1}') $$, 'lo devuelvo');
-- Con un efecto agregado después tampoco
select lives_ok($$ select pg_temp.run(format($q$ insert into public.effect_lines (world_id, item_id, target, step, value)
  select world_id, id, 'fuerza', 'add', 1 from public.sheet_items where id = %L $q$, (pg_temp.item('Daga de ejemplo')).id)) $$, 'agrego un efecto');
select throws_ok($$ select pg_temp.undo('c1000000-0000-0000-0000-000000000001') $$, 'P0001', 'sheet_import_undo_rejected',
  'un objeto con efectos agregados no se deshace');
select lives_ok($$ select pg_temp.run(format('delete from public.effect_lines where item_id = %L', (pg_temp.item('Daga de ejemplo')).id)) $$, 'quito el efecto');
-- Un párrafo editado a mano tampoco
select lives_ok($$ select pg_temp.run(format($q$ update public.blocks set content = '{"rich": {"type": "doc", "content": [{"type": "paragraph"}]}}'
  where id = (select id from public.blocks where page_id = %L order by position limit 1) $q$, (pg_temp.item('Daga de ejemplo')).page_id)) $$,
  'edito un párrafo');
select throws_ok($$ select pg_temp.undo('c1000000-0000-0000-0000-000000000001') $$, 'P0001', 'sheet_import_undo_rejected',
  'una página escrita después no se pierde');

select * from finish();
rollback;
