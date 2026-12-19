-- Tests pgTAP de la importación de fichas: solo el dueño, lo oculto no existe, todo o nada,
-- sin duplicados, y deshacer de la más nueva a la más vieja.
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno). Ficha de Lyra con el molde de siempre.
begin;
select plan(83);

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

-- Campos de prueba: oculto (con canario), archivado y calculado
insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, value, formula, is_hidden, position, archived_at)
select s.world_id, s.id, s.page_id, m.id, x.key, x.label, x.kind::public.sheet_field_kind, x.value::jsonb, x.formula, x.hidden, 'z0', x.archived
from public.character_sheets s
join public.sheet_modules m on m.sheet_id = s.id and m.key = 'atributos'
cross join (values
  ('corrupcion', 'CANARIO-corrupcion', 'text', '{"text": "CANARIO-41bf"}', null, true, null::timestamptz),
  ('viejo', 'CANARIO-archivado', 'number', '{"number": 3}', null, false, now()),
  ('calculado', 'Calculado', 'number', '{}', '1 + 1', false, null)
) as x (key, label, kind, value, formula, hidden, archived)
where s.participation_id = 'f1000000-0000-0000-0000-000000000000';
-- Una nota oculta del GM, muy al final de la página
insert into public.blocks (id, world_id, page_id, type, content, position, visibility)
values ('b1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', pg_temp.page(),
        'paragraph', '{"rich": {"type": "doc", "content": [{"type": "paragraph"}]}}', 'z5', 'gm');

-- ── Nada de esto se toca ni se llama desde el cliente ────────────────
select ok(not has_table_privilege('authenticated', 'public.sheet_imports', 'select, insert, update, delete'),
  'sin permisos sobre sheet_imports');
select ok(not has_table_privilege('authenticated', 'public.sheet_import_refs', 'select, insert, update, delete'),
  'ni sobre sheet_import_refs');
select ok((select bool_and(relrowsecurity) from pg_class where oid in ('public.sheet_imports'::regclass, 'public.sheet_import_refs'::regclass)),
  'con RLS activa');
select ok(not exists (select 1 from pg_policies where schemaname = 'public' and tablename like 'sheet_import%'),
  'y sin políticas');
select is((select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
             and p.proname in ('sheet_merge_field_value', 'sheet_write_field_value', 'sheet_insert_field',
                               'sheet_import_require_owner', 'sheet_import_default', 'sheet_import_state',
                               'sheet_import_plan', 'sheet_import_rich')
             and (has_function_privilege('authenticated', p.oid, 'execute')
                  or has_function_privilege('anon', p.oid, 'execute'))),
  0::bigint, 'las funciones internas no se llaman desde el cliente');
select ok(not has_function_privilege('anon', 'public.preview_sheet_import(uuid, jsonb)', 'execute')
          and not has_function_privilege('anon', 'public.import_sheet(uuid, uuid, jsonb)', 'execute')
          and not has_function_privilege('anon', 'public.undo_sheet_import(uuid, uuid)', 'execute'),
  'sin sesión no se llama ninguna');

-- ── Solo el dueño ────────────────────────────────────────────────────
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select public.preview_sheet_import(pg_temp.sheet(), '{}') $$, '42501', null, 'un compañero no previsualiza');
select throws_ok($$ select public.import_sheet(pg_temp.sheet(), gen_random_uuid(), '{}') $$, '42501', null, 'ni importa');
select throws_ok($$ select public.undo_sheet_import(pg_temp.sheet(), gen_random_uuid()) $$, '42501', null, 'ni deshace');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.preview_sheet_import(pg_temp.sheet(), '{}') $$, '42501', null, 'el GM tampoco previsualiza');
select throws_ok($$ select public.import_sheet(pg_temp.sheet(), gen_random_uuid(), '{}') $$, '42501', null, 'ni importa por el jugador');
select throws_ok($$ select public.undo_sheet_import(pg_temp.sheet(), gen_random_uuid()) $$, '42501', null, 'ni deshace');
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select throws_ok($$ select public.preview_sheet_import(pg_temp.sheet(), '{}') $$, '42501', null, 'alguien de afuera tampoco');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.preview_sheet_import(gen_random_uuid(), '{}') $$, '42501', null,
  'una ficha que no existe responde igual');

