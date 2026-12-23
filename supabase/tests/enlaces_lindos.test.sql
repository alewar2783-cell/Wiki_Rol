-- Tests pgTAP de los enlaces lindos (T11): un nombre por partida sin delatar a los personajes ocultos, y buscar fichas y
-- páginas por su nombre con los permisos de quien pregunta. Lo oculto y lo que no existe responden siempre igual.
--
-- GM, Ana y Bruno son del mundo; Carla y Dora no tienen nada hasta que se unen.
begin;
select plan(47);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('55555555-5555-5555-5555-555555555555', 'carla@test.local', '{"full_name": "Carla"}'),
  ('66666666-6666-6666-6666-666666666666', 'dora@test.local', '{"full_name": "Dora"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.sheet_of(p_part uuid) returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = p_part;
$$;
-- Lo que responde una dirección de ficha o de página, en una línea (vacío = «no encontrada»)
create function pg_temp.sheet_at(p_playthrough text, p_name text) returns text language sql as $$
  select coalesce(string_agg(character_name || '@' || playthrough_name || '@' || campaign_name, ', '), '')
  from public.resolve_sheet_address('eldoria-lindos', p_playthrough, p_name);
$$;
create function pg_temp.page_at(p_scope text, p_title text) returns text language sql as $$
  select coalesce(string_agg(right(id::text, 4), ', ' order by id), '')
  from public.resolve_page_address('eldoria-lindos', p_scope, p_title);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-lindos', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name)
  values ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Cuervos');
insert into public.playthrough_invites (id, world_id, playthrough_id, code) values
  ('9a000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'LINDOS0001'),
  ('9b000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'LINDOS0002');
-- Lyra es de Ana y Tork de Bruno, en Los Lobos; Kael no tiene jugador: es un secreto del GM
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra Vientoalto', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333'),
  ('e3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Kael', null);
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'),
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e3000000-0000-0000-0000-000000000000');
select public.build_participation_sheet(id) from public.participations where world_id = 'a0000000-0000-0000-0000-000000000000';

-- ── Cómo se escribe una dirección ────────────────────────────────────
select is(public.address_slug('  La Cueva de Ébano: ¿ñandú? '), 'la-cueva-de-ebano-nandu', 'sin tildes, signos ni espacios de más');
select is(public.address_slug('???'), '', 'un título de símbolos no da ninguna dirección');
select is(length(public.address_slug(repeat('ab ', 60))) <= 60, true, 'y nunca pasa de 60 letras');

-- ── Un nombre por partida: unirse ────────────────────────────────────
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select throws_ok($$ select * from public.join_playthrough('LINDOS0001', null, '  LYRÁ   vientoalto ') $$,
  '23505', null, 'no se puede entrar con el nombre de otro personaje de la partida (sin mirar mayúsculas, tildes ni espacios)');
select is((select count(*)::int from public.worlds), 0, 'y no queda a medias: Carla sigue sin ser del mundo');
select lives_ok($$ select * from public.join_playthrough('LINDOS0002', null, 'Lyra Vientoalto') $$,
  'en otra partida el mismo nombre se puede usar');
-- El nombre lo tiene un personaje oculto del GM: se entra igual que con un nombre libre
select pg_temp.act_as('66666666-6666-6666-6666-666666666666');
select lives_ok($$ select * from public.join_playthrough('LINDOS0001', null, 'Kael') $$,
  'si el nombre lo tiene un personaje oculto, el jugador entra sin error ni señal');
select is((select count(*)::int from public.characters where name = 'Kael'), 1, 'y solo ve el suyo');

-- ── Renombrar, reactivar y asignar (el GM) ───────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.characters where name = 'Kael'), 2, 'el GM ve los dos');
select throws_ok($$ update public.characters set name = 'lyra vientoalto' where id = 'e2000000-0000-0000-0000-000000000000' $$,
  '23505', null, 'renombrar a un nombre ocupado, no');
select lives_ok($$ update public.characters set name = 'Lyra  Vientoalto' where id = 'e1000000-0000-0000-0000-000000000000' $$,
  'cambiar cómo se escribe el propio, sí');
