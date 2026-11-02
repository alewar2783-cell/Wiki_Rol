-- Tests pgTAP de dar objetos: enviar todo o una parte, aceptar, rechazar, cancelar y copiar fichas.
--
-- Partida Los Lobos: Lyra (Ana, Rolleandou), Tork (Bruno, D&D), Kira (Carla, D&D) y Nada (Bruno, en blanco).
-- Partida La Otra: Mira (Ana) y, más abajo, una copia de la ficha de Lyra.
begin;
select plan(37);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'carla@test.local', '{"full_name": "Carla"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.as_bruno() returns void language sql as $$ select pg_temp.act_as('33333333-3333-3333-3333-333333333333'); $$;
create function pg_temp.as_carla() returns void language sql as $$ select pg_temp.act_as('44444444-4444-4444-4444-444444444444'); $$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.sheet(p_part text) returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = (p_part || '000000-0000-0000-0000-000000000000')::uuid;
$$;
create function pg_temp.lyra() returns uuid language sql as $$ select pg_temp.sheet('f1'); $$;
create function pg_temp.tork() returns uuid language sql as $$ select pg_temp.sheet('f2'); $$;
create function pg_temp.kira() returns uuid language sql as $$ select pg_temp.sheet('f3'); $$;
create function pg_temp.nada() returns uuid language sql as $$ select pg_temp.sheet('f4'); $$;
create function pg_temp.mira() returns uuid language sql as $$ select pg_temp.sheet('f5'); $$;
create function pg_temp.row_of(p_name text) returns public.sheet_items language sql security definer as $$
  select * from public.sheet_items where name = p_name and split_from_item_id is null
  order by created_at, id limit 1;
$$;
create function pg_temp.item(p_name text) returns uuid language sql as $$ select (pg_temp.row_of(p_name)).id; $$;
create function pg_temp.split(p_name text) returns public.sheet_items language sql security definer as $$
  select * from public.sheet_items where name = p_name and split_from_item_id is not null limit 1;
$$;
create function pg_temp.rows_named(p_name text) returns bigint language sql security definer as $$
  select count(*) from public.sheet_items where name = p_name;
$$;
create function pg_temp.names(p_list jsonb) returns text language sql as $$
  select coalesce(string_agg(e ->> 'name', ',' order by e ->> 'name'), '') from jsonb_array_elements(p_list) as e;
$$;
create function pg_temp.make_item(p_sheet uuid, p_name text, p_patch jsonb default '{}') returns uuid
language plpgsql as $$
declare v_id uuid;
begin
  v_id := public.create_sheet_item(p_sheet, p_name);
  perform public.update_sheet_item(v_id, p_patch);
  return v_id;
end;
$$;
create function pg_temp.blocks_of(p_page uuid) returns bigint language sql security definer as $$
  select count(*) from public.blocks where page_id = p_page;
$$;
create function pg_temp.page_visible_to(p_page uuid) returns uuid[] language sql security definer as $$
  select visible_to from public.pages where id = p_page;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-transfers', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333'),
  ('a0000000-0000-0000-0000-000000000000', '44444444-4444-4444-4444-444444444444');
insert into public.campaigns (id, world_id, name)
  values ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'La Otra');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333'),
  ('e3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Kira', '44444444-4444-4444-4444-444444444444'),
  ('e4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Nada', '33333333-3333-3333-3333-333333333333'),
  ('e5000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Mira', '22222222-2222-2222-2222-222222222222');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'),
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e3000000-0000-0000-0000-000000000000'),
  ('f4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e4000000-0000-0000-0000-000000000000'),
  ('f5000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e5000000-0000-0000-0000-000000000000'),
  ('f6000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000');
create function pg_temp.template(p_preset text) returns uuid language sql security definer as $$
  select id from public.sheet_templates
  where world_id = 'a0000000-0000-0000-0000-000000000000' and preset = p_preset;
$$;
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000', pg_temp.template('rolleandou'));
select public.build_participation_sheet('f2000000-0000-0000-0000-000000000000', pg_temp.template('dnd_simplificado'));
select public.build_participation_sheet('f3000000-0000-0000-0000-000000000000', pg_temp.template('dnd_simplificado'));
select public.build_participation_sheet('f4000000-0000-0000-0000-000000000000', pg_temp.template('blank'));
select public.build_participation_sheet('f5000000-0000-0000-0000-000000000000', pg_temp.template('dnd_simplificado'));

