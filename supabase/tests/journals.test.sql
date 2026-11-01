-- Tests pgTAP del diario de viaje (F6.1, y el cuaderno privado de FP.5): DIA-01, DIA-02, R-04, R-10, W-07, SES-02.
--
-- Los Lobos (Lyra de Ana, Tork de Bruno), Solo de Ana (Lyra otra vez) y Arena (Zara de Carla).
begin;
select plan(44);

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

-- ── Secciones (FP.5: siempre privadas) ───────────────────────────────
select throws_ok($$ select public.create_journal_entry('f1000000-0000-0000-0000-000000000000', 'Del GM') $$, '42501', null,
  'ni el GM escribe secciones en el diario de un jugador');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select public.create_journal_entry('f1000000-0000-0000-0000-000000000000', 'Intruso') $$, '42501', null,
  'ni Bruno');
select public.create_journal_entry('f2000000-0000-0000-0000-000000000000', 'Diario de Tork, día 1');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.create_journal_entry('f3000000-0000-0000-0000-000000000000', 'Sin abrir') $$, 'P0001', 'no_journal',
  'en un diario que aún no se abrió, no');
select public.create_journal_entry('f1000000-0000-0000-0000-000000000000', 'Llegada a Puerto Niebla');
select public.create_journal_entry('f1000000-0000-0000-0000-000000000000', 'Lo que sospecho');
select pg_temp.as_admin();
select is((select string_agg(title || ':' || eff_visibility || ':' || (owner_user_id = '22222222-2222-2222-2222-222222222222')
                             || ':' || (playthrough_id = 'd1000000-0000-0000-0000-000000000000'), ', ' order by position)
           from public.pages where parent_id = (select id from lyra)),
  'Llegada a Puerto Niebla:private:true:true, Lo que sospecho:private:true:true',
  'dos secciones privadas, de Ana y de la partida, una tras otra');
select throws_ok(format($$ update public.pages set visibility = 'all' where id = %L $$, pg_temp.entry('Lo que sospecho')),
  '23514', null, 'una sección nunca es pública, ni a mano');

-- Durante una sesión, la sección queda apuntada en ella (SES-02)
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.start_game_session('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'La cripta');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.create_journal_entry('f1000000-0000-0000-0000-000000000000', 'En la cripta');
select is((select gs.title from public.pages p join public.game_sessions gs on gs.id = p.session_id
           where p.id = pg_temp.entry('En la cripta')), 'La cripta', 'la sección nueva queda en la sesión en curso');
select is((select session_id from public.pages where id = pg_temp.entry('Llegada a Puerto Niebla')), null,
  'las de antes, sin sesión');

-- ── Ana escribe solo en lo suyo ───────────────────────────────────────
select lives_ok(format($$ select public.apply_block_ops(%L, '[{"op": "insert", "id": "b2000000-0000-0000-0000-000000000001",
  "type": "paragraph", "content": {"text": "El capitán miente. CANARIO-9c1d7e42-diario"}, "position": "a0"}]') $$,
  pg_temp.entry('Lo que sospecho')),
  'Ana escribe en su sección');
select lives_ok(format($$ select public.apply_block_ops(%L, '[{"op": "insert", "id": "b2000000-0000-0000-0000-000000000002",
  "type": "paragraph", "content": {"text": "Llegamos al puerto."}, "position": "a0"},
  {"op": "update", "id": "b2000000-0000-0000-0000-000000000002", "content": {"text": "Llegamos al puerto al alba."}}]') $$,
  pg_temp.entry('Llegada a Puerto Niebla')),
  'y en otra (crear y cambiar bloques)');
select throws_ok(format($$ select public.apply_block_ops(%L, '[{"op": "setVisibility", "id": "b2000000-0000-0000-0000-000000000002",
  "visibility": "gm", "visible_to": []}]') $$, pg_temp.entry('Llegada a Puerto Niebla')),
  '42501', null, 'pero no puede ocultar un bloque «solo al GM»');
select throws_ok($$ select public.apply_block_ops('9a000000-0000-0000-0000-000000000001', '[{"op": "insert",
  "id": "b2000000-0000-0000-0000-000000000003", "type": "paragraph", "content": {}, "position": "a0"}]') $$,
  '42501', null, 'ni escribir en una página de lore');
select throws_ok(format($$ select public.apply_block_ops(%L, '[{"op": "insert",
  "id": "b2000000-0000-0000-0000-000000000004", "type": "paragraph", "content": {}, "position": "a0"}]') $$,
  pg_temp.entry('Diario de Tork, día 1')),
  'P0002', 'page not found', 'ni en el diario de Tork (que ni siquiera ve)');
select throws_ok($$
  insert into public.pages (world_id, title) values ('a0000000-0000-0000-0000-000000000000', 'Página pirata')
$$, '42501', null, 'ni crear páginas por su cuenta');

-- ── Compartir con compañeros ──────────────────────────────────────────
select is((select string_agg(character_name || ' (' || player_name || ')', ', ')
           from public.journal_companions('f1000000-0000-0000-0000-000000000000')),
  'Tork (Bruno)', 'Ana puede compartir con Tork, su compañero de partida (y con nadie más)');
select throws_ok(format($$ select public.share_journal_entry(%L, array['f5000000-0000-0000-0000-000000000000'::uuid]) $$,
  pg_temp.entry('Llegada a Puerto Niebla')), '22023', null, 'no con Zara, de otra partida');
select throws_ok(format($$ select public.share_journal_entry(%L, array['f3000000-0000-0000-0000-000000000000'::uuid]) $$,
  pg_temp.entry('Llegada a Puerto Niebla')), '22023', null, 'ni con su propia Lyra de otra partida');
