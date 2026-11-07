-- Tests pgTAP de las funciones de objetos y habilidades en una mini-ficha (FM parte 5) y de sheet_copy_content.
begin;
select plan(22);
-- El seed trae mini-fichas y un modelo de ejemplo (para los e2e): este test cuenta y busca por nombre, así que parte sin ellos
delete from public.character_sheets where kind in ('mini', 'model');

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
create function pg_temp.sheet(p_name text) returns uuid language sql security definer as $$
  select id from public.character_sheets where name = p_name;
$$;
create function pg_temp.lyra() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.new_page(p_title text) returns uuid language sql security definer as $$
  insert into public.pages (world_id, playthrough_id, title, position)
  values ('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', p_title, 'a0')
  returning id;
$$;
create function pg_temp.mini(p_name text, p_owner uuid) returns uuid language sql security definer as $$
  insert into public.character_sheets (world_id, kind, playthrough_id, owner_participation_id, name, page_id)
  values ('a0000000-0000-0000-0000-000000000000', 'mini', 'd1000000-0000-0000-0000-000000000000', p_owner, p_name,
          pg_temp.new_page(p_name))
  returning id;
$$;
create function pg_temp.item(p_sheet uuid, p_name text) returns uuid language sql security definer as $$
  select id from public.sheet_items where sheet_id = p_sheet and name = p_name;
$$;
create function pg_temp.ability(p_sheet uuid, p_name text) returns uuid language sql security definer as $$
  select id from public.sheet_abilities where sheet_id = p_sheet and name = p_name;
$$;
create function pg_temp.item_page(p_name text) returns uuid language sql security definer as $$
  select page_id from public.sheet_items where name = p_name;
$$;
create function pg_temp.ability_page(p_name text) returns uuid language sql security definer as $$
  select page_id from public.sheet_abilities where name = p_name;
$$;
create function pg_temp.item_count(p_sheet uuid) returns bigint language sql security definer as $$
  select count(*) from public.sheet_items where sheet_id = p_sheet and deleted_at is null;
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-mini-fns', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name) values
  ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f2000000-0000-0000-0000-000000000000');

-- Módulos que una mini-ficha necesita para tener objetos y habilidades (la ficha de personaje los trae del molde)
select pg_temp.mini('Lobo gris', 'f1000000-0000-0000-0000-000000000000');
select pg_temp.mini('Sombra', null);
insert into public.sheet_modules (world_id, sheet_id, page_id, key, label, "group", position)
select s.world_id, s.id, s.page_id, m.key, m.label, m."group", 'a0'
from public.character_sheets s
cross join (values ('objetos', 'Objetos', 'inventario'), ('habilidades', 'Habilidades', 'habilidades')) as m (key, label, "group")
where s.name in ('Lobo gris', 'Sombra');

-- ── Objetos y habilidades dentro de una mini-ficha ───────────────────────────
select pg_temp.as_ana();
select lives_ok($$select public.create_sheet_item(pg_temp.sheet('Lobo gris'), 'Collar')$$,
  'Ana crea un objeto en su mini-ficha');
select lives_ok($$select public.create_sheet_ability(pg_temp.sheet('Lobo gris'), 'Mordisco')$$,
  'y una habilidad');
select is(jsonb_array_length(public.get_sheet_items(pg_temp.sheet('Lobo gris')) -> 'items'), 1,
  'Ana ve su objeto');
select is(jsonb_array_length(public.get_sheet_abilities(pg_temp.sheet('Lobo gris')) -> 'abilities'), 1,
  'y su habilidad');
select lives_ok($$select public.ensure_item_page(pg_temp.item(pg_temp.sheet('Lobo gris'), 'Collar'))$$,
  'Ana abre la página de su objeto');
select lives_ok($$select public.ensure_ability_page(pg_temp.ability(pg_temp.sheet('Lobo gris'), 'Mordisco'))$$,
  'y la de su habilidad');
select is(public.is_my_item_page(pg_temp.item_page('Collar')), true,
  'Ana escribe en la página del objeto de su mini-ficha');
select is(public.is_my_ability_page(pg_temp.ability_page('Mordisco')), true,
  'y en la de la habilidad');

