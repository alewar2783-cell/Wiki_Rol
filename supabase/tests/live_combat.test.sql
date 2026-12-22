-- Tests pgTAP del Combate en vivo: live_combats, live_combat_undos, live_combat_views y live_combat_inputs.
-- La pelea entera la lee solo el GM; cada jugador lee su fila ya recortada y nada más. Un guardado que no cambia lo
-- que ve un jugador no toca su fila (si no, el aviso en vivo delataría a un oculto).
begin;
select plan(50);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'carla@test.local', '{"full_name": "Carla"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.as_bruno() returns void language sql as $$ select pg_temp.act_as('33333333-3333-3333-3333-333333333333'); $$;
create function pg_temp.as_carla() returns void language sql as $$ select pg_temp.act_as('44444444-4444-4444-4444-444444444444'); $$;
create function pg_temp.as_anon() returns void language sql as $$
  select set_config('role', 'anon', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;

-- Mundo Uno (GM; Ana juega con Nira y Bruno con Teo) y mundo Dos (su GM es Carla)
insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Uno', 'uno-combate', '11111111-1111-1111-1111-111111111111'),
  ('a1000000-0000-0000-0000-000000000000', 'Dos', 'dos-combate', '44444444-4444-4444-4444-444444444444');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name) values
  ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Campaña'),
  ('c1000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000', 'Otra');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Mesa'),
  ('d1000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Ajena');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Nira', '22222222-2222-2222-2222-222222222222'),
  ('e0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'Teo', '33333333-3333-3333-3333-333333333333'),
  ('e0000000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000000', 'Lejana', null);
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'd0000000-0000-0000-0000-000000000000', 'e0000000-0000-0000-0000-000000000001'),
  ('f0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'd0000000-0000-0000-0000-000000000000', 'e0000000-0000-0000-0000-000000000002'),
  ('f0000000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e0000000-0000-0000-0000-000000000003');
select public.build_participation_sheet('f0000000-0000-0000-0000-000000000001');

-- La ficha de Nira con una barra de vida: 40 de 40
create temp table hp_field as
  select f.id from public.sheet_fields f join public.character_sheets s on s.id = f.sheet_id where false;
do $$
declare
  v_sheet uuid;
  v_module uuid;
  v_page uuid;
  v_field uuid;
begin
  select id, page_id into v_sheet, v_page from public.character_sheets
  where participation_id = 'f0000000-0000-0000-0000-000000000001' and kind = 'character';
  if v_sheet is null then
    raise exception 'la ficha no se creó sola al sumar el personaje';
  end if;
  select f.id into v_field from public.sheet_fields f
  where f.sheet_id = v_sheet and f.key = 'vida' and f.kind = 'resource' and f.archived_at is null;
  if v_field is null then
    select id into v_module from public.sheet_modules where sheet_id = v_sheet order by position limit 1;
    insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, value, origin, position)
    values ('a0000000-0000-0000-0000-000000000000', v_sheet, v_page, v_module, 'vida', 'Vida', 'resource', '{}', 'player', 'a0')
    returning id into v_field;
  end if;
  update public.sheet_fields set value = '{"current": 40, "max": 40}', formula = null where id = v_field;
  insert into hp_field values (v_field);
end;
$$;
grant select on hp_field to authenticated;
create function pg_temp.hp() returns numeric language sql security definer as $$
  select (f.value ->> 'current')::numeric from public.sheet_fields f join hp_field using (id);
$$;
create function pg_temp.view_of(p_n int, p_view text, p_hp int default null) returns jsonb language sql as $$
  select jsonb_build_object('participation', 'f0000000-0000-0000-0000-00000000000' || p_n, 'view', p_view::jsonb)
    || case when p_hp is null then '{}'::jsonb else jsonb_build_object('resources', jsonb_build_object('vida', p_hp)) end;
$$;
create function pg_temp.combat() returns uuid language sql security definer as $$
  select id from public.live_combats where world_id = 'a0000000-0000-0000-0000-000000000000' order by created_at desc, id limit 1;
$$;
-- cuándo se escribió la fila de un jugador por última vez (su transacción y su lugar)
create function pg_temp.stamp(p_n int) returns text language sql security definer as $$
  select ctid::text from public.live_combat_views where participation_id = ('f0000000-0000-0000-0000-00000000000' || p_n)::uuid;
$$;

-- ── Empezar ──────────────────────────────────────────────────────────────
select pg_temp.as_ana();
select throws_ok($$ select public.start_live_combat('d0000000-0000-0000-0000-000000000000', '{}', '[]') $$,
  '42501', null, 'una jugadora no empieza una pelea');
select throws_ok($$ select public.send_combat_input('f0000000-0000-0000-0000-000000000001', 'hp', '{"delta":-1}') $$,
  '42501', 'No estás en ninguna pelea', 'sin pelea a la vista no se manda nada');
