-- Plantillas de página, etapa 4: tipo, habitual, borrador, duplicar, guardar por id y crear desde contenido.
-- Eldoria: GM y Ana. Ajeno: el mundo de otro GM (Olga). Todo inventado.
begin;
select plan(49);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('55555555-5555-5555-5555-555555555555', 'olga@test.local', '{"full_name": "Olga"}');
create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.tpl(p_name text) returns uuid language sql security definer as $$
  select id from public.templates where name = p_name;
$$;
create function pg_temp.draft_of(p_name text) returns uuid language sql security definer as $$
  select id from public.pages where draft_template_id = pg_temp.tpl(p_name);
$$;
insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111'),
  ('a9000000-0000-0000-0000-000000000000', 'Ajeno', 'ajeno-test', '55555555-5555-5555-5555-555555555555');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into public.pages (id, world_id, title, icon, visibility) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Puerto Mirlo', null, 'all');
insert into public.blocks (world_id, page_id, type, content, visibility) values
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'panel', '{"title": "Secretos"}', 'gm');
insert into public.property_definitions (world_id, page_id, key, label, type) values
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'clima', 'Clima', 'text');

-- Tipo y habitual -----------------------------------------------------------
select lives_ok($$ select public.save_page_as_template('b0000000-0000-0000-0000-000000000001', 'Mecánica') $$,
  'La función de siempre sigue andando');
select is((select kind || ':' || is_default from public.templates where name = 'Mecánica'), 'mechanic:true',
  'Sin tipo dicho lo da el nombre, y la primera de un tipo es la habitual');
select lives_ok($$ select public.save_page_as_new_template('b0000000-0000-0000-0000-000000000001', 'Pueblo', 'place') $$,
  'El GM guarda una página como plantilla nueva, con su tipo');
select throws_ok($$ select public.save_page_as_new_template('b0000000-0000-0000-0000-000000000001', 'Pueblo', 'place') $$,
  '23505', null, 'Un nombre repetido es un error: no la reemplaza');
select throws_ok($$ select public.save_page_as_new_template('b0000000-0000-0000-0000-000000000001', 'Rara', 'dragon') $$,
  '23514', null, 'Un tipo que no existe no entra');
select lives_ok($$ select public.duplicate_page_template(pg_temp.tpl('Pueblo')) $$, 'Duplica');
select lives_ok($$ select public.duplicate_page_template(pg_temp.tpl('Pueblo (2)')) $$, 'Duplica la copia');
select is((select string_agg(name || ':' || kind || ':' || is_default, ',' order by name) from public.templates where kind = 'place'),
  'Pueblo:place:true,Pueblo (2):place:false,Pueblo (3):place:false',
  'Las copias llevan otro nombre y no le quitan el lugar a la habitual');
select lives_ok($$ select public.set_default_page_template(pg_temp.tpl('Pueblo (2)')) $$, 'Cambia la habitual');
select is((select string_agg(name, ',') from public.templates where kind = 'place' and is_default), 'Pueblo (2)',
  'Hay una sola habitual por tipo');
select lives_ok($$ update public.templates set kind = 'faction', description = 'Para gremios' where name = 'Pueblo (2)' $$,
  'El GM cambia el tipo y la descripción');
select is((select kind || ':' || is_default from public.templates where name = 'Pueblo (2)'), 'faction:true',
  'En su tipo nuevo, que no tenía, pasa a ser la habitual');
select throws_ok($$ update public.templates set is_default = true $$, '42501', null, 'La habitual no se toca a mano');

-- Usos ----------------------------------------------------------------------
select lives_ok($$ select public.create_page_from_template(pg_temp.tpl('Pueblo'), 'Fuerte Tejo') $$, 'Crea una página');
select is((select x ->> 'uses' || ':' || (x ->> 'fields') || ':' || (x ->> 'sections')
           from jsonb_array_elements(public.get_page_templates('a0000000-0000-0000-0000-000000000000')) x
           where x ->> 'name' = 'Pueblo'), '1:1:1', 'El GM ve cuántas páginas, datos y secciones tiene cada una');
select throws_ok($$ select template_id from public.pages $$, '42501', null, 'Ni el GM lee pages.template_id directo');

