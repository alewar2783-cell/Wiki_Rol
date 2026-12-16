-- Tests pgTAP de la F11d: misiones, enlaces y estado por partida. Solo el GM lee y escribe las tablas; el jugador
-- recibe el diario con get_quest_diary (solo lo revelado de SUS partidas, sin fechas sugeridas ni páginas ocultas).
--
-- Mundo Eldoria. Campaña Norte (partidas Lobos con Ana, Cuervos con Carla), campaña Sur (partida Arena, también con
-- Ana: Ana tiene DOS partidas). Bruno no es del mundo. Mundo «Otro».
begin;
select plan(105);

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
create function pg_temp.qid(p_n int) returns uuid language sql as $$ select ('e5000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.page(p_n int) returns uuid language sql as $$ select ('f9000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.exp() returns uuid language sql as $$ select 'ee000000-0000-0000-0000-000000000000'::uuid; $$;

create function pg_temp.diary(p_as uuid default null) returns jsonb language sql as $$
  select public.get_quest_diary(pg_temp.world(), p_as);
$$;
-- el grupo de una partida
create function pg_temp.grp(p_pt int, p_as uuid default null) returns jsonb language sql as $$
  select g from jsonb_array_elements(pg_temp.diary(p_as)) g where g ->> 'playthroughId' = pg_temp.pt(p_pt)::text;
$$;
create function pg_temp.titles(p_pt int, p_as uuid default null) returns text language sql as $$
  select coalesce(string_agg(q ->> 'title', ',' order by i), '')
  from jsonb_array_elements(pg_temp.grp(p_pt, p_as) -> 'quests') with ordinality as t(q, i);
$$;
create function pg_temp.quest(p_pt int, p_title text, p_as uuid default null) returns jsonb language sql as $$
  select q from jsonb_array_elements(pg_temp.grp(p_pt, p_as) -> 'quests') q where q ->> 'title' = p_title;
$$;
create function pg_temp.st(p_pt int, p_q int, p_status text) returns void language sql as $$
  select public.set_quest_status(pg_temp.pt(p_pt), pg_temp.qid(p_q), p_status);
$$;
create function pg_temp.groups(p_as uuid default null) returns jsonb language sql as $$
  select coalesce(jsonb_agg(g ->> 'playthroughName'), '[]') from jsonb_array_elements(pg_temp.diary(p_as)) g;
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-qst', '11111111-1111-1111-1111-111111111111'),
  ('a1000000-0000-0000-0000-000000000000', 'Otro', 'otro-qst', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '44444444-4444-4444-4444-444444444444');
insert into public.campaigns (id, world_id, name, position) values
  (pg_temp.camp(1), pg_temp.world(), 'Norte', 'a0'),
  (pg_temp.camp(2), pg_temp.world(), 'Sur', 'a1'),
  (pg_temp.camp(3), pg_temp.world(), 'Efimera', 'a2'),
  (pg_temp.camp(9), 'a1000000-0000-0000-0000-000000000000', 'Ajena', 'a0');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  (pg_temp.pt(1), pg_temp.world(), pg_temp.camp(1), 'Los Lobos'),
  (pg_temp.pt(2), pg_temp.world(), pg_temp.camp(1), 'Los Cuervos'),
  (pg_temp.pt(3), pg_temp.world(), pg_temp.camp(2), 'Arena'),
  (pg_temp.pt(4), pg_temp.world(), pg_temp.camp(3), 'Efimera1'),
  (pg_temp.pt(9), 'a1000000-0000-0000-0000-000000000000', pg_temp.camp(9), 'Ajena');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', pg_temp.world(), 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', pg_temp.world(), 'Mira', '22222222-2222-2222-2222-222222222222'),
  ('e4000000-0000-0000-0000-000000000000', pg_temp.world(), 'Cira', '44444444-4444-4444-4444-444444444444');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  (pg_temp.part(1), pg_temp.world(), pg_temp.pt(1), 'e1000000-0000-0000-0000-000000000000'),
  (pg_temp.part(3), pg_temp.world(), pg_temp.pt(3), 'e2000000-0000-0000-0000-000000000000'),
  (pg_temp.part(4), pg_temp.world(), pg_temp.pt(2), 'e4000000-0000-0000-0000-000000000000');