-- ── Dar entero ───────────────────────────────────────────────────────
select pg_temp.as_ana();
select pg_temp.make_item(pg_temp.lyra(), 'Espada');
select public.set_sheet_item_equipped(pg_temp.item('Espada'), true);
select public.ensure_item_page(pg_temp.item('Espada'));
select lives_ok($$ select public.send_sheet_item(pg_temp.item('Espada'), pg_temp.tork(), 1) $$, 'da entero');
select ok(not (pg_temp.row_of('Espada')).equipped, 'se desequipa');
select is(pg_temp.names(public.get_sheet_items(pg_temp.lyra()) -> 'items'), '', 'sale de su tabla');
select is(pg_temp.names(public.get_sheet_items(pg_temp.lyra()) -> 'outgoing'), 'Espada', 'y queda en Enviados');
select is(public.get_sheet_items(pg_temp.lyra()) -> 'outgoing' -> 0 ->> 'toCharacter', 'Tork', 'con su destino');
select throws_ok($$ select public.update_sheet_item(pg_temp.item('Espada'), '{"quantity": 3}') $$, 'P0001', null, 'en camino no se edita');
select pg_temp.as_bruno();
select is(pg_temp.names(public.get_sheet_items(pg_temp.tork()) -> 'incoming'), 'Espada', 'el otro lo ve pendiente');
select ok(not (public.get_sheet_items(pg_temp.tork()) -> 'incoming' -> 0 ? 'pageId'), 'sin la página');
select lives_ok($$ select public.accept_sheet_item(pg_temp.item('Espada')) $$, 'acepta');
select is(pg_temp.names(public.get_sheet_items(pg_temp.tork()) -> 'items'), 'Espada', 'pasa a su ficha');
select is(pg_temp.page_visible_to((pg_temp.row_of('Espada')).page_id), array['f2000000-0000-0000-0000-000000000000'::uuid], 'su página cambia de dueño');
select throws_ok($$ select public.accept_sheet_item(pg_temp.item('Espada')) $$, 'P0001', 'transfer_gone', 'no se acepta dos veces');

-- ── Dar una parte ────────────────────────────────────────────────────
select pg_temp.as_ana();
select pg_temp.make_item(pg_temp.lyra(), 'Poción', '{"quantity": 7}');
select public.set_sheet_item_equipped(pg_temp.item('Poción'), true);
select public.ensure_item_page(pg_temp.item('Poción'));
select public.apply_block_ops((pg_temp.row_of('Poción')).page_id,
  '[{"op": "insert", "id": "b1000000-0000-0000-0000-000000000001", "type": "paragraph", "content": {"text": "Uno."}, "position": "a0"},
    {"op": "insert", "id": "b1000000-0000-0000-0000-000000000002", "type": "paragraph", "content": {"text": "Dos."}, "position": "a1"}]');
select lives_ok($$ select public.send_sheet_item(pg_temp.item('Poción'), pg_temp.tork(), 3) $$, 'da 3 de 7');
select is((pg_temp.row_of('Poción')).quantity, 4, 'quedan 4');
select ok((pg_temp.row_of('Poción')).equipped, 'la original sigue equipada');
select is(pg_temp.blocks_of((pg_temp.split('Poción')).page_id), 2::bigint, 'la parte lleva copia de los bloques');
select pg_temp.as_bruno();
select lives_ok($$ select public.reject_sheet_item((pg_temp.split('Poción')).id) $$, 'rechaza');
select is((pg_temp.row_of('Poción')).quantity, 7, 'se suma a la original');
select is(pg_temp.rows_named('Poción'), 1::bigint, 'sin filas de más');
select pg_temp.as_ana();
select public.send_sheet_item(pg_temp.item('Poción'), pg_temp.tork(), 2);
select lives_ok($$ select public.cancel_sheet_item((pg_temp.split('Poción')).id) $$, 'quien envió cancela');
select is((pg_temp.row_of('Poción')).quantity, 7, 'vuelve');