select lives_ok($$ update public.characters set name = 'Lyra Vientoalto' where id = 'e1000000-0000-0000-0000-000000000000' $$, 'y volver');
select throws_ok($$ select public.assign_character_player('e3000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333') $$,
  '23505', null, 'pasarle a un jugador el personaje oculto que se llama igual que uno visible: se le avisa al GM');
select lives_ok($$ update public.characters set status = 'retired' where id = 'e2000000-0000-0000-0000-000000000000' $$, 'Tork se retira');
select lives_ok($$ update public.characters set name = 'Tork' where name = 'Kael' and player_user_id is not null $$, 'su nombre queda libre');
select throws_ok($$ update public.characters set status = 'active' where id = 'e2000000-0000-0000-0000-000000000000' $$,
  '23505', null, 'y ya no puede volver con el mismo');
select lives_ok($$ update public.participations set status = 'left' where character_id in
    (select id from public.characters where name = 'Tork' and status = 'active') $$, 'el otro deja la partida');
select lives_ok($$ update public.characters set status = 'active' where id = 'e2000000-0000-0000-0000-000000000000' $$, 'entonces sí');
select throws_ok($$ update public.participations set status = 'active' where status = 'left' $$,
  '23505', null, 'volver a la partida con un nombre ocupado, tampoco');
select lives_ok($$ select * from public.create_unassigned_character('d1000000-0000-0000-0000-000000000000', 'Tork') $$,
  'el GM puede preparar uno oculto con un nombre usado');

-- ── Fichas por su dirección ──────────────────────────────────────────
select is(pg_temp.sheet_at('los-lobos', 'lyra-vientoalto'), 'Lyra Vientoalto@Los Lobos@Norte', 'el GM encuentra la ficha por partida y nombre');
select is(pg_temp.sheet_at('los-lobos', 'kael'), 'Kael@Los Lobos@Norte', 'y la del personaje oculto');
select is(public.get_sheet_address(pg_temp.sheet_of('f3000000-0000-0000-0000-000000000000')), 'los-lobos/kael', 'que para él tiene dirección linda');
select is(public.get_sheet_address(pg_temp.sheet_of('f2000000-0000-0000-0000-000000000000')), null, 'los Tork que ve se repiten: les queda el código');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(public.get_sheet_address(pg_temp.sheet_of('f1000000-0000-0000-0000-000000000000')), 'los-lobos/lyra-vientoalto', 'la ficha de Ana tiene dirección linda');
select is(pg_temp.sheet_at('Los Lobos', 'Lyra Vientoalto'), 'Lyra Vientoalto@Los Lobos@Norte', 'escrita a mano también la encuentra');
select is(pg_temp.sheet_at('los-lobos', 'kael'), pg_temp.sheet_at('los-lobos', 'nadie-se-llama-asi'), 'el personaje oculto responde igual que uno que no existe');
select is(pg_temp.sheet_at('los-lobos', 'kael'), '', 'o sea, nada');
select is(public.get_sheet_address(pg_temp.sheet_of('f3000000-0000-0000-0000-000000000000')),
  public.get_sheet_address('00000000-0000-0000-0000-00000000dead'), 'y con su código tampoco se le saca el nombre');
select is(pg_temp.sheet_at('', ''), '', 'una dirección vacía no trae nada');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ update public.characters set name = 'Importar' where id = 'e1000000-0000-0000-0000-000000000000' $$, 'un personaje llamado «Importar»');
select is(public.get_sheet_address(pg_temp.sheet_of('f1000000-0000-0000-0000-000000000000')), null, 'conserva el código: /importar es otra pantalla');

