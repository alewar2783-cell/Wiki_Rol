-- Tests pgTAP de FP.3: mundos, campañas y partidas a la papelera (30 días).
begin;
select plan(35);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true);
$$;

-- Mundo con dos campañas: "Norte" (partidas Lobos y Osos) y "Sur" (partida Halcones)
insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-papelera', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id)
  values ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');
insert into public.campaigns (id, world_id, name) values
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Norte'),
  ('c0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'Sur');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'Lobos'),
  ('d0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'Osos'),
  ('d0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000002', 'Halcones');
insert into public.characters (id, world_id, name, player_user_id)
  values ('e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222');
insert into public.participations (id, world_id, playthrough_id, character_id)
  values ('f0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'd0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001');
update public.world_members set active_participation_id = 'f0000000-0000-0000-0000-000000000001'
  where user_id = '22222222-2222-2222-2222-222222222222';
update public.world_members set current_playthrough_id = 'd0000000-0000-0000-0000-000000000001'
  where user_id = '11111111-1111-1111-1111-111111111111';
insert into public.playthrough_invites (world_id, playthrough_id, code)
  values ('a0000000-0000-0000-0000-000000000000', 'd0000000-0000-0000-0000-000000000002', 'OSOS2026');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into public.pages (id, world_id, title, visibility) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Historia', 'all');
insert into public.pages (id, world_id, campaign_id, title, visibility) values
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'Lore del norte', 'all');
insert into public.pages (id, world_id, playthrough_id, title, visibility) values
  ('b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', 'd0000000-0000-0000-0000-000000000001', 'Diario de los Lobos', 'all');
insert into public.pages (id, world_id, parent_id, title, visibility) values
  ('b0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000003', 'Día 1', 'all');

-- ── Campaña a la papelera ────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.trash_campaign('c0000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'un jugador no puede mandar una campaña a la papelera');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ update public.campaigns set deleted_at = now() where id = 'c0000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'ni el GM con un cambio directo: solo con la función');
select lives_ok($$ select public.trash_campaign('c0000000-0000-0000-0000-000000000001') $$,
  'el GM manda la campaña "Norte" a la papelera');
select is((select string_agg(name, ',') from public.campaigns), 'Sur', 'el GM ya no la ve');
select is((select string_agg(name, ',') from public.playthroughs), 'Halcones', 'ni sus partidas');
select pg_temp.as_admin();
select is((select string_agg(title, ',' order by title) from public.pages where deleted_at is null and world_id = 'a0000000-0000-0000-0000-000000000000'), 'Historia',
  'su lore, sus diarios y las subpáginas se fueron con ella; el lore del mundo sigue');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.list_trash('a0000000-0000-0000-0000-000000000000')), 0,
  'esas páginas no salen sueltas en la papelera de páginas');
select is(
  (select string_agg(kind || ':' || name, ',') from public.list_trashed_scopes('a0000000-0000-0000-0000-000000000000')),
  'campaign:Norte', 'la papelera del mundo muestra la campaña (sus partidas vuelven con ella)');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.participations), 0, 'Ana ya no ve su participación en los Lobos');
select is((select count(*)::int from public.list_trashed_scopes('a0000000-0000-0000-0000-000000000000')), 0,
  'ni la papelera del mundo (es del GM)');
select throws_ok($$ select * from public.join_playthrough('OSOS2026', null, 'Brun') $$,
  'P0002', null, 'una invitación a una partida en la papelera no sirve');

select pg_temp.as_admin();
select is((select active_participation_id from public.world_members where user_id = '22222222-2222-2222-2222-222222222222'),
  null, 'Ana deja de jugar con ese personaje en esa partida');
select is((select current_playthrough_id from public.world_members where user_id = '11111111-1111-1111-1111-111111111111'),
  null, 'y el GM deja de tenerla como partida en curso');

-- ── Recuperar ────────────────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.trash_playthrough('d0000000-0000-0000-0000-000000000003') $$,
  'el GM manda también la partida "Halcones"');
select lives_ok($$ select public.restore_campaign('c0000000-0000-0000-0000-000000000001') $$,
  'y recupera la campaña "Norte"');
select is((select string_agg(name, ',' order by name) from public.playthroughs), 'Lobos,Osos',
  'vuelven sus partidas (no los Halcones, que se fueron aparte)');