insert into public.pages (id, world_id, title, icon, visibility, deleted_at) values
  (pg_temp.page(1), pg_temp.world(), 'Rey', null, 'all', null),
  (pg_temp.page(2), pg_temp.world(), 'PaginaSecretisima', null, 'gm', null),
  (pg_temp.page(3), pg_temp.world(), 'PaginaTirada', null, 'all', now()),
  (pg_temp.page(9), 'a1000000-0000-0000-0000-000000000000', 'Ajena', null, 'all', null);
insert into public.expansions (id, world_id, name) values (pg_temp.exp(), pg_temp.world(), 'Mar');
insert into public.calendars (id, world_id, name, config) values
  ('ca000000-0000-0000-0000-000000000000', pg_temp.world(), 'Eldorio', '{}'),
  ('ca100000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000', 'Ajeno', '{}');
insert into public.timelines (id, world_id, calendar_id, name) values
  ('b1000000-0000-0000-0000-000000000001', pg_temp.world(), 'ca000000-0000-0000-0000-000000000000', 'Historia'),
  ('b1000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000000', 'ca100000-0000-0000-0000-000000000000', 'Ajena');
insert into public.timeline_events (id, world_id, timeline_id, title, start_day, precision) values
  ('b3000000-0000-0000-0000-000000000001', pg_temp.world(), 'b1000000-0000-0000-0000-000000000001', 'Ev1', 1, 'day'),
  ('b3000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000002', 'EvAjeno', 1, 'day');

-- ── El GM arma la biblioteca de Norte y de Sur ─────────────────────────
select pg_temp.as_gm();
select lives_ok($$
  insert into public.quests (id, world_id, campaign_id, title, page_id, requirements, rewards, suggested_start_day,
                             suggested_end_day, position) values
    (pg_temp.qid(1), pg_temp.world(), pg_temp.camp(1), 'Rescate', pg_temp.page(1), 'Llave', 'Oro', 100, 200, 'a0'),
    (pg_temp.qid(2), pg_temp.world(), pg_temp.camp(1), 'Secreta', pg_temp.page(2), '', '', null, null, 'a1'),
    (pg_temp.qid(3), pg_temp.world(), pg_temp.camp(1), 'DescartadaCanario', null, '', '', 300, null, 'a2'),
    (pg_temp.qid(4), pg_temp.world(), pg_temp.camp(1), 'OcultaCanario', null, '', '', null, null, 'a3'),
    (pg_temp.qid(5), pg_temp.world(), pg_temp.camp(1), 'SoloCuervosCanario', pg_temp.page(2), '', '', null, null, 'a4'),
    (pg_temp.qid(6), pg_temp.world(), pg_temp.camp(1), 'Tirada', pg_temp.page(3), '', '', null, null, 'a5'),
    (pg_temp.qid(7), pg_temp.world(), pg_temp.camp(2), 'Arena', null, 'Escudo', '', null, null, 'a0'),
    (pg_temp.qid(8), pg_temp.world(), pg_temp.camp(1), 'DelMar', null, '', '', null, null, 'a6');
  update public.quests set expansion_id = pg_temp.exp() where id = pg_temp.qid(8);
  insert into public.quest_links (world_id, from_quest_id, to_quest_id, kind) values
    (pg_temp.world(), pg_temp.qid(1), pg_temp.qid(2), 'unlocks'),
    (pg_temp.world(), pg_temp.qid(1), pg_temp.qid(3), 'unlocks'),
    (pg_temp.world(), pg_temp.qid(4), pg_temp.qid(1), 'requires'),
    (pg_temp.world(), pg_temp.qid(5), pg_temp.qid(1), 'requires');
$$, 'el GM crea misiones y enlaces');

