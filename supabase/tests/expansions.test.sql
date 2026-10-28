-- Tests pgTAP de F4.5: expansiones (PERMISSIONS §3.9 y §9.1).
-- Campaña Norte: "Los Lobos" (Lyra de Ana, Tork de Bruno) y "Solo de Ana" (Lyra).
-- Campaña Desierto: "Arena" (Kael de Bruno, Zara de Carla). La expansión "Magia oscura" se
-- habilita en Norte y se activa solo en Los Lobos.
begin;
select plan(29);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('55555555-5555-5555-5555-555555555555', 'carla@test.local', '{"full_name": "Carla"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
-- ¿Ve la página? (y si su personaje activo la conoce)
create function pg_temp.sees(p_page uuid) returns text language sql as $$
  select coalesce((select case when known_by_active then 'sí' else 'sí (no lo sabe)' end
                   from public.get_page_view(p_page)), 'no');
$$;
create function pg_temp.set_active(p_user uuid, p_participation uuid) returns void language sql as $$
  update public.world_members set active_participation_id = p_participation
  where world_id = 'a0000000-0000-0000-0000-000000000000' and user_id = p_user;
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333'),
  ('a0000000-0000-0000-0000-000000000000', '55555555-5555-5555-5555-555555555555');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte'),
  ('c2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Desierto');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Solo de Ana'),
  ('d3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c2000000-0000-0000-0000-000000000000', 'Arena');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333'),
  ('e3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Kael', '33333333-3333-3333-3333-333333333333'),
  ('e4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Zara', '55555555-5555-5555-5555-555555555555');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'), -- Lyra · Los Lobos
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'), -- Lyra · Solo de Ana
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'), -- Tork · Los Lobos
  ('f4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd3000000-0000-0000-0000-000000000000', 'e3000000-0000-0000-0000-000000000000'), -- Kael · Arena
  ('f5000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd3000000-0000-0000-0000-000000000000', 'e4000000-0000-0000-0000-000000000000'); -- Zara · Arena
select pg_temp.set_active('22222222-2222-2222-2222-222222222222', 'f1000000-0000-0000-0000-000000000000');
select pg_temp.set_active('33333333-3333-3333-3333-333333333333', 'f3000000-0000-0000-0000-000000000000');
select pg_temp.set_active('55555555-5555-5555-5555-555555555555', 'f5000000-0000-0000-0000-000000000000');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$
  insert into public.expansions (id, world_id, name) values
    ('ee000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Magia oscura')
$$, 'El GM crea una expansión');
select throws_ok($$
  insert into public.playthrough_expansions (playthrough_id, expansion_id, world_id) values
    ('d1000000-0000-0000-0000-000000000000', 'ee000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000')
$$, '23514', null, 'No se activa en una partida si no está habilitada en su campaña');
select lives_ok($$
  insert into public.campaign_expansions (campaign_id, expansion_id, world_id) values
    ('c1000000-0000-0000-0000-000000000000', 'ee000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000');
  insert into public.playthrough_expansions (playthrough_id, expansion_id, world_id) values
    ('d1000000-0000-0000-0000-000000000000', 'ee000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000')
$$, 'Se habilita en Norte y se activa en Los Lobos');

