-- Tests pgTAP de F2.6: Infobox (propiedades sueltas y pestañas de imagen) y su visibilidad.
--
-- Página "Aldric" para todos. Propiedades: "Rango" (todos) y "Verdadera lealtad" (solo Lyra).
-- Lyra es de Ana; Tork, de Bruno. Los dos juegan en Los Lobos.
begin;
select plan(17);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.box() returns jsonb language sql as $$
  select public.get_page_infobox('b0000000-0000-0000-0000-000000000001');
$$;
create function pg_temp.labels() returns text language sql as $$
  select coalesce(string_agg(p ->> 'label', ',' order by p ->> 'label'), '')
  from jsonb_array_elements(coalesce(pg_temp.box() -> 'properties', '[]')) as p;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name)
  values ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');

-- ── El GM arma la Infobox ────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into public.pages (id, world_id, title, visibility)
  values ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Aldric', 'all');

select lives_ok($$
  insert into public.property_definitions (id, world_id, page_id, key, label, type, section, position) values
    ('00000000-0000-0000-0000-0000000000d1', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'rango', 'Rango', 'text', 'General', 'a0'),
    ('00000000-0000-0000-0000-0000000000d2', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'lealtad', 'Verdadera lealtad', 'text', 'Secretos', 'a1');
  update public.property_definitions set visibility = 'custom', visible_to = '{e1000000-0000-0000-0000-000000000000}'
    where id = '00000000-0000-0000-0000-0000000000d2';
  insert into public.page_property_values (world_id, page_id, property_id, value) values
    ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', '{"text": "Rey"}'),
    ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d2', '{"text": "La Orden Negra"}');
$$, 'el GM crea dos propiedades con su valor');
select throws_ok($$
  insert into public.property_definitions (world_id, page_id, key, label, type)
  values ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'rango', 'Otro', 'text')
$$, '23505', null, 'la clave de una propiedad no se repite en la misma página');
select is(pg_temp.labels(), 'Rango,Verdadera lealtad', 'el GM ve todas las filas');
select is(pg_temp.box() -> 'properties' -> 1 ->> 'visibility', 'custom', 'y su visibilidad');

-- ── Cada jugador ve lo suyo ──────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.labels(), 'Rango,Verdadera lealtad', 'Ana (Lyra) ve la fila secreta revelada a Lyra');
select is(pg_temp.box() -> 'properties' -> 0 -> 'visibility', 'null'::jsonb, 'un jugador no recibe la visibilidad (F-21)');

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.labels(), 'Rango', 'Bruno no ve ni el nombre de la fila secreta');
select is((select count(*)::int from public.page_property_values), 1, 'ni su valor leyendo la tabla');
select throws_ok($$ select eff_visibility from public.property_definitions $$, '42501', null,
  'un jugador no puede leer las columnas de visibilidad');

-- ── Valor oculto dentro de una fila visible ──────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.page_property_values set visibility = 'gm' where property_id = '00000000-0000-0000-0000-0000000000d1';
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.box() -> 'properties' -> 0 -> 'value', 'null'::jsonb,
  'si solo se oculta el valor, la fila se ve pero el valor no viaja');

-- ── Herencia de la página ────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.pages set visibility = 'custom', visible_to = '{e2000000-0000-0000-0000-000000000000}'
  where id = 'b0000000-0000-0000-0000-000000000001';
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.box(), null, 'si la página pasa a ser solo de Tork, Ana no recibe su Infobox');
select is((select count(*)::int from public.property_definitions), 0,
  'ni leyendo la tabla (la cascada llegó a las propiedades)');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.labels(), 'Rango', 'Bruno sigue viendo solo Rango (la secreta era de Lyra: intersección vacía)');

-- ── Pestañas de imagen ───────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.pages set visibility = 'all' where id = 'b0000000-0000-0000-0000-000000000001';
insert into public.assets (id, world_id, storage_path, mime, size_bytes) values
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000',
   'a0000000-0000-0000-0000-000000000000/c0000000-0000-0000-0000-000000000001.webp', 'image/webp', 10);
insert into public.infobox_images (world_id, page_id, label, asset_id, visibility) values
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'Joven', 'c0000000-0000-0000-0000-000000000001', 'all'),
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'Corrompido', null, 'gm');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(
  (select string_agg(i ->> 'label', ',') from jsonb_array_elements(pg_temp.box() -> 'images') as i),
  'Joven', 'Ana ve solo la pestaña de imagen revelada');
select is((select count(*)::int from public.assets), 1, 'y puede leer su imagen (la usa una pestaña visible)');

-- ── Los jugadores no escriben (R-04) ─────────────────────────────────
select throws_ok($$
  insert into public.property_definitions (world_id, page_id, key, label, type)
  values ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'hack', 'Hack', 'text')
$$, '42501', null, 'un jugador no puede crear propiedades');
update public.page_property_values set value = '{"text": "Hackeado"}';
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(
  (select count(*)::int from public.page_property_values where value ->> 'text' = 'Hackeado'), 0,
  'ni cambiar valores');

select * from finish();
rollback;