select pg_temp.as_bruno();
select is(public.get_sheet_items(pg_temp.sheet('Lobo gris')), null, 'Bruno no ve los objetos de la mini-ficha de Ana');
select is(public.is_my_item_page(pg_temp.item_page('Collar')), false,
  'ni escribe en sus páginas');
select throws_ok($$select public.create_sheet_item(pg_temp.sheet('Lobo gris'), 'Intruso')$$, '42501', null,
  'ni crea objetos en ella');

-- ── Una mini-ficha suelta: solo el GM ────────────────────────────────────────
select pg_temp.as_gm();
select lives_ok($$select public.create_sheet_item(pg_temp.sheet('Sombra'), 'Capa')$$, 'el GM crea un objeto en una suelta');
select lives_ok($$select public.ensure_item_page(pg_temp.item(pg_temp.sheet('Sombra'), 'Capa'))$$,
  'y abre su página sin dueño');
select pg_temp.as_ana();
select is(public.get_sheet_items(pg_temp.sheet('Sombra')), null, 'Ana no ve los objetos de una suelta');

-- ── Dar es solo entre personajes ─────────────────────────────────────────────
select pg_temp.as_ana();
select throws_ok(
  $$select public.send_sheet_item(pg_temp.item(pg_temp.sheet('Lobo gris'), 'Collar'), pg_temp.lyra(), 1)$$,
  'P0001', null, 'una mini-ficha no da objetos a un personaje');
select public.create_sheet_item(pg_temp.lyra(), 'Anillo');
select throws_ok(
  $$select public.send_sheet_item(pg_temp.item(pg_temp.lyra(), 'Anillo'), pg_temp.sheet('Lobo gris'), 1)$$,
  'P0001', null, 'ni un personaje a una mini-ficha');

-- ── sheet_copy_content ──────────────────────────────────────────────────────
select pg_temp.as_admin();
-- Origen: el Lobo gris con un objeto de cantidad 3, una habilidad que lo gasta, un temporal y un campo oculto
update public.sheet_items set quantity = 3 where name = 'Collar';
update public.sheet_abilities
set costs = jsonb_build_array(jsonb_build_object('kind', 'item', 'itemId', pg_temp.item(pg_temp.sheet('Lobo gris'), 'Collar'), 'amount', 1))
where name = 'Mordisco';
insert into public.sheet_temp_effects (world_id, sheet_id, name, duration_kind, rounds_left)
values ('a0000000-0000-0000-0000-000000000000', pg_temp.sheet('Lobo gris'), 'Furia', 'rounds', 2);
insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, value, is_hidden, position)
select m.world_id, m.sheet_id, m.page_id, m.id, 'instinto', 'Instinto', 'text', '{"text": "oculto"}', true, 'a0'
from public.sheet_modules m where m.sheet_id = pg_temp.sheet('Lobo gris') and m.key = 'objetos';
-- Destino: una mini-ficha vacía de Bruno
select pg_temp.mini('Copia', 'f2000000-0000-0000-0000-000000000000');
select public.sheet_copy_content(pg_temp.sheet('Lobo gris'), pg_temp.sheet('Copia'));
select is(pg_temp.item_count(pg_temp.sheet('Copia')), 1::bigint, 'la copia tiene el objeto');
select is((select quantity from public.sheet_items where sheet_id = pg_temp.sheet('Copia')), 3, 'con su cantidad');
select is(
  (select (costs -> 0 ->> 'itemId')::uuid from public.sheet_abilities where sheet_id = pg_temp.sheet('Copia')),
  pg_temp.item(pg_temp.sheet('Copia'), 'Collar'), 'y la habilidad gasta el objeto NUEVO, no el original');
select is((select count(*) from public.sheet_temp_effects where sheet_id = pg_temp.sheet('Copia')), 1::bigint,
  'la copia tiene el temporal');
select is((select is_hidden from public.sheet_fields where sheet_id = pg_temp.sheet('Copia') and key = 'instinto'), true,
  'y el campo oculto sigue oculto');
select is((select quantity from public.sheet_items where sheet_id = pg_temp.sheet('Lobo gris')), 3,
  'el origen no cambió');

select * from finish();
rollback;