-- Borrador ------------------------------------------------------------------
select is(public.open_template_draft(pg_temp.tpl('Pueblo')), pg_temp.draft_of('Pueblo'), 'Abre el borrador');
select is(public.open_template_draft(pg_temp.tpl('Pueblo')), pg_temp.draft_of('Pueblo'), 'La segunda vez es el mismo');
select is(public.get_template_draft(pg_temp.draft_of('Pueblo')) ->> 'name', 'Pueblo', 'El GM sabe de qué plantilla es');
select is(public.get_template_draft('b0000000-0000-0000-0000-000000000001'), null, 'Una página común no es un borrador');
select is((select count(*)::int from public.get_world_tree('a0000000-0000-0000-0000-000000000000') where title = 'Pueblo'), 0,
  'El borrador no sale en el árbol');
select is((select count(*)::int from public.find_pages('a0000000-0000-0000-0000-000000000000', 'Pueblo') where title = 'Pueblo'), 0,
  'Ni al buscar una página para mencionar');
select throws_ok($$ update public.pages set visibility = 'all' where id = pg_temp.draft_of('Pueblo') $$, '23514', null,
  'Un borrador no se puede revelar');
select throws_ok($$ update public.pages set kind = 'page' where id = pg_temp.draft_of('Pueblo') $$, '23514', null,
  'Ni convertir en una página común');
insert into public.property_definitions (world_id, page_id, key, label, type) values
  ('a0000000-0000-0000-0000-000000000000', pg_temp.draft_of('Pueblo'), 'manda', 'Quién manda', 'text');
select throws_ok($$ select public.save_page_over_template(pg_temp.draft_of('Pueblo'), pg_temp.tpl('Mecánica')) $$, '22023', null,
  'Un borrador solo se guarda sobre su plantilla');
reset role;
update public.templates set infobox = infobox || '{"cells": {"nivel": {"number": 3}}}' where name = 'Pueblo';
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.save_page_over_template(pg_temp.draft_of('Pueblo'), pg_temp.tpl('Pueblo')) $$,
  'Guarda el borrador');
