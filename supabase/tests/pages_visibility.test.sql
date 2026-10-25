-- Tests pgTAP de F1.5: páginas y Modo Secreto (PERMISSIONS §3, §4 y §9.1).
--
-- Mundo Eldoria (GM):
--   Campaña "Norte"    → partidas "Los Lobos" (Lyra de Ana, Tork de Bruno) y "Solo de Ana" (Lyra)
--   Campaña "Desierto" → partida  "Arena" (Kael de Bruno)
-- Intruso: no es miembro.
begin;
select plan(30);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'intruso@test.local', '{"full_name": "Intruso"}'),
  ('55555555-5555-5555-5555-555555555555', 'carla@test.local', '{"full_name": "Carla"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

-- Vista auxiliar: títulos que el usuario actual ve en el árbol, en orden alfabético
create function pg_temp.tree_titles() returns text language sql as $$
  select coalesce(string_agg(title, ',' order by title), '')
  from public.get_world_tree('a0000000-0000-0000-0000-000000000000');
$$;
create function pg_temp.known(p_title text) returns boolean language sql as $$
  select known_by_active from public.get_world_tree('a0000000-0000-0000-0000-000000000000') where title = p_title;
$$;

-- ── Estructura del mundo (como administrador) ─────────────────────────
insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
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
  ('e4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Mira', '55555555-5555-5555-5555-555555555555');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'), -- Lyra · Lobos
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'), -- Lyra · Solo
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'), -- Tork · Lobos
  ('f4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd3000000-0000-0000-0000-000000000000', 'e3000000-0000-0000-0000-000000000000'); -- Kael · Arena

-- ── El GM crea las páginas ───────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');

insert into public.pages (id, world_id, title, visibility, visible_to, kind, parent_id) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Todos', 'all', '{}', 'page', null),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'Oculta', 'gm', '{}', 'page', null),
  ('b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', 'Lobos', 'custom', '{d1000000-0000-0000-0000-000000000000}', 'page', null),
  ('b0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000000', 'LyraEnLobos', 'custom', '{f1000000-0000-0000-0000-000000000000}', 'page', null),
  ('b0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000000', 'PersonajeLyra', 'custom', '{e1000000-0000-0000-0000-000000000000}', 'page', null),
  ('b0000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000000', 'CampañaNorte', 'custom', '{c1000000-0000-0000-0000-000000000000}', 'page', null),
  ('b0000000-0000-0000-0000-000000000007', 'a0000000-0000-0000-0000-000000000000', 'Secretos', 'gm', '{}', 'folder', null),
  ('b0000000-0000-0000-0000-000000000009', 'a0000000-0000-0000-0000-000000000000', 'SubSecreta', 'gm', '{}', 'folder', 'b0000000-0000-0000-0000-000000000007'),
  ('b0000000-0000-0000-0000-000000000008', 'a0000000-0000-0000-0000-000000000000', 'Revelada', 'all', '{}', 'page', 'b0000000-0000-0000-0000-000000000009');

select is(
  (select visibility::text from public.get_world_tree('a0000000-0000-0000-0000-000000000000') where title = 'Oculta'),
  'gm',
  'el GM ve todo, con su visibilidad'
);
select is(
  (select count(*)::int from public.get_world_tree('a0000000-0000-0000-0000-000000000000')),
  9,
  'el GM ve las 9 páginas'
);

insert into public.pages (world_id, title) values ('a0000000-0000-0000-0000-000000000000', 'Nueva');
select is(
  (select visibility::text from public.get_world_tree('a0000000-0000-0000-0000-000000000000') where title = 'Nueva'),
  'gm',
  'una página nueva nace oculta (R-06)'
);

select throws_ok(
  $$ insert into public.pages (world_id, title, visibility, visible_to)
     values ('a0000000-0000-0000-0000-000000000000', 'Mal', 'custom', '{99999999-9999-9999-9999-999999999999}') $$,
  '23514', null,
  'no se puede revelar a una audiencia que no es de este mundo'
);

-- ── Ana (Lyra en Los Lobos y en Solo de Ana) ──────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(
  pg_temp.tree_titles(),
  'CampañaNorte,Lobos,LyraEnLobos,PersonajeLyra,Revelada,Todos',
  'Ana ve exactamente lo revelado a sus partidas, su campaña y su personaje'
);
select is(
  (select visible_parent_id from public.get_world_tree('a0000000-0000-0000-0000-000000000000') where title = 'Revelada'),
  null,
  'una página revelada dentro de carpetas ocultas cuelga de la raíz (sin revelar la carpeta)'
);
select is(
  (select visibility from public.get_world_tree('a0000000-0000-0000-0000-000000000000') where title = 'Lobos'),
  null,
  'un jugador no recibe la visibilidad ni las audiencias (F-21)'
);
select is(
  (select breadcrumbs from public.get_page_view('b0000000-0000-0000-0000-000000000008')),
  '[{"hidden": true}]'::jsonb,
  'la ruta muestra un solo ??? por las dos carpetas ocultas, sin ids ni títulos (F-04, F-22)'
);
select is(
  (select count(*)::int from public.get_page_view('b0000000-0000-0000-0000-000000000002')),
  0,
  'una página oculta no se puede abrir'
);
select throws_ok(
  $$ select visible_to from public.pages $$,
  '42501', null,
  'un jugador no puede leer la columna de audiencias directamente (F-21)'
);
select is(
  (select count(*)::int from public.pages),
  6,
  'leyendo la tabla directamente también ve solo sus 6 páginas (RLS)'
);

-- R-02: con "Lyra · Los Lobos" activa…
select is(pg_temp.known('Lobos'), true, 'Lyra en Los Lobos conoce lo revelado a Los Lobos');
select is(pg_temp.known('LyraEnLobos'), true, 'y lo revelado a Lyra en Los Lobos');
-- …y con "Lyra · Solo de Ana" activa
select public.set_active_participation('f2000000-0000-0000-0000-000000000000');
select is(pg_temp.known('Lobos'), false, 'Lyra en Solo de Ana NO sabe lo de Los Lobos (¡El personaje no sabe esto!)');
select is(pg_temp.known('LyraEnLobos'), false, 'ni lo revelado solo a Lyra en Los Lobos');
select is(pg_temp.known('PersonajeLyra'), true, 'pero sí lo revelado al personaje Lyra (todas sus partidas)');
select is(pg_temp.known('CampañaNorte'), true, 'y lo revelado a su campaña');
select is(pg_temp.known('Todos'), true, 'y lo que es para todos');

select is(
  (select count(*)::int from public.pages where title = 'Hackeo'),
  0,
  'sanity: no existe la página Hackeo'
);
select throws_ok(
  $$ insert into public.pages (world_id, title) values ('a0000000-0000-0000-0000-000000000000', 'Hackeo') $$,
  '42501', null,
  'un jugador no puede crear páginas del mundo (R-04)'
);
update public.pages set visibility = 'all' where id = 'b0000000-0000-0000-0000-000000000002';
update public.pages set title = 'Hackeada', visibility = 'gm' where id = 'b0000000-0000-0000-0000-000000000001';
delete from public.pages where id = 'b0000000-0000-0000-0000-000000000001';
select is(
  (select title from public.pages where id = 'b0000000-0000-0000-0000-000000000001'),
  'Todos',
  'un jugador no puede editar, ocultar ni borrar una página que ve (R-04)'
);

-- ── Bruno (Tork en Los Lobos, Kael en Arena) ─────────────────────────
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(
  pg_temp.tree_titles(),
  'CampañaNorte,Lobos,Revelada,Todos',
  'Bruno no ve lo revelado solo a Lyra'
);

-- ── Carla (miembro sin personajes todavía) ───────────────────────────
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select is(pg_temp.tree_titles(), 'Revelada,Todos', 'Carla, sin participaciones, solo ve lo que es para todos');

-- ── Intruso ──────────────────────────────────────────────────────────
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is(pg_temp.tree_titles(), '', 'un no miembro no ve ninguna página');
select is(
  (select count(*)::int from public.get_page_view('b0000000-0000-0000-0000-000000000001')),
  0,
  'un no miembro no puede abrir ni la página para todos'
);

-- ── Carla se une a Los Lobos: hereda lo que su grupo ya sabía ────────
reset role;
insert into public.participations (id, world_id, playthrough_id, character_id)
  values ('f5000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000',
          'd1000000-0000-0000-0000-000000000000', 'e4000000-0000-0000-0000-000000000000');
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select is(
  pg_temp.tree_titles(),
  'CampañaNorte,Lobos,Revelada,Todos',
  'al unirse a Los Lobos, Carla ve lo revelado a esa partida y a su campaña, sin que el GM haga nada'
);

-- ── El GM borra (papelera) y comprobaciones finales ──────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.pages set deleted_at = now() where id = 'b0000000-0000-0000-0000-000000000001';

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(
  (select count(*)::int from public.get_world_tree('a0000000-0000-0000-0000-000000000000') where title = 'Todos'),
  0,
  'una página en la papelera desaparece para los jugadores'
);

reset role;
select is(
  (select visibility::text from public.pages where id = 'b0000000-0000-0000-0000-000000000002'),
  'gm',
  'Ana no pudo revelar la página oculta'
);
select is(
  (select array_length(eff_visible_to, 1) from public.pages where title = 'CampañaNorte'),
  4,
  'lo revelado a la campaña Norte se expande a sus 4 participaciones'
);
select is(
  (select count(*)::int from public.audit_log where table_name = 'pages' and op = 'insert'
     and world_id = 'a0000000-0000-0000-0000-000000000000'),
  10,
  'la creación de páginas queda en la auditoría'
);

select * from finish();
rollback;
