-- Tests pgTAP de la página de una habilidad: quién la escribe, y que ninguna lista de la wiki la muestre.
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno). Lyra tiene el recurso «mana» y el módulo «habilidades».
begin;
select plan(19);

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
create function pg_temp.lyra() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.tork() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f2000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.ability(p_name text) returns uuid language sql security definer as $$
  select id from public.sheet_abilities where sheet_id = pg_temp.lyra() and name like p_name || '%';
$$;


create function pg_temp.page_of() returns uuid language sql security definer as $$
  select page_id from public.sheet_abilities where id = pg_temp.ability('Rayo');
$$;
create function pg_temp.title() returns text language sql security definer as $$
  select title from public.pages where id = pg_temp.page_of();
$$;
create function pg_temp.visible_blocks() returns bigint language sql as $$
  select count(*) from public.blocks where page_id = pg_temp.page_of();
$$;
create function pg_temp.revealed_to_bruno() returns bigint language sql security definer as $$
  select count(*) from public.notifications where user_id = '33333333-3333-3333-3333-333333333333' and kind = 'revealed';
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-ability-pages', '11111111-1111-1111-1111-111111111111');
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

-- ── Crearla y escribir ──────────────────────────────────────────────────
select pg_temp.as_ana();
select public.create_sheet_ability(pg_temp.lyra(), 'Rayo');
select ok(public.ensure_ability_page(pg_temp.ability('Rayo')) is not null, 'la dueña crea la página');
select is(public.ensure_ability_page(pg_temp.ability('Rayo')), pg_temp.page_of(), 'una sola vez');
select pg_temp.as_bruno();
select throws_ok($$ select public.ensure_ability_page(pg_temp.ability('Rayo')) $$, '42501', null, 'un compañero no');
select throws_ok(format($$ select public.apply_block_ops(%L, '[{"op": "insert", "id": "b1000000-0000-0000-0000-000000000002",
  "type": "paragraph", "content": {}, "position": "a1"}]') $$, pg_temp.page_of()), 'P0002', null,
  'y tampoco escribe en ella: para él no existe');
select pg_temp.as_ana();
select lives_ok(format($$ select public.apply_block_ops(%L, '[{"op": "insert", "id": "b1000000-0000-0000-0000-000000000001",
  "type": "paragraph", "content": {"text": "Un rayo de luz."}, "position": "a0"}]') $$, pg_temp.page_of()),
  'la dueña escribe bloques');
select pg_temp.as_bruno();
select is(pg_temp.visible_blocks(), 0::bigint, 'un compañero no los lee');
select pg_temp.as_ana();
select public.update_sheet_ability(pg_temp.ability('Rayo'), '{"name": "Rayo azul"}');
select is(pg_temp.title(), 'Rayo azul', 'el título sigue al nombre');

-- ── Ninguna lista de la wiki la muestra, ni al GM ───────────────────────
select pg_temp.as_admin();
insert into public.blocks (id, world_id, page_id, type, content, position)
select 'b1000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000000', pg_temp.page_of(),
       'paragraph', '{"text": "texto del bloque de la habilidad"}', 'a3';
insert into public.links (world_id, source_page_id, source_block_id, target_page_id)
select 'a0000000-0000-0000-0000-000000000000', pg_temp.page_of(),
       'b1000000-0000-0000-0000-000000000004', 'b2000000-0000-0000-0000-000000000000';
select pg_temp.as_gm();
select is((select count(*) from public.get_world_tree('a0000000-0000-0000-0000-000000000000') t where t.kind = 'ability'),
  0::bigint, 'no está en el árbol');
select is((select count(*) from public.find_pages('a0000000-0000-0000-0000-000000000000', 'Rayo azul')),
  0::bigint, 'ni en find_pages');
select is((select count(*) from public.search_world('a0000000-0000-0000-0000-000000000000', 'Rayo azul')),
  0::bigint, 'ni en search_world, por título');
select is((select count(*) from public.search_world('a0000000-0000-0000-0000-000000000000', 'texto del bloque de la habilidad')),
  0::bigint, 'ni por su contenido');
select is((select count(*) from public.get_page_backlinks('b2000000-0000-0000-0000-000000000000')),
  0::bigint, 'ni como origen de una mención');
select is(public.get_page_preview(pg_temp.page_of()), null, 'ni con una vista previa');
select pg_temp.as_admin();
update public.pages set deleted_at = now() where id = pg_temp.page_of();
select pg_temp.as_gm();
select is((select count(*) from public.list_trash('a0000000-0000-0000-0000-000000000000') t where t.kind = 'ability'),
  0::bigint, 'ni en la papelera');
select pg_temp.as_admin();
update public.pages set deleted_at = null where id = pg_temp.page_of();

-- ── Una habilidad oculta esconde su página ──────────────────────────────
select pg_temp.as_gm();
select public.set_sheet_ability_hidden(pg_temp.ability('Rayo'), true);
select pg_temp.as_ana();
select is(pg_temp.visible_blocks(), 0::bigint, 'oculta la habilidad, su dueña ya no lee la página');
select throws_ok(format($$ select public.apply_block_ops(%L, '[{"op": "insert", "id": "b1000000-0000-0000-0000-000000000009",
  "type": "paragraph", "content": {}, "position": "a9"}]') $$, pg_temp.page_of()), 'P0002', null, 'ni escribe en ella');
select pg_temp.as_gm();
select public.set_sheet_ability_hidden(pg_temp.ability('Rayo'), false);
select pg_temp.as_ana();
select is(pg_temp.visible_blocks(), 2::bigint, 'al mostrarla vuelve a leerla');

-- ── Mostrar la página no avisa de «nueva información» ───────────────────
select pg_temp.as_admin();
update public.worlds set notify_reveals = true where id = 'a0000000-0000-0000-0000-000000000000';
select pg_temp.as_gm();
update public.pages set visibility = 'custom',
  visible_to = array['f1000000-0000-0000-0000-000000000000', 'f2000000-0000-0000-0000-000000000000']::uuid[]
  where id = pg_temp.page_of();
select is(pg_temp.revealed_to_bruno(), 0::bigint, 'compartir la página de una habilidad no genera aviso');
update public.pages set visibility = 'all' where id = 'b2000000-0000-0000-0000-000000000000';
select is(pg_temp.revealed_to_bruno(), 1::bigint, 'pero una página normal sí (control)');

select * from finish();
rollback;