-- estados: sin fila = oculta
select lives_ok($$
  select pg_temp.st(1, 1, 'active'), pg_temp.st(1, 2, 'available'), pg_temp.st(1, 3, 'discarded'),
         pg_temp.st(1, 6, 'completed'), pg_temp.st(1, 5, 'hidden'), pg_temp.st(1, 8, 'available'),
         pg_temp.st(2, 5, 'available'), pg_temp.st(3, 7, 'active');
$$, 'el GM les da estado en cada partida');

-- ── (a) RLS: un jugador no lee ni escribe las tablas ─────────────────────
select pg_temp.as_ana();
select is((select count(*)::int from public.quests), 0, 'Ana no lee quests');
select is((select count(*)::int from public.quest_links), 0, 'ni quest_links');
select is((select count(*)::int from public.playthrough_quests), 0, 'ni playthrough_quests');
select throws_ok($$ insert into public.quests (world_id, campaign_id, title) values (pg_temp.world(), pg_temp.camp(1), 'X') $$,
  '42501', null, 'Ana no crea misiones');
select throws_ok($$ insert into public.quest_links (world_id, from_quest_id, to_quest_id, kind)
  values (pg_temp.world(), pg_temp.qid(2), pg_temp.qid(1), 'unlocks') $$, '42501', null, 'ni enlaces');
select throws_ok($$ insert into public.playthrough_quests (playthrough_id, quest_id, world_id, status)
  values (pg_temp.pt(1), pg_temp.qid(4), pg_temp.world(), 'active') $$, '42501', null, 'ni estados');
select lives_ok($$ update public.quests set title = 'Hackeada' $$, 'Ana intenta editar misiones: no toca ninguna fila');
select lives_ok($$ delete from public.quests; delete from public.quest_links; delete from public.playthrough_quests $$,
  'e intenta borrar: tampoco');
select throws_ok($$ select public.set_quest_status(pg_temp.pt(1), pg_temp.qid(4), 'active') $$, '42501', null,
  'Ana no cambia estados');
select pg_temp.as_admin();
select is((select count(*)::int from public.quests where title = 'Hackeada') + (select count(*)::int from public.quests where world_id = pg_temp.world())
        + (select count(*)::int from public.quest_links where world_id = pg_temp.world())
        + (select count(*)::int from public.playthrough_quests where world_id = pg_temp.world()), 0 + 8 + 4 + 8,
  'y no cambió nada');
select ok(not has_table_privilege('anon', 'public.quests', 'select')
  and not has_table_privilege('anon', 'public.quest_links', 'select')
  and not has_table_privilege('anon', 'public.playthrough_quests', 'select'), 'anon no lee nada');
select ok(not has_function_privilege('anon', 'public.get_quest_diary(uuid, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.set_quest_status(uuid, uuid, text, uuid)', 'execute'), 'anon no usa las funciones');
select ok(not has_function_privilege('authenticated', 'public.player_quest(uuid, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.quest_links_check()', 'execute'), 'los ayudantes son internos');
select ok((select relrowsecurity from pg_class where oid = 'public.quests'::regclass)
  and (select relrowsecurity from pg_class where oid = 'public.quest_links'::regclass)
  and (select relrowsecurity from pg_class where oid = 'public.playthrough_quests'::regclass), 'RLS activada en las tres');
select pg_temp.as_bruno();
select is((select count(*)::int from public.quests), 0, 'Bruno (de otro mundo) no lee nada');
select is(pg_temp.diary(), '[]'::jsonb, 'ni recibe diario');

