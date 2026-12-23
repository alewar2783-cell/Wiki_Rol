-- Tests pgTAP del catálogo: qué ve cada uno, tomar, guardar, y que las copias son independientes.
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno). En el catálogo: una Poción pública y una Espada oculta.
begin;
select plan(30);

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
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.world() returns uuid language sql as $$ select 'a0000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.lyra() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.tork() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f2000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.catalog(p_name text) returns uuid language sql security definer as $$
  select id from public.world_items where world_id = pg_temp.world() and name = p_name;
$$;
create function pg_temp.catalog_names() returns text language sql as $$
  select coalesce(string_agg(name, ',' order by name), '') from public.world_items;
$$;
create function pg_temp.message_of(p_item uuid) returns text language plpgsql as $$
begin
  perform public.take_catalog_item(pg_temp.lyra(), p_item, 1);
  return null;
exception when others then
  return sqlerrm;
end;
$$;
create function pg_temp.items_named(p_sheet uuid, p_name text) returns bigint language sql security definer as $$
  select count(*) from public.sheet_items where sheet_id = p_sheet and name = p_name;
$$;
create function pg_temp.first_item(p_sheet uuid, p_name text) returns public.sheet_items language sql security definer as $$
  select * from public.sheet_items where sheet_id = p_sheet and name = p_name order by created_at, id limit 1;
$$;
create function pg_temp.blocks_of(p_page uuid) returns bigint language sql security definer as $$
  select count(*) from public.blocks where page_id = p_page;
$$;
create function pg_temp.visible_blocks(p_item uuid) returns bigint language sql as $$
  select count(*) from public.blocks
  where page_id = (select page_id from public.world_items where id = p_item);
$$;
create function pg_temp.page_of(p_item uuid) returns uuid language sql security definer as $$
  select page_id from public.world_items where id = p_item;
$$;
create function pg_temp.page_exists(p_page uuid) returns boolean language sql security definer as $$
  select exists (select 1 from public.pages where id = p_page);
$$;
create function pg_temp.page_visibility(p_page uuid) returns text language sql security definer as $$
  select visibility::text from public.pages where id = p_page;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-catalog', '11111111-1111-1111-1111-111111111111');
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

-- ── El GM arma el catálogo ───────────────────────────────────────────
select pg_temp.as_gm();
select public.create_catalog_item(pg_temp.world(), 'Poción');
select public.update_catalog_item(pg_temp.catalog('Poción'), '{"uses": 3, "types": ["Consumible"], "rarity": "Común"}');
select public.set_catalog_item_public(pg_temp.catalog('Poción'), true);
select public.create_catalog_item(pg_temp.world(), 'Espada secreta');
select public.ensure_catalog_page(pg_temp.catalog('Espada secreta'));
select public.ensure_catalog_page(pg_temp.catalog('Poción'));
select is(pg_temp.page_visibility(pg_temp.page_of(pg_temp.catalog('Espada secreta'))), 'gm', 'la página de lo oculto es del GM');
select is(pg_temp.page_visibility(pg_temp.page_of(pg_temp.catalog('Poción'))), 'all', 'la de lo público se ve');
select public.apply_block_ops(pg_temp.page_of(pg_temp.catalog('Espada secreta')),
  '[{"op": "insert", "id": "b1000000-0000-0000-0000-000000000001", "type": "paragraph", "content": {"text": "Uno."}, "position": "a0"},
    {"op": "insert", "id": "b1000000-0000-0000-0000-000000000002", "type": "paragraph", "content": {"text": "Dos."}, "position": "a1"}]');
select public.apply_block_ops(pg_temp.page_of(pg_temp.catalog('Poción')),
  '[{"op": "insert", "id": "b1000000-0000-0000-0000-000000000003", "type": "paragraph", "content": {"text": "Cura."}, "position": "a0"}]');

-- ── Qué ve cada uno ──────────────────────────────────────────────────
select is(pg_temp.catalog_names(), 'Espada secreta,Poción', 'el GM ve todo');
select pg_temp.as_ana();
select is(pg_temp.catalog_names(), 'Poción', 'un jugador ve solo lo público');
select is(pg_temp.visible_blocks(pg_temp.catalog('Espada secreta')), 0::bigint, 'un jugador no lee la página de un objeto oculto');
select is(pg_temp.visible_blocks(pg_temp.catalog('Poción')), 1::bigint, 'sí la de uno público');
select is(public.get_catalog_options(pg_temp.world()) -> 'rarities' ->> 0, 'Común', 'las listas le llegan a cualquier miembro');
select is(public.get_catalog_options(pg_temp.world()) -> 'slots' -> 0 ->> 'key', 'esp_armadura', 'y también los espacios del molde');
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is(pg_temp.catalog_names(), '', 'alguien de afuera no ve nada');
select is(public.get_catalog_options(pg_temp.world()) -> 'rarities', '[]'::jsonb, 'ni las listas');

