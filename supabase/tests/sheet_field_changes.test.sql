-- Tests pgTAP de reacomodar campos (A6): mover, cambiar el tipo guardando el original, pasar a Notas y deshacer.
begin;
select plan(55);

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
create function pg_temp.lyra() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.field(p_key text) returns uuid language sql security definer as $$
  select id from public.sheet_fields where sheet_id = pg_temp.lyra() and key = p_key;
$$;
create function pg_temp.seen(p_key text) returns text language sql security definer as $$
  select kind::text || ' ' || value::text from public.sheet_fields where id = pg_temp.field(p_key);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-campos', '11111111-1111-1111-1111-111111111111');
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


insert into public.sheet_modules (id, world_id, sheet_id, page_id, key, label, "group", position)
  select x.id::uuid, s.world_id, s.id, s.page_id, x.key, x.label, x.grp, x.pos
  from public.character_sheets s,
       (values ('b1000000-0000-0000-0000-000000000000', 'uno', 'Uno', 'stats', 'x1'),
               ('b2000000-0000-0000-0000-000000000000', 'dos', 'Dos', 'trasfondo', 'x2')) as x (id, key, label, grp, pos)
  where s.id = pg_temp.lyra();
insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, config, value, formula, is_hidden, origin)
  select s.world_id, s.id, s.page_id, 'b1000000-0000-0000-0000-000000000000', x.key, initcap(x.key),
         x.kind::public.sheet_field_kind, x.config::jsonb, x.value::jsonb, x.formula, x.hidden, x.origin::public.sheet_field_origin
  from public.character_sheets s,
       (values ('suerte', 'number', '{"unit": "m"}', '{"number": 2}', null, false, 'player'),
               ('doble', 'number', '{}', '{}', '@suerte * 2', false, 'player'),
               ('botin', 'text', '{}', '{"text": "12 de oro"}', null, false, 'player'),
               ('aguante', 'resource', '{"display": "pips"}', '{"current": 3, "max": 5}', null, false, 'player'),
               ('lema', 'text', '{}', '{"text": "Nunca atrás"}', null, false, 'player'),
               ('molde', 'number', '{}', '{"number": 1}', null, false, 'template'),
               ('moneda', 'number', '{"coin_value": 1}', '{"number": 9}', null, false, 'player'),
               ('secreto', 'text', '{}', '{"text": "Es un dragón"}', null, true, 'player'))
         as x (key, kind, config, value, formula, hidden, origin)
  where s.id = pg_temp.lyra();

create function pg_temp.home(p_key text) returns text language sql security definer as $$
  select m.key || case when f.archived_at is null then '' else ' archivado' end
  from public.sheet_fields f join public.sheet_modules m on m.id = f.module_id where f.id = pg_temp.field(p_key);
$$;
-- El último cambio de un campo
create function pg_temp.last(p_key text) returns uuid language sql security definer as $$
  select id from public.sheet_field_changes where field_id = pg_temp.field(p_key) and undone_at is null
  order by created_at desc limit 1;
$$;
create function pg_temp.notes() returns text language sql security definer as $$
  select string_agg(b.type || ':' || public.block_plain_text(b.content, b.world_id) || ':' || b.visibility, ' | ' order by b.position)
  from public.blocks b join public.character_sheets s on s.page_id = b.page_id
  where s.id = pg_temp.lyra() and b.deleted_at is null;
$$;
create function pg_temp.events() returns bigint language sql security definer as $$
  select count(*) from public.sheet_events e join public.character_sheets s on s.page_id = e.page_id where s.id = pg_temp.lyra();