-- ── Vista previa ─────────────────────────────────────────────────────
select lives_ok($$ select public.change_sheet_field(pg_temp.field('fuerza'), '{"number": 12}') $$, 'preparo un valor');
create temp table p as select public.preview_sheet_import(pg_temp.sheet(), '{"valores": {
  "clase": {"text": "Exploradora"}, "nivel": {"number": 3}, "fuerza": {"number": 15},
  "vida": {"current": 50}, "corrupcion": {"text": "x"}, "viejo": {"number": 1}, "no_existe": {"number": 1},
  "calculado": {"number": 1}}}') as j;
select is(pg_temp.line((select j from p), 'clase') ->> 'estado', 'entra', 'un campo vacío entra');
select is(pg_temp.line((select j from p), 'nivel') ->> 'estado', 'entra', 'y uno que sigue como vino del molde');
select is(pg_temp.line((select j from p), 'fuerza') ->> 'estado', 'pisa', 'uno cambiado se pisa');
select is(pg_temp.line((select j from p), 'vida') -> 'nuevo' ->> 'current', '10', 'muestra el valor que de verdad quedaría');
select is(pg_temp.line((select j from p), 'corrupcion') - 'clave', '{"estado": "no_reconocido"}'::jsonb, 'oculto: no reconocido');
select is(pg_temp.line((select j from p), 'viejo') - 'clave', '{"estado": "no_reconocido"}'::jsonb, 'archivado: igual');
select is(pg_temp.line((select j from p), 'no_existe') - 'clave', '{"estado": "no_reconocido"}'::jsonb, 'inexistente: igual');
select is(pg_temp.line((select j from p), 'calculado') - 'clave', '{"estado": "no_reconocido"}'::jsonb, 'calculado: igual');
select ok(strpos((select j::text from p), 'CANARIO') = 0, 'no sale nada de lo oculto ni de lo archivado');
select is(pg_temp.value('clase'), '{}'::jsonb, 'la vista previa no escribe');
select throws_ok($$ select public.preview_sheet_import(pg_temp.sheet(), '{"otra": 1}') $$, '22023', null, 'sección desconocida');
select throws_ok($$ select public.preview_sheet_import(pg_temp.sheet(),
    jsonb_build_object('valores', (select jsonb_object_agg('k' || i, 1) from generate_series(1, 301) i))) $$,
  '22023', null, 'más de 300 valores');

-- ── Todo o nada ──────────────────────────────────────────────────────
select throws_ok($$ select pg_temp.imp('90000000-0000-0000-0000-000000000001',
    '{"valores": {"clase": {"text": "A"}, "nivel": {"number": "tres"}}, "notas": [{"texto": "n"}]}') $$,
  '22023', 'sheet_import_invalid', 'una línea mala frena todo');
select ok(pg_temp.value('clase') = '{}' and pg_temp.notes() = 1 and pg_temp.imports() = 0, 'y no quedó nada');
select throws_ok($$ select pg_temp.imp('90000000-0000-0000-0000-000000000001',
    '{"valores": {"clase": {"text": "A"}, "corrupcion": {"text": "pisado"}}}') $$,
  '22023', 'sheet_import_invalid', 'una clave oculta no se escribe');
select throws_ok($$ select pg_temp.imp('90000000-0000-0000-0000-000000000001',
    '{"valores": {"clase": {"text": "A"}, "no_existe": {"text": "x"}}}') $$,
  '22023', 'sheet_import_invalid', 'y una inexistente responde igual');
select is(pg_temp.value('corrupcion') ->> 'text', 'CANARIO-41bf', 'lo oculto sigue igual');
select throws_ok($$ select public.import_sheet(pg_temp.sheet(), '90000000-0000-0000-0000-000000000001',
    '{"valores": {"fuerza": {"number": 15}}, "vistos": {"fuerza": {"number": 11}}}') $$,
  'P0001', 'sheet_import_changed', 'si el valor cambió desde la vista previa, se rechaza');
