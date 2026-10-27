-- Tests pgTAP de F2.8: puntos de guardado, historial compactado y restaurar.
begin;
select plan(18);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.op(p_ops text) returns void language sql as $$
  select public.apply_block_ops('b0000000-0000-0000-0000-000000000001', p_ops::jsonb);
$$;
create function pg_temp.texts() returns text language sql as $$
  select coalesce(string_agg(content ->> 'k', ',' order by block_position), '')
  from public.get_page_blocks('b0000000-0000-0000-0000-000000000001');
$$;
create function pg_temp.history() returns jsonb language sql as $$
  select public.get_page_history('b0000000-0000-0000-0000-000000000001');
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id)
  values ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into public.pages (id, world_id, title, visibility)
  values ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Aldric', 'all');
select public.create_save_point('b0000000-0000-0000-0000-000000000001', 'Página creada');

-- ── Autoguardados y "Guardar" ────────────────────────────────────────
select pg_temp.op('[{"op":"insert","id":"00000000-0000-0000-0000-0000000000a1","type":"paragraph","content":{"k":"h"},"position":"a0"}]');
select pg_temp.op('[{"op":"update","id":"00000000-0000-0000-0000-0000000000a1","content":{"k":"ho"}}]');
select pg_temp.op('[{"op":"update","id":"00000000-0000-0000-0000-0000000000a1","content":{"k":"hola"}}]');
select pg_temp.op('[{"op":"insert","id":"00000000-0000-0000-0000-0000000000a2","type":"paragraph","content":{"k":"tmp"},"position":"a1"},
                    {"op":"delete","id":"00000000-0000-0000-0000-0000000000a2"}]');
select ok(public.page_has_unsaved_changes('b0000000-0000-0000-0000-000000000001'), 'hay cambios sin guardar');

select lives_ok($$ select public.create_save_point('b0000000-0000-0000-0000-000000000001', 'Primera versión') $$,
  'el GM guarda un punto con nombre');
select ok(not public.page_has_unsaved_changes('b0000000-0000-0000-0000-000000000001'), 'ya no hay cambios sin guardar');
select is(jsonb_array_length(pg_temp.history()), 2, 'el historial tiene los dos puntos');
select is(pg_temp.history() -> 0 ->> 'label', 'Primera versión', 'el más reciente primero, con su nombre');
select is(
  (select count(*)::int from jsonb_array_elements(pg_temp.history() -> 0 -> 'changes') c where c ->> 'table' = 'blocks'),
  1, 'tres autoguardados del mismo bloque quedan en UN cambio, y lo creado y borrado no cuenta (AUDIT-08)');
select is(pg_temp.history() -> 0 -> 'changes' -> 0 -> 'new' -> 'content' ->> 'k', 'hola',
  'con el último "después"');
select is(pg_temp.history() -> 0 -> 'changes' -> 0 ->> 'op', 'insert', 'y como creación (no existía antes)');

-- ── Restaurar ────────────────────────────────────────────────────────
insert into public.property_definitions (id, world_id, page_id, key, label, type)
  values ('00000000-0000-0000-0000-0000000000d1', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'rango', 'Rango', 'text');
insert into public.page_property_values (world_id, page_id, property_id, value)
  values ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', '{"text":"Rey"}');
select public.create_save_point('b0000000-0000-0000-0000-000000000001', 'Con Infobox');

-- cambios posteriores, sin guardar
select pg_temp.op('[{"op":"update","id":"00000000-0000-0000-0000-0000000000a1","content":{"k":"adios"}},
                    {"op":"insert","id":"00000000-0000-0000-0000-0000000000a3","type":"paragraph","content":{"k":"nuevo"},"position":"a2"}]');
update public.page_property_values set value = '{"text":"Mendigo"}';
update public.pages set title = 'Aldric el Caído' where id = 'b0000000-0000-0000-0000-000000000001';

select lives_ok($$
  select public.restore_save_point(
    (select (h ->> 'id')::uuid from jsonb_array_elements(pg_temp.history()) h where h ->> 'label' = 'Con Infobox'))
$$, 'el GM vuelve a la versión "Con Infobox"');
select is(pg_temp.texts(), 'hola', 'los bloques vuelven a como estaban (el nuevo se va, el texto vuelve)');
select is((select value ->> 'text' from public.page_property_values), 'Rey', 'la Infobox también');
select is((select title from public.pages where id = 'b0000000-0000-0000-0000-000000000001'), 'Aldric', 'y el título');
select is(
  (select string_agg(h ->> 'label', ' | ') from jsonb_array_elements(pg_temp.history()) h),
  'Restaurado: Con Infobox | Antes de restaurar | Con Infobox | Primera versión | Página creada',
  'lo que no estaba guardado quedó en "Antes de restaurar", y la restauración es un punto más');

select lives_ok($$
  select public.restore_save_point(
    (select (h ->> 'id')::uuid from jsonb_array_elements(pg_temp.history()) h where h ->> 'label' = 'Antes de restaurar'))
$$, 'la restauración se puede deshacer');
select is(pg_temp.texts(), 'adios,nuevo', 'volviendo a "Antes de restaurar"');
select public.restore_save_point((pg_temp.history() -> 0 ->> 'id')::uuid);
select is(jsonb_array_length(pg_temp.history()), 6,
  'volver al último punto sin nada pendiente no crea puntos vacíos');

-- un cambio que se deshace a mano antes de restaurar no deja un "Antes de restaurar" vacío
select pg_temp.op('[{"op":"update","id":"00000000-0000-0000-0000-0000000000a1","content":{"k":"x"}}]');
select pg_temp.op('[{"op":"update","id":"00000000-0000-0000-0000-0000000000a1","content":{"k":"adios"}}]');
select public.restore_save_point(
  (select (h ->> 'id')::uuid from jsonb_array_elements(pg_temp.history()) h where h ->> 'label' = 'Primera versión'));
select is(pg_temp.history() -> 1 ->> 'label', 'Restaurado: Antes de restaurar',
  'si lo pendiente se anula al compactar, no queda un punto vacío');

-- ── Solo el GM ───────────────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select pg_temp.history() $$, '42501', null,
  'un jugador no puede ver el historial de una página del mundo (tiene secretos)');

select * from finish();
rollback;
