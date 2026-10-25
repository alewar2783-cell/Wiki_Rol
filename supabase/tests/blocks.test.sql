-- Tests pgTAP de F2.1: bloques, visibilidad heredada (PERMISSIONS §3.5, LAY-07) y apply_block_ops.
--
-- Mundo de prueba: campaña Norte → partida Los Lobos (Lyra de Ana, Tork de Bruno).
-- Página "NPC" visible para todos, con:
--   p1  párrafo (como la página)
--   col columnas › c1 columna › p2 párrafo
--   pan panel "Trasfondo oscuro" (gm) › p3 párrafo (all → hereda gm)
--   sec párrafo revelado solo a Lyra · Los Lobos
begin;
select plan(24);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'intruso@test.local', '{"full_name": "Intruso"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
-- ids cortos de los bloques que ve el usuario actual, en orden alfabético
create function pg_temp.seen() returns text language sql as $$
  select coalesce(string_agg(content ->> 'k', ',' order by content ->> 'k'), '')
  from public.get_page_blocks('b0000000-0000-0000-0000-000000000001');
$$;
create function pg_temp.op(p_ops text) returns void language sql as $$
  select public.apply_block_ops('b0000000-0000-0000-0000-000000000001', p_ops::jsonb);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');

-- ── El GM escribe la página con operaciones ──────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into public.pages (id, world_id, title, visibility)
  values ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'NPC', 'all');

select lives_ok($$ select pg_temp.op('[
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a1","type":"paragraph","content":{"k":"p1"},"position":"a0"},
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a2","type":"columns","content":{"k":"col"},"position":"a1"},
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a3","parent_id":"00000000-0000-0000-0000-0000000000a2","type":"column","content":{"k":"c1"},"position":"a0"},
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a4","parent_id":"00000000-0000-0000-0000-0000000000a3","type":"paragraph","content":{"k":"p2"},"position":"a0"},
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a5","type":"panel","content":{"k":"pan"},"position":"a2"},
  {"op":"setVisibility","id":"00000000-0000-0000-0000-0000000000a5","visibility":"gm","visible_to":[]},
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a6","parent_id":"00000000-0000-0000-0000-0000000000a5","type":"paragraph","content":{"k":"p3"},"position":"a0"},
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a7","type":"paragraph","content":{"k":"sec"},"position":"a3"},
  {"op":"setVisibility","id":"00000000-0000-0000-0000-0000000000a7","visibility":"custom","visible_to":["f1000000-0000-0000-0000-000000000000"]}
]') $$, 'el GM crea 7 bloques anidados en una sola llamada');
select is(pg_temp.seen(), 'c1,col,p1,p2,p3,pan,sec', 'el GM ve todos los bloques');
select is(
  (select visibility::text from public.get_page_blocks('b0000000-0000-0000-0000-000000000001') where content ->> 'k' = 'pan'),
  'gm', 'el GM recibe la visibilidad declarada');
reset role; -- la columna eff_visibility no la lee ni el GM desde la app: se mira como administrador
select is(
  (select eff_visibility::text from public.blocks where id = '00000000-0000-0000-0000-0000000000a6'),
  'gm', 'un párrafo "como su padre" dentro de un panel oculto queda oculto (LAY-07)');

-- ── Lo que ve cada jugador ───────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.seen(), 'c1,col,p1,p2,sec', 'Ana no recibe el panel oculto ni lo de dentro');
select is(
  (select visibility from public.get_page_blocks('b0000000-0000-0000-0000-000000000001') limit 1),
  null, 'un jugador no recibe la visibilidad de los bloques (F-21)');
select is((select count(*)::int from public.blocks), 5, 'leyendo la tabla directamente, también 5 (RLS)');
select throws_ok($$ select eff_visible_to from public.blocks $$, '42501', null,
  'un jugador no puede leer las columnas de visibilidad');

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.seen(), 'c1,col,p1,p2', 'Bruno tampoco recibe lo revelado solo a Lyra');

select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is(pg_temp.seen(), '', 'un no miembro no recibe nada');
select is((select count(*)::int from public.blocks), 0, 'ni leyendo la tabla');

-- ── Herencia de la página ────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.pages set visibility = 'custom', visible_to = '{e2000000-0000-0000-0000-000000000000}'
  where id = 'b0000000-0000-0000-0000-000000000001';
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.seen(), '', 'si la página pasa a ser solo de Tork, Ana deja de recibir sus bloques');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.seen(), 'c1,col,p1,p2', 'y Bruno recibe los "como la página", en cascada hasta el nieto');
select is((select count(*)::int from public.blocks where id = '00000000-0000-0000-0000-0000000000a7'), 0,
  'lo revelado solo a Lyra queda vacío: Lyra no puede ver la página (intersección)');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.pages set visibility = 'gm' where id = 'b0000000-0000-0000-0000-000000000001';
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.seen(), '', 'página oculta: ningún bloque viaja');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.pages set visibility = 'all' where id = 'b0000000-0000-0000-0000-000000000001';

-- ── Editar, mover y borrar ───────────────────────────────────────────
select lives_ok($$ select pg_temp.op('[
  {"op":"update","id":"00000000-0000-0000-0000-0000000000a1","content":{"k":"p1","text":"hola"}},
  {"op":"move","id":"00000000-0000-0000-0000-0000000000a6","parent_id":null,"position":"a4"}
]') $$, 'el GM edita y saca un párrafo del panel');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.seen(), 'c1,col,p1,p2,p3,sec', 'fuera del panel oculto, Ana ya ve ese párrafo');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select pg_temp.op('[
  {"op":"move","id":"00000000-0000-0000-0000-0000000000a2","parent_id":"00000000-0000-0000-0000-0000000000a4","position":"a0"}
]') $$, '23514', null, 'no se puede meter un bloque dentro de su propio nieto');
select throws_ok($$ select pg_temp.op('[
  {"op":"update","id":"00000000-0000-0000-0000-0000000000a1","content":{"k":"p1","text":"cambiado"}},
  {"op":"update","id":"00000000-0000-0000-0000-0000000000ff","content":{}}
]') $$, 'P0002', null, 'si una operación falla, no se aplica ninguna');
select is(
  (select content ->> 'text' from public.blocks where id = '00000000-0000-0000-0000-0000000000a1'),
  'hola', 'el primer cambio de esa tanda se deshizo (transacción)');

select lives_ok($$ select pg_temp.op('[{"op":"delete","id":"00000000-0000-0000-0000-0000000000a2"}]') $$,
  'el GM borra las columnas');
select is(pg_temp.seen(), 'p1,p3,pan,sec', 'borrar unas columnas se lleva lo que tienen dentro');

-- ── Jugadores no escriben (R-04) ─────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select pg_temp.op('[{"op":"insert","id":"00000000-0000-0000-0000-0000000000b1","type":"paragraph","position":"a9"}]') $$,
  '42501', null, 'un jugador no puede crear bloques');
select throws_ok($$ select pg_temp.op('[{"op":"update","id":"00000000-0000-0000-0000-0000000000a1","content":{"k":"hack"}}]') $$,
  'P0002', null, 'ni editar un bloque que ve');

select * from finish();
rollback;