-- ── (b) el diario de Ana: lo no oculto y no descartado de SUS partidas ───
select pg_temp.as_ana();
select is(pg_temp.groups(), '["Los Lobos", "Arena"]'::jsonb, 'Ana (dos partidas) recibe las dos, agrupadas por campaña');
select is((pg_temp.grp(1) ->> 'campaignName'), 'Norte', 'el grupo trae el nombre de la campaña');
select is(pg_temp.titles(1), 'Rescate,Secreta,Tirada', 'Lobos: lo revelado, sin la oculta, la descartada ni la hidden');
select is(pg_temp.titles(3), 'Arena', 'Arena: la suya');
select is(pg_temp.titles(2), '', 'y nada de los Cuervos');
select is(pg_temp.quest(1, 'Rescate') ->> 'status', 'active', 'trae el estado');
select is(pg_temp.quest(1, 'Rescate') ->> 'requirements', 'Llave', 'trae los requisitos');
select is(pg_temp.quest(1, 'Rescate') ->> 'rewards', 'Oro', 'y las recompensas');
select ok(pg_temp.diary()::text !~ 'Canario', 'ni títulos de misiones ocultas, descartadas o de otra partida');
select ok(pg_temp.diary()::text !~ '(?i)suggested|sugerid|startDay|endDay|start_day|\y100\y|\y200\y|\y300\y', 'ni fechas sugeridas (ni la clave)');
select ok(not (pg_temp.quest(1, 'Rescate') ?| array['suggestedStartDay', 'suggestedEndDay', 'suggested_start_day', 'position', 'expansionId']),
  'la misión no trae campos del GM');
select is(pg_temp.titles(1) ~ 'DelMar', false, 'una misión de expansión inactiva no llega');

-- ── Carla (Cuervos) ──────────────────────────────────────────────────
select pg_temp.as_carla();
select is(pg_temp.groups(), '["Los Cuervos"]'::jsonb, 'Carla recibe solo su partida');
select is(pg_temp.titles(2), 'SoloCuervosCanario', 'y su misión');
select ok(pg_temp.diary()::text !~ 'Rescate|Secreta|Arena', 'nada de las misiones de otras partidas');
select is(pg_temp.quest(2, 'SoloCuervosCanario') -> 'links', '[]'::jsonb, 'su enlace a una misión sin revelar en su partida no llega');

-- ── (c) la página ───────────────────────────────────────────────────
select pg_temp.as_ana();
select is(pg_temp.quest(1, 'Rescate') -> 'page', jsonb_build_object('id', pg_temp.page(1), 'title', 'Rey', 'icon', null),
  'una página visible llega con id, título e icono');
select is(pg_temp.quest(1, 'Secreta') -> 'page', '{"hidden": true}'::jsonb, 'una página oculta llega como {hidden:true}');
select ok(pg_temp.diary()::text !~ 'PaginaSecretisima|f9000000-0000-0000-0000-000000000002', 'sin id ni título de la página oculta');
select is(pg_temp.quest(1, 'Tirada') -> 'page', 'null'::jsonb, 'una página en la papelera llega null');
select is(pg_temp.quest(3, 'Arena') -> 'page', 'null'::jsonb, 'sin página, null');
select pg_temp.as_admin();
delete from public.pages where id = pg_temp.page(1);
select is((select page_id from public.quests where id = pg_temp.qid(1)), null::uuid, 'borrar la página deja la misión sin página');
select pg_temp.as_ana();
select is(pg_temp.quest(1, 'Rescate') -> 'page', 'null'::jsonb, 'una página borrada llega null');
select pg_temp.as_admin();
insert into public.pages (id, world_id, title, icon, visibility) values (pg_temp.page(1), pg_temp.world(), 'Rey', null, 'all');
update public.quests set page_id = pg_temp.page(1) where id = pg_temp.qid(1);

-- ── (d) enlaces: solo con las dos puntas reveladas en esa partida ────────
select pg_temp.as_ana();
select is(pg_temp.quest(1, 'Rescate') -> 'links',
  '[{"kind": "unlocks", "otherId": "e5000000-0000-0000-0000-000000000002", "direction": "out", "otherTitle": "Secreta"}]'::jsonb,
  'Rescate -> Secreta llega con el título de la otra misión; la descartada y la oculta no');
select is(pg_temp.quest(1, 'Secreta') -> 'links',
  '[{"kind": "unlocks", "otherId": "e5000000-0000-0000-0000-000000000001", "direction": "in", "otherTitle": "Rescate"}]'::jsonb,
  'desde la otra punta, direction in');
