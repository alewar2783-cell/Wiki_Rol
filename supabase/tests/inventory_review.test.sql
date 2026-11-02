-- Tests pgTAP de lo que encontró la revisión final del Inventario: bloques ocultos anidados, avisos
-- de páginas de objeto, y fichas sin tabla de objetos.
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno).
begin;
select plan(8);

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

-- ── Lo oculto anidado no se lee, ni en una página de objeto ni en las Notas ─
select pg_temp.as_ana();
select public.create_sheet_item(pg_temp.sheet(), 'Anillo');
select public.ensure_item_page(pg_temp.anillo());
select pg_temp.as_admin();
insert into public.blocks (id, world_id, page_id, type, content, position, visibility) values
  ('b3000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', pg_temp.page_of(), 'callout', '{"text": "oculto"}', 'a0', 'gm');
insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, position, visibility) values
  ('b3000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', pg_temp.page_of(), 'b3000000-0000-0000-0000-000000000001', 'paragraph', '{"text": "hijo oculto"}', 'a0', 'all');
insert into public.blocks (id, world_id, page_id, type, content, position, visibility)
  select 'b3000000-0000-0000-0000-000000000003', world_id, page_id, 'callout', '{"text": "oculto"}', 'a0', 'gm'
  from public.character_sheets where id = pg_temp.sheet();
insert into public.blocks (id, world_id, page_id, parent_block_id, type, content, position, visibility)
  select 'b3000000-0000-0000-0000-000000000004', world_id, page_id, 'b3000000-0000-0000-0000-000000000003', 'paragraph', '{"text": "hijo oculto"}', 'a0', 'all'
  from public.character_sheets where id = pg_temp.sheet();
select pg_temp.as_ana();
select is((select count(*) from public.blocks where id = 'b3000000-0000-0000-0000-000000000002'), 0::bigint,
  'en la página de un objeto, el hijo de un bloque oculto no le llega a la dueña');
select is((select count(*) from public.blocks where id = 'b3000000-0000-0000-0000-000000000004'), 0::bigint,
  'en las Notas de la ficha, tampoco');

-- ── Lo que hace visible el GM en un objeto no avisa: no hay adónde llevar ─
select pg_temp.as_gm();
create temp table catalog_item on commit drop as
  select public.create_catalog_item('a0000000-0000-0000-0000-000000000000', 'Espada') as id;
grant select on catalog_item to authenticated;
select public.ensure_catalog_page((select id from catalog_item));
select public.set_catalog_item_public((select id from catalog_item), true);
select pg_temp.as_admin();
select is((select count(*) from public.notifications n
           join public.pages p on p.id = n.page_id
           where n.kind = 'revealed' and p.kind = 'item'), 0::bigint,
  'mostrar un objeto del catálogo no manda "Nueva información"');

-- ── Una ficha sin tabla de objetos no se ofrece ─
select pg_temp.as_ana();
select is(jsonb_array_length(public.get_sheet_items(pg_temp.sheet()) -> 'mates'), 1, 'con tabla, Tork se ofrece para Dar');
select pg_temp.as_admin();
update public.sheet_modules set archived_at = now()
  where key = 'objetos' and sheet_id = (select id from public.character_sheets where participation_id = 'f2000000-0000-0000-0000-000000000000');
select pg_temp.as_ana();
select is(jsonb_array_length(public.get_sheet_items(pg_temp.sheet()) -> 'mates'), 0, 'sin tabla, no');
select throws_ok(format($$ select public.send_sheet_item(%L, (select id from public.character_sheets where participation_id = 'f2000000-0000-0000-0000-000000000000'), 1) $$, pg_temp.anillo()),
  'P0001', null, 'dar a una ficha sin tabla dice por qué');
select pg_temp.as_admin();
update public.sheet_modules set archived_at = now() where key = 'objetos' and sheet_id = pg_temp.sheet();
select pg_temp.as_ana();
select throws_ok(format($$ select public.take_catalog_item(%L, %L, 1) $$, pg_temp.sheet(), (select id from catalog_item)),
  'P0001', 'Esta ficha no tiene tabla de objetos', 'tomar también');
select pg_temp.as_gm();
select ok(public.get_catalog_options('a0000000-0000-0000-0000-000000000000') is not null, 'el catálogo sigue respondiendo');

select * from finish();
rollback;