select pg_temp.as_carla();
select throws_ok($$ select public.start_live_combat('d0000000-0000-0000-0000-000000000000', '{}', '[]') $$,
  '42501', null, 'el GM de otro mundo tampoco');
select pg_temp.as_anon();
select throws_ok($$ select public.start_live_combat('d0000000-0000-0000-0000-000000000000', '{}', '[]') $$,
  '42501', null, 'sin sesión, nada');

select pg_temp.as_gm();
select lives_ok($$ select public.start_live_combat('d0000000-0000-0000-0000-000000000000', '{"s":"SECRETO-0"}',
  jsonb_build_array(pg_temp.view_of(1, 'null', 40), pg_temp.view_of(2, 'null'))) $$, 'el GM empieza la pelea');
select is((select count(*) from public.live_combats)::int, 1, 'y la lee');
select is((select count(*) from public.live_combat_views)::int, 0, 'si abre un oculto, los jugadores no tienen ni una fila');
select throws_ok($$ select public.start_live_combat('d0000000-0000-0000-0000-000000000000', '{}', '[]') $$,
  '23505', null, 'una sola pelea abierta por partida');

select pg_temp.as_ana();
select throws_ok($$ select public.send_combat_input('f0000000-0000-0000-0000-000000000001', 'hp', '{"delta":-1}') $$,
  '42501', 'No estás en ninguna pelea', 'con la pelea empezada por un oculto, el error es el mismo');

-- ── Guardar ──────────────────────────────────────────────────────────────
select pg_temp.as_gm();
select is(public.save_live_combat(pg_temp.combat(), 1, 'active', '{"s":"SECRETO-1"}',
  jsonb_build_array(pg_temp.view_of(1, '{"state":"fight","who":"nira"}', 31), pg_temp.view_of(2, '{"state":"fight","who":"teo"}')), 'daño'),
  2, 'guardar sube la versión');
select is(pg_temp.hp(), 31::numeric, 'y pone al día la vida de la ficha');
select is((select state ->> 's' from public.live_combat_undos), 'SECRETO-0', '«Deshacer» guarda cómo estaba antes');
select is(public.save_live_combat(pg_temp.combat(), 1, 'active', '{"s":"pisado"}', '[]'), null, 'con una versión vieja no se escribe');
select is((select state ->> 's' from public.live_combats), 'SECRETO-1', 'y la pelea queda como estaba');
select throws_ok($$ select public.live_combat_apply_views('a0000000-0000-0000-0000-000000000000', 'd0000000-0000-0000-0000-000000000000', '[]') $$,
  '42501', null, 'la función interna no se llama de afuera');
select throws_ok($$ insert into public.live_combats (world_id, playthrough_id, state) values ('a0000000-0000-0000-0000-000000000000', 'd0000000-0000-0000-0000-000000000000', '{}') $$,
  '42501', null, 'ni el GM escribe las tablas directo');
select throws_ok($$ update public.live_combat_views set view = '{}' $$, '42501', null, 'tampoco lo que ven los jugadores');

-- Lo que hace un oculto no toca la fila de nadie: sin cambio no hay aviso en vivo
create temp table stamps as select pg_temp.stamp(1) as one, pg_temp.stamp(2) as two;
grant select on stamps to authenticated;
select is(public.save_live_combat(pg_temp.combat(), 2, 'active', '{"s":"SECRETO-2"}',
  jsonb_build_array(pg_temp.view_of(1, '{"state":"fight","who":"nira"}', 31), pg_temp.view_of(2, '{"state":"fight","who":"teo"}'))),
  3, 'actúa un oculto');
select is(pg_temp.stamp(1), (select one from stamps), 'la fila de Nira ni se escribe');
select is(pg_temp.stamp(2), (select two from stamps), 'la de Teo tampoco');

-- Un personaje de otra partida no recibe nada
select is(public.save_live_combat(pg_temp.combat(), 3, 'active', '{"s":"SECRETO-3"}',
  jsonb_build_array(pg_temp.view_of(3, '{"state":"fight"}'))), 4, 'un personaje ajeno se saltea');
select pg_temp.as_admin();
select is((select count(*) from public.live_combat_views where participation_id = 'f0000000-0000-0000-0000-000000000003')::int, 0, 'y no le queda ninguna fila');

