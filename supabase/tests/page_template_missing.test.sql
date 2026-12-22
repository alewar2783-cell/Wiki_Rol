-- Plantillas de página, etapa 7: agregar los datos que faltan, solo sumar, siempre «solo GM», y deshacer.
begin;
select plan(29);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('55555555-5555-5555-5555-555555555555', 'olga@test.local', '{"full_name": "Olga"}');
create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.tpl() returns uuid language sql security definer as $$
  select id from public.templates where name = 'Pueblo';
$$;
create function pg_temp.page(p_title text) returns uuid language sql security definer as $$
  select id from public.pages where title = p_title;
$$;
create function pg_temp.batch() returns uuid language sql security definer as $$
  select id from public.change_batches where template_id = pg_temp.tpl() order by created_at desc limit 1;
$$;
-- La Infobox de una página: etiqueta, valor y quién lo ve
create function pg_temp.box(p_title text) returns text language sql security definer as $$
  select coalesce(string_agg(d.label || '=' || coalesce(v.value ->> 'text', '') || '/' || d.visibility || '/' || coalesce(v.visibility::text, '-'),
                             ',' order by d.position collate "C"), '')
  from public.property_definitions d left join public.page_property_values v on v.property_id = d.id
  where d.page_id = pg_temp.page(p_title);
$$;
-- Todo lo demás de una página, para comprobar que no cambia
create function pg_temp.rest(p_title text) returns text language sql security definer as $$
  select md5(coalesce((select string_agg(to_jsonb(b)::text, '|' order by b.id) from public.blocks b where b.page_id = p.id), '')
             || to_jsonb(p)::text)
  from public.pages p where p.title = p_title;
$$;
insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111'),
  ('a9000000-0000-0000-0000-000000000000', 'Ajeno', 'ajeno-test', '55555555-5555-5555-5555-555555555555');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.create_page_template('a0000000-0000-0000-0000-000000000000', 'Pueblo', 'place',
  '{"blocks": [{"id": "x", "type": "paragraph", "visibility": "all"}],
    "infobox": {"properties": [{"key": "clima", "label": "Clima", "type": "text", "visibility": "all"}]}}');
select public.create_page_from_template(pg_temp.tpl(), 'Puerto Mirlo');
select public.create_page_from_template(pg_temp.tpl(), 'Fuerte Tejo');
select public.create_page_from_template(pg_temp.tpl(), 'Aldea Brasa');
insert into public.pages (world_id, title) values ('a0000000-0000-0000-0000-000000000000', 'Suelta');
update public.pages set visibility = 'all' where title in ('Puerto Mirlo', 'Fuerte Tejo');
insert into public.page_property_values (world_id, page_id, property_id, value)
  select world_id, page_id, id, '{"text": "Lluvia"}' from public.property_definitions where page_id = pg_temp.page('Puerto Mirlo');
-- Aldea Brasa ya tiene ese dato con otra clave y sin acento: no le falta
insert into public.property_definitions (world_id, page_id, key, label, type, position) values
  ('a0000000-0000-0000-0000-000000000000', pg_temp.page('Aldea Brasa'), 'jefe', 'quien manda', 'text', 'a1');

-- El borrador suma un dato que en la plantilla es para todos
select public.open_template_draft(pg_temp.tpl());
create temporary table draft as select id from public.pages where kind = 'item';
insert into public.property_definitions (id, world_id, page_id, key, label, type, position, visibility)
  select '90000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', id, 'manda', 'Quién manda', 'text', 'a1', 'all' from draft;
insert into public.page_property_values (world_id, page_id, property_id, value, visibility)
  select 'a0000000-0000-0000-0000-000000000000', id, '90000000-0000-0000-0000-000000000001', '{"text": "Nadie"}', 'all' from draft;

select is(public.preview_template_missing(pg_temp.tpl()) -> 0 -> 'missing', '[]'::jsonb,
  'Con la plantilla ya guardada no falta nada');
select is((select string_agg((x ->> 'title') || (x ->> 'missing'), ',') from jsonb_array_elements(
    public.preview_template_missing(pg_temp.tpl(), (select id from draft))) x),
  'Aldea Brasa[],Fuerte Tejo["Quién manda"],Puerto Mirlo["Quién manda"]',
  'Antes de guardar se ve qué ganaría cada página, y la que ya lo tiene con otra clave está al día');
select is(pg_temp.box('Puerto Mirlo'), 'Clima=Lluvia/all/all', 'Mirar no cambia nada');
select public.save_page_over_template((select id from draft), pg_temp.tpl());
create temporary table before_apply as select pg_temp.rest('Puerto Mirlo') as h;

select is(public.apply_template_missing(pg_temp.tpl(), array[pg_temp.page('Puerto Mirlo'), pg_temp.page('Aldea Brasa'),
    pg_temp.page('Suelta')]) - 'batchId', '{"pages": 1, "fields": 1}'::jsonb,
  'Agrega solo a las elegidas que son de la plantilla y a las que les falta');