-- ── Tomar ────────────────────────────────────────────────────────────
select pg_temp.as_ana();
select throws_ok($$ select public.create_catalog_item(pg_temp.world(), 'X') $$, '42501', null, 'un jugador no administra');
select throws_ok(format($$ select public.take_catalog_item(pg_temp.lyra(), %L, 1) $$, pg_temp.catalog('Espada secreta')),
  '42501', null, 'lo oculto no se toma');
select is(pg_temp.message_of(pg_temp.catalog('Espada secreta')), pg_temp.message_of(gen_random_uuid()),
  'y la respuesta es la misma que si no existiera');
select throws_ok(format($$ select public.take_catalog_item(pg_temp.lyra(), %L, 0) $$, pg_temp.catalog('Poción')),
  '22023', null, 'la cantidad tiene que ser válida');
select lives_ok($$ select public.take_catalog_item(pg_temp.lyra(), pg_temp.catalog('Poción'), 3) $$, 'toma lo público');
select is((pg_temp.first_item(pg_temp.lyra(), 'Poción')).quantity, 3, 'con esa cantidad');
select ok(not (pg_temp.first_item(pg_temp.lyra(), 'Poción')).equipped, 'desequipado');
select public.take_catalog_item(pg_temp.lyra(), pg_temp.catalog('Poción'), 1);
select is(pg_temp.items_named(pg_temp.lyra(), 'Poción'), 2::bigint, 'tomar dos veces crea dos filas');
select throws_ok($$ select public.take_catalog_item(pg_temp.tork(), pg_temp.catalog('Poción'), 1) $$,
  '42501', null, 'no toma para otra ficha');
select throws_ok($$ select public.save_item_to_catalog((pg_temp.first_item(pg_temp.lyra(), 'Poción')).id) $$,
  '42501', null, 'guardar en el catálogo es del GM');

select pg_temp.as_gm();
select lives_ok($$ select public.take_catalog_item(pg_temp.tork(), pg_temp.catalog('Espada secreta'), 1) $$,
  'el GM entrega lo oculto a cualquier ficha');
select is(pg_temp.blocks_of((pg_temp.first_item(pg_temp.tork(), 'Espada secreta')).page_id), 2::bigint, 'copia los bloques');

-- ── Las copias son independientes ────────────────────────────────────
select public.update_catalog_item(pg_temp.catalog('Poción'), '{"name": "Poción mayor"}');
select is((pg_temp.first_item(pg_temp.lyra(), 'Poción')).name, 'Poción', 'cambiar el catálogo no toca la copia');
select public.delete_catalog_item(pg_temp.catalog('Poción mayor'));
select is((pg_temp.first_item(pg_temp.lyra(), 'Poción')).name, 'Poción', 'borrarlo tampoco');
select is((pg_temp.first_item(pg_temp.lyra(), 'Poción')).catalog_item_id, null, 'y solo queda sin referencia');

-- ── Guardar en el catálogo ───────────────────────────────────────────
select public.save_item_to_catalog((pg_temp.first_item(pg_temp.tork(), 'Espada secreta')).id);
select is((select count(*) from public.world_items where name = 'Espada secreta' and is_public),
  0::bigint, 'lo guardado queda oculto');
select is((select count(*) from public.world_items where name = 'Espada secreta'), 2::bigint, 'como otro objeto del catálogo');

-- ── Quien recibió algo oculto del catálogo no se entera de dónde salió ──
select pg_temp.as_bruno();
select is((select count(*) from public.sheet_items where name = 'Espada secreta'), 1::bigint, 'Bruno lee el objeto de su ficha');
select throws_ok($$ select catalog_item_id from public.sheet_items $$, '42501', null, 'pero no de cuál del catálogo salió');
select throws_ok($$ select id from public.sheet_items where catalog_item_id is not null $$, '42501', null,
  'ni cuáles salieron del catálogo');

select * from finish();
rollback;