select is((select jsonb_array_length(infobox -> 'properties') || ':' || (infobox #>> '{cells,nivel,number}') || ':' || name || ':' || kind
           from public.templates where name = 'Pueblo'), '2:3:Pueblo:place',
  'La plantilla tiene el dato nuevo y conserva columnas, nombre y tipo');
select is(pg_temp.draft_of('Pueblo'), null, 'El borrador se fue');
select is((select count(*)::int from public.property_definitions d join public.pages p on p.id = d.page_id
           where p.title = 'Fuerte Tejo'), 1, 'Las páginas ya creadas no cambian');
select public.open_template_draft(pg_temp.tpl('Pueblo'));
select lives_ok($$ select public.discard_template_draft(pg_temp.draft_of('Pueblo')) $$, 'Descarta');
select public.discard_template_draft('b0000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.pages where id = 'b0000000-0000-0000-0000-000000000001'), 1,
  'Descartar no borra una página común');

-- Desde contenido -----------------------------------------------------------
select lives_ok($$ select public.create_page_template('a0000000-0000-0000-0000-000000000000', 'Taberna', 'place',
  '{"blocks": [{"id": "x", "type": "panel", "visibility": "custom", "visible_to": ["22222222-2222-2222-2222-222222222222"]},
               {"id": "y", "parent_block_id": "x", "type": "paragraph", "visibility": "all"}],
    "infobox": {"properties": [{"key": "clima", "label": "Clima", "type": "text", "visibility": "all", "value": {"text": "Frío"}}],
                "cells": {"nivel": {"number": 9}}}}', 'Un lugar para descansar', null, 'taberna') $$, 'Crea desde contenido');
select is((select (blocks #>> '{0,visibility}') || (blocks #>> '{0,visible_to}') || ':' || (infobox ->> 'cells') || ':' || is_default
           from public.templates where name = 'Taberna'), 'gm[]:{}:false',
  'Lo restringido pasa a solo GM y sin nadie; no trae columnas ni reemplaza a la habitual');
select is((select count(*)::int from public.pages where title = 'Taberna'), 0, 'No queda la página de prueba');
select throws_ok($$ select public.create_page_template('a0000000-0000-0000-0000-000000000000', 'Otra', 'place', '{}', '', null, 'taberna') $$,
  '23505', null, 'La base de fábrica no se repite');
select throws_ok($$ select public.create_page_template('a0000000-0000-0000-0000-000000000000', 'Mala', 'place',
  '{"infobox": {"properties": [{"key": "NO VALE", "label": "x", "type": "text"}]}}') $$, '22023', null,
  'Un contenido que no se podría usar no entra');
select throws_ok($$ select public.create_page_template('a0000000-0000-0000-0000-000000000000', 'Mala', 'place',
  '{"blocks": [{"id": "a", "parent_block_id": "b", "type": "paragraph"}]}') $$, '22023', null, 'Ni un bloque sin su contenedor');
select throws_ok(format($$ select public.create_page_template('a0000000-0000-0000-0000-000000000000', 'Mala', 'place', %L) $$,
  jsonb_build_object('blocks', '[]'::jsonb, 'x', repeat('a', 300001))), '22023', null, 'Ni uno demasiado grande');
reset role;
insert into public.templates (world_id, name)
  select 'a0000000-0000-0000-0000-000000000000', 'Relleno ' || n
  from generate_series(1, 200 - (select count(*)::int from public.templates where world_id = 'a0000000-0000-0000-0000-000000000000')) n;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.duplicate_page_template(pg_temp.tpl('Pueblo')) $$, '54000', null, 'Hay un tope por mundo');
select public.open_template_draft(pg_temp.tpl('Pueblo'));

-- Una jugadora, otro GM y nadie: la misma respuesta con un id que existe y con uno que no ------------------------------
create function pg_temp.all_denied() returns text language plpgsql as $$
declare
  v_sql text;
  v_out text := '';
  v_id text;
begin
  foreach v_id in array array[pg_temp.tpl('Pueblo')::text, gen_random_uuid()::text] loop
    foreach v_sql in array array[
      format('select public.open_template_draft(%L)', v_id),
      format('select public.duplicate_page_template(%L)', v_id),
      format('select public.set_default_page_template(%L)', v_id),
      format('select public.save_page_over_template(%L, %L)', 'b0000000-0000-0000-0000-000000000001', v_id),
      format('select public.create_page_from_template(%L, %L)', v_id, 'X'),
      format('select public.save_page_as_new_template(%L, %L)', 'b0000000-0000-0000-0000-000000000001', 'X'),
      format('select public.discard_template_draft(%L)', pg_temp.draft_of('Pueblo')),
      format('select public.create_page_template(%L, %L, %L)', 'a0000000-0000-0000-0000-000000000000', 'X', 'place')
    ] loop
      begin
        execute v_sql;
        v_out := v_out || ' PASO: ' || v_sql;
      exception when insufficient_privilege then null;
        when others then v_out := v_out || ' ' || sqlstate || ': ' || v_sql;
      end;
    end loop;
  end loop;
  return v_out;
end;
$$;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.all_denied(), '', 'Una jugadora recibe siempre 42501');
select is(public.get_page_templates('a0000000-0000-0000-0000-000000000000')::text
  || (select count(*) from public.templates) || coalesce(public.get_template_draft(pg_temp.draft_of('Pueblo'))::text, '-')
  || (select count(*) from public.pages where id = pg_temp.draft_of('Pueblo')), '[]0-0',
  'Una jugadora no recibe plantillas, ni el borrador, ni un contador');
select is((select count(*)::int from public.get_page_view(pg_temp.draft_of('Pueblo'))), 0, 'Ni abre el borrador por su dirección');
select throws_ok($$ select id from public.pages where template_id is not null $$, '42501', null,
  'Ni puede preguntar qué páginas salieron de una plantilla');
select throws_ok($$ select id from public.pages where draft_template_id is not null $$, '42501', null, 'Ni cuáles son borradores');
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select is(pg_temp.all_denied(), '', 'El GM de otro mundo recibe siempre 42501');
select is(public.get_page_templates('a0000000-0000-0000-0000-000000000000'), '[]'::jsonb, 'Y una lista vacía');
insert into public.pages (id, world_id, title) values
  ('b9000000-0000-0000-0000-000000000001', 'a9000000-0000-0000-0000-000000000000', 'Isla');
select public.save_page_as_new_template('b9000000-0000-0000-0000-000000000001', 'De Olga');
select throws_ok($$ select public.save_page_over_template('b0000000-0000-0000-0000-000000000001', pg_temp.tpl('De Olga')) $$,
  '42501', null, 'No copia una página ajena sobre su plantilla');
select set_config('role', 'anon', true), set_config('request.jwt.claims', '{"role": "anon"}', true);
select throws_ok($$ select public.get_page_templates('a0000000-0000-0000-0000-000000000000') $$, '42501', null,
  'Sin sesión no se llama a nada');
select throws_ok($$ select public.open_template_draft(gen_random_uuid()) $$, '42501', null, 'Ni a esto');

select * from finish();
rollback;
