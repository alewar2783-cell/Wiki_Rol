-- Tests pgTAP de F2.7b: "Ver como…" (ROLE-08).
-- Mundo: Los Lobos (Lyra de Ana, Tork de Bruno) y Solo de Ana (Lyra).
-- Página "Mapa" para todos con bloques: p_all (como la página), p_lobos (Los Lobos),
-- p_tork (Tork · Los Lobos), p_gm (oculto). Página "Secreta" (solo GM).
begin;
select plan(13);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.blocks(p_as uuid) returns text language sql as $$
  select coalesce(string_agg(content ->> 'k', ',' order by content ->> 'k'), '')
  from public.get_page_blocks('b0000000-0000-0000-0000-000000000001', p_as);
$$;
create function pg_temp.tree(p_as uuid) returns text language sql as $$
  select coalesce(string_agg(title, ',' order by title), '')
  from public.get_world_tree('a0000000-0000-0000-0000-000000000000', p_as);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name)
  values ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Solo de Ana');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'), -- Lyra · Lobos
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'), -- Lyra · Solo
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'); -- Tork · Lobos

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into public.pages (id, world_id, title, visibility) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Mapa', 'all'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'Secreta', 'gm');
select public.apply_block_ops('b0000000-0000-0000-0000-000000000001', '[
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a1","type":"paragraph","content":{"k":"p_all"},"position":"a0"},
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a2","type":"paragraph","content":{"k":"p_lobos"},"position":"a1"},
  {"op":"setVisibility","id":"00000000-0000-0000-0000-0000000000a2","visibility":"custom","visible_to":["d1000000-0000-0000-0000-000000000000"]},
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a3","type":"paragraph","content":{"k":"p_tork"},"position":"a2"},
  {"op":"setVisibility","id":"00000000-0000-0000-0000-0000000000a3","visibility":"custom","visible_to":["f3000000-0000-0000-0000-000000000000"]},
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a4","type":"paragraph","content":{"k":"p_gm"},"position":"a3"},
  {"op":"setVisibility","id":"00000000-0000-0000-0000-0000000000a4","visibility":"gm","visible_to":[]}
]');

-- ── El GM normal lo ve todo ──────────────────────────────────────────
select is(pg_temp.blocks(null), 'p_all,p_gm,p_lobos,p_tork', 'sin "ver como", el GM ve todos los bloques');
select is(pg_temp.tree(null), 'Mapa,Secreta', 'y todas las páginas');

-- ── Ver como Lyra · Los Lobos = lo que ve Ana ────────────────────────
select is(pg_temp.blocks('f1000000-0000-0000-0000-000000000000'), 'p_all,p_lobos',
  'viendo como Lyra · Los Lobos, el GM ve lo mismo que Ana');
select is(pg_temp.tree('f1000000-0000-0000-0000-000000000000'), 'Mapa', 'el árbol tampoco muestra la página secreta');
select is(
  (select count(*)::int from public.get_page_view('b0000000-0000-0000-0000-000000000002', 'f1000000-0000-0000-0000-000000000000')),
  0, 'y la página secreta "no existe" para ese personaje');
select is(
  (select visibility from public.get_page_blocks('b0000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000000') limit 1),
  null, 'viendo como, no llegan las columnas de visibilidad (como a un jugador)');

-- ── El aviso "no lo sabe" usa la participación elegida ───────────────
select is(
  (select known_by_active from public.get_page_blocks('b0000000-0000-0000-0000-000000000001', 'f2000000-0000-0000-0000-000000000000')
   where content ->> 'k' = 'p_lobos'),
  false, 'como Lyra · Solo de Ana: ve lo de Los Lobos (es de Ana) pero con "¡El personaje no sabe esto!"');
select is(
  (select known_by_active from public.get_page_blocks('b0000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000000')
   where content ->> 'k' = 'p_lobos'),
  true, 'como Lyra · Los Lobos sí lo sabe');

-- ── Ver como Tork ────────────────────────────────────────────────────
select is(pg_temp.blocks('f3000000-0000-0000-0000-000000000000'), 'p_all,p_lobos,p_tork',
  'como Tork · Los Lobos se ve lo de Tork');

-- ── La nota de "ver como" no dura más que la consulta que la pide ────
select is(pg_temp.blocks(null), 'p_all,p_gm,p_lobos,p_tork', 'al volver a preguntar sin "ver como", vuelve a verlo todo');

-- ── Los jugadores no pueden usarlo ───────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select pg_temp.blocks('f3000000-0000-0000-0000-000000000000') $$, '42501', null,
  'un jugador no puede "ver como" otro personaje');
select set_config('wiki.view_as', 'f3000000-0000-0000-0000-000000000000', true);
select is(pg_temp.blocks(null), 'p_all,p_lobos',
  'y escribir la nota a mano no le da nada (para un jugador se ignora)');
select is((select count(*)::int from public.blocks), 2, 'ni leyendo la tabla directamente');

select * from finish();
rollback;
