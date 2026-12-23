-- Tests pgTAP de la mudanza desde Notion: solo el dueño, todo en su carpeta privada y oculta para los demás,
-- todo o nada, sin duplicados, menciones entre tandas, fotos propias y deshacer de la más nueva a la más vieja.
--
-- Los Lobos (Lyra de Ana, Tork de Bruno).
begin;
select plan(49);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('55555555-5555-5555-5555-555555555555', 'carla@test.local', '{"full_name": "Carla"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.entry(p_title text) returns uuid language sql security definer as $$
  select id from public.pages where title = p_title and world_id = 'a0000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.blocks_seen(p_page uuid, p_as uuid default null) returns int language sql as $$
  select count(*)::int from public.get_page_blocks(p_page, p_as);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333'),
  ('a0000000-0000-0000-0000-000000000000', '55555555-5555-5555-5555-555555555555');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Solo de Ana'),
  ('d3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Arena');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333'),
  ('e4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Zara', '55555555-5555-5555-5555-555555555555');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'),
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f5000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd3000000-0000-0000-0000-000000000000', 'e4000000-0000-0000-0000-000000000000');
update public.world_members set active_participation_id = 'f1000000-0000-0000-0000-000000000000'
  where user_id = '22222222-2222-2222-2222-222222222222';
update public.world_members set active_participation_id = 'f2000000-0000-0000-0000-000000000000'
  where user_id = '33333333-3333-3333-3333-333333333333';
update public.world_members set active_participation_id = 'f5000000-0000-0000-0000-000000000000'
  where user_id = '55555555-5555-5555-5555-555555555555';
-- Una página de lore que todos ven (para comprobar que Ana no puede escribir en ella)
insert into public.pages (id, world_id, title, visibility) values
  ('9a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Puerto Niebla', 'all');


create function pg_temp.u(n int) returns uuid language sql as $$ select ('77000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid; $$;
create function pg_temp.pg(p_n int, p_parent int default null, p_blocks jsonb default '[]', p_kind text default 'page') returns jsonb
language sql as $$
  select jsonb_strip_nulls(jsonb_build_object('id', pg_temp.u(p_n), 'parent_id', pg_temp.u(p_parent), 'title', 'Pagina ' || p_n,
    'kind', p_kind, 'position', 'a' || p_n, 'blocks', p_blocks));
$$;
-- Un bloque de texto; con p_mention lleva una mención a esa página
create function pg_temp.tb(p_n int, p_mention int default null) returns jsonb language sql as $$
  select jsonb_build_object('id', pg_temp.u(1000 + p_n), 'parent_id', null, 'type', 'paragraph', 'position', 'a0',
    'content', jsonb_build_object('rich', jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
      jsonb_build_object('type', 'paragraph', 'content', case when p_mention is null
        then jsonb_build_array(jsonb_build_object('type', 'text', 'text', 'hola'))
        else jsonb_build_array(jsonb_build_object('type', 'mention', 'attrs', jsonb_build_object('page_id', pg_temp.u(p_mention)))) end)))));
$$;
-- La llamada completa como JSON-SQL
create function pg_temp.imp(p_move int, p_import int, p_seq int, p_pages jsonb, p_planned int[] default null) returns text language sql as $$
  select format('select public.import_notion_batch(%L, %L, %L, %s, %L)',
    'f1000000-0000-0000-0000-000000000000', pg_temp.u(p_move), pg_temp.u(p_import), p_seq,
    jsonb_strip_nulls(jsonb_build_object('pages', p_pages, 'title', case when p_seq = 0 then 'Mudanza' end,
      'planned', (select jsonb_agg(pg_temp.u(x)) from unnest(p_planned) x))));
$$;
create function pg_temp.live(p_ids int[]) returns int language sql security definer as $$
  select count(*)::int from public.pages where id in (select pg_temp.u(x) from unnest(p_ids) x) and deleted_at is null;
$$;
create function pg_temp.seen(p_n int) returns int language sql as $$
  select count(*)::int from public.pages where id = pg_temp.u(p_n);
$$;

