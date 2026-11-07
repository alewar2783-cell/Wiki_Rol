-- Tests pgTAP de crear una mini-ficha (FM parte 5): permisos, molde, nombre y límites.
begin;
select plan(17);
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
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.tpl(p_preset text) returns uuid language sql security definer as $$
  select id from public.sheet_templates where world_id = 'a0000000-0000-0000-0000-000000000000' and preset = p_preset;
$$;
create function pg_temp.sheet(p_name text) returns uuid language sql security definer as $$
  select id from public.character_sheets where name = p_name;
$$;
create function pg_temp.mod_keys(p_sheet uuid) returns text language sql security definer as $$
  select string_agg(key, ',' order by key) from public.sheet_modules where sheet_id = p_sheet;
$$;
create function pg_temp.folder_count() returns bigint language sql security definer as $$
  select count(*) from public.pages
  where playthrough_id = 'd1000000-0000-0000-0000-000000000000' and kind = 'folder' and title like 'Fichas · %';
$$;
create function pg_temp.page_parent_is_folder(p_sheet uuid) returns boolean language sql security definer as $$
  select exists (select 1 from public.character_sheets s join public.pages p on p.id = s.page_id
                 join public.pages f on f.id = p.parent_id where s.id = p_sheet and f.kind = 'folder');
$$;
create function pg_temp.pt1() returns uuid language sql as $$ select 'd1000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.pt2() returns uuid language sql as $$ select 'd1000000-0000-0000-0000-000000000001'::uuid; $$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-mini-create', '11111111-1111-1111-1111-111111111111');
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
select public.build_participation_sheet('f3000000-0000-0000-0000-000000000000');

-- ── Un jugador crea una para su personaje ───────────────────────────────────
select pg_temp.as_ana();
select lives_ok(
  $$select public.create_mini_sheet(pg_temp.pt1(), 'Lobo gris', pg_temp.tpl('mini_companero'), 'f1000000-0000-0000-0000-000000000000')$$,
  'Ana crea «Lobo gris» con el molde Compañero');
select is((select kind from public.character_sheets where id = pg_temp.sheet('Lobo gris')), 'mini', 'es una mini-ficha');
select is((select owner_participation_id from public.character_sheets where id = pg_temp.sheet('Lobo gris')),
  'f1000000-0000-0000-0000-000000000000'::uuid, 'asignada a Lyra');
select is(pg_temp.mod_keys(pg_temp.sheet('Lobo gris')),
  'estadisticas,estados,habilidades,identidad,objetos,recursos', 'con los módulos del molde');
select ok(pg_temp.page_parent_is_folder(pg_temp.sheet('Lobo gris')), 'y su página de notas está en la carpeta de fichas');
select lives_ok(
  $$select public.create_mini_sheet(pg_temp.pt1(), 'Búho', pg_temp.tpl('mini_invocacion'))$$,
  'sin decir el dueño, a Ana (que tiene un solo personaje) le toca el suyo');
select throws_ok(
  $$select public.create_mini_sheet(pg_temp.pt1(), 'Ajeno', pg_temp.tpl('mini_companero'), 'f2000000-0000-0000-0000-000000000000')$$,
  '42501', null, 'Ana no puede crear una mini-ficha para el personaje de Bruno');
select throws_ok(
  $$select public.create_mini_sheet(pg_temp.pt2(), 'Fuera', pg_temp.tpl('mini_companero'), 'f3000000-0000-0000-0000-000000000000')$$,
  '42501', null, 'ni en una partida donde no juega');

-- ── Lo que se valida ────────────────────────────────────────────────────────
select throws_ok(
  $$select public.create_mini_sheet(pg_temp.pt1(), 'X', pg_temp.tpl('dnd_simplificado'))$$,
  '22023', null, 'un molde de personaje no sirve');
select throws_ok(
  $$select public.create_mini_sheet(pg_temp.pt1(), '  ', pg_temp.tpl('mini_companero'))$$,
  '22023', null, 'el nombre no puede estar vacío');
select throws_ok(
  $$select public.create_mini_sheet(pg_temp.pt1(), repeat('x', 81), pg_temp.tpl('mini_companero'))$$,
  '22023', null, 'ni pasar de 80 letras');

-- ── El GM ───────────────────────────────────────────────────────────────────
select pg_temp.as_gm();
select lives_ok($$select public.create_mini_sheet(pg_temp.pt1(), 'Sombra', pg_temp.tpl('mini_invocacion'))$$,
  'el GM crea una mini-ficha suelta');
select throws_ok(
  $$select public.create_mini_sheet(pg_temp.pt1(), 'Cruzada', pg_temp.tpl('mini_companero'), 'f3000000-0000-0000-0000-000000000000')$$,
  '22023', null, 'pero no la asigna a un personaje de otra partida');
select pg_temp.as_ana();
select is(public.sheet_viewer(pg_temp.sheet('Sombra')), null, 'Ana no ve la mini-ficha suelta');

-- ── Límites ─────────────────────────────────────────────────────────────────
-- Un mismo personaje: 20 y no más (Mira, en la otra partida)
select pg_temp.as_gm();
select count(public.create_mini_sheet(pg_temp.pt2(), 'Garza ' || g, pg_temp.tpl('mini_invocacion'),
                                      'f3000000-0000-0000-0000-000000000000'))
from generate_series(1, 20) g;
select throws_ok(
  $$select public.create_mini_sheet(pg_temp.pt2(), 'Garza 21', pg_temp.tpl('mini_invocacion'), 'f3000000-0000-0000-0000-000000000000')$$,
  'P0001', 'mini_limit', 'la mini-ficha 21 de un mismo personaje no entra');
-- La partida 1 tiene 3 vivas (Lobo gris, Búho y Sombra): se llena hasta 40
select pg_temp.as_gm();
select count(public.create_mini_sheet(pg_temp.pt1(), 'Relleno ' || g, pg_temp.tpl('mini_invocacion')))
from generate_series(1, 37) g;
select throws_ok(
  $$select public.create_mini_sheet(pg_temp.pt1(), 'Una de más', pg_temp.tpl('mini_invocacion'))$$,
  'P0001', 'mini_limit', 'la mini-ficha 41 de la partida no entra');
select pg_temp.as_admin();
update public.character_sheets set dismissed_at = now() where name = 'Relleno 1';
select pg_temp.as_gm();
select lives_ok($$select public.create_mini_sheet(pg_temp.pt1(), 'Entra ahora', pg_temp.tpl('mini_invocacion'))$$,
  'una despedida no cuenta para el límite');

select * from finish();
rollback;