$$;
create function pg_temp.msg(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'sin error';
exception when others then
  return sqlstate || ' ' || sqlerrm;
end;
$$;

-- ── Mover ──
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok($$ select public.move_sheet_field(pg_temp.field('suerte'), 'b2000000-0000-0000-0000-000000000000') $$,
  'la dueña mueve un campo propio, también a otro grupo y aunque una fórmula lo use');
select is(pg_temp.home('suerte') || ' ' || pg_temp.seen('suerte'), 'dos number {"number": 2}', 'con su valor');
select throws_ok($$ select public.move_sheet_field(pg_temp.field('molde'), 'b2000000-0000-0000-0000-000000000000') $$, '22023', null,
  'uno del molde no se mueve');
select throws_ok($$ select public.move_sheet_field(pg_temp.field('moneda'), 'b2000000-0000-0000-0000-000000000000') $$, '22023', null,
  'una moneda tampoco');
select throws_ok($$ select public.move_sheet_field(pg_temp.field('botin'), gen_random_uuid()) $$, '22023', null,
  'ni a un módulo que no es de la ficha');
select is(jsonb_path_query_first(public.get_sheet_field_changes(pg_temp.lyra()), '$[0]') - array['id', 'fieldId', 'at', 'who'],
  '{"label": "Suerte", "action": "move", "hidden": false, "fromModule": "Uno", "toModule": "Dos", "fromKind": "number", "toKind": "number", "was": "2"}'::jsonb,
  'queda en la lista de cambios');
select is(public.undo_sheet_field_change(pg_temp.last('suerte')), 'done', 'se deshace');
select is(pg_temp.home('suerte'), 'uno', 'y vuelve a su módulo');
select is(public.get_sheet_field_changes(pg_temp.lyra()), '[]'::jsonb, 'y sale de la lista');

-- ── Cambiar el tipo ──
select throws_ok($$ select public.convert_sheet_field(pg_temp.field('botin'), 'number') $$, '22000', null,
  'si el valor no entra, avisa');
select is(pg_temp.seen('botin'), 'text {"text": "12 de oro"}', 'y no cambia nada');
select lives_ok($$ select public.convert_sheet_field(pg_temp.field('botin'), 'number', true) $$, 'confirmado, se cambia igual');
select is(pg_temp.seen('botin'), 'number {}', 'queda vacío');
select is(public.get_sheet_field_changes(pg_temp.lyra()) -> 0 ->> 'was', '12 de oro', 'y el original está guardado');
select lives_ok($$ select public.change_sheet_field(pg_temp.field('botin'), '{"number": 7}') $$, 'le pone un valor nuevo');
select is(public.undo_sheet_field_change(pg_temp.last('botin')), 'changed', 'deshacer avisa que ahora dice otra cosa');
select is(pg_temp.seen('botin'), 'number {"number": 7}', 'sin tocar nada');
select is(public.undo_sheet_field_change(pg_temp.last('botin'), true), 'done', 'confirmado, se deshace');
select is(pg_temp.seen('botin'), 'text {"text": "12 de oro"}', 'con el texto original');
select pg_temp.as_admin();
select is((select after -> 'value' from public.sheet_field_changes where field_id = pg_temp.field('botin')), '{"number": 7}'::jsonb,
  'y lo que había queda anotado');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.convert_sheet_field(pg_temp.field('aguante'), 'number') $$, '22000', null,
  'un recurso avisa que como número perdería su máximo');
select lives_ok($$ select public.convert_sheet_field(pg_temp.field('aguante'), 'number', true) $$, 'confirmado, se cambia');
select is(pg_temp.seen('aguante'), 'number {"number": 3}', 'con lo que sí entra');
select public.move_sheet_field(pg_temp.field('aguante'), 'b2000000-0000-0000-0000-000000000000');
select is(jsonb_array_length(public.get_sheet_field_changes(pg_temp.lyra())), 1, 'de cada campo se ofrece solo el último cambio');
select public.undo_sheet_field_change(pg_temp.last('aguante'));
select public.undo_sheet_field_change(pg_temp.last('aguante'));
select is(pg_temp.home('aguante') || ' ' || pg_temp.seen('aguante'), 'uno resource {"max": 5, "current": 3}',
  'y de a uno se vuelve al principio');
select throws_ok($$ select public.convert_sheet_field(pg_temp.field('suerte'), 'text', true) $$, '55006', null,
  'confirmar no saltea que una fórmula dependa de él');

-- ── Pasar a Notas ──
select throws_ok($$ select public.sheet_field_to_notes(pg_temp.field('suerte')) $$, '55006', null,
  'lo que usa una fórmula no se pasa a Notas');
select throws_ok($$ select public.sheet_field_to_notes(pg_temp.field('molde')) $$, '22023', null, 'uno del molde tampoco');
select lives_ok($$ select public.sheet_field_to_notes(pg_temp.field('lema')) $$, 'uno propio sí');
select is(pg_temp.notes(), 'heading_3:Lema:all | paragraph:Nunca atrás:all', 'su nombre de título y su valor abajo');
select ok(not (public.get_sheet(pg_temp.lyra()) -> 'fields') @> '[{"key": "lema"}]', 'y ya no está entre los campos');
select is(pg_temp.msg(format('select public.change_sheet_field(%L, %L)', pg_temp.field('lema'), '{"text": "x"}')),
  pg_temp.msg(format('select public.change_sheet_field(%L, %L)', gen_random_uuid(), '{"text": "x"}')),
  'un cambio pendiente sin internet recibe la respuesta de siempre');
