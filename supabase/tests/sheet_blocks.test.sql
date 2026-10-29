-- Tests pgTAP de F5.2: bloques de ficha y 🔒 (SHEET-07, S-03, PERMISSIONS F-06).
--
-- Mundo de prueba: campaña Norte → partida Los Lobos (Lyra de Ana, Tork de Bruno).
-- Ficha "Lyra" visible para todos, con:
--   fuerza     contador visible
--   formula    "@fuerza + @lealtad * 2 + @carisma + @astucia + @envenenado"
--   vida       barra visible con máximo "10 + @vida_extra"
--   lealtad    contador oculto (gm)
--   vida_extra fórmula dentro de un panel oculto
--   estados    casillas solo para Tork: @envenenado
--   secreto    contador oculto que ninguna fórmula usa (su nombre no debe viajar)
--   carisma    propiedad numérica visible con el valor oculto
--   astucia    propiedad numérica oculta
--   rango      propiedad de texto oculta (no es una variable)
begin;
select plan(13);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'intruso@test.local', '{"full_name": "Intruso"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.locked(p_as uuid default null) returns text language sql as $$
  select array_to_string(public.get_page_locked_variables('b0000000-0000-0000-0000-000000000001', p_as), ',');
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

select is(public.formula_refs('floor((@Fuerza - 10) / 2) + @{Verdadera Lealtad} * @fuerza + @Año_2'),
  '{ano_2,fuerza,verdadera_lealtad}'::text[],
  'formula_refs lee las variables de una fórmula con la misma clave que la app');

-- ── El GM escribe la ficha ────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into public.pages (id, world_id, title, visibility)
  values ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Lyra', 'all');
select lives_ok($$ select public.apply_block_ops('b0000000-0000-0000-0000-000000000001', '[
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a1","type":"counter","content":{"key":"fuerza","label":"Fuerza","value":16},"position":"a0"},
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a2","type":"formula","content":{"label":"Total","expression":"@fuerza + @lealtad * 2 + @carisma + @astucia + @envenenado"},"position":"a1"},
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a3","type":"progress","content":{"key":"vida","label":"Vida","value":8,"max":10,"max_formula":"10 + @vida_extra"},"position":"a2"},
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a4","type":"counter","content":{"key":"lealtad","label":"Lealtad","value":-3},"position":"a3"},
  {"op":"setVisibility","id":"00000000-0000-0000-0000-0000000000a4","visibility":"gm","visible_to":[]},
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a5","type":"panel","content":{},"position":"a4"},
  {"op":"setVisibility","id":"00000000-0000-0000-0000-0000000000a5","visibility":"gm","visible_to":[]},
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a6","parent_id":"00000000-0000-0000-0000-0000000000a5","type":"formula","content":{"key":"vida_extra","label":"Extra","expression":"5"},"position":"a0"},
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a7","type":"status_list","content":{"items":[{"key":"envenenado","label":"Envenenado","on":true}]},"position":"a5"},
  {"op":"setVisibility","id":"00000000-0000-0000-0000-0000000000a7","visibility":"custom","visible_to":["f2000000-0000-0000-0000-000000000000"]},
  {"op":"insert","id":"00000000-0000-0000-0000-0000000000a8","type":"counter","content":{"key":"secreto","label":"Secreto","value":1},"position":"a6"},
  {"op":"setVisibility","id":"00000000-0000-0000-0000-0000000000a8","visibility":"gm","visible_to":[]}
]') $$, 'el GM crea la ficha con contadores, barra, fórmulas y casillas');
insert into public.property_definitions (id, world_id, page_id, key, label, type, position) values
  ('00000000-0000-0000-0000-0000000000d1', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'carisma', 'Carisma', 'number', 'a0'),
  ('00000000-0000-0000-0000-0000000000d2', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'astucia', 'Astucia', 'number', 'a1'),
  ('00000000-0000-0000-0000-0000000000d3', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', 'rango', 'Rango', 'text', 'a2');
update public.property_definitions set visibility = 'gm' where id in
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d3');
insert into public.page_property_values (world_id, page_id, property_id, value, visibility) values
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', '{"number": 14}', 'gm'),
  ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d2', '{"number": 12}', 'all');

select is(pg_temp.locked(), '', 'el GM lo ve todo: nada en 🔒');

-- ── Ana (Lyra) ────────────────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.locked(), 'astucia,carisma,envenenado,lealtad,vida_extra',
  'Ana: 🔒 en lo oculto que usan sus fórmulas (bloques, propiedad oculta y valor oculto)');
select is(
  (select count(*)::int from public.get_page_blocks('b0000000-0000-0000-0000-000000000001')
   where content ->> 'key' in ('lealtad', 'vida_extra', 'secreto') or type = 'status_list'),
  0, 'los bloques ocultos no le llegan (ni su valor)');
select is(
  (select value from jsonb_to_recordset(public.get_page_infobox('b0000000-0000-0000-0000-000000000001') -> 'properties')
     as p(key text, value jsonb) where key = 'carisma'),
  null, 'el valor oculto de Carisma tampoco');
select ok(not ('secreto' = any (public.get_page_locked_variables('b0000000-0000-0000-0000-000000000001'))),
  'el nombre de una variable oculta que ninguna fórmula usa no viaja');

-- ── Bruno (Tork): ve las casillas ─────────────────────────────────────
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.locked(), 'astucia,carisma,lealtad,vida_extra', 'Bruno ve las casillas: @envenenado no está en 🔒');

-- ── Si se borra el bloque oculto, deja de ser una variable ────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.apply_block_ops('b0000000-0000-0000-0000-000000000001',
  '[{"op":"delete","id":"00000000-0000-0000-0000-0000000000a4"}]');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.locked(), 'astucia,carisma,envenenado,vida_extra', 'un bloque borrado ya no cuenta');

-- ── Si la fórmula se oculta, ya no dice qué usaba ─────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.apply_block_ops('b0000000-0000-0000-0000-000000000001',
  '[{"op":"setVisibility","id":"00000000-0000-0000-0000-0000000000a2","visibility":"gm","visible_to":[]}]');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.locked(), 'vida_extra', 'solo cuenta lo que usan las fórmulas que Ana ve (aquí, el máximo de la barra)');

-- ── "Ver como…" (ROLE-08) y quien no es del mundo ─────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(pg_temp.locked('f2000000-0000-0000-0000-000000000000'), 'vida_extra',
  'el GM viendo como Tork recibe lo mismo que Tork');
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is(pg_temp.locked(), '', 'alguien de fuera del mundo no recibe nada');

-- ── Página oculta ─────────────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.pages set visibility = 'gm' where id = 'b0000000-0000-0000-0000-000000000001';
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.locked(), '', 'de una página oculta no se recibe nada');

select * from finish();
rollback;
