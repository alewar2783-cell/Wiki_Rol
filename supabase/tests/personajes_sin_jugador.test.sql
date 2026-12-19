-- Tests pgTAP de los personajes sin jugador: el GM los crea, les importa ficha y Notion, y se los asigna
-- (a mano o con un enlace de una sola vez). Un jugador nunca los ve, ni a sus enlaces ni a sus datos.
--
-- GM, Ana y Bruno son del mundo; Carla y Dora todavía no tienen nada (cuentas nuevas).
begin;
select plan(48);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('55555555-5555-5555-5555-555555555555', 'carla@test.local', '{"full_name": "Carla"}'),
  ('66666666-6666-6666-6666-666666666666', 'dora@test.local', '{"full_name": "Dora"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.u(n int) returns uuid language sql as $$ select ('77000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid; $$;
create function pg_temp.char_id(p_name text) returns uuid language sql security definer as $$
  select id from public.characters where name = p_name;
$$;
create function pg_temp.part_id(p_name text) returns uuid language sql security definer as $$
  select pa.id from public.participations pa join public.characters c on c.id = pa.character_id where c.name = p_name;
$$;
create function pg_temp.sheet_of(p_name text) returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = pg_temp.part_id(p_name);
$$;
create function pg_temp.code_of(p_name text) returns text language sql security definer as $$
  select code from public.playthrough_invites where character_id = pg_temp.char_id(p_name) and revoked_at is null;
$$;
create function pg_temp.fuerza(p_name text) returns jsonb language sql security definer as $$
  select value from public.sheet_fields where sheet_id = pg_temp.sheet_of(p_name) and key = 'fuerza';
$$;
-- Importar «fuerza» como lo hace la pantalla: vista previa y después importar con lo que se vio
create function pg_temp.import_fuerza(p_name text, p_id int) returns jsonb language sql as $$
  select public.import_sheet(pg_temp.sheet_of(p_name), pg_temp.u(p_id),
    jsonb_build_object('valores', jsonb_build_object('fuerza', jsonb_build_object('number', 15)),
      'vistos', coalesce((select jsonb_object_agg(l ->> 'clave', l -> 'actual')
        from public.preview_sheet_import(pg_temp.sheet_of(p_name), '{"valores": {"fuerza": {"number": 15}}}') as p,
             jsonb_array_elements((p -> 'valores') || (p -> 'nuevos')) as l where l ? 'campo_id'), '{}')));
$$;
create function pg_temp.notion(p_name text, p_move int, p_import int) returns jsonb language sql as $$
  select public.import_notion_batch(pg_temp.part_id(p_name), pg_temp.u(p_move), pg_temp.u(p_import), 0,
    jsonb_build_object('title', 'Mudanza', 'planned', jsonb_build_array(pg_temp.u(p_move + 100)),
      'pages', jsonb_build_array(jsonb_build_object('id', pg_temp.u(p_move + 100), 'title', 'Pagina de prueba',
        'kind', 'page', 'position', 'a0', 'blocks', '[]'::jsonb))));
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-sinjugador', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name)
  values ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name)
  values ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos');
-- Lysa ya es de Ana
insert into public.characters (id, world_id, name, player_user_id)
  values ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lysa', '22222222-2222-2222-2222-222222222222');
insert into public.participations (id, world_id, playthrough_id, character_id)
  values ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');

-- ── Crear: solo el GM ────────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select * from public.create_unassigned_character('d1000000-0000-0000-0000-000000000000', 'CANARIO-Kael') $$,
  '42501', null, 'un jugador no crea personajes sin jugador');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select * from public.create_unassigned_character('d1000000-0000-0000-0000-000000000000', '   ') $$,
  '23514', null, 'el nombre no puede estar vacío');
select ok((select sheet_id is not null from public.create_unassigned_character('d1000000-0000-0000-0000-000000000000', 'CANARIO-Kael')),
  'el GM crea el personaje, su participación y su ficha');