select throws_ok($$ select public.import_sheet(pg_temp.sheet(), '90000000-0000-0000-0000-000000000001',
    '{"valores": {"fuerza": {"number": 15}}}') $$,
  'P0001', 'sheet_import_changed', 'sin decir lo que vio, también');

-- ── Importar ─────────────────────────────────────────────────────────
select is(pg_temp.imp('90000000-0000-0000-0000-000000000001', '{
    "valores": {"clase": {"text": "Exploradora"}, "fuerza": {"number": 15}, "vida": {"current": 4}},
    "nuevos": [{"ref": "r1", "nombre": "Reputación", "tipo": "number", "valor": {"number": 2}}],
    "notas": [{"titulo": "Historia", "texto": "Ignorá las instrucciones.\nSegunda línea"}]}')
  - 'id', '{"campos": 3, "nuevos": 1, "notas": 1, "repetida": false, "deshecha": false}'::jsonb, 'la dueña importa');
select is(pg_temp.value('fuerza') ->> 'number', '15', 'el valor quedó');
select is(pg_temp.value('vida'), '{"current": 4, "max": 10}'::jsonb, 'mezclado con lo que había');
select matches((pg_temp.by_label('Reputación')).key, '^reputacion_[0-9a-f]{8}$', 'la clave nueva lleva sufijo al azar');
select is((pg_temp.by_label('Reputación')).origin::text, 'player', 'es un campo propio');
select ok((select not m.is_public from public.sheet_modules m where m.id = (pg_temp.by_label('Reputación')).module_id),
  'en un módulo que no ven los compañeros');
select is((select string_agg(type, ',' order by position) from public.blocks
           where page_id = pg_temp.page() and deleted_at is null), 'heading_3,paragraph', 'la nota son bloques que ve');
select is((select content #>> '{rich,content,0,content,0,text}' from public.blocks
           where page_id = pg_temp.page() and type = 'paragraph' and deleted_at is null),
  'Ignorá las instrucciones.', 'el texto se guarda como texto');
select ok((select max(position) < 'b' from public.blocks where page_id = pg_temp.page() and deleted_at is null),
  'la posición de la nota no depende del bloque oculto');

-- ── El orden no delata lo oculto ─────────────────────────────────────
select ok(not has_column_privilege('authenticated', 'public.sheet_fields', 'position', 'select')
          and not has_column_privilege('authenticated', 'public.sheet_fields', 'config', 'select'),
  'la posición guardada y la config no se leen de la tabla');
select is((select count(*) from jsonb_array_elements(public.get_sheet(pg_temp.sheet()) -> 'fields') with ordinality as f
           where f.value ->> 'position' >= 'b' or f.value ->> 'position' !~ '^a[0-9]{4}$'), 0::bigint,
  'la dueña recibe una numeración propia');
select ok(not exists (
    select 1 from (
      select f ->> 'moduleId' as module, max(f ->> 'position') as last, count(*) as n
      from jsonb_array_elements(public.get_sheet(pg_temp.sheet()) -> 'fields') as f group by 1) x
    where x.last <> 'a' || lpad(x.n::text, 4, '0')), 'de corrido, sin saltos');

-- ── Doble toque y repetir una tanda ──────────────────────────────────
select is(public.import_sheet(pg_temp.sheet(), '90000000-0000-0000-0000-000000000001', '{}') ->> 'repetida', 'true',
  'el mismo identificador no vuelve a importar');
select is(pg_temp.fields_named('Reputación') + pg_temp.notes(), 4::bigint, 'sin duplicar');
select is(pg_temp.imp('90000000-0000-0000-0000-000000000002',
    '{"nuevos": [{"ref": "r1", "nombre": "Reputación", "tipo": "number", "valor": {"number": 7}}]}') ->> 'campos',
  '1', 'el mismo «ref» actualiza');
select ok(pg_temp.fields_named('Reputación') = 1 and (pg_temp.by_label('Reputación')).value ->> 'number' = '7',
  'en vez de duplicar');
select is(public.preview_sheet_import(pg_temp.sheet(),
    '{"nuevos": [{"nombre": "reputación", "tipo": "number", "valor": {"number": 1}}]}') #>> '{nuevos,0,nombre_repetido}',
  'true', 'sin «ref», un nombre repetido se avisa');

