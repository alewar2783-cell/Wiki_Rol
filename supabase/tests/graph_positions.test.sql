-- Tests pgTAP de F10b (tarea 2): posiciones fijas de nodos del grafo.
--
-- Mundo A (Eldoria): GM, Ana (jugadora), campaña Norte, páginas Aldric, Brisa, carpeta Bestiario, item Espada,
--   Diario (de Lyra), Papelera, Efimera. Mundo B: otro GM y una página ajena.
begin;
select plan(25);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('44444444-4444-4444-4444-444444444444', 'gm2@test.local', '{"full_name": "GM2"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_anon() returns void language sql as $$
  select set_config('role', 'anon', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.pid(p_title text) returns uuid language sql security definer as $$
  select id from public.pages where title = p_title and world_id in
    ('a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000000');
$$;
-- un nodo en formato jsonb para pin_graph_nodes
create function pg_temp.nodo(p_title text, p_x double precision, p_y double precision) returns jsonb language sql as $$
  select jsonb_build_object('id', pg_temp.pid(p_title), 'x', p_x, 'y', p_y);
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111'),
  ('b0000000-0000-0000-0000-000000000000', 'Otro', 'otro-test', '44444444-4444-4444-4444-444444444444');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000');

insert into public.pages (world_id, title, kind, visibility, visible_to, deleted_at, journal_participation_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Aldric', 'page', 'all', '{}', null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Brisa', 'page', 'all', '{}', null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Bestiario', 'folder', 'all', '{}', null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Espada', 'item', 'all', '{}', null, null),
  ('a0000000-0000-0000-0000-000000000000', 'Diario', 'page', 'custom', '{e1000000-0000-0000-0000-000000000000}', null, 'f1000000-0000-0000-0000-000000000000'),
  ('a0000000-0000-0000-0000-000000000000', 'Papelera', 'page', 'all', '{}', now(), null),
  ('a0000000-0000-0000-0000-000000000000', 'Efimera', 'page', 'all', '{}', null, null),
  ('b0000000-0000-0000-0000-000000000000', 'Ajena', 'page', 'all', '{}', null, null);

-- ── GM: fijar y volver a fijar ───────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(public.pin_graph_nodes('a0000000-0000-0000-0000-000000000000',
          jsonb_build_array(pg_temp.nodo('Aldric', 10, 20), pg_temp.nodo('Bestiario', -5.5, 7))),
          2, 'el GM fija dos nodos (página y carpeta) y recibe cuántos guardó');
select is(public.pin_graph_nodes('a0000000-0000-0000-0000-000000000000', jsonb_build_array(pg_temp.nodo('Aldric', 300, -400))),
          1, 'volver a fijar la misma página cuenta una');
select pg_temp.as_admin();
select is((select count(*)::int from public.graph_positions where page_id = pg_temp.pid('Aldric')), 1,
          'queda una sola fila por página');
select is((select x::text || '/' || y::text || '/' || pinned::text || '/' || (campaign_id is null)::text
           from public.graph_positions where page_id = pg_temp.pid('Aldric')),
          '300/-400/true/true', 'la fila tiene los x e y nuevos, fijada y sin campaña');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(public.pin_graph_nodes('a0000000-0000-0000-0000-000000000000', '[]'::jsonb), 0, 'un lote vacío guarda 0');

-- ── Permisos ─────────────────────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.pin_graph_nodes('a0000000-0000-0000-0000-000000000000', jsonb_build_array(pg_temp.nodo('Brisa', 1, 1))) $$,
                 '42501', null, 'un jugador no puede fijar');
select throws_ok($$ select public.unpin_graph_nodes('a0000000-0000-0000-0000-000000000000') $$,
                 '42501', null, 'un jugador no puede soltar');
select pg_temp.as_anon();
select throws_ok($$ select public.pin_graph_nodes('a0000000-0000-0000-0000-000000000000', jsonb_build_array(pg_temp.nodo('Brisa', 1, 1))) $$,
                 '42501', null, 'anon no puede fijar');
select throws_ok($$ select public.unpin_graph_nodes('a0000000-0000-0000-0000-000000000000') $$,
                 '42501', null, 'anon no puede soltar');
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select throws_ok($$ select public.pin_graph_nodes('a0000000-0000-0000-0000-000000000000', jsonb_build_array(pg_temp.nodo('Brisa', 1, 1))) $$,
                 '42501', null, 'un GM de otro mundo no puede fijar aquí');
select throws_ok($$ select public.unpin_graph_nodes('a0000000-0000-0000-0000-000000000000') $$,
                 '42501', null, 'un GM de otro mundo no puede soltar aquí');

-- ── Validaciones (22023) ─────────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.pin_graph_nodes('a0000000-0000-0000-0000-000000000000', jsonb_build_array(pg_temp.nodo('Brisa', 100001, 0))) $$,
                 '22023', null, 'x fuera de ±100 000');