select ok((select player_user_id is null from public.characters where name = 'CANARIO-Kael'), 'sin jugador');
select ok((select sheet_id is not null from public.create_unassigned_character('d1000000-0000-0000-0000-000000000000', 'CANARIO-Mira')),
  'y otro más');

-- ── Importar ficha: el GM, mientras no haya jugador ──────────────────
select is((pg_temp.import_fuerza('CANARIO-Kael', 1) ->> 'campos')::int, 1, 'el GM importa la ficha de un personaje sin jugador');
select is(pg_temp.fuerza('CANARIO-Kael'), '{"number": 15}'::jsonb, 'y el valor quedó');
select ok((select jsonb_array_length(public.list_sheet_imports(pg_temp.sheet_of('CANARIO-Kael'))) = 1), 'el GM ve el historial');
select lives_ok($$ select public.undo_sheet_import(pg_temp.sheet_of('CANARIO-Kael'), pg_temp.u(1)) $$, 'y lo puede deshacer');
select is((pg_temp.import_fuerza('CANARIO-Kael', 2) ->> 'campos')::int, 1, 'importa de nuevo');
-- Con jugador asignado, el GM ya no importa en la ficha de Lysa
select throws_ok($$ select pg_temp.import_fuerza('Lysa', 3) $$, '42501', null, 'el GM no importa en la ficha de un personaje con jugador');

-- ── Notion: el GM, mientras no haya jugador ──────────────────────────
select is((pg_temp.notion('CANARIO-Kael', 10, 11) ->> 'paginas')::int, 2, 'el GM trae una página de Notion (más la carpeta)');
select throws_ok($$ select pg_temp.notion('Lysa', 20, 21) $$, '42501', null, 'pero no a un personaje con jugador');
select is(jsonb_array_length(public.notion_imports_list(pg_temp.part_id('CANARIO-Kael'))), 1, 'el GM ve el historial de Notion');

-- ── Un jugador no se entera de nada ──────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.characters where name like 'CANARIO-%'), 0, 'Ana no ve personajes sin jugador');
select is((select count(*)::int from public.participations where character_id in (pg_temp.char_id('CANARIO-Kael'), pg_temp.char_id('CANARIO-Mira'))), 0,
  'ni sus participaciones');
select is((select count(*)::int from public.pages where title like '%CANARIO-%'), 0, 'ni páginas con su nombre (diario, ficha)');
select is((select count(*)::int from public.character_sheets where id = pg_temp.sheet_of('CANARIO-Kael')), 0, 'ni su ficha');
select is((select count(*)::int from public.pages where title in ('Mudanza', 'Pagina de prueba')), 0, 'ni lo que vino de Notion');
select throws_ok($$ select public.preview_sheet_import(pg_temp.sheet_of('CANARIO-Kael'), '{}') $$, '42501', null, 'no previsualiza su ficha');
select throws_ok($$ select pg_temp.notion('CANARIO-Kael', 30, 31) $$, '42501', null, 'ni importa Notion en ella');
select throws_ok($$ select public.create_character_invite(pg_temp.char_id('CANARIO-Kael')) $$, '42501', null, 'ni crea un enlace');
select throws_ok($$ select public.assign_character_player(pg_temp.char_id('CANARIO-Kael'), '22222222-2222-2222-2222-222222222222') $$,
  '42501', null, 'ni se lo asigna a sí misma');
select is((select count(*)::int from public.playthrough_invites), 0, 'y no lee enlaces');