select is(public.undo_sheet_field_change(pg_temp.last('lema')), 'done', 'se deshace');
select is(coalesce(pg_temp.notes(), 'nada') || ', ' || pg_temp.home('lema') || ' ' || pg_temp.seen('lema'),
  'nada, uno text {"text": "Nunca atrás"}', 'la nota se va y el campo vuelve');
select public.sheet_field_to_notes(pg_temp.field('lema'));
update public.blocks set content = '{"rich": {"type": "doc", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Cambiado"}]}]}}'
  where type = 'paragraph' and page_id = (public.get_sheet(pg_temp.lyra()) ->> 'pageId')::uuid;
select is(public.undo_sheet_field_change(pg_temp.last('lema')), 'kept', 'si la nota se escribió después, se queda');
select is(pg_temp.notes(), 'heading_3:Lema:all | paragraph:Cambiado:all', 'entera');

-- ── Lo oculto ──
select is(pg_temp.msg(format('select public.%s', x.call)), '42501 Solo puedes cambiar tu propia ficha', x.name)
from (values
  (format('move_sheet_field(%L, %L)', pg_temp.field('secreto'), gen_random_uuid()), 'mover uno oculto: como si no existiera'),
  (format('move_sheet_field(%L, %L)', gen_random_uuid(), gen_random_uuid()), 'mover uno que no existe: lo mismo'),
  (format('convert_sheet_field(%L, %L)', pg_temp.field('secreto'), 'number'), 'convertir uno oculto'),
  (format('sheet_field_to_notes(%L)', pg_temp.field('secreto')), 'pasar a Notas uno oculto'),
  (format('undo_sheet_field_change(%L)', gen_random_uuid()), 'deshacer algo que no existe')) as x (call, name);

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select set_config('test.events', pg_temp.events()::text, true);
select public.move_sheet_field(pg_temp.field('secreto'), 'b2000000-0000-0000-0000-000000000000');
select is(pg_temp.events()::text, current_setting('test.events'), 'el GM mueve uno oculto sin que salga ningún aviso');
select public.convert_sheet_field(pg_temp.field('secreto'), 'number', true);
select public.undo_sheet_field_change(pg_temp.last('secreto'));
select public.sheet_field_to_notes(pg_temp.field('secreto'));
select matches(pg_temp.notes(), 'heading_3:Secreto:gm \| paragraph:Es un dragón:gm$', 'el GM pasa a Notas uno oculto: la nota la ve solo él');
select is(jsonb_array_length(public.get_sheet_field_changes(pg_temp.lyra())), 1, 'el GM lo tiene en su lista');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(public.get_sheet_field_changes(pg_temp.lyra()), '[]'::jsonb, 'la dueña no');
select is((select count(b.id) from public.blocks b where b.page_id = (public.get_sheet(pg_temp.lyra()) ->> 'pageId')::uuid and b.deleted_at is null), 2::bigint,
  'ni ve la nota: solo las dos suyas');
select is(pg_temp.msg(format('select public.undo_sheet_field_change(%L)', pg_temp.last('secreto'))),
  '42501 Solo puedes cambiar tu propia ficha', 'ni la puede deshacer, y le responde lo mismo');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(public.undo_sheet_field_change(pg_temp.last('secreto')), 'done', 'el GM la deshace');
select is((select is_hidden from public.sheet_fields where id = pg_temp.field('secreto')), true, 'y el campo sigue oculto');
select public.set_sheet_field_hidden(pg_temp.field('secreto'), false);
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(public.get_sheet_field_changes(pg_temp.lyra()), '[]'::jsonb, 'mostrado después, no cuenta lo que pasó mientras estaba oculto');

-- ── El molde saca el módulo de donde salió el campo ──
select public.sheet_field_to_notes(pg_temp.field('botin'));
select pg_temp.as_admin();
update public.sheet_modules set archived_at = now() where id = 'b1000000-0000-0000-0000-000000000000';
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.undo_sheet_field_change(pg_temp.last('botin'));
select ok((public.get_sheet(pg_temp.lyra()) -> 'fields') @> '[{"key": "botin"}]', 'deshacer trae de vuelta el campo con su módulo');

-- ── Los demás ──
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(public.get_sheet_field_changes(pg_temp.lyra()), '[]'::jsonb, 'un compañero no ve los cambios');
select throws_ok($$ select public.move_sheet_field(pg_temp.field('botin'), 'b2000000-0000-0000-0000-000000000000') $$, '42501', null,
  'ni mueve campos');
select throws_ok($$ select count(*) from public.sheet_field_changes $$, '42501', null, 'la tabla no se lee directo');
select throws_ok($$ select public.sheet_field_to_change(pg_temp.field('botin')) $$, '42501', null, 'ni se llaman las piezas');

select * from finish();
rollback;
