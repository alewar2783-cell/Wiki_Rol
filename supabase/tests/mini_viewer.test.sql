-- Tests pgTAP de quién ve una ficha (FM parte 5): personajes, mini-fichas y modelos, la lectura de get_sheet, el acceso
-- a la página de notas y el retrato de una mini-ficha.
begin;
select plan(25);
-- El seed trae mini-fichas y un modelo de ejemplo (para los e2e): este test cuenta y busca por nombre, así que parte sin ellos
delete from public.character_sheets where kind in ('mini', 'model');

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'cora@test.local', '{"full_name": "Cora"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.as_bruno() returns void language sql as $$ select pg_temp.act_as('33333333-3333-3333-3333-333333333333'); $$;
create function pg_temp.as_cora() returns void language sql as $$ select pg_temp.act_as('44444444-4444-4444-4444-444444444444'); $$;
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
create function pg_temp.new_page(p_playthrough uuid, p_title text) returns uuid language sql security definer as $$
  insert into public.pages (world_id, playthrough_id, title, position)
  values ('a0000000-0000-0000-0000-000000000000', p_playthrough, p_title, 'a0') returning id;
$$;
create function pg_temp.mini(p_name text, p_owner uuid, p_playthrough uuid default 'd1000000-0000-0000-0000-000000000000')
returns uuid language sql security definer as $$
  insert into public.character_sheets (world_id, kind, playthrough_id, owner_participation_id, name, page_id)
  values ('a0000000-0000-0000-0000-000000000000', 'mini', p_playthrough, p_owner, p_name,
          pg_temp.new_page(p_playthrough, p_name))
  returning id;
$$;
create function pg_temp.make_public(p_sheet uuid, p_key text) returns void language sql security definer as $$
  insert into public.sheet_modules (world_id, sheet_id, page_id, key, label, "group", is_public, position)
  select world_id, id, page_id, p_key, p_key, 'stats', true, 'a0' from public.character_sheets where id = p_sheet;
$$;
create function pg_temp.viewer(p_sheet uuid, p_as uuid default null) returns text language sql as $$
  select public.sheet_viewer(p_sheet, p_as);
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-mini-viewer', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333'),
  ('a0000000-0000-0000-0000-000000000000', '44444444-4444-4444-4444-444444444444');
insert into public.campaigns (id, world_id, name) values
  ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Las Garzas');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333'),
  ('e3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Mira', '44444444-4444-4444-4444-444444444444');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'),
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000001', 'e3000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f2000000-0000-0000-0000-000000000000');

-- Mini-fichas de Lyra: una asignada, una suelta, una despedida y una de otra partida (de Mira)
select pg_temp.mini('Lobo gris', 'f1000000-0000-0000-0000-000000000000');
select pg_temp.mini('Sombra', null);
select pg_temp.mini('Búho', 'f1000000-0000-0000-0000-000000000000');
update public.character_sheets set dismissed_at = now() where name = 'Búho';
select pg_temp.mini('Garza', 'f3000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000001');
-- Un modelo del mundo
insert into public.character_sheets (world_id, kind, name, page_id)
values ('a0000000-0000-0000-0000-000000000000', 'model', 'Modelo',
        pg_temp.new_page(null, 'Modelo'));

-- ── Personajes: igual que antes ───────────────────────────────────────────
select pg_temp.as_ana();
select is(pg_temp.viewer(pg_temp.lyra()), 'owner', 'Ana es dueña de la ficha de Lyra');
select pg_temp.as_bruno();
select is(pg_temp.viewer(pg_temp.lyra()), 'mate', 'Bruno es compañero de Lyra');
select pg_temp.as_cora();
select is(pg_temp.viewer(pg_temp.lyra()), null, 'Cora, de otra partida, no ve la ficha de Lyra');
select pg_temp.as_gm();
select is(pg_temp.viewer(pg_temp.lyra()), 'gm', 'el GM la ve entera');

-- ── Mini-ficha asignada ───────────────────────────────────────────────────
select pg_temp.as_ana();
select is(pg_temp.viewer(pg_temp.sheet('Lobo gris')), 'owner', 'Ana es dueña de su Lobo gris');
select is(public.is_my_sheet_page((select page_id from public.character_sheets where name = 'Lobo gris')), true,
  'y escribe en sus notas');
