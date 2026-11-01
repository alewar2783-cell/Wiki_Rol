-- Tests pgTAP de la página de un objeto: quién la crea y la lee, y que la wiki no la lista.
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno). Lyra tiene un Anillo.
begin;
select plan(21);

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
create function pg_temp.sheet() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.anillo() returns uuid language sql security definer as $$
  select id from public.sheet_items where sheet_id = pg_temp.sheet() and name like 'Anillo%';
$$;
create function pg_temp.page_of() returns uuid language sql security definer as $$
  select page_id from public.sheet_items where id = pg_temp.anillo();
$$;
create function pg_temp.visible_blocks() returns bigint language sql as $$
  select count(*) from public.blocks where page_id = pg_temp.page_of();
$$;
create function pg_temp.set_public() returns void language sql security definer as $$
  update public.sheet_modules set is_public = true where sheet_id = pg_temp.sheet() and key = 'objetos';
$$;
create function pg_temp.title() returns text language sql security definer as $$
  select title from public.pages where id = pg_temp.page_of();
$$;
create function pg_temp.page_exists(p_page uuid) returns boolean language sql security definer as $$
  select exists (select 1 from public.pages where id = p_page);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-item-pages', '11111111-1111-1111-1111-111111111111');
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
insert into public.pages (id, world_id, title)
  values ('b2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'La Taberna');

-- ── Crearla ──────────────────────────────────────────────────────────
select pg_temp.as_ana();
select public.create_sheet_item(pg_temp.sheet(), 'Anillo');
select is(pg_temp.page_of(), null, 'un objeto nace sin página');
select ok(public.ensure_item_page(pg_temp.anillo()) is not null, 'la dueña la crea');
select is(public.ensure_item_page(pg_temp.anillo()), pg_temp.page_of(), 'una sola vez');
select pg_temp.as_bruno();
select throws_ok($$ select public.ensure_item_page(pg_temp.anillo()) $$, '42501', null, 'un compañero no');

-- ── Sus bloques ──────────────────────────────────────────────────────
select pg_temp.as_ana();
select lives_ok(format($$ select public.apply_block_ops(%L, '[{"op": "insert", "id": "b1000000-0000-0000-0000-000000000001",
  "type": "paragraph", "content": {"text": "Quema con frescura."}, "position": "a0"}]') $$, pg_temp.page_of()),
  'la dueña escribe bloques');
select pg_temp.set_public();
select pg_temp.as_bruno();
select throws_ok(format($$ select public.apply_block_ops(%L, '[{"op": "insert", "id": "b1000000-0000-0000-0000-000000000002",
  "type": "paragraph", "content": {}, "position": "a1"}]') $$, pg_temp.page_of()), 'P0002', null, 'un compañero no: para él no existe');
select is(pg_temp.visible_blocks(), 0::bigint, 'y tampoco los lee, aunque objetos sea público');
select pg_temp.as_admin();
insert into public.blocks (id, world_id, page_id, type, content, position, visibility)
select 'b1000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', pg_temp.page_of(),
       'paragraph', '{"text": "Secreto del GM."}', 'a2', 'gm';
select pg_temp.as_ana();
select is(pg_temp.visible_blocks(), 1::bigint, 'un bloque que el GM ocultó no le llega a la dueña');
select public.update_sheet_item(pg_temp.anillo(), '{"name": "Anillo de fuego"}');
select is(pg_temp.title(), 'Anillo de fuego', 'el título sigue al nombre');

-- ── Ninguna lista de la wiki la muestra, ni al GM ────────────────────
select pg_temp.as_admin();
insert into public.blocks (id, world_id, page_id, type, content, position)
select 'b1000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000000', pg_temp.page_of(),
       'paragraph', '{"text": "texto del bloque del objeto"}', 'a3';
insert into public.links (world_id, source_page_id, source_block_id, target_page_id)
select 'a0000000-0000-0000-0000-000000000000', pg_temp.page_of(),
       'b1000000-0000-0000-0000-000000000004', 'b2000000-0000-0000-0000-000000000000';
select pg_temp.as_gm();
select is((select count(*) from public.get_world_tree('a0000000-0000-0000-0000-000000000000') t where t.kind = 'item'),
  0::bigint, 'no está en el árbol');
select is((select count(*) from public.find_pages('a0000000-0000-0000-0000-000000000000', 'Anillo de fuego')),
  0::bigint, 'ni en find_pages');
select is((select count(*) from public.search_world('a0000000-0000-0000-0000-000000000000', 'Anillo de fuego')),
  0::bigint, 'ni en search_world, por título');
select is((select count(*) from public.search_world('a0000000-0000-0000-0000-000000000000', 'texto del bloque del objeto')),
  0::bigint, 'ni por su contenido');
select is((select count(*) from public.get_page_backlinks('b2000000-0000-0000-0000-000000000000')),
  0::bigint, 'ni como origen de una mención');
select is(public.get_page_preview(pg_temp.page_of()), null, 'ni con una vista previa');

-- ── Copiarla: bloques y jerarquía ────────────────────────────────────
select pg_temp.as_admin();
update public.blocks set parent_block_id = 'b1000000-0000-0000-0000-000000000001'
  where id = 'b1000000-0000-0000-0000-000000000004';
create temp table copied on commit drop as
  select public.copy_item_page(pg_temp.page_of(), 'a0000000-0000-0000-0000-000000000000', null, 'Copia', 'gm', '{}') as id;
select is(
  (select count(*) from public.blocks b where b.page_id = (select id from copied) and b.parent_block_id is not null),
  1::bigint, 'la copia conserva quién es hijo de quién');
select is((select count(*) from public.pages p
           where p.id = (select id from copied) and p.kind = 'item' and p.title = 'Copia' and p.visibility = 'gm'),
  1::bigint, 'la copia es otra página de objeto, con su visibilidad');
select is((select count(*) from public.blocks b where b.page_id = (select id from copied)),
  3::bigint, 'y trae todos los bloques');

-- ── La papelera y el borrado de verdad ───────────────────────────────
update public.pages set deleted_at = now() where id = pg_temp.page_of();
select pg_temp.as_gm();
select is((select count(*) from public.list_trash('a0000000-0000-0000-0000-000000000000') t where t.kind = 'item'),
  0::bigint, 'ni en la papelera');
select pg_temp.as_admin();
update public.pages set deleted_at = null where id = pg_temp.page_of();
create temp table page_gone on commit drop as select pg_temp.page_of() as id;
select lives_ok($$ delete from public.sheet_items where id = pg_temp.anillo() $$, 'borrar la fila de verdad funciona');
select ok(not pg_temp.page_exists((select id from page_gone)), 'y su página se va con ella');

select * from finish();
rollback;
