-- Tests pgTAP de la F11b (líneas de tiempo): lo que recibe cada quien por list_timelines y get_timeline,
-- visibilidad en cadena (línea → evento, recortada por la expansión), carriles, páginas ocultas, permisos,
-- reglas de la base, límites, borrados y purgar el mundo.
--
-- Mundo Eldoria, campaña Norte, partidas Los Lobos (Ana) y Los Cuervos (Carla). Bruno no es del mundo.
begin;
select plan(101);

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
-- ids legibles: líneas b1…, carriles b2…, eventos b3…
create function pg_temp.tid(p_n int) returns uuid language sql as $$ select ('b1000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.lid(p_n int) returns uuid language sql as $$ select ('b2000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.eid(p_n int) returns uuid language sql as $$ select ('b3000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.cal() returns uuid language sql as $$ select 'ca000000-0000-0000-0000-000000000000'::uuid; $$;

create function pg_temp.list(p_as uuid default null) returns jsonb language sql as $$
  select public.list_timelines(pg_temp.world(), p_as);
$$;
create function pg_temp.got(p_n int default 1, p_as uuid default null) returns jsonb language sql as $$
  select public.get_timeline(pg_temp.tid(p_n), p_as);
$$;
-- títulos de eventos y nombres de carriles recibidos, en orden
create function pg_temp.titles(p_n int default 1, p_as uuid default null) returns text language sql as $$
  select coalesce(string_agg(e ->> 'title', ',' order by i), '')
  from jsonb_array_elements(pg_temp.got(p_n, p_as) -> 'events') with ordinality as t(e, i);
$$;
create function pg_temp.lanes(p_n int default 1, p_as uuid default null) returns text language sql as $$
  select coalesce(string_agg(e ->> 'name', ',' order by i), '')
  from jsonb_array_elements(pg_temp.got(p_n, p_as) -> 'lanes') with ordinality as t(e, i);
$$;
create function pg_temp.ev(p_title text, p_as uuid default null) returns jsonb language sql as $$
  select e from jsonb_array_elements(pg_temp.got(1, p_as) -> 'events') e where e ->> 'title' = p_title;
$$;
create function pg_temp.eff(p_table text, p_id uuid) returns text language plpgsql security definer as $$
declare v text;
begin
  execute format('select eff_visibility || coalesce(''/'' || array_length(eff_visible_to, 1), '''') from public.%I where id = $1', p_table)
    into v using p_id;
  return v;
end;
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-tl', '11111111-1111-1111-1111-111111111111'),
  ('a1000000-0000-0000-0000-000000000000', 'Otro', 'otro-tl', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '44444444-4444-4444-4444-444444444444');
insert into public.campaigns (id, world_id, name)
  values ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Cuervos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Cira', '44444444-4444-4444-4444-444444444444');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e4000000-0000-0000-0000-000000000000');
insert into public.pages (id, world_id, title, icon, visibility, deleted_at) values
  ('f9000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Reino', '👑', 'all', null),
  ('f9000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'PaginaSecretisima', null, 'gm', null),
  ('f9000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', 'PaginaTirada', null, 'all', now()),
  ('f9000000-0000-0000-0000-000000000009', 'a1000000-0000-0000-0000-000000000000', 'Ajena', null, 'all', null);
insert into public.calendars (id, world_id, name, config) values
  ('ca000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Eldorio', '{}'),
  ('ca100000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000', 'Ajeno', '{}');
insert into public.expansions (id, world_id, name) values
  ('ee000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Mar Austral');
insert into public.campaign_expansions (campaign_id, expansion_id, world_id) values
  ('c1000000-0000-0000-0000-000000000000', 'ee000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000');

-- ── El GM arma una línea con dos carriles; todo evento nace oculto ────────
select pg_temp.as_gm();
select lives_ok($$
  insert into public.timelines (id, world_id, calendar_id, name, description) values
    (pg_temp.tid(1), pg_temp.world(), pg_temp.cal(), 'Historia', 'La historia común');
  insert into public.timeline_lanes (id, world_id, timeline_id, name, color, position) values
    (pg_temp.lid(1), pg_temp.world(), pg_temp.tid(1), 'Norte', 'azul', 'a0'),
    (pg_temp.lid(2), pg_temp.world(), pg_temp.tid(1), 'CarrilSecreto', 'rojo', 'a1');
  insert into public.timeline_events (id, world_id, timeline_id, lane_id, title, summary, page_id, start_day, end_day, precision) values
    (pg_temp.eid(1), pg_temp.world(), pg_temp.tid(1), pg_temp.lid(1), 'Fundacion', 'Nace el reino', 'f9000000-0000-0000-0000-000000000001', -100, null, 'year'),
    (pg_temp.eid(2), pg_temp.world(), pg_temp.tid(1), pg_temp.lid(2), 'GuerraOculta', '', null, 10, 20, 'day'),
    (pg_temp.eid(3), pg_temp.world(), pg_temp.tid(1), null, 'Cataclismo', '', null, 50, null, 'month');
$$, 'el GM crea una línea con carriles y eventos');
select is(pg_temp.eff('timelines', pg_temp.tid(1)) || ',' || pg_temp.eff('timeline_events', pg_temp.eid(1)),
  'all,gm', 'la línea nace visible y el evento oculto');
select is(pg_temp.titles(), 'Fundacion,GuerraOculta,Cataclismo', 'el GM recibe todos los eventos por fecha');
select is(pg_temp.lanes(), 'Norte,CarrilSecreto', 'y todos los carriles');
select is(pg_temp.ev('Fundacion') - 'id' - 'laneId',
  jsonb_build_object('title', 'Fundacion', 'summary', 'Nace el reino', 'startDay', -100, 'endDay', null,
    'precision', 'year', 'visibility', 'gm', 'visibleTo', '[]'::jsonb, 'expansionId', null,
    'playthroughId', null, 'playthroughName', null, 'copyGroup', null,
    'page', jsonb_build_object('id', 'f9000000-0000-0000-0000-000000000001', 'title', 'Reino', 'icon', '👑')),
  'con la forma acordada (GM)');
select is(pg_temp.got() -> 'timeline',
  jsonb_build_object('id', pg_temp.tid(1), 'name', 'Historia', 'description', 'La historia común',
    'calendarId', pg_temp.cal(), 'position', 'a0', 'visibility', 'all', 'visibleTo', '[]'::jsonb),
  'la línea, con su visibilidad para el GM');
select is(pg_temp.list(), jsonb_build_array(pg_temp.got() -> 'timeline'), 'list_timelines devuelve la misma forma');
select is((pg_temp.got() -> 'lanes' -> 0), jsonb_build_object('id', pg_temp.lid(1), 'name', 'Norte', 'color', 'azul', 'position', 'a0'),
  'el carril, con su forma');

-- ── Jugador: nada hasta que hay un evento visible ─────────────────────────
select pg_temp.as_ana();
select is(pg_temp.list(), '[]'::jsonb, 'sin eventos visibles, Ana no recibe líneas');
select is(pg_temp.got(), null::jsonb, 'ni la línea por su id');
select is((select count(*)::int from public.timelines) + (select count(*)::int from public.timeline_lanes)
  + (select count(*)::int from public.timeline_events), 0, 'Ana no lee ninguna fila de las tablas');

select pg_temp.as_gm();
update public.timeline_events set visibility = 'all' where id = pg_temp.eid(1);
select pg_temp.as_ana();
select is(jsonb_array_length(pg_temp.list()), 1, 'con un evento visible, Ana recibe la línea');
select is((pg_temp.list() -> 0) - 'id' - 'calendarId',
  jsonb_build_object('name', 'Historia', 'description', 'La historia común', 'position', 'a0'),
  'sin visibility ni visibleTo');
select is(pg_temp.titles(), 'Fundacion', 'solo ese evento');
select is(pg_temp.lanes(), 'Norte', 'y solo su carril');
select ok(not (pg_temp.ev('Fundacion') ?| array['visibility', 'visibleTo', 'expansionId']), 'sin campos del GM');
select ok(pg_temp.got()::text !~ 'GuerraOculta|CarrilSecreto|Cataclismo'
  and strpos(pg_temp.got()::text, pg_temp.eid(2)::text) = 0
  and strpos(pg_temp.got()::text, pg_temp.lid(2)::text) = 0, 'nada de lo oculto viaja, ni sus ids');

-- ── Páginas: oculta, en la papelera, sin página ──────────────────────────
select pg_temp.as_gm();
update public.timeline_events set page_id = 'f9000000-0000-0000-0000-000000000002' where id = pg_temp.eid(1);
select pg_temp.as_ana();
select is(pg_temp.ev('Fundacion') -> 'page', '{"hidden": true}'::jsonb, 'una página oculta llega como hidden');
select ok(pg_temp.got()::text not like '%PaginaSecretisima%'
  and pg_temp.got()::text not like '%f9000000-0000-0000-0000-000000000002%', 'ni su id ni su título viajan');
select pg_temp.as_gm();
select is(pg_temp.ev('Fundacion') -> 'page' ->> 'title', 'PaginaSecretisima', 'el GM sí la ve');
select is(pg_temp.ev('Fundacion', 'f1000000-0000-0000-0000-000000000000') -> 'page', '{"hidden": true}'::jsonb,
  'y viendo como Lyra, no');
update public.timeline_events set page_id = 'f9000000-0000-0000-0000-000000000003' where id = pg_temp.eid(1);
select is(pg_temp.ev('Fundacion') -> 'page', 'null'::jsonb, 'en la papelera: null también para el GM');
select pg_temp.as_ana();
select is(pg_temp.ev('Fundacion') -> 'page', 'null'::jsonb, 'y para Ana');
select pg_temp.as_gm();
update public.timeline_events set page_id = null where id = pg_temp.eid(1);
select pg_temp.as_ana();
select is(pg_temp.ev('Fundacion') -> 'page', 'null'::jsonb, 'sin página: null');

-- ── «custom» a una partida ───────────────────────────────────────────────
select pg_temp.as_gm();
update public.timeline_events set visibility = 'custom', visible_to = array['d1000000-0000-0000-0000-000000000000'::uuid]
  where id = pg_temp.eid(2);
select pg_temp.as_ana();
select is(pg_temp.titles(), 'Fundacion,GuerraOculta', 'Ana, de Los Lobos, ve el evento revelado a su partida');
select is(pg_temp.lanes(), 'Norte,CarrilSecreto', 'y entonces también su carril');
select pg_temp.as_carla();
select is(pg_temp.titles(), 'Fundacion', 'Carla, de Los Cuervos, no');
select is(pg_temp.lanes(), 'Norte', 'ni su carril');

-- alguien entra a la partida: se re-expande
select pg_temp.as_admin();
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f5000000-0000-0000-0000-000000000000', pg_temp.world(), 'd1000000-0000-0000-0000-000000000000', 'e4000000-0000-0000-0000-000000000000');
select pg_temp.as_carla();
select is(pg_temp.titles(), 'Fundacion,GuerraOculta', 'al entrar a Los Lobos, Carla lo ve');
select pg_temp.as_admin();
delete from public.participations where id = 'f5000000-0000-0000-0000-000000000000';
select pg_temp.as_carla();
select is(pg_temp.titles(), 'Fundacion', 'y al salir deja de verlo');

-- ── Línea oculta oculta todo ─────────────────────────────────────────────
select pg_temp.as_gm();
update public.timelines set visibility = 'gm' where id = pg_temp.tid(1);
select is(pg_temp.eff('timeline_events', pg_temp.eid(1)), 'gm', 'la cascada baja a los eventos');
select pg_temp.as_ana();
select is(pg_temp.list(), '[]'::jsonb, 'una línea oculta no se lista');
select is(pg_temp.got(), null::jsonb, 'ni se entrega');
select pg_temp.as_gm();
update public.timelines set visibility = 'custom', visible_to = array['d2000000-0000-0000-0000-000000000000'::uuid]
  where id = pg_temp.tid(1);
select pg_temp.as_ana();
select is(pg_temp.got(), null::jsonb, 'línea solo para Los Cuervos: Ana nada (ni el evento revelado a Los Lobos)');
select pg_temp.as_carla();
select is(pg_temp.titles(), 'Fundacion', 'Carla ve lo que cruza línea y evento');
select pg_temp.as_gm();
update public.timelines set visibility = 'all' where id = pg_temp.tid(1);

-- ── «Ver como» ───────────────────────────────────────────────────────────
select is(pg_temp.titles(1, 'f1000000-0000-0000-0000-000000000000'), 'Fundacion,GuerraOculta', 'viendo como Lyra');
select is(pg_temp.titles(1, 'f4000000-0000-0000-0000-000000000000'), 'Fundacion', 'viendo como Cira');
select is(pg_temp.lanes(1, 'f4000000-0000-0000-0000-000000000000'), 'Norte', 'con sus carriles');
select ok(not (pg_temp.got(1, 'f1000000-0000-0000-0000-000000000000') -> 'timeline' ? 'visibility')
  and not (pg_temp.list('f1000000-0000-0000-0000-000000000000') -> 0 ? 'visibility'), 'sin campos del GM');
select is(pg_temp.titles(), 'Fundacion,GuerraOculta,Cataclismo', 'y al dejar de ver como, todo');
select pg_temp.as_ana();
select throws_ok($$select pg_temp.got(1, 'f1000000-0000-0000-0000-000000000000')$$, '42501', null, 'un jugador no usa "ver como"');

-- ── Expansión ────────────────────────────────────────────────────────────
select pg_temp.as_gm();
update public.timeline_events set visibility = 'all', expansion_id = 'ee000000-0000-0000-0000-000000000000'
  where id = pg_temp.eid(3);
select pg_temp.as_ana();
select is(pg_temp.titles(), 'Fundacion,GuerraOculta', 'una expansión inactiva oculta el evento');
select pg_temp.as_gm();
insert into public.playthrough_expansions (playthrough_id, expansion_id, world_id) values
  ('d1000000-0000-0000-0000-000000000000', 'ee000000-0000-0000-0000-000000000000', pg_temp.world());
select pg_temp.as_ana();
select is(pg_temp.titles(), 'Fundacion,GuerraOculta,Cataclismo', 'al activarla en su partida, aparece');
select pg_temp.as_carla();
select is(pg_temp.titles(), 'Fundacion', 'en la otra partida no');
select pg_temp.as_gm();
update public.playthrough_expansions set active = false where expansion_id = 'ee000000-0000-0000-0000-000000000000';
select pg_temp.as_ana();
select is(pg_temp.titles(), 'Fundacion,GuerraOculta', 'al desactivarla, se va');

-- ── Jugador y anónimo no escriben; otro mundo, nada ───────────────────────
select throws_ok($$insert into public.timelines (world_id, calendar_id, name) values (pg_temp.world(), pg_temp.cal(), 'X')$$,
  '42501', null, 'Ana no crea líneas');
select throws_ok($$insert into public.timeline_lanes (world_id, timeline_id, name, color) values (pg_temp.world(), pg_temp.tid(1), 'X', 'rojo')$$,
  '42501', null, 'ni carriles');
select throws_ok($$insert into public.timeline_events (world_id, timeline_id, title, start_day, precision) values (pg_temp.world(), pg_temp.tid(1), 'X', 1, 'day')$$,
  '42501', null, 'ni eventos');
update public.timeline_events set visibility = 'all';
update public.timelines set name = 'Robada';
delete from public.timeline_events;
delete from public.timelines;
select pg_temp.as_admin();
select is((select count(*)::int from public.timeline_events where world_id = pg_temp.world() and visibility <> 'gm')
  || '/' || (select name from public.timelines where id = pg_temp.tid(1))
  || '/' || (select count(*) from public.timeline_events where world_id = pg_temp.world()),
  '3/Historia/3', 'ni edita ni borra');
select pg_temp.as_bruno();
select is(pg_temp.list(), '[]'::jsonb, 'Bruno, de afuera, no recibe líneas');
select is(pg_temp.got(), null::jsonb, 'ni la línea');
select is((select count(*)::int from public.timeline_events), 0, 'ni filas');
select pg_temp.as_admin();
select ok(not has_table_privilege('anon', 'public.timelines', 'select')
  and not has_table_privilege('anon', 'public.timeline_lanes', 'select')
  and not has_table_privilege('anon', 'public.timeline_events', 'select')
  and not has_function_privilege('anon', 'public.list_timelines(uuid, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.get_timeline(uuid, uuid)', 'execute'), 'anon no tiene permisos');

-- ── Reglas de la base ────────────────────────────────────────────────────
select pg_temp.as_gm();
insert into public.timelines (id, world_id, calendar_id, name) values (pg_temp.tid(2), pg_temp.world(), pg_temp.cal(), 'Otra');
insert into public.timeline_lanes (id, world_id, timeline_id, name, color) values
  (pg_temp.lid(3), pg_temp.world(), pg_temp.tid(2), 'Ajeno', 'verde');
select throws_ok($$update public.timeline_events set lane_id = pg_temp.lid(3) where id = pg_temp.eid(1)$$,
  '23503', null, 'un carril de otra línea no vale');
select throws_ok($$update public.timeline_events set end_day = start_day - 1 where id = pg_temp.eid(1)$$,
  '23514', null, 'el fin no puede ser antes del inicio');
select throws_ok($$update public.timeline_events set start_day = -1000000000001 where id = pg_temp.eid(1)$$,
  '23514', null, 'fecha fuera de rango');
select throws_ok($$update public.timeline_events set visibility = 'private' where id = pg_temp.eid(1)$$,
  '23514', null, 'no hay eventos privados');
select throws_ok($$update public.timeline_lanes set color = 'negro' where id = pg_temp.lid(1)$$,
  '23514', null, 'color fuera de la lista');
select throws_ok($$update public.timelines set name = repeat('a', 81) where id = pg_temp.tid(1)$$, '23514', null, 'nombre largo');
select throws_ok($$update public.timeline_events set summary = repeat('a', 501) where id = pg_temp.eid(1)$$, '23514', null, 'texto largo');
select throws_ok($$update public.timeline_events set page_id = 'f9000000-0000-0000-0000-000000000009' where id = pg_temp.eid(1)$$,
  '23503', null, 'una página de otro mundo no');
select throws_ok($$update public.timelines set calendar_id = 'ca100000-0000-0000-0000-000000000000' where id = pg_temp.tid(1)$$,
  '23503', null, 'un calendario de otro mundo no');

-- ── Límites ──────────────────────────────────────────────────────────────
select lives_ok($$insert into public.timelines (world_id, calendar_id, name)
  select pg_temp.world(), pg_temp.cal(), 'L' || n from generate_series(3, 20) n$$, 'hasta 20 líneas');
select throws_ok($$insert into public.timelines (world_id, calendar_id, name) values (pg_temp.world(), pg_temp.cal(), 'L21')$$,
  '23514', null, 'la 21 no');
select lives_ok($$insert into public.timeline_lanes (world_id, timeline_id, name, color)
  select pg_temp.world(), pg_temp.tid(2), 'C' || n, 'plata' from generate_series(2, 30) n$$, 'hasta 30 carriles');
select throws_ok($$insert into public.timeline_lanes (world_id, timeline_id, name, color)
  values (pg_temp.world(), pg_temp.tid(2), 'C31', 'dorado')$$, '23514', null, 'el 31 no');
select lives_ok($$insert into public.timeline_events (world_id, timeline_id, title, start_day, precision)
  select pg_temp.world(), pg_temp.tid(2), 'E' || n, n, 'day' from generate_series(1, 2000) n$$, 'hasta 2000 eventos');
select throws_ok($$insert into public.timeline_events (world_id, timeline_id, title, start_day, precision)
  values (pg_temp.world(), pg_temp.tid(2), 'E2001', 1, 'day')$$, '23514', null, 'el 2001 no');

-- ── Los eventos enlazados no marcan la página como «sin guardar» ──────────
select pg_temp.as_admin();
insert into public.pages (id, world_id, title, visibility) values
  ('f9000000-0000-0000-0000-000000000004', pg_temp.world(), 'Enlazada', 'all');
select pg_temp.as_gm();
select public.create_save_point('f9000000-0000-0000-0000-000000000004');
select ok(not public.page_has_unsaved_changes('f9000000-0000-0000-0000-000000000004'), 'recién guardada, sin cambios');
insert into public.timeline_events (id, world_id, timeline_id, title, page_id, start_day, precision) values
  (pg_temp.eid(4), pg_temp.world(), pg_temp.tid(1), 'Enlazado', 'f9000000-0000-0000-0000-000000000004', 100, 'day');
select ok(not public.page_has_unsaved_changes('f9000000-0000-0000-0000-000000000004'), 'crear un evento enlazado no la marca');
update public.timeline_events set title = 'Editado', visibility = 'all' where id = pg_temp.eid(4);
update public.timelines set visibility = 'gm' where id = pg_temp.tid(1);
update public.timelines set visibility = 'all' where id = pg_temp.tid(1);
select ok(not public.page_has_unsaved_changes('f9000000-0000-0000-0000-000000000004'), 'ni editarlo u ocultar la línea');
select pg_temp.as_admin();
select is((select count(*)::int from public.audit_log where table_name = 'timeline_events'
           and row_id = pg_temp.eid(4)::text and page_id is not null), 0, 'su historial no es de la página');
select cmp_ok((select count(*) from public.audit_log where table_name = 'timeline_events'
               and row_id = pg_temp.eid(4)::text), '>', 1::bigint, 'pero sí queda en la auditoría');

-- ── Página oculta por «custom» o «privada» ────────────────────────────────
update public.pages set visibility = 'custom', visible_to = array['d2000000-0000-0000-0000-000000000000'::uuid]
  where id = 'f9000000-0000-0000-0000-000000000004';
select pg_temp.as_ana();
select is(pg_temp.ev('Editado') -> 'page', '{"hidden": true}'::jsonb, 'página revelada a otra partida: Ana no la ve');
select pg_temp.as_carla();
select is(pg_temp.ev('Editado') -> 'page' ->> 'title', 'Enlazada', 'Carla sí');
select pg_temp.as_admin();
update public.pages set visibility = 'private', owner_user_id = '22222222-2222-2222-2222-222222222222'
  where id = 'f9000000-0000-0000-0000-000000000004';
select pg_temp.as_ana();
select is(pg_temp.ev('Editado') -> 'page' ->> 'title', 'Enlazada', 'su página privada: Ana la ve');
select pg_temp.as_carla();
select is(pg_temp.ev('Editado') -> 'page', '{"hidden": true}'::jsonb, 'una privada ajena no');
select ok(pg_temp.got()::text not like '%Enlazada%'
  and strpos(pg_temp.got()::text, 'f9000000-0000-0000-0000-000000000004') = 0, 'ni su id ni su título');

-- ── «custom» dentro de una expansión ──────────────────────────────────────
select pg_temp.as_gm();
update public.playthrough_expansions set active = true where expansion_id = 'ee000000-0000-0000-0000-000000000000';
update public.timeline_events set visibility = 'custom', visible_to = array[
    'd1000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000']::uuid[],
    expansion_id = 'ee000000-0000-0000-0000-000000000000'
  where id = pg_temp.eid(4);
select pg_temp.as_ana();
select ok(pg_temp.ev('Editado') is not null, 'revelado a ambas con expansión en Los Lobos: Ana lo ve');
select pg_temp.as_carla();
select ok(pg_temp.ev('Editado') is null, 'Carla, sin la expansión, no');
select pg_temp.as_gm();
update public.timeline_events set visible_to = array['d2000000-0000-0000-0000-000000000000'::uuid] where id = pg_temp.eid(4);
select pg_temp.as_ana();
select ok(pg_temp.ev('Editado') is null, 'revelado solo a quien no tiene la expansión: Ana no');
select pg_temp.as_carla();
select ok(pg_temp.ev('Editado') is null, 'ni Carla');

-- ── El GM de otro mundo ───────────────────────────────────────────────────
select pg_temp.as_admin();
insert into public.worlds (id, name, slug, owner_id) values
  ('a2000000-0000-0000-0000-000000000000', 'De Bruno', 'bruno-tl', '33333333-3333-3333-3333-333333333333');
select pg_temp.as_bruno();
select is(pg_temp.list() || coalesce(pg_temp.got(), '[]'::jsonb), '[]'::jsonb, 'otro GM no recibe nada');
select is((select count(*)::int from public.timelines) + (select count(*)::int from public.timeline_lanes)
  + (select count(*)::int from public.timeline_events), 0, 'ni filas');
select throws_ok($$select pg_temp.got(1, 'f1000000-0000-0000-0000-000000000000')$$, '42501', null, 'ni ve como');
select throws_ok($$insert into public.timeline_events (world_id, timeline_id, title, start_day, precision)
  values (pg_temp.world(), pg_temp.tid(1), 'X', 1, 'day')$$, '42501', null, 'ni escribe en nuestro mundo');
select throws_ok($$insert into public.timeline_events (world_id, timeline_id, title, start_day, precision)
  values ('a2000000-0000-0000-0000-000000000000', pg_temp.tid(1), 'X', 1, 'day')$$,
  '23503', null, 'ni colgando de nuestra línea desde su mundo');

-- ── world_id y timeline_id que no coinciden (GM de los dos mundos) ────────
select pg_temp.as_gm();
select throws_ok($$insert into public.timeline_events (world_id, timeline_id, title, start_day, precision)
  values ('a1000000-0000-0000-0000-000000000000', pg_temp.tid(1), 'X', 1, 'day')$$, '23503', null, 'evento cruzado');
select throws_ok($$insert into public.timeline_lanes (world_id, timeline_id, name, color)
  values ('a1000000-0000-0000-0000-000000000000', pg_temp.tid(1), 'X', 'rojo')$$, '23503', null, 'carril cruzado');

-- ── timeline_sees coincide con can_see ────────────────────────────────────
create function pg_temp.disagreements(p_parts uuid[], p_user uuid) returns int language sql as $$
  select count(*)::int
  from unnest(enum_range(null::public.visibility_level)) v(vis),
       (values ('{}'::uuid[]), (array['f1000000-0000-0000-0000-000000000000'::uuid]),
               (array['f4000000-0000-0000-0000-000000000000'::uuid])) t(vis_to),
       (values (null::uuid), ('22222222-2222-2222-2222-222222222222'::uuid),
               ('44444444-4444-4444-4444-444444444444'::uuid)) o(owner)
  where public.timeline_sees(v.vis, t.vis_to, o.owner, p_parts, p_user)
        is distinct from coalesce(public.can_see(pg_temp.world(), v.vis, t.vis_to, o.owner), false);
$$;
select pg_temp.as_admin();
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
select is(pg_temp.disagreements(public.my_participation_ids(), auth.uid()), 0, 'igual que can_see para Ana');
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
select public.apply_view_as(pg_temp.world(), 'f4000000-0000-0000-0000-000000000000');
select is(pg_temp.disagreements(public.view_as_parts(pg_temp.world()), public.view_as_user(pg_temp.world())), 0,
  'y para el GM «viendo como»');
select public.apply_view_as(pg_temp.world(), null);

-- ── Borrados ─────────────────────────────────────────────────────────────
select throws_ok($$delete from public.calendars where id = pg_temp.cal()$$, '23503', null, 'un calendario usado no se borra');
delete from public.timeline_lanes where id = pg_temp.lid(1);
select pg_temp.as_admin();
select is((select lane_id from public.timeline_events where id = pg_temp.eid(1)), null::uuid, 'sin carril, el evento queda');
update public.timeline_events set page_id = 'f9000000-0000-0000-0000-000000000001' where id = pg_temp.eid(1);
delete from public.pages where id = 'f9000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.timeline_events where id = pg_temp.eid(1) and page_id is null), 1,
  'al borrar la página, el evento queda sin ella');
select pg_temp.as_gm();
select lives_ok($$delete from public.timelines where id = pg_temp.tid(1)$$, 'el GM borra una línea');
select pg_temp.as_admin();
select is((select count(*)::int from public.timeline_events where timeline_id = pg_temp.tid(1))
  + (select count(*)::int from public.timeline_lanes where timeline_id = pg_temp.tid(1)), 0, 'con sus carriles y eventos');
select ok((select count(distinct table_name) from public.audit_log where world_id = pg_temp.world()
  and table_name in ('timelines', 'timeline_lanes', 'timeline_events')) = 3, 'queda en la auditoría');
select pg_temp.as_ana();
select is((select count(*)::int from public.audit_log where table_name like 'timeline%'), 0, 'que Ana no lee');

-- ── Purgar el mundo ──────────────────────────────────────────────────────
select pg_temp.as_gm();
select public.trash_world(pg_temp.world());
select is(pg_temp.list(), '[]'::jsonb, 'un mundo en la papelera no entrega líneas');
select lives_ok($$select public.purge_world(pg_temp.world())$$, 'purgar el mundo funciona con líneas y calendarios en uso');
select pg_temp.as_admin();
select is((select count(*)::int from public.timelines where world_id = pg_temp.world())
  + (select count(*)::int from public.timeline_lanes where world_id = pg_temp.world())
  + (select count(*)::int from public.timeline_events where world_id = pg_temp.world()), 0, 'no queda nada');

select * from finish();
rollback;