select pg_temp.as_bruno();
select is(pg_temp.viewer(pg_temp.sheet('Lobo gris')), 'mate', 'Bruno es compañero de la mini-ficha');
select is(public.get_sheet(pg_temp.sheet('Lobo gris')), null, 'pero sin módulos públicos no recibe nada');
select pg_temp.as_admin();
select pg_temp.make_public(pg_temp.sheet('Lobo gris'), 'aspecto');
select pg_temp.as_bruno();
select is(public.get_sheet(pg_temp.sheet('Lobo gris')) ->> 'viewer', 'mate', 'con un módulo público sí la lee');
select pg_temp.as_cora();
select is(pg_temp.viewer(pg_temp.sheet('Lobo gris')), null, 'Cora, de otra partida, no la ve');
select pg_temp.as_gm();
select is(pg_temp.viewer(pg_temp.sheet('Lobo gris')), 'gm', 'el GM la ve entera');

-- ── Suelta, despedida y modelo ────────────────────────────────────────────
select pg_temp.as_ana();
select is(pg_temp.viewer(pg_temp.sheet('Sombra')), null, 'una mini-ficha suelta no la ve Ana');
select pg_temp.as_gm();
select is(pg_temp.viewer(pg_temp.sheet('Sombra')), 'gm', 'pero sí el GM');
select pg_temp.as_ana();
select is(pg_temp.viewer(pg_temp.sheet('Búho')), 'owner', 'una despedida la sigue viendo su dueña');
select pg_temp.as_admin();
select pg_temp.make_public(pg_temp.sheet('Búho'), 'aspecto');
select pg_temp.as_bruno();
select is(pg_temp.viewer(pg_temp.sheet('Búho')), null, 'pero un compañero no ve una despedida, aunque tenga un módulo público');
select is(pg_temp.viewer(pg_temp.sheet('Modelo')), null, 'un modelo no lo ve un jugador');
select pg_temp.as_gm();
select is(pg_temp.viewer(pg_temp.sheet('Modelo')), 'gm', 'el GM sí');

-- ── Reasignar: el acceso cambia en el acto ────────────────────────────────
select pg_temp.as_admin();
update public.character_sheets set owner_participation_id = 'f2000000-0000-0000-0000-000000000000' where name = 'Lobo gris';
select pg_temp.as_ana();
select is(pg_temp.viewer(pg_temp.sheet('Lobo gris')), 'mate', 'reasignado a Tork, Ana pasa a ser compañera');
select pg_temp.as_bruno();
select is(pg_temp.viewer(pg_temp.sheet('Lobo gris')), 'owner', 'y Bruno, dueño');

-- ── «Ver como…» ───────────────────────────────────────────────────────────
select pg_temp.as_gm();
select is(pg_temp.viewer(pg_temp.sheet('Lobo gris'), 'f1000000-0000-0000-0000-000000000000'), 'mate',
  'el GM viendo como Lyra ve la mini-ficha de Tork como compañera');

-- ── get_sheet de una mini-ficha ───────────────────────────────────────────
select is(public.get_sheet(pg_temp.sheet('Sombra')) -> 'character' ->> 'name', 'Sombra',
  'el nombre del personaje en una mini-ficha es el de la mini-ficha');
select is(public.get_sheet(pg_temp.sheet('Sombra')) ->> 'kind', 'mini', 'get_sheet dice de qué tipo es');
select is(public.get_sheet(pg_temp.lyra()) -> 'character' ->> 'name', 'Lyra', 'y el de un personaje sigue siendo el suyo');

-- ── Notas y retrato ───────────────────────────────────────────────────────
select pg_temp.as_ana();
select is(public.is_my_sheet_page((select page_id from public.character_sheets where name = 'Sombra')), false,
  'Ana no escribe en las notas de una mini-ficha ajena');
select pg_temp.as_bruno();
select throws_ok($$select public.set_mini_portrait(pg_temp.sheet('Sombra'), null)$$, '42501', null,
  'Bruno no cambia el retrato de una mini-ficha ajena');

select * from finish();
rollback;