select ok(pg_temp.diary()::text !~ 'OcultaCanario|DescartadaCanario', 'el título de una misión sin revelar no viaja por un enlace');
select pg_temp.as_gm();
select pg_temp.st(1, 4, 'available');
select pg_temp.as_ana();
select is(jsonb_array_length(pg_temp.quest(1, 'Rescate') -> 'links'), 2, 'al revelar la otra punta, el enlace llega');
select is(pg_temp.quest(1, 'Rescate') -> 'links' -> 1 ->> 'kind', 'requires', 'con su tipo (requires)');
select pg_temp.as_gm();
select pg_temp.st(1, 4, 'hidden');
select pg_temp.as_ana();
select is(jsonb_array_length(pg_temp.quest(1, 'Rescate') -> 'links'), 1, 'al volver a ocultarla, el enlace desaparece al instante');
select ok(pg_temp.titles(1) !~ 'Canario', 'y la misión también');
select pg_temp.as_gm();
select pg_temp.st(1, 3, 'failed');
select pg_temp.as_ana();
select ok(pg_temp.titles(1) ~ 'Descartada', 'descartada -> fallida: ya la ve');
select pg_temp.as_gm();
select pg_temp.st(1, 3, 'discarded');
select pg_temp.as_ana();
select ok(pg_temp.titles(1) !~ 'Descartada', 'y al descartarla deja de recibirla al instante');

-- ── «Ver como…» sigue al jugador entero ─────────────────────────────────
select pg_temp.as_gm();
select is(pg_temp.diary(), '[]'::jsonb, 'el GM sin «ver como» no usa el diario');
select is(pg_temp.groups(pg_temp.part(1)), '["Los Lobos", "Arena"]'::jsonb, 'el GM viendo como Lyra: las dos partidas de Ana');
select is(pg_temp.groups(pg_temp.part(3)), '["Los Lobos", "Arena"]'::jsonb, 'viendo como Mira: lo mismo (es Ana)');
select is(pg_temp.titles(2, pg_temp.part(4)), 'SoloCuervosCanario', 'viendo como Cira: la de Cuervos');
select is(pg_temp.groups(pg_temp.part(4)), '["Los Cuervos"]'::jsonb, 'y nada más');
select pg_temp.as_ana();
select throws_ok($$ select pg_temp.diary(pg_temp.part(4)) $$, '42501', null, 'un jugador no puede ver como otro');

-- ── (e) campaña o partida en la papelera ─────────────────────────────
select pg_temp.as_admin();
update public.playthroughs set deleted_at = now() where id = pg_temp.pt(1);
select pg_temp.as_ana();
select is(pg_temp.groups(), '["Arena"]'::jsonb, 'partida en la papelera: no se entrega');
select pg_temp.as_admin();
update public.playthroughs set deleted_at = null where id = pg_temp.pt(1);
update public.campaigns set deleted_at = now() where id = pg_temp.camp(2);
select pg_temp.as_ana();
select is(pg_temp.groups(), '["Los Lobos"]'::jsonb, 'campaña en la papelera: no se entrega');
select pg_temp.as_gm();
select throws_ok($$ select pg_temp.st(3, 7, 'completed') $$, '22023', 'Esa partida no existe', 'ni se le cambia el estado');
select pg_temp.as_admin();
update public.campaigns set deleted_at = null where id = pg_temp.camp(2);

-- ── expansión: la misión de una expansión solo existe donde está activa ──
insert into public.campaign_expansions (campaign_id, expansion_id, world_id) values (pg_temp.camp(1), pg_temp.exp(), pg_temp.world());
insert into public.playthrough_expansions (playthrough_id, expansion_id, world_id) values (pg_temp.pt(1), pg_temp.exp(), pg_temp.world());
select pg_temp.as_ana();
select ok(pg_temp.titles(1) ~ 'DelMar', 'con la expansión activa en la partida, llega');
select pg_temp.as_admin();
update public.playthrough_expansions set active = false where playthrough_id = pg_temp.pt(1);
select pg_temp.as_ana();
select ok(pg_temp.titles(1) !~ 'DelMar', 'al desactivarla, deja de llegar');

