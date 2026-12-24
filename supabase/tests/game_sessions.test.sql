-- Tests pgTAP de F5.4: sesiones de juego (SES-01..03) y registro agrupado por sesión (LOG-05).
--
-- Campaña Norte → partida Los Lobos (Lyra de Ana, Tork de Bruno); partida Arena (Zara de Carla).
begin;
select plan(40);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'intruso@test.local', '{"full_name": "Intruso"}'),
  ('55555555-5555-5555-5555-555555555555', 'carla@test.local', '{"full_name": "Carla"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
-- El registro que ve el usuario actual, en orden de tirada: "etiqueta@sesión"
create function pg_temp.log(p_as uuid default null) returns text language sql as $$
  select coalesce(string_agg(coalesce(source_label, '(secreta)') || '@' || coalesce(session_number::text, '-'),
                             ',' order by created_at, id), '')
  from public.get_roll_log('a0000000-0000-0000-0000-000000000000', null, 50, p_as);
$$;
-- Para mirar columnas que nadie puede leer directamente (la visibilidad, F-21)
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true);
$$;
create function pg_temp.lobos_sessions() returns text language sql as $$
  select coalesce(string_agg(number || ':' || coalesce(title, '') || ':' || (ended_at is null), ',' order by number), '')
  from public.game_sessions where playthrough_id = 'd1000000-0000-0000-0000-000000000000';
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
  ('d3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Arena');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333'),
  ('e4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Zara', '55555555-5555-5555-5555-555555555555');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'),
  ('f5000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd3000000-0000-0000-0000-000000000000', 'e4000000-0000-0000-0000-000000000000');
update public.world_members set active_participation_id = 'f1000000-0000-0000-0000-000000000000'
  where user_id = '22222222-2222-2222-2222-222222222222';
update public.world_members set active_participation_id = 'f2000000-0000-0000-0000-000000000000'
  where user_id = '33333333-3333-3333-3333-333333333333';
update public.world_members set active_participation_id = 'f5000000-0000-0000-0000-000000000000'
  where user_id = '55555555-5555-5555-5555-555555555555';
update public.world_members set current_playthrough_id = 'd1000000-0000-0000-0000-000000000000'
  where user_id = '11111111-1111-1111-1111-111111111111';

-- ── Antes de la primera sesión ────────────────────────────────────────
-- Una tirada antigua, de antes de que hubiera sesiones (desde la F5.6, tirar sin sesión abre una
-- automática: eso se prueba en auto_sessions.test.sql)
insert into public.roll_log (world_id, playthrough_id, user_id, participation_id, source_label, expression, dice)
values ('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000',
        '22222222-2222-2222-2222-222222222222', 'f1000000-0000-0000-0000-000000000000', 'Antes', '1d20', '[[7]]');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$
  select public.start_game_session('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000')
$$, '42501', null, 'un jugador no puede iniciar una sesión');
select throws_ok($$
  insert into public.game_sessions (world_id, playthrough_id, number)
  values ('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 1)
$$, '42501', null, 'ni apuntarla a mano');

-- ── El GM inicia la Sesión 1 ──────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
create temp table s1 as
  select public.start_game_session('a0000000-0000-0000-0000-000000000000',
    'd1000000-0000-0000-0000-000000000000', '  La cripta  ', 'a5', 'a0') as id;
grant select on s1 to authenticated;
select is(pg_temp.lobos_sessions(), '1:La cripta:true', 'empieza la Sesión 1, en curso y con su título');
select pg_temp.as_admin();
select is((select p.title || '|' || p.eff_visibility || '|' || p.playthrough_id
           from public.game_sessions gs join public.pages p on p.id = gs.summary_page_id
           where gs.id = (select id from s1)),
  'Sesión 1: La cripta|gm|d1000000-0000-0000-0000-000000000000',
  'con su página de resumen, que nace oculta y es de la partida (SES-03)');
select is((select f.title || '|' || f.kind || '|' || f.eff_visibility || '|' || f.position
           from public.playthroughs pt join public.pages f on f.id = pt.sessions_folder_id
           where pt.id = 'd1000000-0000-0000-0000-000000000000'),
  'Sesiones · Los Lobos|folder|gm|a5', 'dentro de la carpeta de sesiones de la partida, también oculta');
select is((select p.parent_id from public.pages p
           join public.game_sessions gs on gs.summary_page_id = p.id where gs.id = (select id from s1)),
  (select sessions_folder_id from public.playthroughs where id = 'd1000000-0000-0000-0000-000000000000'),
  'el resumen cuelga de esa carpeta');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$
  select public.start_game_session('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000')
$$, 'P0001', 'session_active', 'no puede haber dos sesiones en curso en la misma partida');
select lives_ok($$
  select public.start_game_session('a0000000-0000-0000-0000-000000000000', 'd3000000-0000-0000-0000-000000000000')
$$, 'pero Arena puede tener la suya a la vez');
select throws_ok($$
  select public.start_game_session('a0000000-0000-0000-0000-000000000000', 'ffffffff-0000-0000-0000-000000000000')
$$, '22023', null, 'una partida que no es del mundo, no');

-- ── Tiradas durante la sesión (SES-02) ────────────────────────────────
select public.roll_dice('a0000000-0000-0000-0000-000000000000', '1d20 + 5', null, 'Emboscada', '[]', null, 'gm');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.roll_dice('a0000000-0000-0000-0000-000000000000', '1d8', null, 'Daño');
select is(pg_temp.log(), 'Antes@-,(secreta)@1,Daño@1',
  'las tiradas de durante la sesión quedan en ella; las de antes, fuera');
select is((select session_title from public.get_roll_log('a0000000-0000-0000-0000-000000000000') where source_label = 'Daño'),
  'La cripta', 'y el registro trae el título de la sesión');

