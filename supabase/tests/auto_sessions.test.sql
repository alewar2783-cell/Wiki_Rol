-- Tests pgTAP de F5.6: sesiones automáticas (AUDIT-05), informe de sesión (AUDIT-06) y panel
-- de auditoría (AUDIT-03).
--
-- Partidas Los Lobos (Lyra de Ana, Tork de Bruno) y Arena (sin nadie).
begin;
select plan(31);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
-- (sin usuario: lo que se cambie así no se apunta a nombre de nadie)
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
-- Las sesiones de Los Lobos: "número:título:automática:en curso"
create function pg_temp.lobos() returns text language sql security definer as $$
  select coalesce(string_agg(number || ':' || coalesce(title, '') || ':' || auto_created || ':' || (ended_at is null),
                             ', ' order by number), '')
  from public.game_sessions where playthrough_id = 'd1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.session(p_number int) returns uuid language sql security definer as $$
  select id from public.game_sessions
  where playthrough_id = 'd1000000-0000-0000-0000-000000000000' and number = p_number;
$$;
create function pg_temp.sessions_count() returns int language sql security definer as $$
  select count(*)::int from public.game_sessions where world_id = 'a0000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.rolls_in(p_session uuid) returns int language sql security definer as $$
  select count(*)::int from public.roll_log where session_id = p_session;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Arena');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');
update public.world_members set active_participation_id = 'f1000000-0000-0000-0000-000000000000'
  where user_id = '22222222-2222-2222-2222-222222222222';
update public.world_members set active_participation_id = 'f2000000-0000-0000-0000-000000000000'
  where user_id = '33333333-3333-3333-3333-333333333333';
update public.world_members set current_playthrough_id = 'd1000000-0000-0000-0000-000000000000'
  where user_id = '11111111-1111-1111-1111-111111111111';

-- La ficha de Lyra, con su Vida
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.create_participation_sheet('f1000000-0000-0000-0000-000000000000');
insert into public.blocks (id, world_id, page_id, type, content)
select 'b1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', sheet_page_id,
       'counter', '{"key": "vida", "label": "Vida", "value": 10, "min": 0, "max": 20}'
from public.participations where id = 'f1000000-0000-0000-0000-000000000000';

-- ── Tirar sin sesión abre una automática ──────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.roll_dice('a0000000-0000-0000-0000-000000000000', '1d20', null, 'Percepción');
select is(pg_temp.lobos(), '1:Sin registrar:true:true',
  'Ana tira sin sesión: se abre la «Sesión 1: Sin registrar», automática');
select is((select session_number from public.get_roll_log('a0000000-0000-0000-0000-000000000000')), 1,
  'y su tirada queda en ella');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select public.roll_dice('a0000000-0000-0000-0000-000000000000', '1d6', null, 'Fuerza');
select is(pg_temp.sessions_count(), 1, 'la tirada de Bruno va a la misma sesión');
select ok((select last_activity_at > started_at from public.game_sessions where id = pg_temp.session(1)),
  'y la mantiene viva');

-- ── Tras 3 h sin actividad se cierra sola ─────────────────────────────
select pg_temp.as_admin();
update public.game_sessions set started_at = now() - interval '5 hours', last_activity_at = now() - interval '4 hours'
  where id = pg_temp.session(1);
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.roll_dice('a0000000-0000-0000-0000-000000000000', '1d20', null, 'Sigilo');
select is(pg_temp.lobos(),
  '1:Sin registrar:true:false, 2:Sin registrar:true:true',
  'tras 3 h sin actividad, la siguiente tirada cierra la vieja y abre otra');
select ok((select ended_at = last_activity_at from public.game_sessions where id = pg_temp.session(1)),
  'que se cerró a la hora de su última actividad');