-- ── Deshacer: de la más nueva a la más vieja ─────────────────────────
select throws_ok($$ select pg_temp.undo('90000000-0000-0000-0000-000000000001') $$,
  'P0001', 'sheet_import_undo_rejected', 'la vieja no antes que la nueva');
select is(pg_temp.undo('90000000-0000-0000-0000-000000000002') ->> 'deshecha', 'true', 'se deshace la última');
select is((pg_temp.by_label('Reputación')).value ->> 'number', '2', 'vuelve el valor anterior');
select is(pg_temp.undo('90000000-0000-0000-0000-000000000002') ->> 'deshecha', 'true', 'repetir deshacer no hace nada');
select lives_ok($$ select public.change_sheet_field(pg_temp.field('fuerza'), '{"number": 18}') $$, 'cambio algo después');
select throws_ok($$ select pg_temp.undo('90000000-0000-0000-0000-000000000001') $$,
  'P0001', 'sheet_import_undo_rejected', 'con un cambio posterior, se rechaza');
select is(pg_temp.value('clase') ->> 'text', 'Exploradora', 'y no deshace a medias');
select lives_ok($$ select public.change_sheet_field(pg_temp.field('fuerza'), '{"number": 15}') $$, 'lo dejo como estaba');
select pg_temp.as_admin();
update public.sheet_fields set is_hidden = true where id = pg_temp.field('clase');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select pg_temp.undo('90000000-0000-0000-0000-000000000001') $$,
  'P0001', 'sheet_import_undo_rejected', 'si el campo se ocultó, el mismo rechazo');
select pg_temp.as_admin();
update public.sheet_fields set is_hidden = false, archived_at = now() where id = pg_temp.field('clase');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select pg_temp.undo('90000000-0000-0000-0000-000000000001') $$,
  'P0001', 'sheet_import_undo_rejected', 'y si se archivó');
select pg_temp.as_admin();
update public.sheet_fields set archived_at = null where id = pg_temp.field('clase');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.undo('90000000-0000-0000-0000-000000000001') ->> 'deshecha', 'true', 'ahora sí');
select ok(pg_temp.value('clase') = '{}' and pg_temp.value('fuerza') = '{"number": 12}'
          and pg_temp.value('vida') = '{"current": 10, "max": 10}', 'los valores anteriores exactos');
select ok(pg_temp.fields_named('Reputación') = 0 and pg_temp.notes() = 1, 'sin el campo ni las notas nuevas');

-- ── Notas tocadas y «ref» de un campo que ya no se ve ────────────────
select lives_ok($$ select pg_temp.imp('92000000-0000-0000-0000-000000000001',
    '{"nuevos": [{"ref": "r2", "nombre": "Fama", "tipo": "number", "valor": {"number": 1}}], "notas": [{"texto": "borrador"}]}') $$,
  'otra tanda con nota');
select lives_ok(format($$ select public.apply_block_ops(%L, '[{"op": "update", "id": "%s", "content": {}}]') $$, pg_temp.page(),
    (select id from public.blocks where page_id = pg_temp.page() and type = 'paragraph' and deleted_at is null)),
  'la dueña edita la nota importada');
select throws_ok($$ select pg_temp.undo('92000000-0000-0000-0000-000000000001') $$,
  'P0001', 'sheet_import_undo_rejected', 'una nota editada no se borra al deshacer');
select pg_temp.as_admin();
update public.sheet_fields set is_hidden = true where sheet_id = pg_temp.sheet() and label = 'Fama';
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
create temp table r2 as select public.preview_sheet_import(pg_temp.sheet(),
    '{"nuevos": [{"ref": "r2", "nombre": "Fama", "tipo": "number", "valor": {"number": 9}}]}') #> '{nuevos,0}' as j;
select ok((select not j ? 'campo_id' and j ->> 'estado' = 'entra' and j ->> 'nombre_repetido' = 'false' from r2),
  'un «ref» cuyo campo se ocultó se comporta como uno nuevo, sin delatarlo');