select throws_ok($$ select public.pin_graph_nodes('a0000000-0000-0000-0000-000000000000', jsonb_build_array(pg_temp.nodo('Brisa', 0, -100001))) $$,
                 '22023', null, 'y fuera de ±100 000');
select throws_ok($$ select public.pin_graph_nodes('a0000000-0000-0000-0000-000000000000', jsonb_build_array(pg_temp.nodo('Ajena', 1, 1))) $$,
                 '22023', null, 'una página de otro mundo no vale');
select throws_ok($$ select public.pin_graph_nodes('a0000000-0000-0000-0000-000000000000', jsonb_build_array(pg_temp.nodo('Espada', 1, 1))) $$,
                 '22023', null, 'un item no es nodo');
select throws_ok($$ select public.pin_graph_nodes('a0000000-0000-0000-0000-000000000000', jsonb_build_array(pg_temp.nodo('Diario', 1, 1))) $$,
                 '22023', null, 'un diario no es nodo');
select throws_ok($$ select public.pin_graph_nodes('a0000000-0000-0000-0000-000000000000', jsonb_build_array(pg_temp.nodo('Papelera', 1, 1))) $$,
                 '22023', null, 'una página en la papelera no vale');
select throws_ok($$ select public.pin_graph_nodes('a0000000-0000-0000-0000-000000000000',
    (select jsonb_agg(jsonb_build_object('id', pg_temp.pid('Brisa'), 'x', g, 'y', 0)) from generate_series(1, 501) g)) $$,
                 '22023', null, 'más de 500 nodos por llamada');
select lives_ok($$ select public.pin_graph_nodes('a0000000-0000-0000-0000-000000000000',
    (select jsonb_agg(jsonb_build_object('id', pg_temp.pid('Brisa'), 'x', g, 'y', 0)) from generate_series(1, 500) g)) $$,
                 'exactamente 500 nodos sí entran');

-- ── Soltar ───────────────────────────────────────────────────────────────
select is(public.unpin_graph_nodes('a0000000-0000-0000-0000-000000000000', array['99999999-9999-9999-9999-999999999999'::uuid]),
          0, 'soltar ids inexistentes devuelve 0 sin error');
select is(public.unpin_graph_nodes('a0000000-0000-0000-0000-000000000000', array[pg_temp.pid('Brisa')]),
          1, 'soltar una página fijada devuelve 1');
select is(public.unpin_graph_nodes('a0000000-0000-0000-0000-000000000000'), 2, 'soltar con null borra todas las del mundo');

-- ── Borrado en cascada y acceso directo ──────────────────────────────────
select public.pin_graph_nodes('a0000000-0000-0000-0000-000000000000', jsonb_build_array(pg_temp.nodo('Efimera', 1, 1)));
select pg_temp.as_admin();
delete from public.pages where title = 'Efimera';
select is((select count(*)::int from public.graph_positions where world_id = 'a0000000-0000-0000-0000-000000000000'), 0,
          'borrar la página borra su posición');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select * from public.graph_positions $$, '42501', null, 'la tabla no se lee directo, ni siendo GM');
select throws_ok($$ insert into public.graph_positions (world_id, page_id, x, y) values
    ('a0000000-0000-0000-0000-000000000000', (select pg_temp.pid('Brisa')), 1, 1) $$, '42501', null, 'la tabla no se escribe directo');

select * from finish();
rollback;