select public.share_journal_entry(pg_temp.entry('Llegada a Puerto Niebla'), array['f2000000-0000-0000-0000-000000000000'::uuid]);
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select public.journal_companions('f1000000-0000-0000-0000-000000000000') $$, '42501', null,
  'Bruno no puede preguntar con quién comparte Ana');
select throws_ok(format($$ select public.share_journal_entry(%L, '{}') $$, pg_temp.entry('Llegada a Puerto Niebla')),
  '42501', null, 'ni compartir (o dejar de compartir) una sección de Ana');

-- ── Quién lee qué (W-07, cambiada en FP.5) ────────────────────────────
select is(pg_temp.blocks_seen(pg_temp.entry('Llegada a Puerto Niebla')), 1, 'Bruno lee la sección que Ana compartió con él');
select is(pg_temp.blocks_seen(pg_temp.entry('Lo que sospecho')), 0, 'pero no la privada');
select is((select count(*)::int from public.pages where title = 'Lo que sospecho'), 0, 'ni sabe que existe');
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select is((select count(*)::int from public.pages where title = 'Llegada a Puerto Niebla'), 0,
  'Carla, que juega en otra partida, ya no la ve');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(pg_temp.blocks_seen(pg_temp.entry('Lo que sospecho')), 1, 'el GM lee también la privada');
select is(pg_temp.blocks_seen(pg_temp.entry('Lo que sospecho'), 'f2000000-0000-0000-0000-000000000000'), 0,
  '«Ver como» Tork, no');
select is(pg_temp.blocks_seen(pg_temp.entry('Lo que sospecho'), 'f3000000-0000-0000-0000-000000000000'), 1,
  '«Ver como» Lyra en Solo de Ana, sí (es de su jugadora)');

-- ── El cuaderno ───────────────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select string_agg(title || ':' || cardinality(shared_with) || ':' || coalesce(session_title, '-'), ', ')
           from public.journal_notebook((select id from lyra))),
  'Llegada a Puerto Niebla:1:-, Lo que sospecho:0:-, En la cripta:0:La cripta',
  'Ana ve sus secciones en orden, con quién comparte cada una y su sesión');
select is(public.journal_page_info(pg_temp.entry('Lo que sospecho')) - 'folder_id',
  '{"kind": "page", "mine": true, "participation_id": "f1000000-0000-0000-0000-000000000000"}'::jsonb,
  'y sabe que «Lo que sospecho» es una sección suya');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is((select string_agg(title || ':' || coalesce(cardinality(shared_with)::text, '-'), ', ')
           from public.journal_notebook((select id from lyra))),
  'Llegada a Puerto Niebla:-', 'Bruno ve en ese cuaderno solo lo compartido, sin saber con quién más');
select is(public.journal_page_info(pg_temp.entry('Llegada a Puerto Niebla')) ->> 'mine', 'false',
  'y sabe que no es suya');

-- ── Nota rápida ───────────────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(public.add_journal_note('f1000000-0000-0000-0000-000000000000', E'Vimos un fantasma\n\n  Y huimos  ', 'Notas'),
  pg_temp.entry('En la cripta'), 'durante la sesión, la nota va a la sección de la sesión');
select is((select jsonb_path_query_array(content, 'strict $.rich.content[*].content[0].text') from public.blocks
           where page_id = pg_temp.entry('En la cripta')),
  '["Vimos un fantasma", "Y huimos"]'::jsonb, 'un párrafo por línea escrita');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.end_game_session('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(public.add_journal_note('f1000000-0000-0000-0000-000000000000', 'Ya fuera', 'Notas'),
  pg_temp.entry('En la cripta'), 'sin sesión, va a la última sección si es de hace poco');
select pg_temp.as_admin();
update public.pages set created_at = now() - interval '1 day' where parent_id = (select id from lyra);
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.add_journal_note('f1000000-0000-0000-0000-000000000000', 'Otro día', 'Notas sueltas');
select is((select title from public.journal_notebook((select id from lyra)) offset 3),
  'Notas sueltas', 'si es vieja, abre una sección nueva al final');
select throws_ok($$ select public.add_journal_note('f1000000-0000-0000-0000-000000000000', '   ', 'x') $$, '22023', null,
  'una nota vacía no se guarda');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select public.add_journal_note('f1000000-0000-0000-0000-000000000000', 'Hola', 'x') $$, '42501', null,
  'Bruno no escribe notas en el diario de Ana');

-- ── Cambiar y borrar ──────────────────────────────────────────────────
select throws_ok(format($$ select public.rename_journal_entry(%L, 'Hackeada') $$, pg_temp.entry('Llegada a Puerto Niebla')),
  '42501', null, 'Bruno no puede renombrar la sección de Ana (aunque la lea)');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.rename_journal_entry(pg_temp.entry('Lo que sospecho'), 'Lo que ya sé');
select is((select count(*)::int from public.pages where title = 'Lo que ya sé'), 1, 'Ana renombra la suya');
select public.share_journal_entry(pg_temp.entry('Llegada a Puerto Niebla'), '{}');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(pg_temp.blocks_seen(pg_temp.entry('Llegada a Puerto Niebla')), 0, 'Ana deja de compartirla: Bruno ya no la lee');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.trash_journal_entry(pg_temp.entry('Lo que ya sé'));
select throws_ok($$ select public.apply_block_ops((select id from public.pages where title = 'Lo que ya sé'),
  '[{"op": "update", "id": "b2000000-0000-0000-0000-000000000001", "content": {"text": "x"}}]') $$,
  null, null, 'Ana la borra (a la papelera) y ya no puede escribir en ella');

select * from finish();
rollback;