-- ── (f) set_quest_status ──────────────────────────────────────────────
select pg_temp.as_gm();
select throws_ok($$ select pg_temp.st(1, 7, 'active') $$, '22023', 'Esa misión no es de la campaña de esa partida',
  'una misión de otra campaña falla');
select throws_ok($$ select pg_temp.st(1, 99, 'active') $$, '22023', 'Esa misión no es de la campaña de esa partida',
  'una misión que no existe, igual');
select throws_ok($$ select public.set_quest_status(pg_temp.pt(1), pg_temp.qid(4), 'volando') $$, '22023', 'Ese estado no existe',
  'un estado inválido falla');
select throws_ok($$ select public.set_quest_status(pg_temp.pt(1), pg_temp.qid(4), null) $$, '22023', 'Ese estado no existe',
  'y uno nulo');
select throws_ok($$ select public.set_quest_status('d1000000-0000-0000-0000-0000000000aa', pg_temp.qid(4), 'active') $$,
  '22023', 'Esa partida no existe', 'una partida que no existe falla');
select throws_ok($$ select public.set_quest_status(pg_temp.pt(9), pg_temp.qid(4), 'active') $$, '22023',
  'Esa misión no es de la campaña de esa partida', 'una partida de otro mundo no sirve para una misión de este');
select lives_ok($$ select pg_temp.st(1, 4, 'active'); select pg_temp.st(1, 4, 'completed'); $$, 'dos cambios seguidos (doble clic)');
select is((select count(*)::int from public.playthrough_quests where playthrough_id = pg_temp.pt(1) and quest_id = pg_temp.qid(4)), 1,
  'actualizar no duplica la fila');
select is((select status from public.playthrough_quests where playthrough_id = pg_temp.pt(1) and quest_id = pg_temp.qid(4)), 'completed',
  'queda el último estado');
select throws_ok($$ select public.set_quest_status(pg_temp.pt(1), pg_temp.qid(4), 'active', 'b3000000-0000-0000-0000-000000000002') $$,
  '22023', 'Ese evento no es de este mundo', 'un evento de otro mundo falla');
select throws_ok($$ select public.set_quest_status(pg_temp.pt(1), pg_temp.qid(4), 'active', gen_random_uuid()) $$,
  '22023', 'Ese evento no es de este mundo', 'y uno que no existe');
select lives_ok($$ select public.set_quest_status(pg_temp.pt(1), pg_temp.qid(4), 'active', 'b3000000-0000-0000-0000-000000000001') $$,
  'con un evento del mundo, bien');
select is((select timeline_event_id from public.playthrough_quests where playthrough_id = pg_temp.pt(1) and quest_id = pg_temp.qid(4)),
  'b3000000-0000-0000-0000-000000000001'::uuid, 'se guarda el evento');
select pg_temp.st(1, 4, 'completed');
select is((select timeline_event_id from public.playthrough_quests where playthrough_id = pg_temp.pt(1) and quest_id = pg_temp.qid(4)),
  'b3000000-0000-0000-0000-000000000001'::uuid, 'cambiar el estado sin evento no lo pierde');
select pg_temp.st(1, 4, 'hidden');
select pg_temp.as_admin();
select throws_ok($$ insert into public.playthrough_quests (playthrough_id, quest_id, world_id) values (pg_temp.pt(1), pg_temp.qid(7), pg_temp.world()) $$,
  '23514', 'Esa misión no es de la campaña de esa partida', 'ni escribiendo la tabla: una misión de otra campaña no se asigna');

-- ── (g) límites y reglas ──────────────────────────────────────────────
select pg_temp.as_gm();
select throws_ok($$ insert into public.quest_links (world_id, from_quest_id, to_quest_id, kind)
  values (pg_temp.world(), pg_temp.qid(1), pg_temp.qid(7), 'unlocks') $$, '23514', null, 'un enlace entre campañas distintas falla');