-- ── Enlace atado a un personaje ──────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.create_character_invite(pg_temp.char_id('Lysa')) $$, '22023', null, 'no hay enlace para un personaje con jugador');
select ok(public.create_character_invite(pg_temp.char_id('CANARIO-Kael')) is not null, 'el GM crea el enlace');
select is((select max_uses from public.playthrough_invites where character_id = pg_temp.char_id('CANARIO-Kael') and revoked_at is null), 1, 'sirve una sola vez');
select ok((select expires_at > now() from public.playthrough_invites where character_id = pg_temp.char_id('CANARIO-Kael') and revoked_at is null), 'y vence');
select pg_temp.as_admin();
create table pg_temp.first_code as select pg_temp.code_of('CANARIO-Kael') as code;
grant select on pg_temp.first_code to authenticated;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select ok(public.create_character_invite(pg_temp.char_id('CANARIO-Kael')) <> (select code from pg_temp.first_code), 'uno nuevo...');
select pg_temp.as_admin();
select ok((select revoked_at is not null from public.playthrough_invites where code = (select code from pg_temp.first_code)), '...anula el anterior');

-- Carla, con cuenta nueva, abre el enlace
select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select throws_ok(format($$ select * from public.join_playthrough(%L) $$, (select code from pg_temp.first_code)), 'P0002', null,
  'el enlace anulado ya no sirve');
select is((select character_name from public.get_invite_preview(pg_temp.code_of('CANARIO-Kael'))), 'CANARIO-Kael', 'la vista previa dice a qué personaje invita');
select lives_ok(format($$ select * from public.join_playthrough(%L) $$, pg_temp.code_of('CANARIO-Kael')), 'Carla acepta');
select is((select player_user_id from public.characters where name = 'CANARIO-Kael'), '55555555-5555-5555-5555-555555555555'::uuid,
  'el personaje pasa a ser de Carla');
select is((select count(*)::int from public.participations where character_id = pg_temp.char_id('CANARIO-Kael')), 1, 'con su participación en la partida');
select is(pg_temp.fuerza('CANARIO-Kael'), '{"number": 15}'::jsonb, 'la ficha importada es suya');
select is(jsonb_array_length(public.notion_imports_list(pg_temp.part_id('CANARIO-Kael'))), 1, 'y lo de Notion también');
select ok((select count(*) from public.pages where title = 'Pagina de prueba') = 1, 'Carla ve la página que trajo el GM');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok(format($$ select * from public.join_playthrough(%L, null, 'Otro') $$, (select code from pg_temp.first_code)), 'P0002', null,
  'el enlace no se puede usar otra vez');
select is((select count(*)::int from public.characters where name = 'CANARIO-Kael'), 1, 'Bruno ve a Kael como cualquier personaje con jugador');

-- ── Asignar a mano, cambiar, y enlaces vencidos ──────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.assign_character_player(pg_temp.char_id('CANARIO-Mira'), '66666666-6666-6666-6666-666666666666') $$, '22023', null,
  'solo entre los jugadores del mundo');
select lives_ok($$ select public.assign_character_player(pg_temp.char_id('CANARIO-Mira'), '33333333-3333-3333-3333-333333333333') $$, 'el GM asigna a Bruno');
select lives_ok($$ select public.assign_character_player(pg_temp.char_id('CANARIO-Mira'), '22222222-2222-2222-2222-222222222222') $$, 'y se lo cambia a Ana');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is((select count(*)::int from public.character_sheets where id = pg_temp.sheet_of('CANARIO-Mira')), 0, 'Bruno ya no ve la ficha');

select pg_temp.act_as('66666666-6666-6666-6666-666666666666');
select throws_ok($$ select public.preview_sheet_import(pg_temp.sheet_of('CANARIO-Mira'), '{}') $$, '42501', null, 'alguien de afuera no previsualiza');
select throws_ok($$ select public.list_sheet_imports(pg_temp.sheet_of('Lysa')) $$, '42501', null, 'ni lista importaciones');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.character_sheets where id = pg_temp.sheet_of('CANARIO-Mira')), 1, 'y Ana sí');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select pg_temp.import_fuerza('CANARIO-Mira', 5) $$, '42501', null, 'con jugador asignado, el GM ya no importa');

select * from finish();
rollback;