-- Contenido de la expansión: una página para todos, una oculta y otra revelada a Tork
insert into public.pages (id, world_id, title, visibility, visible_to, expansion_id) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Liche', 'all', '{}', 'ee000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'Ritual', 'gm', '{}', 'ee000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', 'Pacto de Tork', 'custom', '{e2000000-0000-0000-0000-000000000000}', 'ee000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000009', 'a0000000-0000-0000-0000-000000000000', 'Bestiario', 'all', '{}', null);
insert into public.blocks (id, world_id, page_id, type, content, position) values
  ('00000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'paragraph', '{}', 'a0');
-- Una colección con una columna de la expansión
insert into public.collections (id, world_id, root_page_id) values
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000009');
insert into public.property_definitions (id, world_id, collection_id, key, label, type, expansion_id) values
  ('90000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'nivel', 'Nivel', 'number', null),
  ('90000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'corrupcion', 'Corrupción', 'number', 'ee000000-0000-0000-0000-000000000001');

reset role;
select is(
  (select eff_visibility::text || ':' || array_to_string(array(select unnest(eff_visible_to) order by 1), ',')
   from public.pages where id = 'b0000000-0000-0000-0000-000000000001'),
  'custom:f1000000-0000-0000-0000-000000000000,f3000000-0000-0000-0000-000000000000',
  'Una página "para todos" de la expansión es solo para las participaciones de Los Lobos');
select is((select eff_visibility::text from public.blocks where id = '00000000-0000-0000-0000-0000000000a1'),
  'custom', 'Sus bloques heredan el recorte');

-- ── Quién la ve ───────────────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.sees('b0000000-0000-0000-0000-000000000001'), 'sí', 'Ana (Lyra · Los Lobos) ve la página');
select is((select string_agg(name, ',') from public.expansions), 'Magia oscura', 'Ana ve el nombre de la expansión');
select is(public.get_page_badges('b0000000-0000-0000-0000-000000000001') -> 'expansion' ->> 'name', 'Magia oscura',
  'La página lleva la insignia de su expansión');
select is(pg_temp.sees('b0000000-0000-0000-0000-000000000002'), 'no', 'Lo oculto dentro de la expansión sigue oculto');
select is(pg_temp.sees('b0000000-0000-0000-0000-000000000003'), 'no', 'Lo revelado a Tork no lo ve Ana');
select ok(
  (select columns::text like '%Corrupción%' from (select public.get_collection_entries('c0000000-0000-0000-0000-000000000001') -> 'columns' as columns) x),
  'Ana ve la columna de la expansión');
reset role;
select pg_temp.set_active('22222222-2222-2222-2222-222222222222', 'f2000000-0000-0000-0000-000000000000');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.sees('b0000000-0000-0000-0000-000000000001'), 'sí (no lo sabe)',
  'Con Lyra · Solo de Ana activa, la ve con "¡El personaje no sabe esto!"');

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.sees('b0000000-0000-0000-0000-000000000003'), 'sí', 'Bruno (Tork) ve lo revelado a Tork');
reset role;
select pg_temp.set_active('33333333-3333-3333-3333-333333333333', 'f4000000-0000-0000-0000-000000000000');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.sees('b0000000-0000-0000-0000-000000000001'), 'sí (no lo sabe)',
  'Con Kael · Arena activo, Bruno la ve con el aviso');

select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select is(pg_temp.sees('b0000000-0000-0000-0000-000000000001'), 'no', 'Carla (solo Arena) no ve la página');
select is((select count(*)::int from public.expansions), 0, 'Carla no ve ni el nombre de la expansión');
select is(public.get_page_badges('b0000000-0000-0000-0000-000000000001'), null, 'Ni su insignia');
select is((select count(*)::int from public.search_world('a0000000-0000-0000-0000-000000000000', 'liche')), 0,
  'La búsqueda no se la encuentra');
select ok(
  (select (public.get_collection_entries('c0000000-0000-0000-0000-000000000001') -> 'columns')::text not like '%Corrupción%'),
  'La columna de la expansión no le llega');

-- ── Desactivar, reactivar y unirse a la partida ───────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.playthrough_expansions set active = false
where playthrough_id = 'd1000000-0000-0000-0000-000000000000';
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.sees('b0000000-0000-0000-0000-000000000001'), 'no', 'Al desactivarla, Ana deja de verla');
reset role;
select is((select count(*)::int from public.pages where expansion_id is not null
                                              and world_id = 'a0000000-0000-0000-0000-000000000000'), 3,
  'Desactivar no borra el contenido');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.playthrough_expansions set active = true
where playthrough_id = 'd1000000-0000-0000-0000-000000000000';
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.sees('b0000000-0000-0000-0000-000000000001'), 'sí (no lo sabe)', 'Al reactivarla, vuelve');

reset role;
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f6000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e4000000-0000-0000-0000-000000000000');
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select is(pg_temp.sees('b0000000-0000-0000-0000-000000000001'), 'sí (no lo sabe)',
  'Si Zara se une a Los Lobos, Carla ve el contenido sin que el GM haga nada');

-- ── Revelar las páginas ocultas de la expansión ───────────────────────
select throws_ok($$ select public.reveal_expansion_pages('ee000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'Un jugador no puede revelar una expansión');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(public.reveal_expansion_pages('ee000000-0000-0000-0000-000000000001'), 1,
  'El GM revela las páginas ocultas de la expansión');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.sees('b0000000-0000-0000-0000-000000000002'), 'sí (no lo sabe)',
  'La página revelada se ve (solo en partidas con la expansión)');

-- ── Una plantilla de la expansión crea páginas de la expansión ────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.save_page_as_template('b0000000-0000-0000-0000-000000000001', 'No muerto');
create temporary table made as
select public.create_page_from_template((select id from public.templates where name = 'No muerto'), 'Espectro') as id;
select is((select p.expansion_id from public.pages p join made on made.id = p.id),
  'ee000000-0000-0000-0000-000000000001'::uuid, 'La página creada con una plantilla de la expansión es de la expansión');

-- ── Deshabilitarla en la campaña la quita de sus partidas ─────────────
delete from public.campaign_expansions where campaign_id = 'c1000000-0000-0000-0000-000000000000';
select is((select count(*)::int from public.playthrough_expansions), 0,
  'Deshabilitarla en la campaña la desactiva en sus partidas');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.sees('b0000000-0000-0000-0000-000000000001'), 'no', 'Y su contenido desaparece');

select * from finish();
rollback;