select pg_temp.make_item(pg_temp.lyra(), 'Flecha', '{"quantity": 5}');
select public.send_sheet_item(pg_temp.item('Flecha'), pg_temp.tork(), 2);
select public.delete_sheet_item(pg_temp.item('Flecha'));
select pg_temp.as_bruno();
select lives_ok($$ select public.reject_sheet_item((pg_temp.split('Flecha')).id) $$, 'rechazar con la original borrada');
select is((select count(*) from public.sheet_items where name = 'Flecha' and quantity = 2 and deleted_at is null
           and sheet_id = pg_temp.lyra() and pending_to_sheet_id is null),
  0::bigint, 'el compañero no lo ve porque objetos no es público');
select pg_temp.as_ana();
select is((select count(*) from public.sheet_items where name = 'Flecha' and quantity = 2 and split_from_item_id is null),
  1::bigint, 'vuelve como fila propia');

-- ── Rechazos ─────────────────────────────────────────────────────────
select throws_ok($$ select public.send_sheet_item(pg_temp.item('Poción'), pg_temp.mira(), 1) $$, 'P0001', null, 'solo a la misma partida');
select throws_ok($$ select public.send_sheet_item(pg_temp.item('Poción'), pg_temp.lyra(), 1) $$, 'P0001', null, 'no a sí misma');
select throws_ok($$ select public.send_sheet_item(pg_temp.item('Poción'), pg_temp.nada(), 1) $$, 'P0001', null, 'ni a una ficha sin tabla de objetos');
select throws_ok($$ select public.send_sheet_item(pg_temp.item('Poción'), pg_temp.tork(), 99) $$, 'P0001', null, 'no más de lo que tiene');
select throws_ok($$ select public.send_sheet_item(pg_temp.item('Poción'), pg_temp.tork(), 0) $$, '22023', null, 'al menos 1');
select pg_temp.as_bruno();
select throws_ok($$ select public.send_sheet_item(pg_temp.item('Poción'), pg_temp.tork(), 1) $$, '42501', null, 'solo el dueño o el GM');
select pg_temp.as_ana();
select public.send_sheet_item(pg_temp.item('Poción'), pg_temp.tork(), 1);
select pg_temp.as_carla();
select throws_ok($$ select public.accept_sheet_item((pg_temp.split('Poción')).id) $$, '42501', null, 'solo quien recibe o el GM acepta');
select pg_temp.as_bruno();
select throws_ok($$ select public.cancel_sheet_item((pg_temp.split('Poción')).id) $$, '42501', null, 'solo quien envió o el GM cancela');

-- ── Destino que desaparece, espacio que falta ────────────────────────
select pg_temp.as_ana();
select pg_temp.make_item(pg_temp.lyra(), 'Lentes', '{"slot_key": "esp_lentes"}');
select public.send_sheet_item(pg_temp.item('Lentes'), pg_temp.kira(), 1);
select pg_temp.as_admin();
delete from public.character_sheets where id = pg_temp.kira();
select is((pg_temp.row_of('Lentes')).pending_to_sheet_id, null, 'si la ficha destino se va, vuelve');
select pg_temp.as_ana();
select public.send_sheet_item(pg_temp.item('Lentes'), pg_temp.tork(), 1);
select pg_temp.as_bruno();
select public.accept_sheet_item(pg_temp.item('Lentes'));
select lives_ok($$ select public.set_sheet_item_equipped(pg_temp.item('Lentes'), true) $$, 'recibido con un espacio que su ficha no tiene: se equipa sin límite');

-- ── Copiar una ficha ─────────────────────────────────────────────────
select pg_temp.as_admin();
select public.build_participation_sheet('f6000000-0000-0000-0000-000000000000', null, 'f1000000-0000-0000-0000-000000000000');
select is(pg_temp.names(
  (select jsonb_agg(jsonb_build_object('name', i.name)) from public.sheet_items i where i.sheet_id = pg_temp.sheet('f6'))),
  'Flecha,Poción', 'copia lo no borrado y no en camino');
select ok((select equipped from public.sheet_items where sheet_id = pg_temp.sheet('f6') and name = 'Poción'), 'con su estado de equipado');
select isnt((select page_id from public.sheet_items where sheet_id = pg_temp.sheet('f6') and name = 'Poción'),
  (select page_id from public.sheet_items where sheet_id = pg_temp.lyra() and name = 'Poción' and split_from_item_id is null),
  'y con su propia página');

select * from finish();
rollback;