select throws_ok($$ insert into public.quest_links (world_id, from_quest_id, to_quest_id, kind)
  values (pg_temp.world(), pg_temp.qid(1), pg_temp.qid(2), 'unlocks') $$, '23505', null, 'un enlace repetido falla');
select throws_ok($$ insert into public.quest_links (world_id, from_quest_id, to_quest_id, kind)
  values (pg_temp.world(), pg_temp.qid(1), pg_temp.qid(1), 'requires') $$, '23514', null, 'un enlace consigo misma falla');
select throws_ok($$ insert into public.quest_links (world_id, from_quest_id, to_quest_id, kind)
  values (pg_temp.world(), pg_temp.qid(1), pg_temp.qid(2), 'bloquea') $$, '23514', null, 'un tipo de enlace inválido falla');
select throws_ok($$ update public.quests set suggested_start_day = 10, suggested_end_day = 5 where id = pg_temp.qid(1) $$,
  '23514', null, 'una ventana con fin antes del inicio falla');
select throws_ok($$ update public.quests set suggested_start_day = null, suggested_end_day = 5 where id = pg_temp.qid(1) $$,
  '23514', null, 'y un fin sin inicio');
select throws_ok($$ update public.quests set title = '   ' where id = pg_temp.qid(1) $$, '23514', null, 'un título vacío falla');
select throws_ok($$ update public.quests set requirements = repeat('x', 1001) where id = pg_temp.qid(1) $$, '23514', null,
  'requisitos de más de 1000 falla');
select throws_ok($$ update public.quests set campaign_id = pg_temp.camp(2) where id = pg_temp.qid(1) $$, '42501', null,
  'una misión no cambia de campaña (sin permiso de columna)');
select pg_temp.as_admin();
select throws_ok($$ update public.quests set campaign_id = pg_temp.camp(2) where id = pg_temp.qid(1) $$, '22023', null,
  'ni siquiera con permisos de sobra');
-- 200 misiones por campaña (Sur ya tiene una) y 400 enlaces
insert into public.quests (id, world_id, campaign_id, title, position)
select pg_temp.qid(100 + n), pg_temp.world(), pg_temp.camp(2), 'B' || n, 'b' || lpad(n::text, 3, '0') from generate_series(1, 199) n;
select throws_ok($$ insert into public.quests (world_id, campaign_id, title) values (pg_temp.world(), pg_temp.camp(2), 'Una de más') $$,
  '23514', 'Una campaña tiene como máximo 200 misiones', 'la 201 falla');
select lives_ok($$ insert into public.quests (world_id, campaign_id, title) values (pg_temp.world(), pg_temp.camp(1), 'Otra campaña, otro cupo') $$,
  'el cupo es por campaña');
insert into public.quest_links (world_id, from_quest_id, to_quest_id, kind)
select pg_temp.world(), pg_temp.qid(100 + n), pg_temp.qid(101 + n), k from generate_series(1, 198) n, unnest(array['unlocks', 'requires']) k;
insert into public.quest_links (world_id, from_quest_id, to_quest_id, kind) values
  (pg_temp.world(), pg_temp.qid(101), pg_temp.qid(103), 'unlocks'), (pg_temp.world(), pg_temp.qid(102), pg_temp.qid(104), 'unlocks'),
  (pg_temp.world(), pg_temp.qid(101), pg_temp.qid(104), 'unlocks'), (pg_temp.world(), pg_temp.qid(102), pg_temp.qid(105), 'unlocks');
select is((select count(*)::int from public.quest_links l join public.quests q on q.id = l.from_quest_id where q.campaign_id = pg_temp.camp(2)), 400,
  '400 enlaces en una campaña');
select throws_ok($$ insert into public.quest_links (world_id, from_quest_id, to_quest_id, kind)
  values (pg_temp.world(), pg_temp.qid(103), pg_temp.qid(105), 'unlocks') $$, '23514', 'Una campaña tiene como máximo 400 enlaces entre misiones',
  'el 401 falla');