-- ── Lo que ve cada uno ────────────────────────────────────────────────
select is((select count(*)::int from public.game_sessions), 2,
  'Ana ve las sesiones de todas las partidas, también las de Arena (W-06)');
select is((select count(*)::int from public.get_session_summaries('a0000000-0000-0000-0000-000000000000')), 0,
  'pero no sus páginas de resumen, que están ocultas');
select is((select count(*)::int from public.pages
           where id = (select sessions_folder_id from public.playthroughs where id = 'd1000000-0000-0000-0000-000000000000')),
  0, 'ni la carpeta de sesiones');
select throws_ok($$ update public.game_sessions set title = 'Hackeada' $$, '42501', null,
  'no puede cambiar una sesión');
select throws_ok($$
  select public.end_game_session('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000')
$$, '42501', null, 'ni terminarla');
select ok((select count(*) >= 3 from public.roll_events), 'empezar una sesión avisa a los paneles abiertos (tiempo real)');
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is((select count(*)::int from public.game_sessions), 0, 'alguien de fuera del mundo no ve ninguna sesión');

-- ── Terminar y empezar la siguiente ───────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(public.end_game_session('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000'),
  (select id from s1), 'el GM termina la Sesión 1');
select is(public.end_game_session('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000'),
  null, 'terminar sin sesión en curso no hace nada');
select pg_temp.as_admin();
insert into public.roll_log (world_id, playthrough_id, user_id, source_label, expression, dice)
values ('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000',
        '11111111-1111-1111-1111-111111111111', 'Descanso', '1d4', '[[2]]');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.start_game_session('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', '', 'zz', 'a1');
select is(pg_temp.lobos_sessions(), '1:La cripta:false,2::true', 'la siguiente es la Sesión 2 (número automático)');
select pg_temp.as_admin();
select is((select count(*)::int from public.pages where parent_id =
            (select sessions_folder_id from public.playthroughs where id = 'd1000000-0000-0000-0000-000000000000')
           and title in ('Sesión 1: La cripta', 'Sesión 2')), 2,
  'su resumen va a la misma carpeta, como «Sesión 2»');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.roll_dice('a0000000-0000-0000-0000-000000000000', '1d6', null, 'Huida');
select is(pg_temp.log(), 'Antes@-,Emboscada@1,Daño@1,Descanso@-,Huida@2', 'el GM ve cada tirada con su sesión');
select is(pg_temp.log('f1000000-0000-0000-0000-000000000000'), 'Antes@-,(secreta)@1,Daño@1,Descanso@-,Huida@2',
  '«Ver como» Lyra: igual que Ana');

-- ── Por páginas (LOG-05) ──────────────────────────────────────────────
select is((select string_agg(source_label, ',' order by created_at)
           from public.get_roll_log('a0000000-0000-0000-0000-000000000000', null, 2, null,
             (select created_at from public.get_roll_log('a0000000-0000-0000-0000-000000000000') where source_label = 'Descanso'))),
  'Emboscada,Daño', '«Ver anteriores»: las 2 de antes de «Descanso»');

-- ── Limpiar el registro (LOG-05) ──────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$
  select public.clear_roll_log('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', null, true)
$$, '42501', null, 'un jugador no puede limpiar el registro');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(public.clear_roll_log('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', (select id from s1)),
  2, 'el GM borra las tiradas de la Sesión 1');
select is(pg_temp.log(), 'Antes@-,Descanso@-,Huida@2', 'y solo esas');
select is(public.clear_roll_log('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000'),
  2, 'luego las de fuera de sesión');
select is(public.clear_roll_log('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', null, true)
          || '|' || pg_temp.log(), '1|', 'y por último todo');

-- ── Si la carpeta acaba en la papelera, se crea otra ─────────────────
update public.pages set deleted_at = now()
  where id = (select sessions_folder_id from public.playthroughs where id = 'd1000000-0000-0000-0000-000000000000');
select public.end_game_session('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000');
select public.start_game_session('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000');
select pg_temp.as_admin();
select is((select count(*)::int from public.pages where title = 'Sesiones · Los Lobos' and deleted_at is null
            and world_id = 'a0000000-0000-0000-0000-000000000000'), 1,
  'con la carpeta en la papelera, la Sesión 3 crea una carpeta nueva');

-- ── Una jugadora no se entera de que hay un resumen oculto ────────────
create temp table summary as select gs.summary_page_id as id from public.game_sessions gs where gs.id = (select id from s1);
grant select on summary to authenticated;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select summary_page_id from public.game_sessions $$, '42501', null,
  'Ana no puede leer cuál es el resumen de una sesión');
select throws_ok($$ select id from public.game_sessions where summary_page_id is not null $$, '42501', null,
  'ni preguntar qué sesiones tienen uno');
select ok(not public.is_session_summary((select id from summary)), 'con el id de uno oculto, la respuesta es que no lo es');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.get_session_summaries('a0000000-0000-0000-0000-000000000000')), 4, 'el GM recibe los de todas las sesiones');
select ok(public.is_session_summary((select id from summary)), 'y sabe que esa página es un resumen');
update public.pages set visibility = 'all' where id = (select id from summary);
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select array_agg(session_id) from public.get_session_summaries('a0000000-0000-0000-0000-000000000000')), array[(select id from s1)],
  'revelado uno, a Ana le llega ese y ninguno más');
select ok(public.is_session_summary((select id from summary)), 'y ya sabe que esa página es un resumen');
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is((select count(*)::int from public.get_session_summaries('a0000000-0000-0000-0000-000000000000')), 0, 'a alguien de fuera no le llega ninguno');
select ok(not public.is_session_summary((select id from summary)), 'ni aunque pregunte por ese');

select * from finish();
rollback;