select pg_temp.as_admin();
select is((select count(*)::int from public.pages where deleted_at is null and world_id = 'a0000000-0000-0000-0000-000000000000'), 4, 'y todas sus páginas');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');

select lives_ok($$ select public.trash_campaign('c0000000-0000-0000-0000-000000000002') $$,
  'el GM manda la campaña "Sur" (los Halcones ya estaban en la papelera)');
select throws_ok($$ select public.restore_playthrough('d0000000-0000-0000-0000-000000000003') $$,
  '22023', null, 'una partida no vuelve si su campaña sigue en la papelera');

-- ── Borrar de verdad ─────────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.purge_campaign('c0000000-0000-0000-0000-000000000002') $$,
  '42501', null, 'un jugador no puede borrar de verdad');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.purge_campaign('c0000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'el GM solo borra de verdad lo que está en la papelera');

select pg_temp.as_admin();
update public.campaigns set deleted_at = now() - interval '31 days' where id = 'c0000000-0000-0000-0000-000000000002';
update public.playthroughs set deleted_at = now() - interval '31 days' where id = 'd0000000-0000-0000-0000-000000000003';
select ok(public.purge_expired_trash() >= 1, 'el robot borra lo que lleva más de 30 días');
select is((select count(*)::int from public.campaigns where id = 'c0000000-0000-0000-0000-000000000002'), 0,
  'la campaña "Sur" ya no existe');
select is((select count(*)::int from public.playthroughs where id = 'd0000000-0000-0000-0000-000000000003'), 0,
  'ni los Halcones');

-- ── Mundo a la papelera ──────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.trash_world('a0000000-0000-0000-0000-000000000000') $$,
  '42501', null, 'solo el dueño manda el mundo a la papelera');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.trash_world('a0000000-0000-0000-0000-000000000000') $$,
  'el GM manda su mundo a la papelera');
select is((select count(*)::int from public.worlds), 0, 'ya no lo ve ni el GM');
select is((select string_agg(name, ',') from public.list_trashed_worlds()), 'Eldoria',
  'sale en sus mundos en la papelera');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.pages), 0, 'Ana no ve nada del mundo');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.restore_world('a0000000-0000-0000-0000-000000000000');
select is((select count(*)::int from public.pages), 4, 'al recuperarlo vuelve todo');

-- ── Borrar el mundo de verdad ────────────────────────────────────────
-- Con una habilidad usada: al irse su tirada, la fila del uso cambia (log_id queda en nulo) cuando el mundo ya no existe
select pg_temp.as_admin();
select public.build_participation_sheet('f0000000-0000-0000-0000-000000000001');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
do $$
declare
  v_sheet uuid;
begin
  select id into v_sheet from public.character_sheets
  where participation_id = 'f0000000-0000-0000-0000-000000000001';
  perform public.use_sheet_ability(public.create_sheet_ability(v_sheet, 'Chispa'), false, '{}');
end $$;
select pg_temp.as_admin();
select isnt((select u.log_id from public.sheet_ability_uses u
             join public.character_sheets s on s.id = u.sheet_id
             where s.participation_id = 'f0000000-0000-0000-0000-000000000001'), null,
  'hay una habilidad usada, con su tirada');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.purge_world('a0000000-0000-0000-0000-000000000000') $$,
  '42501', null, 'un mundo que no está en la papelera no se borra de verdad');
select public.trash_world('a0000000-0000-0000-0000-000000000000');
select lives_ok($$ select public.purge_world('a0000000-0000-0000-0000-000000000000') $$,
  'el dueño lo borra de verdad desde la papelera (con todo su historial)');
select pg_temp.as_admin();
select is((select count(*)::int from public.pages where world_id = 'a0000000-0000-0000-0000-000000000000'), 0,
  'no queda ni una página');

insert into public.worlds (id, name, slug, owner_id, deleted_at)
  values ('a0000000-0000-0000-0000-000000000009', 'Viejo', 'viejo-papelera', '11111111-1111-1111-1111-111111111111',
          now() - interval '31 days');
insert into public.pages (world_id, title, visibility)
  values ('a0000000-0000-0000-0000-000000000009', 'Olvidada', 'all');
select public.purge_expired_trash();
select is((select count(*)::int from public.worlds where id = 'a0000000-0000-0000-0000-000000000009'), 0,
  'el robot borra un mundo con más de 30 días en la papelera');

select * from finish();
rollback;