-- ── (h) borrados ──────────────────────────────────────────────────────
select pg_temp.as_gm();
select pg_temp.st(1, 1, 'completed'); -- Rescate ya tiene enlaces y ahora estado
select ok((select count(*) from public.quest_links where from_quest_id = pg_temp.qid(1) or to_quest_id = pg_temp.qid(1)) > 0
  and exists (select 1 from public.playthrough_quests where quest_id = pg_temp.qid(1)), 'Rescate tiene enlaces y estados');
delete from public.quests where id = pg_temp.qid(1);
select is((select count(*)::int from public.quest_links where from_quest_id = pg_temp.qid(1) or to_quest_id = pg_temp.qid(1)), 0,
  'borrar una misión borra sus enlaces');
select is((select count(*)::int from public.playthrough_quests where quest_id = pg_temp.qid(1)), 0, 'y sus estados');
select public.set_quest_status(pg_temp.pt(1), pg_temp.qid(2), 'active', 'b3000000-0000-0000-0000-000000000001');
delete from public.timeline_events where id = 'b3000000-0000-0000-0000-000000000001';
select is((select timeline_event_id from public.playthrough_quests where playthrough_id = pg_temp.pt(1) and quest_id = pg_temp.qid(2)), null::uuid,
  'borrar el evento deja timeline_event_id vacío');
select is((select status from public.playthrough_quests where playthrough_id = pg_temp.pt(1) and quest_id = pg_temp.qid(2)), 'active',
  '(y el estado sigue)');
-- una partida y una campaña con misiones
insert into public.quests (id, world_id, campaign_id, title) values
  (pg_temp.qid(50), pg_temp.world(), pg_temp.camp(3), 'DeEfimera'),
  (pg_temp.qid(51), pg_temp.world(), pg_temp.camp(3), 'DeEfimera2');
insert into public.quest_links (world_id, from_quest_id, to_quest_id, kind) values (pg_temp.world(), pg_temp.qid(50), pg_temp.qid(51), 'unlocks');
select pg_temp.st(4, 50, 'active');
select pg_temp.as_admin();
delete from public.playthroughs where id = pg_temp.pt(4);
select is((select count(*)::int from public.playthrough_quests where playthrough_id = pg_temp.pt(4)), 0, 'borrar la partida borra sus estados');
select is((select count(*)::int from public.quests where campaign_id = pg_temp.camp(3)), 2, 'pero no las misiones');
delete from public.campaigns where id = pg_temp.camp(3);
select is((select count(*)::int from public.quests where campaign_id = pg_temp.camp(3))
        + (select count(*)::int from public.quest_links where from_quest_id in (pg_temp.qid(50), pg_temp.qid(51))), 0,
  'borrar la campaña borra sus misiones y enlaces');

-- ── (j) auditoría ────────────────────────────────────────────────────
select cmp_ok((select count(*) from public.audit_log where table_name = 'quests' and op = 'insert'), '>=', 8::bigint, 'se audita quests');
select cmp_ok((select count(*) from public.audit_log where table_name = 'quest_links' and op = 'insert'), '>=', 4::bigint, 'y quest_links');
select cmp_ok((select count(*) from public.audit_log where table_name = 'playthrough_quests' and op = 'update'), '>=', 1::bigint,
  'y los cambios de estado');
select ok(exists (select 1 from public.audit_log where table_name = 'playthrough_quests'
                  and row_id = pg_temp.pt(1)::text || ':' || pg_temp.qid(2)::text), 'la fila de estado se identifica con partida:misión');
select is((select count(*)::int from public.audit_log where table_name = 'quests' and page_id is not null), 0,
  'una misión no deja marcas en el historial de su página');
select is((select count(*)::int from public.audit_log where table_name = 'quests' and op = 'delete'), 3,
  'los borrados de misiones también (Rescate y las dos de Efimera)');
select pg_temp.as_ana();
select is((select count(*)::int from public.audit_log where table_name in ('quests', 'quest_links', 'playthrough_quests')), 0,
  'Ana no lee la auditoría');

select * from finish();
rollback;