-- ── Páginas por su dirección ─────────────────────────────────────────
insert into public.pages (id, world_id, title, visibility, campaign_id, playthrough_id) values
  ('b0000000-0000-0000-0000-00000000c001', 'a0000000-0000-0000-0000-000000000000', 'La cueva', 'all', null, null),
  ('b0000000-0000-0000-0000-00000000c002', 'a0000000-0000-0000-0000-000000000000', 'La cueva', 'all', null, 'd1000000-0000-0000-0000-000000000000'),
  ('b0000000-0000-0000-0000-00000000c003', 'a0000000-0000-0000-0000-000000000000', 'La cueva', 'all', 'c0000000-0000-0000-0000-000000000000', null),
  ('b0000000-0000-0000-0000-00000000c004', 'a0000000-0000-0000-0000-000000000000', 'El faro', 'all', null, null),
  ('b0000000-0000-0000-0000-00000000c005', 'a0000000-0000-0000-0000-000000000000', 'El faro', 'gm', null, null),
  ('b0000000-0000-0000-0000-00000000c006', 'a0000000-0000-0000-0000-000000000000', 'La traición del rey', 'gm', null, null),
  ('b0000000-0000-0000-0000-00000000c007', 'a0000000-0000-0000-0000-000000000000', 'Sala deadbeef', 'all', null, null),
  ('b0000000-0000-0000-0000-00000000c008', 'a0000000-0000-0000-0000-000000000000', '¿?', 'all', null, null);
select is(public.get_page_address('b0000000-0000-0000-0000-00000000c005'), null, 'el GM ve dos «El faro»: les queda el código');
select is(pg_temp.page_at(null, 'el-faro'), 'c004, c005', 'y la dirección linda le ofrece los dos');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(public.get_page_address('b0000000-0000-0000-0000-00000000c001'), 'la-cueva', 'la página del mundo');
select is(public.get_page_address('b0000000-0000-0000-0000-00000000c002'), 'los-lobos/la-cueva', 'la de la partida lleva su nombre');
select is(public.get_page_address('b0000000-0000-0000-0000-00000000c003'), 'norte/la-cueva', 'la de la campaña, el suyo');
select is(pg_temp.page_at(null, 'la-cueva') || ' ' || pg_temp.page_at('los-lobos', 'la-cueva') || ' ' || pg_temp.page_at('norte', 'la-cueva'),
  'c001 c002 c003', 'y cada dirección lleva a la suya');
select is(public.get_page_address('b0000000-0000-0000-0000-00000000c004'), 'el-faro', 'Ana ve un solo «El faro»: le queda linda, sin pista del otro');
select is(pg_temp.page_at(null, 'el-faro'), 'c004', 'y la abre directo');
select is(pg_temp.page_at(null, 'la-traicion-del-rey') || '|' || coalesce(public.get_page_address('b0000000-0000-0000-0000-00000000c006'), 'null'),
  pg_temp.page_at(null, 'algo-inventado') || '|' || coalesce(public.get_page_address('00000000-0000-0000-0000-00000000dead'), 'null'),
  'una página oculta responde igual que una que no existe, por nombre y por código');
select is(public.page_title_taken('a0000000-0000-0000-0000-000000000000', 'La traición del rey'),
  public.page_title_taken('a0000000-0000-0000-0000-000000000000', 'Algo inventado'), 'el aviso de título repetido tampoco la delata');
select is(public.page_title_taken('a0000000-0000-0000-0000-000000000000', ' la CUEVA '), true, 'pero sí avisa por una que ve');
select is(coalesce(public.get_page_address('b0000000-0000-0000-0000-00000000c007'), 'código') || ' ' ||
  coalesce(public.get_page_address('b0000000-0000-0000-0000-00000000c008'), 'código'), 'código código',
  'un título que parece un código, o hecho de símbolos, conserva el código');

-- ── Quien no es del mundo ────────────────────────────────────────────
select pg_temp.as_admin();
delete from public.world_members where user_id = '33333333-3333-3333-3333-333333333333';
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.page_at(null, 'la-cueva') || pg_temp.sheet_at('los-lobos', 'importar'), '', 'quien no es del mundo no encuentra nada');
select is(public.page_title_taken('a0000000-0000-0000-0000-000000000000', 'La cueva'), false, 'ni sabe qué títulos hay');
select set_config('role', 'anon', true);
select throws_ok($$ select * from public.resolve_page_address('eldoria-lindos', null, 'la-cueva') $$,
  '42501', null, 'y sin sesión no se puede preguntar');

select * from finish();
rollback;
