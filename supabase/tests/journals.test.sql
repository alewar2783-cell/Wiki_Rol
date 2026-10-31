-- Tests pgTAP de F6.1: diario de viaje (DIA-01, DIA-02, R-04, R-10, W-07, SES-02).
--
-- Los Lobos (Lyra de Ana, Tork de Bruno), Solo de Ana (Lyra otra vez) y Arena (Zara de Carla).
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
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.entry(p_title text) returns uuid language sql security definer as $$
  select id from public.pages where title = p_title and world_id = 'a0000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.blocks_seen(p_page uuid, p_as uuid default null) returns int language sql as $$
  select count(*)::int from public.get_page_blocks(p_page, p_as);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333'),
  ('a0000000-0000-0000-0000-000000000000', '55555555-5555-5555-5555-555555555555');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Solo de Ana'),
  ('d3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Arena');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333'),
  ('e4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Zara', '55555555-5555-5555-5555-555555555555');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'),
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f5000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd3000000-0000-0000-0000-000000000000', 'e4000000-0000-0000-0000-000000000000');
update public.world_members set active_participation_id = 'f1000000-0000-0000-0000-000000000000'
  where user_id = '22222222-2222-2222-2222-222222222222';
update public.world_members set active_participation_id = 'f2000000-0000-0000-0000-000000000000'
  where user_id = '33333333-3333-3333-3333-333333333333';
update public.world_members set active_participation_id = 'f5000000-0000-0000-0000-000000000000'
  where user_id = '55555555-5555-5555-5555-555555555555';
-- Una página de lore que todos ven (para comprobar que Ana no puede escribir en ella)
insert into public.pages (id, world_id, title, visibility) values
  ('9a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Puerto Niebla', 'all');

-- ── Abrir el diario ───────────────────────────────────────────────────
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select public.open_journal('f1000000-0000-0000-0000-000000000000') $$, '42501', null,
  'Bruno no puede abrir el diario de Lyra');
select public.open_journal('f2000000-0000-0000-0000-000000000000');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
create temp table lyra as select public.open_journal('f1000000-0000-0000-0000-000000000000', 'a8', 'a0') as id;
grant select on lyra to authenticated;
select pg_temp.as_admin();
select is((select f.title || '|' || f.eff_visibility || '|' || r.title || '|' || r.eff_visibility
           from public.pages f join public.pages r on r.id = f.parent_id where f.id = (select id from lyra)),
  'Diario de Lyra · Los Lobos|all|Diarios|all', 'Ana abre su diario: una carpeta (que todos ven) dentro de «Diarios»');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(public.open_journal('f1000000-0000-0000-0000-000000000000'), (select id from lyra),
  'volver a abrirlo da el mismo diario');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(public.open_journal('f1000000-0000-0000-0000-000000000000'), (select id from lyra),
  'el GM también puede abrirlo');
select is((select count(*)::int from public.pages where title = 'Diarios'), 1,
  'y la carpeta «Diarios» es una sola para todos los diarios');

-- ── Entradas ──────────────────────────────────────────────────────────
select throws_ok($$ select public.create_journal_entry('f1000000-0000-0000-0000-000000000000', 'Del GM') $$, '42501', null,
  'ni el GM escribe entradas en el diario de un jugador');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select public.create_journal_entry('f1000000-0000-0000-0000-000000000000', 'Intruso') $$, '42501', null,
  'ni Bruno');
select public.create_journal_entry('f2000000-0000-0000-0000-000000000000', 'Diario de Tork, día 1', true);

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.create_journal_entry('f3000000-0000-0000-0000-000000000000', 'Sin abrir') $$, 'P0001', 'no_journal',
  'en un diario que aún no se abrió, no');
select public.create_journal_entry('f1000000-0000-0000-0000-000000000000', 'Llegada a Puerto Niebla', true);
select public.create_journal_entry('f1000000-0000-0000-0000-000000000000', 'Lo que sospecho', false);
select pg_temp.as_admin();
select is((select string_agg(title || ':' || eff_visibility || ':' || (owner_user_id = '22222222-2222-2222-2222-222222222222')
                             || ':' || (playthrough_id = 'd1000000-0000-0000-0000-000000000000'), ', ' order by title)
           from public.pages where parent_id = (select id from lyra)),
  'Llegada a Puerto Niebla:all:true:true, Lo que sospecho:private:true:true',
  'una pública y una privada, de Ana y de la partida');

-- Durante una sesión, la entrada queda apuntada en ella (SES-02)
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.start_game_session('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'La cripta');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.create_journal_entry('f1000000-0000-0000-0000-000000000000', 'En la cripta', true);
select is((select gs.title from public.pages p join public.game_sessions gs on gs.id = p.session_id
           where p.id = pg_temp.entry('En la cripta')), 'La cripta', 'la entrada nueva queda en la sesión en curso');
select is((select session_id from public.pages where id = pg_temp.entry('Llegada a Puerto Niebla')), null,
  'las de antes, sin sesión');

-- ── Ana escribe solo en lo suyo ───────────────────────────────────────
select lives_ok(format($$ select public.apply_block_ops(%L, '[{"op": "insert", "id": "b2000000-0000-0000-0000-000000000001",
  "type": "paragraph", "content": {"text": "El capitán miente. CANARIO-9c1d7e42-diario"}, "position": "a0"}]') $$,
  pg_temp.entry('Lo que sospecho')),
  'Ana escribe en su entrada privada');
