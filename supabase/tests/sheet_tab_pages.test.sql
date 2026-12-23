-- Tests pgTAP de las páginas de las pestañas propias: las crean, ven y escriben el dueño y el GM; un
-- compañero no se entera de que existen.
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno).
begin;
select plan(15);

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
create function pg_temp.as_ext() returns void language sql as $$ select pg_temp.act_as('44444444-4444-4444-4444-444444444444'); $$;
create function pg_temp.lyra() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.page_of() returns uuid language sql security definer as $$
  select page_id from public.sheet_tab_pages where sheet_id = pg_temp.lyra() limit 1;
$$;
create function pg_temp.title() returns text language sql security definer as $$
  select title from public.pages where id = pg_temp.page_of();
$$;
create function pg_temp.deleted() returns boolean language sql security definer as $$
  select deleted_at is not null from public.pages where id = pg_temp.page_of();
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-tab-pages', '11111111-1111-1111-1111-111111111111');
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

select pg_temp.as_ana();
select ok(public.create_sheet_tab_page(pg_temp.lyra(), 'Aliados') is not null, 'la dueña crea la página');
select is(cardinality(public.get_sheet_tab_page_ids(pg_temp.lyra())), 1, 'y la lista');
select lives_ok(format($$ select public.apply_block_ops(%L, '[{"op": "insert", "id": "b1000000-0000-0000-0000-000000000001",
  "type": "paragraph", "content": {}, "position": "a0"}]') $$, pg_temp.page_of()), 'la dueña escribe en ella');
select lives_ok($$ select public.set_sheet_tabs(pg_temp.lyra(), jsonb_build_array(jsonb_build_object(
  'id', 'x', 'name', 'Aliados', 'blocks', jsonb_build_array(jsonb_build_object('pageId', pg_temp.page_of(), 'title', 'Contactos'))))) $$,
  'guarda las pestañas');
select is(pg_temp.title(), 'Contactos', 'el título de la página sigue al del bloque');

select pg_temp.as_bruno();
select throws_ok($$ select public.create_sheet_tab_page(pg_temp.lyra(), 'x') $$, '42501', null, 'un compañero no crea');
select is(cardinality(public.get_sheet_tab_page_ids(pg_temp.lyra())), 0, 'ni se entera de que existe');
select is((select count(*) from public.pages where id = pg_temp.page_of()), 0::bigint, 'no ve la página');
select is((select count(*) from public.blocks where page_id = pg_temp.page_of()), 0::bigint, 'ni sus bloques');
select lives_ok($$ select public.trash_sheet_tab_page(pg_temp.page_of()) $$, 'borrar no responde distinto');
select is(pg_temp.deleted(), false, 'y no borra nada');

select pg_temp.as_ext();
select throws_ok($$ select public.create_sheet_tab_page(pg_temp.lyra(), 'x') $$, '42501', null, 'un ajeno no crea');

select pg_temp.as_gm();
select is((select count(*) from public.blocks where page_id = pg_temp.page_of()), 1::bigint, 'el GM la lee');

select pg_temp.as_ana();
select lives_ok($$ select public.trash_sheet_tab_page(pg_temp.page_of()) $$, 'la dueña la manda a la papelera');
select is(pg_temp.deleted(), true, 'queda en la papelera');

select * from finish();
rollback;