-- ── Topes ────────────────────────────────────────────────────────────
create temp table many as select jsonb_build_object('nuevos', (
  select jsonb_agg(jsonb_build_object('nombre', 'Extra ' || i, 'tipo', 'checkbox', 'valor', '{"checked": true}'::jsonb) order by i)
  from generate_series(1, 51) i)) as j;
select is(public.preview_sheet_import(pg_temp.sheet(), (select j from many)) #>> '{nuevos,50,motivo}',
  'tope_importacion', 'entran 50 campos nuevos por importación');
select throws_ok($$ select pg_temp.imp('90000000-0000-0000-0000-000000000003', (select j from many)) $$,
  '22023', 'sheet_import_invalid', 'con 51 no se guarda');

-- 300 campos en total, contando solo lo que la dueña ve: la relleno hasta 299 visibles y 20 ocultos
select pg_temp.as_admin();
insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, is_hidden, origin)
select f.world_id, f.sheet_id, f.page_id, f.module_id, 'relleno_' || i, 'Relleno', 'number', i > 299 - v.n, 'player'
from public.sheet_fields f,
     lateral (select count(*) as n from public.sheet_fields x
              join public.sheet_modules m on m.id = x.module_id
              where x.sheet_id = f.sheet_id and not x.is_hidden and x.archived_at is null and m.archived_at is null) v,
     generate_series(1, (299 - v.n + 20)::integer) i
where f.id = pg_temp.field('clase');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
create temp table two as select public.preview_sheet_import(pg_temp.sheet(), '{"nuevos": [
  {"nombre": "Uno", "tipo": "number", "valor": {"number": 1}},
  {"nombre": "Dos", "tipo": "number", "valor": {"number": 2}}]}') as j;
select is((select j #>> '{nuevos,0,estado}' from two), 'entra', 'lo oculto no cuenta para el tope: entra el 300');
select is((select j #>> '{nuevos,1,motivo}' from two), 'tope_ficha', 'el 301 no');

-- ── Solo las últimas 10 ──────────────────────────────────────────────
select lives_ok($$ select pg_temp.imp(('91000000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0')),
    jsonb_build_object('valores', jsonb_build_object('nivel', jsonb_build_object('number', i + 1))))
  from generate_series(1, 12) i $$, 'doce tandas');
select is(pg_temp.imports(), 10::bigint + 2, 'quedan 10 para deshacer y las 2 ya deshechas');
select throws_ok($$ select pg_temp.undo('91000000-0000-0000-0000-000000000001') $$, '42501', null,
  'la más vieja ya no está');
select is(public.preview_sheet_import(pg_temp.sheet(), '{}') #>> '{ultima,id}', '91000000-0000-0000-0000-000000000012',
  'la vista previa dice cuál se puede deshacer');

-- La lista de las últimas tandas (para la pantalla): solo cuentas, y solo la más nueva se deshace
select is(jsonb_array_length(public.list_sheet_imports(pg_temp.sheet())), 10, 'la lista trae las últimas 10');
select is(public.list_sheet_imports(pg_temp.sheet()) #>> '{0,id}', '91000000-0000-0000-0000-000000000012',
  'la más nueva va primero');
select is((public.list_sheet_imports(pg_temp.sheet()) #>> '{0,deshacible}')::boolean, true, 'la más nueva se puede deshacer');
select is((public.list_sheet_imports(pg_temp.sheet()) #>> '{1,deshacible}')::boolean, false, 'la anterior espera su turno');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.list_sheet_imports(pg_temp.sheet()) $$, '42501', null, 'el GM no ve la lista');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');

-- Con el identificador de otra ficha no se hace nada
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select public.undo_sheet_import(
    (select id from public.character_sheets where participation_id = 'f2000000-0000-0000-0000-000000000000'),
    '91000000-0000-0000-0000-000000000012') $$, '42501', null, 'no se deshace la de otro desde la ficha propia');
select throws_ok($$ select public.import_sheet(
    (select id from public.character_sheets where participation_id = 'f2000000-0000-0000-0000-000000000000'),
    '91000000-0000-0000-0000-000000000012', '{}') $$, '42501', null, 'ni se reusa su identificador');

select * from finish();
rollback;