select lives_ok(format($$ select public.apply_block_ops(%L, '[{"op": "insert", "id": "b2000000-0000-0000-0000-000000000002",
  "type": "paragraph", "content": {"text": "Llegamos al puerto."}, "position": "a0"},
  {"op": "update", "id": "b2000000-0000-0000-0000-000000000002", "content": {"text": "Llegamos al puerto al alba."}}]') $$,
  pg_temp.entry('Llegada a Puerto Niebla')),
  'y en la pública (crear y cambiar bloques)');
select throws_ok(format($$ select public.apply_block_ops(%L, '[{"op": "setVisibility", "id": "b2000000-0000-0000-0000-000000000002",
  "visibility": "gm", "visible_to": []}]') $$, pg_temp.entry('Llegada a Puerto Niebla')),
  '42501', null, 'pero no puede cambiarle la visibilidad a un bloque');
select throws_ok($$ select public.apply_block_ops('9a000000-0000-0000-0000-000000000001', '[{"op": "insert",
  "id": "b2000000-0000-0000-0000-000000000003", "type": "paragraph", "content": {}, "position": "a0"}]') $$,
  '42501', null, 'ni escribir en una página de lore');
select throws_ok(format($$ select public.apply_block_ops(%L, '[{"op": "insert",
  "id": "b2000000-0000-0000-0000-000000000004", "type": "paragraph", "content": {}, "position": "a0"}]') $$,
  pg_temp.entry('Diario de Tork, día 1')),
  '42501', null, 'ni en el diario de Tork');
select throws_ok($$
  insert into public.pages (world_id, title) values ('a0000000-0000-0000-0000-000000000000', 'Página pirata')
$$, '42501', null, 'ni crear páginas por su cuenta');

-- ── Quién lee qué (W-07) ──────────────────────────────────────────────
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.blocks_seen(pg_temp.entry('Llegada a Puerto Niebla')), 1, 'Bruno lee la entrada pública de Lyra');
select is(pg_temp.blocks_seen(pg_temp.entry('Lo que sospecho')), 0, 'pero no la privada');
select is((select count(*)::int from public.pages where title = 'Lo que sospecho'), 0, 'ni sabe que existe');
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select is(pg_temp.blocks_seen(pg_temp.entry('Llegada a Puerto Niebla')), 1,
  'Carla, que juega en otra partida, también lee la pública (W-07)');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(pg_temp.blocks_seen(pg_temp.entry('Lo que sospecho')), 1, 'el GM lee también la privada');
select is(pg_temp.blocks_seen(pg_temp.entry('Lo que sospecho'), 'f2000000-0000-0000-0000-000000000000'), 0,
  '«Ver como» Tork, no');
select is(pg_temp.blocks_seen(pg_temp.entry('Lo que sospecho'), 'f3000000-0000-0000-0000-000000000000'), 1,
  '«Ver como» Lyra en Solo de Ana, sí (es de su jugadora)');

-- ── Lo que la pantalla sabe de mi diario ──────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(public.my_journal_page(pg_temp.entry('Lo que sospecho')) - 'folder_id',
  '{"kind": "page", "is_public": false, "participation_id": "f1000000-0000-0000-0000-000000000000"}'::jsonb,
  'Ana sabe que «Lo que sospecho» es una entrada privada de su diario');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(public.my_journal_page(pg_temp.entry('Llegada a Puerto Niebla')), null,
  'para Bruno, la entrada de Ana no es «suya» (y no le dice nada más)');

-- ── Cambiar y borrar ──────────────────────────────────────────────────
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok(format($$ select public.update_journal_entry(%L, 'Hackeada', true) $$, pg_temp.entry('Lo que sospecho')),
  '42501', null, 'Bruno no puede cambiar la entrada de Ana');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.update_journal_entry(pg_temp.entry('Lo que sospecho'), 'Lo que ya sé', true);
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.blocks_seen(pg_temp.entry('Lo que ya sé')), 1, 'Ana la hace pública y la renombra: Bruno ya la lee');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.trash_journal_entry(pg_temp.entry('Lo que ya sé'));
select throws_ok($$ select public.apply_block_ops((select id from public.pages where title = 'Lo que ya sé'),
  '[{"op": "update", "id": "b2000000-0000-0000-0000-000000000001", "content": {"text": "x"}}]') $$,
  null, null, 'Ana la borra (a la papelera) y ya no puede escribir en ella');

select * from finish();
rollback;
