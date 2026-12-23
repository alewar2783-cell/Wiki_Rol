-- Tests pgTAP de la T3: la plantilla del resumen de sesión de cada partida.
--
-- Eldoria (del GM): Los Lobos (Ana) y Arena. Otro mundo, Umbra, de otro GM.
begin;
select plan(17);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'otro@test.local', '{"full_name": "Otro GM"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true);
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111'),
  ('a9000000-0000-0000-0000-000000000000', 'Umbra', 'umbra-test', '33333333-3333-3333-3333-333333333333');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte'),
  ('c9000000-0000-0000-0000-000000000000', 'a9000000-0000-0000-0000-000000000000', 'Sombras');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Arena'),
  ('d9000000-0000-0000-0000-000000000000', 'a9000000-0000-0000-0000-000000000000', 'c9000000-0000-0000-0000-000000000000', 'Umbríos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000');
insert into public.expansions (id, world_id, name) values
  ('b1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'El abismo');
insert into public.campaign_expansions (world_id, campaign_id, expansion_id) values
  ('a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000000');
insert into public.templates (id, world_id, name, kind, icon, expansion_id, blocks) values
  ('70000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Acta', 'session', null, null,
   '[{"id": "x1", "type": "paragraph", "position": "a0", "visibility": "all"}, {"id": "x2", "type": "paragraph", "position": "a1", "visibility": "gm"}]'),
  ('70000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'Acta del abismo', 'session', null,
   'b1000000-0000-0000-0000-000000000000', '[{"id": "x1", "type": "paragraph", "position": "a0", "visibility": "all"}]'),
  ('70000000-0000-0000-0000-000000000009', 'a9000000-0000-0000-0000-000000000000', 'Acta ajena', 'session', null, null, '[]');

-- Empieza una sesión, la termina y dice cómo nació su resumen: título|quién lo ve|de la partida|ícono|bloques|expansión
create function pg_temp.born(p_playthrough uuid, p_title text default null) returns text language plpgsql as $$
declare v_session uuid; v_out text;
begin
  perform pg_temp.act_as('11111111-1111-1111-1111-111111111111');
  v_session := public.start_game_session('a0000000-0000-0000-0000-000000000000', p_playthrough, p_title);
  perform public.end_game_session('a0000000-0000-0000-0000-000000000000', p_playthrough);
  perform pg_temp.as_admin();
  select concat_ws('|', p.title, p.eff_visibility, p.playthrough_id = p_playthrough, p.icon,
                   (select count(*) from public.blocks b where b.page_id = p.id), p.expansion_id is not null)
  into v_out from public.game_sessions gs join public.pages p on p.id = gs.summary_page_id where gs.id = v_session;
  perform pg_temp.act_as('11111111-1111-1111-1111-111111111111');
  return v_out;
end;
$$;
create function pg_temp.choose(p_template uuid) returns void language sql as $$
  insert into public.playthrough_session_templates (world_id, playthrough_id, template_id)
  values ('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', p_template)
  on conflict (world_id, playthrough_id) do update set template_id = excluded.template_id;
$$;

-- ── El GM ─────────────────────────────────────────────────────────────
select is(pg_temp.born('d1000000-0000-0000-0000-000000000000'), 'Sesión 1|gm|t|📜|0|f',
  'sin plantilla, el resumen nace en blanco como siempre');
select lives_ok($$ select pg_temp.choose('70000000-0000-0000-0000-000000000001') $$, 'el GM elige una plantilla');
select is(pg_temp.born('d1000000-0000-0000-0000-000000000000', 'La cripta'), 'Sesión 2: La cripta|gm|t|📜|2|f',
  'con plantilla nace con su contenido, oculto, de la partida y con el título de siempre');
select is(pg_temp.born('d3000000-0000-0000-0000-000000000000'), 'Sesión 1|gm|t|📜|0|f',
  'la otra partida no la usa');
select throws_ok($$ select pg_temp.choose('70000000-0000-0000-0000-000000000009') $$, '23503', null,
  'una plantilla de otro mundo no se puede elegir');

-- ── Una jugadora no se entera ─────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.playthrough_session_templates), 0, 'Ana no ve qué partidas tienen plantilla');
select throws_ok($$ select pg_temp.choose('70000000-0000-0000-0000-000000000001') $$, '42501', null, 'ni puede elegir una');
delete from public.playthrough_session_templates;
select is((select count(*)::int from public.pages p join public.game_sessions gs on gs.summary_page_id = p.id), 0,
  'no ve ningún resumen, con plantilla o sin ella');
select is((select count(distinct to_jsonb(gs) - 'id' - 'number' - 'title' - 'started_at' - 'ended_at' - 'last_activity_at'
                                - 'summary_page_id')::int
           from public.game_sessions gs where gs.playthrough_id = 'd1000000-0000-0000-0000-000000000000'), 1,
  'y las dos sesiones le llegan iguales');

-- ── El GM de otro mundo ───────────────────────────────────────────────
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is((select count(*)::int from public.playthrough_session_templates), 0, 'el GM de otro mundo no ve nada de este');
select throws_ok($$ select pg_temp.choose('70000000-0000-0000-0000-000000000001') $$, '42501', null, 'ni puede elegir acá');
select throws_ok($$
  insert into public.playthrough_session_templates (world_id, playthrough_id, template_id)
  values ('a9000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', '70000000-0000-0000-0000-000000000009')
$$, '23503', null, 'con una partida ajena que tiene plantilla recibe el mismo error…');
select throws_ok($$
  insert into public.playthrough_session_templates (world_id, playthrough_id, template_id)
  values ('a9000000-0000-0000-0000-000000000000', 'ffffffff-0000-0000-0000-000000000000', '70000000-0000-0000-0000-000000000009')
$$, '23503', null, '…que con una que no existe');

-- ── Expansión apagada, prendida, y plantilla borrada ──────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select pg_temp.choose('70000000-0000-0000-0000-000000000002');
select is(pg_temp.born('d1000000-0000-0000-0000-000000000000'), 'Sesión 3|gm|t|📜|0|f',
  'si la plantilla es de una expansión que la partida no tiene activa, nace en blanco y fuera de ella');
insert into public.playthrough_expansions (world_id, playthrough_id, expansion_id, active) values
  ('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000000', true);
select is(pg_temp.born('d1000000-0000-0000-0000-000000000000'), 'Sesión 4|gm|t|📜|1|t', 'con la expansión activa, sí la usa');
delete from public.templates where id = '70000000-0000-0000-0000-000000000002';
select is((select count(*)::int from public.playthrough_session_templates), 0, 'al borrar la plantilla se borra la elección');
select is(pg_temp.born('d1000000-0000-0000-0000-000000000000'), 'Sesión 5|gm|t|📜|0|f', 'y el resumen vuelve a nacer en blanco');

select * from finish();
rollback;