-- ── Quién puede importar ─────────────────────────────────────────────
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok(pg_temp.imp(10, 11, 0, jsonb_build_array(pg_temp.pg(1)), array[1]), '42501', null,
  'Bruno no importa en la participación de Ana');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok(pg_temp.imp(10, 11, 0, jsonb_build_array(pg_temp.pg(1)), array[1]), '42501', null,
  'el GM tampoco importa por un jugador');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select * from public.notion_imports $$, '42501', null, 'las tablas del registro no se leen directo');
select throws_ok($$ select * from public.notion_moves $$, '42501', null, 'las de las mudanzas tampoco');

-- ── Todo o nada ──────────────────────────────────────────────────────
select throws_ok(pg_temp.imp(10, 11, 0, jsonb_build_array(pg_temp.pg(1, null, jsonb_build_array(pg_temp.tb(1, 99))), pg_temp.pg(2)), array[1, 2]),
  '22023', 'notion_batch_invalid', 'una mención a una página fuera de la mudanza se rechaza');
select throws_ok(pg_temp.imp(10, 11, 0, jsonb_build_array(pg_temp.pg(1), pg_temp.pg(3)), array[1, 2]),
  '22023', 'notion_batch_invalid', 'una página que no estaba planeada se rechaza');
select throws_ok(pg_temp.imp(10, 11, 0, jsonb_build_array(pg_temp.pg(1, 77)), array[1]),
  '22023', 'notion_batch_invalid', 'un padre que no es de la mudanza se rechaza');
select throws_ok(pg_temp.imp(10, 11, 0, jsonb_build_array(pg_temp.pg(1, null, jsonb_build_array(jsonb_build_object('id', pg_temp.u(2001), 'type', 'collection_view', 'position', 'a0', 'content', '{}')))), array[1]),
  '22023', 'notion_batch_invalid', 'un tipo de bloque que no se importa se rechaza');
select throws_ok(pg_temp.imp(10, 11, 0, jsonb_build_array(pg_temp.pg(1, null, jsonb_build_array(jsonb_build_object('id', pg_temp.u(2002), 'type', 'image', 'position', 'a0', 'content', jsonb_build_object('asset_id', pg_temp.u(5000)))))), array[1]),
  '22023', 'notion_batch_invalid', 'una foto que no es suya se rechaza');
select pg_temp.as_admin();
select is(pg_temp.live(array[1, 2, 10]), 0, 'los rechazos no dejaron nada (ni la carpeta)');
select is((select count(*)::int from public.notion_moves
           where world_id = 'a0000000-0000-0000-0000-000000000000'), 0, 'ni el registro de la mudanza');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');

-- ── Fotos: solo a su carpeta de mudanza ──────────────────────────────
select lives_ok($$ insert into public.assets (id, world_id, storage_path, kind, mime, size_bytes)
  values ('77000000-0000-0000-0000-000000005001', 'a0000000-0000-0000-0000-000000000000',
          'a0000000-0000-0000-0000-000000000000/mudanza/22222222-2222-2222-2222-222222222222/x.webp', 'image', 'image/webp', 1000) $$,
  'Ana sube una foto a su carpeta de mudanza');
select throws_ok($$ insert into public.assets (id, world_id, storage_path, kind, mime, size_bytes)
  values ('77000000-0000-0000-0000-000000005002', 'a0000000-0000-0000-0000-000000000000',
          'a0000000-0000-0000-0000-000000000000/otra/x.webp', 'image', 'image/webp', 1000) $$,
  '42501', null, 'no puede subir a cualquier carpeta del mundo');
select throws_ok($$ insert into public.assets (id, world_id, storage_path, kind, mime, size_bytes)
  values ('77000000-0000-0000-0000-000000005003', 'a0000000-0000-0000-0000-000000000000',
          'a0000000-0000-0000-0000-000000000000/mudanza/33333333-3333-3333-3333-333333333333/x.webp', 'image', 'image/webp', 1000) $$,
  '42501', null, 'ni a la carpeta de otro jugador');
select throws_ok($$ insert into public.assets (id, world_id, storage_path, thumb_path, kind, mime, size_bytes)
  values ('77000000-0000-0000-0000-000000005005', 'a0000000-0000-0000-0000-000000000000',
          'a0000000-0000-0000-0000-000000000000/mudanza/22222222-2222-2222-2222-222222222222/z.webp',
          'a0000000-0000-0000-0000-000000000000/otra/z_thumb.webp', 'image', 'image/webp', 1000) $$,
  '42501', null, 'la miniatura también tiene que ir a su carpeta');