-- ── Lo que lee cada uno ──────────────────────────────────────────────────
select pg_temp.as_ana();
select is((select count(*) from public.live_combats)::int, 0, 'Ana no lee la pelea');
select is((select count(*) from public.live_combat_undos)::int, 0, 'ni los estados anteriores');
select is((select string_agg(view ->> 'who', ',') from public.live_combat_views), 'nira', 'Ana lee solo su fila');
select throws_ok($$ select public.save_live_combat(pg_temp.combat(), 4, 'active', '{}', '[]') $$, '42501', null, 'y no guarda');
select throws_ok($$ select public.save_live_combat(gen_random_uuid(), 4, 'active', '{}', '[]') $$, '42501', 'Solo el GM lleva el combate', 'una pelea que no existe da el mismo error');
select throws_ok($$ insert into public.live_combat_inputs (world_id, playthrough_id, participation_id, kind) values ('a0000000-0000-0000-0000-000000000000', 'd0000000-0000-0000-0000-000000000000', 'f0000000-0000-0000-0000-000000000001', 'hp') $$,
  '42501', null, 'el buzón no se escribe directo');
select pg_temp.as_carla();
select is((select count(*) from public.live_combats)::int + (select count(*) from public.live_combat_views)::int, 0, 'el GM de otro mundo no lee nada');
select pg_temp.as_anon();
select throws_ok($$ select * from public.live_combat_views $$, '42501', null, 'sin sesión, tampoco');

-- ── El buzón ─────────────────────────────────────────────────────────────
select pg_temp.as_ana();
select lives_ok($$ select public.send_combat_input('f0000000-0000-0000-0000-000000000001', 'hp', '{"delta":-3}') $$, 'Ana manda un cambio de vida');
select is(pg_temp.hp(), 31::numeric, 'que por sí solo no cambia nada');
select lives_ok($$ select public.send_combat_input('f0000000-0000-0000-0000-000000000001', 'defend', '{"defense":"block"}') $$, 'elige una defensa');
select lives_ok($$ select public.send_combat_input('f0000000-0000-0000-0000-000000000001', 'defend', '{"defense":"dodge"}') $$, 'y la cambia');
select is((select string_agg(payload ->> 'defense', ',') from public.live_combat_inputs where kind = 'defend'), 'dodge', 'queda la última');
select throws_ok($$ select public.send_combat_input('f0000000-0000-0000-0000-000000000002', 'hp', '{"delta":-9}') $$,
  '42501', 'No estás en ninguna pelea', 'no manda en nombre de otro');
select throws_ok($$ select public.send_combat_input('f0000000-0000-0000-0000-000000000001', 'borrar', '{}') $$, '23514', null, 'un pedido inventado no entra');
select throws_ok($$ select public.send_combat_input('f0000000-0000-0000-0000-000000000001', 'hp', jsonb_build_object('t', repeat('x', 1001))) $$, '23514', null, 'ni uno enorme');
select lives_ok($$ select public.send_combat_input('f0000000-0000-0000-0000-000000000001', 'hp', '{"delta":1}') from generate_series(1, 30) $$, 'mandar de más no da error');
select is((select count(*) from public.live_combat_inputs)::int, 20, 'pero hay un tope');
select pg_temp.as_bruno();
select is((select count(*) from public.live_combat_inputs)::int, 0, 'Bruno no ve lo que mandó Ana');

select pg_temp.as_gm();
select is(public.save_live_combat(pg_temp.combat(), 4, 'active', '{"s":"SECRETO-4"}', '[]', null,
  (select array_agg(id) from public.live_combat_inputs where kind = 'defend')), 5, 'el GM aplica un mensaje');
select is((select count(*) from public.live_combat_inputs where kind = 'defend')::int, 0, 'y sale del buzón');

-- ── Deshacer y cerrar ────────────────────────────────────────────────────
select is(public.save_live_combat(pg_temp.combat(), 5, 'active', '{"s":"SECRETO-0"}', '[]', null, '{}',
  (select max(id) from public.live_combat_undos)), 6, 'se usa un «Deshacer»');
select is((select count(*) from public.live_combat_undos)::int, 0, 'que se gasta');
select is(public.save_live_combat(pg_temp.combat(), 6, 'closed', '{"summary":{}}',
  jsonb_build_array(pg_temp.view_of(1, '{"state":"none"}'))), 7, 'la pelea se archiva');
select is((select count(*) from public.live_combat_inputs)::int, 0, 'sin mensajes pendientes');
select is(public.save_live_combat(pg_temp.combat(), 7, 'active', '{}', '[]'), null, 'y ya no se cambia');
select lives_ok($$ select public.start_live_combat('d0000000-0000-0000-0000-000000000000', '{}', '[]') $$, 'se puede empezar otra');

select pg_temp.as_admin();
select is((select array_agg(tablename::text order by tablename) from pg_publication_tables where pubname = 'supabase_realtime' and tablename like 'live_combat%'),
  array['live_combat_inputs', 'live_combat_views'], 'en vivo salen solo lo recortado y el buzón, nunca la pelea');

select * from finish();
rollback;
