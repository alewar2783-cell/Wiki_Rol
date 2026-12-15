-- Tests pgTAP de la F11c (partidas en la línea de tiempo): alcance de los eventos por partida, «hoy» e inicio
-- de campaña con su secreto, copiar a varias partidas, convertir en historia común, papelera, permisos,
-- auditoría y «En tu partida…».
--
-- Mundo Eldoria. Campaña Norte (partidas Lobos d1 con Ana, Cuervos d2 con Carla), campaña Sur (partida Arena d3,
-- también con Ana: Ana tiene DOS partidas). Bruno no es del mundo. Mundo «Otro» con su campaña y partida.
begin;
select plan(96);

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
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;

create function pg_temp.world() returns uuid language sql as $$ select 'a0000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.camp(p_n int) returns uuid language sql as $$ select ('c1000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.pt(p_n int) returns uuid language sql as $$ select ('d1000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.part(p_n int) returns uuid language sql as $$ select ('f1000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.tid(p_n int) returns uuid language sql as $$ select ('b1000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.eid(p_n int) returns uuid language sql as $$ select ('b3000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.cal() returns uuid language sql as $$ select 'ca000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.page(p_n int) returns uuid language sql as $$ select ('f9000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;

create function pg_temp.got(p_n int default 1, p_as uuid default null) returns jsonb language sql as $$
  select public.get_timeline(pg_temp.tid(p_n), p_as);
$$;
create function pg_temp.titles(p_n int default 1, p_as uuid default null) returns text language sql as $$
  select coalesce(string_agg(e ->> 'title', ',' order by i), '')
  from jsonb_array_elements(pg_temp.got(p_n, p_as) -> 'events') with ordinality as t(e, i);
$$;
create function pg_temp.ev(p_title text, p_n int default 1, p_as uuid default null) returns jsonb language sql as $$
  select e from jsonb_array_elements(pg_temp.got(p_n, p_as) -> 'events') e where e ->> 'title' = p_title;
$$;
create function pg_temp.ptitles(p_page int, p_as uuid default null) returns text language sql as $$
  select coalesce(string_agg(e ->> 'title', ',' order by i), '')
  from jsonb_array_elements(public.get_page_playthrough_events(pg_temp.page(p_page), p_as)) with ordinality as t(e, i);
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-tp', '11111111-1111-1111-1111-111111111111'),
  ('a1000000-0000-0000-0000-000000000000', 'Otro', 'otro-tp', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '44444444-4444-4444-4444-444444444444');
insert into public.worlds (id, name, slug, owner_id) values
  ('a2000000-0000-0000-0000-000000000000', 'Ajeno', 'ajeno-tp', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name, position) values
  ('c1000000-0000-0000-0000-000000000008', 'a2000000-0000-0000-0000-000000000000', 'DeBruno', 'a0'),
  (pg_temp.camp(1), pg_temp.world(), 'Norte', 'a0'),
  (pg_temp.camp(2), pg_temp.world(), 'Sur', 'a1'),
  (pg_temp.camp(9), 'a1000000-0000-0000-0000-000000000000', 'Ajena', 'a0');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000008', 'a2000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000008', 'DeBruno'),
  (pg_temp.pt(1), pg_temp.world(), pg_temp.camp(1), 'Los Lobos'),
  (pg_temp.pt(2), pg_temp.world(), pg_temp.camp(1), 'Los Cuervos'),
  (pg_temp.pt(3), pg_temp.world(), pg_temp.camp(2), 'Arena'),
  (pg_temp.pt(9), 'a1000000-0000-0000-0000-000000000000', pg_temp.camp(9), 'Ajena');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', pg_temp.world(), 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', pg_temp.world(), 'Mira', '22222222-2222-2222-2222-222222222222'),
  ('e4000000-0000-0000-0000-000000000000', pg_temp.world(), 'Cira', '44444444-4444-4444-4444-444444444444');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  (pg_temp.part(1), pg_temp.world(), pg_temp.pt(1), 'e1000000-0000-0000-0000-000000000000'),
  (pg_temp.part(3), pg_temp.world(), pg_temp.pt(3), 'e2000000-0000-0000-0000-000000000000'),
  (pg_temp.part(4), pg_temp.world(), pg_temp.pt(2), 'e4000000-0000-0000-0000-000000000000');
insert into public.pages (id, world_id, title, icon, visibility) values
  (pg_temp.page(1), pg_temp.world(), 'Rey', null, 'all'),
  (pg_temp.page(2), pg_temp.world(), 'PaginaSecretisima', null, 'gm'),
  (pg_temp.page(9), 'a1000000-0000-0000-0000-000000000000', 'Ajena', null, 'all');
insert into public.calendars (id, world_id, name, config) values
  ('ca000000-0000-0000-0000-000000000000', pg_temp.world(), 'Eldorio', '{}');

-- ── El GM arma la línea con eventos comunes y de partida (todos revelados) ──
select pg_temp.as_gm();
select lives_ok($$
  insert into public.timelines (id, world_id, calendar_id, name) values
    (pg_temp.tid(1), pg_temp.world(), pg_temp.cal(), 'Historia'),
    (pg_temp.tid(2), pg_temp.world(), pg_temp.cal(), 'SoloCuervos');
  insert into public.timeline_events (id, world_id, timeline_id, title, page_id, start_day, precision, playthrough_id, visibility) values
    (pg_temp.eid(1), pg_temp.world(), pg_temp.tid(1), 'Fundacion', null, 10, 'year', null, 'all'),
    (pg_temp.eid(2), pg_temp.world(), pg_temp.tid(1), 'LobosMatan', pg_temp.page(1), 120, 'day', pg_temp.pt(1), 'all'),
    (pg_temp.eid(3), pg_temp.world(), pg_temp.tid(1), 'CuervosSalvan', pg_temp.page(1), 130, 'day', pg_temp.pt(2), 'all'),
    (pg_temp.eid(4), pg_temp.world(), pg_temp.tid(1), 'ArenaGana', pg_temp.page(1), 140, 'day', pg_temp.pt(3), 'all'),
    (pg_temp.eid(5), pg_temp.world(), pg_temp.tid(1), 'Posterior', null, 500, 'day', null, 'all'),
    (pg_temp.eid(6), pg_temp.world(), pg_temp.tid(1), 'SecretoLobos', pg_temp.page(2), 150, 'day', pg_temp.pt(1), 'all'),
    (pg_temp.eid(7), pg_temp.world(), pg_temp.tid(2), 'CuervosSolos', null, 160, 'day', pg_temp.pt(2), 'all');
$$, 'el GM crea eventos comunes y de partida');
select throws_ok($$insert into public.timeline_events (world_id, timeline_id, title, start_day, precision, playthrough_id)
  values (pg_temp.world(), pg_temp.tid(1), 'X', 1, 'day', pg_temp.pt(9))$$, '23503', null,
  'una partida de otro mundo no sirve para un evento');

-- ── (a) un jugador de la partida A recibe lo común y lo suyo ──────────────
select pg_temp.as_carla();
select is(pg_temp.titles(), 'Fundacion,CuervosSalvan,Posterior', 'Carla (Cuervos): común y los suyos, no los de Lobos ni Arena');
select is(pg_temp.ev('CuervosSalvan') ->> 'playthroughName', 'Los Cuervos', 'el evento trae el nombre de su partida');
select ok(not (pg_temp.ev('CuervosSalvan') ? 'copyGroup'), 'el jugador no recibe copyGroup');
select is(pg_temp.ev('Fundacion') -> 'playthroughId', 'null'::jsonb, 'lo común trae playthroughId nulo');
select pg_temp.as_ana();
select is(pg_temp.titles(), 'Fundacion,LobosMatan,ArenaGana,SecretoLobos,Posterior', 'Ana (dos partidas) recibe las dos');
select ok(pg_temp.titles() !~ 'Cuervos', 'y nada de los Cuervos');

-- ── (b) «Ver como…» una participación: solo esa partida ───────────────────
select pg_temp.as_gm();
-- «Ver como…» sigue al jugador (como en todo el wiki): Lyra y Mira son de Ana, así que ve las dos partidas
select is(pg_temp.titles(1, pg_temp.part(1)), 'Fundacion,LobosMatan,ArenaGana,SecretoLobos,Posterior', 'el GM viendo como Lyra: las partidas de Ana');
select is(pg_temp.titles(1, pg_temp.part(3)), 'Fundacion,LobosMatan,ArenaGana,SecretoLobos,Posterior', 'viendo como Mira: lo mismo (es Ana)');
select is(pg_temp.titles(1, pg_temp.part(4)), 'Fundacion,CuervosSalvan,Posterior', 'viendo como Cira: solo Cuervos');
select is(pg_temp.titles(), 'Fundacion,LobosMatan,CuervosSalvan,ArenaGana,SecretoLobos,Posterior', 'el GM sin «ver como» recibe todo');
select is(pg_temp.ev('CuervosSalvan') ->> 'copyGroup', null, 'y copyGroup, vacío si no es copia');

-- ── Inicio de campaña y «hoy» ─────────────────────────────────────────────
select lives_ok($$select public.set_campaign_start(pg_temp.camp(1), 100)$$, 'el GM marca el inicio de Norte');
select lives_ok($$select public.set_campaign_start(pg_temp.camp(2), 200)$$, 'y el de Sur');
select lives_ok($$select public.set_playthrough_today(pg_temp.pt(1), 300)$$, 'el hoy de Lobos');
select lives_ok($$select public.set_playthrough_today(pg_temp.pt(2), 400)$$, 'y el de Cuervos');
select is(jsonb_array_length(pg_temp.got() -> 'campaigns'), 2, 'el GM recibe todas las campañas');
select is((pg_temp.got() -> 'campaigns' -> 0 -> 'playthroughs' -> 0) - 'id',
  jsonb_build_object('name', 'Los Cuervos', 'currentDay', 400), 'con todos los «hoy» y su forma');
select is(pg_temp.got() -> 'campaigns' -> 0 -> 'startDay', '100'::jsonb, 'y el inicio en startDay');

-- (c) el jugador solo ve su campaña y su «hoy»
select pg_temp.as_carla();
select is(jsonb_array_length(pg_temp.got() -> 'campaigns'), 1, 'Carla recibe una sola campaña');
select is((pg_temp.got() -> 'campaigns' -> 0 -> 'name'), '"Norte"'::jsonb, 'Norte');
select is(jsonb_array_length(pg_temp.got() -> 'campaigns' -> 0 -> 'playthroughs'), 1, 'con una sola partida');
select is((pg_temp.got() -> 'campaigns' -> 0 -> 'playthroughs' -> 0 -> 'currentDay'), '400'::jsonb, 'y su propio hoy');
select ok(pg_temp.got()::text !~ '"currentDay": 300' and pg_temp.got()::text !~ 'Los Lobos',
  'sin el hoy ni el nombre de la otra partida');
select ok(pg_temp.got()::text !~ 'Arena|Sur|SecretoLobos', 'ni la campaña Sur ni eventos ajenos');
select pg_temp.as_ana();
select is(jsonb_array_length(pg_temp.got() -> 'campaigns'), 2, 'Ana, con dos partidas, recibe las dos campañas');
select pg_temp.as_gm();
select is(jsonb_array_length(public.get_timeline(pg_temp.tid(1), pg_temp.part(4)) -> 'campaigns'), 1, 'viendo como Cira: solo su campaña');
select is(public.get_timeline(pg_temp.tid(1), pg_temp.part(4)) -> 'campaigns' -> 0 -> 'playthroughs' -> 0 ->> 'name', 'Los Cuervos', 'y su partida');
select is(jsonb_array_length(public.get_timeline(pg_temp.tid(1), pg_temp.part(3)) -> 'campaigns'), 2, 'viendo como Mira: las dos campañas de Ana');

-- (d) un evento común posterior al inicio sigue visible
select pg_temp.as_carla();
select ok(pg_temp.titles() ~ 'Posterior', 'el evento común del día 500 (después del inicio) sigue visible');

-- pedidos desde un evento: el de otra partida es «no existe»
select throws_ok($$select public.request_from_event(pg_temp.eid(4), 'x')$$, 'P0002', 'event not found',
  'Carla no pide desde un evento de otra partida (Arena)');
select throws_ok($$select public.request_from_event(pg_temp.eid(6), 'x')$$, 'P0002', 'event not found',
  'ni desde el de Lobos (página oculta)');
select pg_temp.as_ana();
select throws_ok($$select public.request_from_event(pg_temp.eid(6), 'x')$$, 'P0001', 'no_active',
  'Ana, de Lobos, pasa el alcance (falla recién por no tener personaje activo)');
select pg_temp.as_carla();

-- lecturas directas: el hoy y el inicio no se leen, lo demás sí
select throws_ok($$select current_day from public.playthroughs$$, '42501', null, 'un jugador no lee current_day');
select throws_ok($$select start_day from public.campaigns$$, '42501', null, 'ni start_day');
select throws_ok($$select * from public.playthroughs$$, '42501', null, 'ni con select *');
select is((select count(*)::int from public.playthroughs where world_id = pg_temp.world()), 3, 'pero sí lee las demás columnas');
select is((select name from public.campaigns where id = pg_temp.camp(1)), 'Norte', 'de campañas también');
select pg_temp.as_gm();
select throws_ok($$select current_day from public.playthroughs$$, '42501', null, 'el GM tampoco directo (usa get_timeline)');
select pg_temp.as_carla();

-- (e) una línea con solo eventos de otra partida no le llega al jugador
select is(public.list_timelines(pg_temp.world()) -> 0 ->> 'name', 'Historia', 'Carla ve Historia...');
select is(jsonb_array_length(public.list_timelines(pg_temp.world())), 2, '... y SoloCuervos (es suya)');
select pg_temp.as_ana();
select is(jsonb_array_length(public.list_timelines(pg_temp.world())), 1, 'Ana no recibe SoloCuervos en la lista');
select is(public.get_timeline(pg_temp.tid(2)), null, 'ni get_timeline de esa línea');
select is(public.list_timelines(pg_temp.world(), null) -> 0 ->> 'name', 'Historia', 'solo Historia');
select pg_temp.as_bruno();
select is(public.list_timelines(pg_temp.world()), '[]'::jsonb, 'Bruno, de fuera, no recibe nada');

-- ── (f) papelera: partida y campaña ───────────────────────────────────────
select pg_temp.as_admin();
update public.playthroughs set deleted_at = now() where id = pg_temp.pt(1);
select pg_temp.as_gm();
select is(pg_temp.titles(), 'Fundacion,CuervosSalvan,ArenaGana,Posterior', 'partida en la papelera: ni el GM recibe sus eventos');
select is(jsonb_array_length(pg_temp.got() -> 'campaigns' -> 0 -> 'playthroughs'), 1, 'ni la partida en campaigns');
select pg_temp.as_admin();
update public.playthroughs set deleted_at = null where id = pg_temp.pt(1);
update public.campaigns set deleted_at = now() where id = pg_temp.camp(2);
select pg_temp.as_gm();
select is(pg_temp.titles(), 'Fundacion,LobosMatan,CuervosSalvan,SecretoLobos,Posterior', 'campaña en la papelera: se van los eventos de sus partidas');
select is(jsonb_array_length(pg_temp.got() -> 'campaigns'), 1, 'y la campaña de campaigns');
select pg_temp.as_admin();
update public.campaigns set deleted_at = null where id = pg_temp.camp(2);

-- ── (g) copiar a varias partidas ──────────────────────────────────────────
select pg_temp.as_gm();
select is(array_length(public.copy_event_to_playthroughs(pg_temp.eid(2), array[pg_temp.pt(2), pg_temp.pt(3)]), 1), 2,
  'copiar crea una copia por partida');
select is((select count(distinct copy_group)::int from public.timeline_events
           where title = 'LobosMatan' and copy_group is not null), 1, 'todas con el mismo copy_group');
select is((select count(*)::int from public.timeline_events where title = 'LobosMatan' and copy_group is not null), 3,
  'el original también lo lleva');
select is((select string_agg(playthrough_id::text, ',' order by playthrough_id) from public.timeline_events
           where title = 'LobosMatan'), pg_temp.pt(1)::text || ',' || pg_temp.pt(2)::text || ',' || pg_temp.pt(3)::text,
  'una en cada partida');
select is((select count(*)::int from public.timeline_events e where e.title = 'LobosMatan' and e.visibility = 'all'
           and e.page_id = pg_temp.page(1) and e.start_day = 120), 3, 'repiten visibilidad, página y fechas');
select throws_ok($$select public.copy_event_to_playthroughs(pg_temp.eid(1),
  array[pg_temp.pt(1), pg_temp.pt(9)])$$, '22023', null, 'una partida de otro mundo: error');
select is((select count(*)::int from public.timeline_events where title = 'Fundacion'), 1, 'todo o nada: no quedó ninguna copia');
select throws_ok($$select public.copy_event_to_playthroughs(pg_temp.eid(1), '{}')$$, '22023', null, 'sin partidas: error');

-- el límite de 2000 cuenta las copias
select pg_temp.as_admin();
insert into public.timelines (id, world_id, calendar_id, name) values (pg_temp.tid(3), pg_temp.world(), pg_temp.cal(), 'Llena');
insert into public.timeline_events (world_id, timeline_id, title, start_day, precision)
  select pg_temp.world(), pg_temp.tid(3), 'e' || n, n, 'day' from generate_series(1, 1999) n;
select pg_temp.as_gm();
select throws_ok($$select public.copy_event_to_playthroughs((select id from public.timeline_events where timeline_id = pg_temp.tid(3) limit 1),
  array[pg_temp.pt(1), pg_temp.pt(2)])$$, '23514', null, 'el límite de 2000 eventos cuenta las copias');
select is((select count(*)::int from public.timeline_events where timeline_id = pg_temp.tid(3)), 1999, 'y no quedó ninguna');

-- ── (h) convertir en historia común: solo ese evento ──────────────────────
select is(public.make_event_common((select id from public.timeline_events where title = 'LobosMatan' and playthrough_id = pg_temp.pt(2))),
  2, 'convertir avisa que quedan 2 copias');
select is((select playthrough_id is null and copy_group is null from public.timeline_events
           where title = 'LobosMatan' and id = (select id from public.timeline_events where title = 'LobosMatan' and playthrough_id is null)),
  true, 'ese evento queda común y sin grupo');
select is((select count(*)::int from public.timeline_events where title = 'LobosMatan' and copy_group is not null
           and playthrough_id in (pg_temp.pt(1), pg_temp.pt(3))), 2, 'las otras copias quedan como estaban');
select is(public.make_event_common(pg_temp.eid(1)), 0, 'un evento sin copias devuelve 0');
select throws_ok($$select public.make_event_common('b3000000-0000-0000-0000-00000000ffff')$$, '22023', null, 'un evento que no existe: error');

-- ── Escrituras directas de playthrough_id ────────────────────────────────
select pg_temp.as_admin();
update public.playthroughs set deleted_at = now() where id = pg_temp.pt(3);
select pg_temp.as_gm();
select throws_ok($$update public.timeline_events set playthrough_id = pg_temp.pt(3) where id = pg_temp.eid(1)$$, '22023', null,
  'no se escribe una partida en la papelera');
select throws_ok($$select public.copy_event_to_playthroughs(pg_temp.eid(1), array[pg_temp.pt(3)])$$, '22023', null,
  'ni se copia a ella');
select pg_temp.as_admin();
update public.playthroughs set deleted_at = null where id = pg_temp.pt(3);
update public.campaigns set deleted_at = now() where id = pg_temp.camp(2);
select pg_temp.as_gm();
select throws_ok($$update public.timeline_events set playthrough_id = pg_temp.pt(3) where id = pg_temp.eid(1)$$, '22023', null,
  'ni una partida de una campaña en la papelera');
select throws_ok($$select public.copy_event_to_playthroughs(pg_temp.eid(1), array[pg_temp.pt(3)])$$, '22023', null,
  'ni copiar a ella');
select pg_temp.as_admin();
update public.campaigns set deleted_at = null where id = pg_temp.camp(2);
select pg_temp.as_gm();
select throws_ok($$select public.copy_event_to_playthroughs(pg_temp.eid(4), array[pg_temp.pt(3)])$$, '22023', null,
  'no se copia a la partida del propio evento');
select ok((select copy_group is not null from public.timeline_events where id = pg_temp.eid(2)), 'el original de Lobos sigue en su grupo');
select lives_ok($$update public.timeline_events set playthrough_id = pg_temp.pt(2) where id = pg_temp.eid(2)$$, 'cambiar la partida a mano anda');
select is((select copy_group from public.timeline_events where id = pg_temp.eid(2)), null, 'y deja sin grupo de copias');
select is((select count(*)::int from public.timeline_events where copy_group is not null), 1, 'la otra copia conserva su grupo');
update public.timeline_events set playthrough_id = pg_temp.pt(1) where id = pg_temp.eid(2);

-- ── (i) solo el GM escribe; otro mundo falla ──────────────────────────────
select pg_temp.as_ana();
select throws_ok($$select public.set_campaign_start(pg_temp.camp(1), 5)$$, '42501', null, 'un jugador no marca inicios');
select throws_ok($$select public.set_playthrough_today(pg_temp.pt(1), 5)$$, '42501', null, 'ni mueve el hoy');
select throws_ok($$select public.copy_event_to_playthroughs(pg_temp.eid(2), array[pg_temp.pt(2)])$$, '42501', null, 'ni copia');
select throws_ok($$select public.make_event_common(pg_temp.eid(2))$$, '42501', null, 'ni convierte');
select ok(not has_function_privilege('authenticated', 'public.timeline_event_in_scope(uuid, uuid[], boolean)', 'execute'),
  'timeline_event_in_scope no se llama desde afuera');
select pg_temp.as_gm();
select throws_ok($$select public.set_campaign_start('c1000000-0000-0000-0000-000000000008', 5)$$, '42501', null, 'una campaña de un mundo ajeno falla');
select throws_ok($$select public.set_playthrough_today('d1000000-0000-0000-0000-000000000008', 5)$$, '42501', null, 'una partida de un mundo ajeno falla');
select throws_ok($$select public.set_campaign_start('c1000000-0000-0000-0000-00000000ffff', 5)$$, '22023', null, 'una campaña que no existe falla');
select throws_ok($$select public.set_campaign_start(pg_temp.camp(1), 1000000000001)$$, '23514', null, 'un día fuera de rango falla');
select lives_ok($$select public.set_campaign_start(pg_temp.camp(9), 7)$$, 'el GM de ese otro mundo sí puede');
select lives_ok($$select public.set_campaign_start(pg_temp.camp(1), null)$$, 'y se puede borrar un inicio');

-- ── (j) «En tu partida…» ──────────────────────────────────────────────────
select pg_temp.as_ana();
select is(pg_temp.ptitles(1), 'LobosMatan,LobosMatan,ArenaGana', 'Ana recibe los de sus dos partidas con esa página');
select pg_temp.as_carla();
select is(pg_temp.ptitles(1), 'CuervosSalvan', 'Carla, solo el suyo');
select is(public.get_page_playthrough_events(pg_temp.page(2)), '[]'::jsonb, 'una página que no se ve: []');
select pg_temp.as_gm();
select is(pg_temp.ptitles(1), 'LobosMatan,LobosMatan,CuervosSalvan,ArenaGana', 'el GM recibe las de todas las partidas');
select is(pg_temp.ptitles(1, pg_temp.part(4)), 'CuervosSalvan', 'viendo como Cira: solo la suya');
select is((select count(*)::int from jsonb_array_elements(public.get_page_playthrough_events(pg_temp.page(1))) e where e ->> 'playthroughName' is null), 0, 'cada una con el nombre de su partida');

-- ── (k) borrar la partida borra sus eventos; (l) auditoría ────────────────
select pg_temp.as_admin();
select cmp_ok((select count(*) from public.audit_log where table_name = 'campaigns' and op = 'update'
               and (new_row ->> 'start_day') = '100'), '>=', 1::bigint, 'la auditoría registra el inicio de campaña');
select cmp_ok((select count(*) from public.audit_log where table_name = 'playthroughs' and op = 'update'
               and (new_row ->> 'current_day') = '300'), '>=', 1::bigint, 'y el hoy');
select cmp_ok((select count(*) from public.audit_log where table_name = 'timeline_events' and op = 'insert'
               and (new_row ->> 'copy_group') is not null), '>=', 2::bigint, 'y las copias');
delete from public.playthroughs where id = pg_temp.pt(2);
select is((select count(*)::int from public.timeline_events where playthrough_id = pg_temp.pt(2)), 0,
  'borrar la partida borra sus eventos');
select is((select count(*)::int from public.timeline_events where title = 'Fundacion'), 1, 'y deja los comunes');

select * from finish();
rollback;