select is((select count(*)::int from public.assets where id = '77000000-0000-0000-0000-000000005001'), 1, 've su foto aunque ninguna página la muestre');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is((select count(*)::int from public.assets where id = '77000000-0000-0000-0000-000000005001'), 0, 'Bruno no la ve');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');

-- ── Tanda 0: las páginas (1 y su hija 2), sin bloques; la tanda 1 trae la 3 y una carpeta 4 ──
select lives_ok(pg_temp.imp(20, 21, 0, jsonb_build_array(pg_temp.pg(1), pg_temp.pg(2, 1)), array[1, 2, 3, 4]),
  'Ana importa la tanda 0 (páginas)');
select is(pg_temp.seen(1) + pg_temp.seen(2) + pg_temp.seen(20), 3, 'Ana ve las dos páginas y la carpeta');
select is((select (public.import_notion_batch('f1000000-0000-0000-0000-000000000000', pg_temp.u(20), pg_temp.u(21), 0, '{"pages": []}'::jsonb) ->> 'repetida')::boolean),
  true, 'repetir la tanda no importa de nuevo (aunque llegue vacía)');
select is((select count(*)::int from public.pages where id in (pg_temp.u(1), pg_temp.u(2))), 2, 'sin duplicados');

-- Lo importado es privado: Bruno no ve nada, ni cuenta
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.seen(1) + pg_temp.seen(2) + pg_temp.seen(20), 0, 'Bruno no ve ni la carpeta ni las páginas');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(pg_temp.seen(1) + pg_temp.seen(2) + pg_temp.seen(20), 3, 'el GM sí las ve');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');

select throws_ok(pg_temp.imp(20, 25, 3, jsonb_build_array(pg_temp.pg(3, 2)), array[1, 2, 3, 4]), '22023', 'notion_batch_invalid',
  'no se puede saltar una tanda');
select lives_ok(pg_temp.imp(20, 22, 1, jsonb_build_array(pg_temp.pg(3, 2), pg_temp.pg(4, null, '[]', 'folder')), array[1, 2, 3, 4]),
  'Ana importa la tanda 1 (más páginas)');

-- ── Tanda 2: los bloques, con una mención a la página 3 y una foto ───
select throws_ok(pg_temp.imp(20, 26, 2, jsonb_build_array(pg_temp.pg(4, null, jsonb_build_array(pg_temp.tb(4)))), array[1, 2, 3, 4]),
  '22023', 'notion_batch_invalid', 'una carpeta no lleva bloques');
select lives_ok(pg_temp.imp(20, 23, 2, jsonb_build_array(
    pg_temp.pg(1, null, jsonb_build_array(pg_temp.tb(1, 3), jsonb_build_object('id', pg_temp.u(2003), 'type', 'image', 'position', 'a1',
      'content', jsonb_build_object('asset_id', pg_temp.u(5001))))),
    pg_temp.pg(2, 1, jsonb_build_array(pg_temp.tb(2))), pg_temp.pg(3, 2, jsonb_build_array(pg_temp.tb(3)))), array[1, 2, 3, 4]),
  'Ana importa la tanda 2 (bloques de páginas ya traídas)');
select pg_temp.as_admin();
select is((select count(*)::int from public.links where source_page_id = pg_temp.u(1) and target_page_id = pg_temp.u(3)), 1,
  'la mención quedó como enlace');
select is((select count(*)::int from public.blocks where page_id in (pg_temp.u(1), pg_temp.u(2), pg_temp.u(3)) and deleted_at is null), 4,
  'los cuatro bloques están');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is((select count(*)::int from public.blocks where page_id in (pg_temp.u(1), pg_temp.u(2), pg_temp.u(3))), 0, 'Bruno no ve sus bloques');
select is((select count(*)::int from public.assets where id = pg_temp.u(5001)), 0, 'ni la foto');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');