-- ── El GM inicia una de verdad: la automática se cierra ───────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.start_game_session('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'La cripta');
select is(split_part(pg_temp.lobos(), ', ', 3), '3:La cripta:false:true', 'el GM empieza la Sesión 3');
select is((select ended_at is not null from public.game_sessions where id = pg_temp.session(2)), true,
  'y la automática que estaba abierta se cierra');

-- Durante la Sesión 3: Ana pierde vida, el GM crea una página y la revela
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.use_sheet_block('b1000000-0000-0000-0000-000000000001', '{"value": 7}');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into public.pages (id, world_id, title) values
  ('99000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'La cripta de Varn');
update public.pages set visibility = 'all' where id = '99000000-0000-0000-0000-000000000001';
select public.end_game_session('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000');

-- ── Fuera de sesión, la ficha ─────────────────────────────────────────
select public.use_sheet_block('b1000000-0000-0000-0000-000000000001', '{"value": 8}');
update public.blocks set content = jsonb_set(content, '{value}', '9') where id = 'b1000000-0000-0000-0000-000000000001';
select is(pg_temp.sessions_count(), 3, 'el GM tocando la ficha (por la función o en el editor) no abre sesión');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.use_sheet_block('b1000000-0000-0000-0000-000000000001', '{"value": 5}');
select is(split_part(pg_temp.lobos(), ', ', 4), '4:Sin registrar:true:true',
  'Ana moviendo su ficha sin sesión sí abre una automática');

-- ── Renombrar y unir (solo el GM) ─────────────────────────────────────
select throws_ok($$ select public.rename_game_session(pg_temp.session(4), 'Mía') $$, '42501', null,
  'Ana no puede renombrar sesiones');
select throws_ok($$ select public.merge_game_session(pg_temp.session(2), pg_temp.session(1)) $$, '42501', null,
  'ni unirlas');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.rename_game_session(pg_temp.session(4), '  De compras ');
select is(split_part(pg_temp.lobos(), ', ', 4), '4:De compras:false:true',
  'el GM la renombra (y deja de ser automática: ya no se cierra sola)');
select public.rename_game_session(pg_temp.session(3), 'La cripta de Varn');
select is((select p.title from public.pages p
           join public.get_session_summaries('a0000000-0000-0000-0000-000000000000') s on s.page_id = p.id
           where s.session_id = pg_temp.session(3)),
  'Sesión 3: La cripta de Varn', 'renombrar también cambia el título de su resumen');
select public.merge_game_session(pg_temp.session(2), pg_temp.session(1));
select is(pg_temp.sessions_count(), 3, 'unir la Sesión 2 a la 1: la 2 desaparece');
select is(pg_temp.rolls_in(pg_temp.session(1)), 3,
  'y sus tiradas pasan a la 1');
select ok((select ended_at is not null and started_at <= now() - interval '5 hours'
           from public.game_sessions where id = pg_temp.session(1)),
  'que abarca las dos');
select public.start_game_session('a0000000-0000-0000-0000-000000000000', 'd3000000-0000-0000-0000-000000000000');
select throws_ok($$
  select public.merge_game_session(pg_temp.session(1),
    (select id from public.game_sessions where playthrough_id = 'd3000000-0000-0000-0000-000000000000'))
$$, '22023', null, 'no se unen sesiones de partidas distintas');

-- ── Informe de sesión (AUDIT-06) ──────────────────────────────────────
create temp table report3 as select public.get_session_report(pg_temp.session(3)) as r;
select is((select jsonb_array_length(r -> 'sheet_changes') || ':' || (r -> 'sheet_changes' -> 0 -> 'before' ->> 'value')
                  || '→' || (r -> 'sheet_changes' -> 0 -> 'after' ->> 'value') || ':' || (r -> 'sheet_changes' -> 0 ->> 'character')
           from report3), '1:10→7:Lyra', 'el informe de la Sesión 3 trae la Vida de Lyra: 10 → 7');
select is((select r -> 'pages_created' -> 0 ->> 'page_title' from report3), 'La cripta de Varn',
  'la página que se creó');
select is((select (r -> 'revelations' -> 0 ->> 'page_title') || ':' || (r -> 'revelations' -> 0 ->> 'before')
                  || '→' || (r -> 'revelations' -> 0 ->> 'after') from report3),
  'La cripta de Varn:gm→all', 'y que se reveló a todos');
select is((select jsonb_array_length(public.get_session_report(pg_temp.session(1)) -> 'rolls')), 3,
  'el de la Sesión 1, sus tres tiradas');
select is((select string_agg((c -> 'before' ->> 'value') || '→' || (c -> 'after' ->> 'value'), ',')
           from jsonb_array_elements(public.get_session_report(pg_temp.session(4)) -> 'sheet_changes') c),
  '9→5', 'el cambio de ficha que abrió la Sesión 4 automática ya cae dentro de ella');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.get_session_report(pg_temp.session(3)) $$, '42501', null,
  'un jugador no ve el informe (sale de la auditoría, que guarda secretos)');

-- ── Panel de auditoría (AUDIT-03) ─────────────────────────────────────
select throws_ok($$ select * from public.get_audit_log('a0000000-0000-0000-0000-000000000000') $$, '42501', null,
  'ni el panel de auditoría');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select string_agg(distinct table_name || ':' || op, ',' order by table_name || ':' || op)
           from public.get_audit_log('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222')),
  'blocks:update,game_sessions:insert,game_sessions:update',
  'por persona: lo que hizo Ana (mover su ficha y, con sus tiradas, abrir y cerrar sesiones automáticas)');
select is((select count(*)::int from public.get_audit_log('a0000000-0000-0000-0000-000000000000',
                                                         '33333333-3333-3333-3333-333333333333')
           where table_name = 'game_sessions'), 0,
  'que una sesión siga viva no se apunta (la tirada de Bruno solo la mantuvo abierta)');
select ok((select bool_and(op = 'insert') and count(*) > 0
           from public.get_audit_log('a0000000-0000-0000-0000-000000000000', p_op => 'insert')),
  'por tipo de cambio');
select is((select string_agg(distinct coalesce(page_title, table_name), ',' order by coalesce(page_title, table_name))
           from public.get_audit_log('a0000000-0000-0000-0000-000000000000', p_session_id => pg_temp.session(3))
           where table_name in ('pages', 'blocks')),
  'Ficha de Lyra · Los Lobos,La cripta de Varn', 'por sesión: lo que pasó mientras duraba');
select ok((select count(*) > 0 and bool_and(page_title = 'Ficha de Lyra · Los Lobos' or table_name <> 'blocks')
           from public.get_audit_log('a0000000-0000-0000-0000-000000000000',
                                     p_playthrough_id => 'd1000000-0000-0000-0000-000000000000')),
  'por partida: sus fichas, sus páginas y sus filas');
select is((select count(*)::int from public.get_audit_log('a0000000-0000-0000-0000-000000000000', p_via => 'ai')), 0,
  'por vía: nada lo hizo una IA');

select * from finish();
rollback;