select is(pg_temp.box('Puerto Mirlo'), 'Clima=Lluvia/all/all,Quién manda=Nadie/gm/gm',
  'El dato nuevo nace solo GM aunque la plantilla diga otra cosa, y el valor que estaba sigue igual');
select is(pg_temp.box('Fuerte Tejo'), 'Clima=/all/-', 'La que no se eligió no cambia');
select is(pg_temp.box('Suelta'), '', 'Una página que no es de la plantilla, tampoco');
select is(pg_temp.rest('Puerto Mirlo'), (select h from before_apply), 'No toca la página ni sus bloques');
select is((select count(distinct batch_id)::int || ':' || count(*) from public.audit_log where batch_id = pg_temp.batch()), '1:2',
  'Todo queda en un solo lote del historial');
select is(public.apply_template_missing(pg_temp.tpl(), array[pg_temp.page('Puerto Mirlo')]),
  '{"batchId": null, "pages": 0, "fields": 0}'::jsonb, 'Repetirlo no agrega nada ni deja un lote vacío');
select is((select (x ->> 'pages') from jsonb_array_elements(public.get_template_fills('a0000000-0000-0000-0000-000000000000')) x),
  '1', 'El GM puede ver el último agregado');
select throws_ok($$ select public.apply_template_missing(pg_temp.tpl(), '{}') $$, '22023', null, 'Hay que elegir páginas');

-- Una jugadora en una página revelada
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select ok(public.get_page_infobox(pg_temp.page('Puerto Mirlo'))::text not like '%manda%', 'La jugadora no recibe el dato nuevo');
select throws_ok($$ select public.preview_template_missing(pg_temp.tpl()) $$, '42501', null, 'Una jugadora no ve la vista previa');
select throws_ok($$ select public.preview_template_missing(gen_random_uuid()) $$, '42501', null, 'Con un id inventado, lo mismo');
select throws_ok($$ select public.apply_template_missing(pg_temp.tpl(), array[pg_temp.page('Puerto Mirlo')]) $$, '42501', null, 'Ni agrega');
select throws_ok($$ select public.undo_template_missing(pg_temp.batch()) $$, '42501', null, 'Ni deshace');
select is(public.get_template_fills('a0000000-0000-0000-0000-000000000000'), '[]'::jsonb, 'Ni sabe que hubo un agregado');
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select throws_ok($$ select public.preview_template_missing(pg_temp.tpl()) $$, '42501', null, 'El GM de otro mundo, igual');
select throws_ok($$ select public.apply_template_missing(pg_temp.tpl(), array[pg_temp.page('Puerto Mirlo')]) $$, '42501', null, 'Ni agrega');
select throws_ok($$ select public.undo_template_missing(pg_temp.batch()) $$, '42501', null, 'Ni deshace');
select set_config('role', 'anon', true), set_config('request.jwt.claims', '{"role": "anon"}', true);
select throws_ok($$ select public.apply_template_missing(gen_random_uuid(), '{}') $$, '42501', null, 'Sin sesión, nada');

-- Deshacer
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.apply_template_missing(pg_temp.tpl(), array[pg_temp.page('Fuerte Tejo')]);
select is(public.undo_template_missing(pg_temp.batch()), '{"kept": 0, "removed": 1}'::jsonb, 'Deshacer quita lo agregado');
select is(pg_temp.box('Fuerte Tejo'), 'Clima=/all/-', 'Y la página queda como estaba');
select public.apply_template_missing(pg_temp.tpl(), array[pg_temp.page('Fuerte Tejo')]);
update public.page_property_values set value = '{"text": "La capitana"}'
  where page_id = pg_temp.page('Fuerte Tejo');
select is(public.undo_template_missing(pg_temp.batch()), '{"kept": 1, "removed": 0}'::jsonb,
  'Lo que el GM ya completó no se borra');
select is(pg_temp.box('Fuerte Tejo'), 'Clima=/all/-,Quién manda=La capitana/gm/gm', 'Y sigue ahí');

-- Guardar y agregar, todo o nada
insert into public.property_definitions (world_id, page_id, key, label, type) values
  ('a0000000-0000-0000-0000-000000000000', pg_temp.page('Suelta'), 'puerto', 'Puerto', 'text');
select throws_ok($$ select public.save_page_over_template_filling(pg_temp.page('Suelta'), pg_temp.tpl(), '{}') $$, '22023', null,
  'Si agregar falla, no se guarda la plantilla');
select is(jsonb_array_length((select infobox -> 'properties' from public.templates where id = pg_temp.tpl())), 2,
  'La plantilla sigue como estaba');
select is(public.save_page_over_template_filling(pg_temp.page('Suelta'), pg_temp.tpl(), array[pg_temp.page('Aldea Brasa')]) - 'batchId',
  '{"pages": 1, "fields": 1}'::jsonb, 'Guarda la plantilla y agrega el dato en un solo paso');

select * from finish();
rollback;