-- ── Lista ────────────────────────────────────────────────────────────
select is(jsonb_array_length(public.notion_imports_list('f1000000-0000-0000-0000-000000000000')), 3, 'Ana ve sus tres tandas');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select public.notion_imports_list('f1000000-0000-0000-0000-000000000000') $$, '42501', null, 'Bruno no ve las de Ana');
select throws_ok(format($$ select public.undo_notion_import(%L) $$, pg_temp.u(21)), '42501', null, 'Bruno no deshace las de Ana');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');

-- ── Deshacer: de la más nueva a la más vieja ─────────────────────────
select throws_ok(format($$ select public.undo_notion_import(%L) $$, pg_temp.u(21)), 'P0001', 'notion_import_undo_rejected',
  'la tanda 0 no se deshace con las otras en pie');
select lives_ok(format($$ select public.undo_notion_import(%L) $$, pg_temp.u(23)), 'se deshace la tanda 2 (bloques)');
select pg_temp.as_admin();
select is((select count(*)::int from public.blocks where page_id in (pg_temp.u(1), pg_temp.u(2), pg_temp.u(3)) and deleted_at is null), 0,
  'sus bloques se fueron y las páginas siguen');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok(format($$ select public.undo_notion_import(%L) $$, pg_temp.u(22)), 'se deshace la tanda 1');
select is(pg_temp.live(array[3, 4]), 0, 'sus páginas quedaron en la papelera');
-- Algo editado después frena el deshacer, sin decir qué
-- (Una prueba corre en una sola transacción: se envejece lo importado para que «después» exista)
select pg_temp.as_admin();
update public.pages set created_at = now() - interval '1 hour' where id in (pg_temp.u(1), pg_temp.u(2), pg_temp.u(20));
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok(format($$ select public.rename_journal_entry(%L, 'Otro nombre') $$, pg_temp.u(2)), 'Ana renombra una página importada');
select throws_ok(format($$ select public.undo_notion_import(%L) $$, pg_temp.u(21)), 'P0001', 'notion_import_undo_rejected',
  'con una página editada, deshacer se rechaza');
select pg_temp.as_admin();
select is(pg_temp.live(array[1, 2, 20]), 3, 'y no se tocó nada');

-- ── Otra mudanza sin cambios: se deshace entera, con la carpeta y la foto ──
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok($$ insert into public.assets (id, world_id, storage_path, kind, mime, size_bytes)
  values ('77000000-0000-0000-0000-000000005004', 'a0000000-0000-0000-0000-000000000000',
          'a0000000-0000-0000-0000-000000000000/mudanza/22222222-2222-2222-2222-222222222222/y.webp', 'image', 'image/webp', 1000) $$,
  'Ana sube otra foto');
select lives_ok(pg_temp.imp(30, 31, 0, jsonb_build_array(pg_temp.pg(11, null, jsonb_build_array(pg_temp.tb(11), jsonb_build_object('id', pg_temp.u(2011), 'type', 'image', 'position', 'a1',
    'content', jsonb_build_object('asset_id', pg_temp.u(5004)))))), array[11]), 'una segunda mudanza (con otra foto)');
select lives_ok(format($$ select public.undo_notion_import(%L) $$, pg_temp.u(31)), 'se deshace entera');
select pg_temp.as_admin();
select is(pg_temp.live(array[11, 30]), 0, 'su página y su carpeta están en la papelera');
select isnt((select deleted_at from public.assets where id = pg_temp.u(5004)), null, 'y la foto quedó marcada como borrada');

-- ── Topes ────────────────────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok(pg_temp.imp(40, 41, 0, (select jsonb_agg(pg_temp.pg(100 + n)) from generate_series(1, 31) n), (select array_agg(100 + n) from generate_series(1, 31) n)),
  '22023', 'notion_batch_invalid', 'más de 30 páginas por tanda se rechaza');
select throws_ok(pg_temp.imp(40, 41, 0, jsonb_build_array(pg_temp.pg(200, null, (select jsonb_agg(jsonb_build_object('id', pg_temp.u(3000 + n), 'type', 'divider', 'position', 'a' || n, 'content', '{}')) from generate_series(1, 401) n))), array[200]),
  '22023', 'notion_batch_invalid', 'más de 400 bloques por tanda se rechaza');

select * from finish();
rollback;
