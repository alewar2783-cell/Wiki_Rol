-- pgTAP de la A10: pendientes, historial de vida y maná y notas secretas del GM.
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno). El GM del mundo A y el del mundo B no se cruzan.
-- Lo importante: un jugador no puede distinguir una ficha CON notas secretas de una SIN ellas. Las dos fichas se
-- miran con las mismas preguntas y tienen que responder igual.
begin;
select plan(48);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'gm2@test.local', '{"full_name": "GM2"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.as_bruno() returns void language sql as $$ select pg_temp.act_as('33333333-3333-3333-3333-333333333333'); $$;
create function pg_temp.as_gm2() returns void language sql as $$ select pg_temp.act_as('44444444-4444-4444-4444-444444444444'); $$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.lyra() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.tork() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f2000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.vida() returns uuid language sql security definer as $$
  select id from public.sheet_fields where sheet_id = pg_temp.lyra() and key = 'vida';
$$;
create function pg_temp.todo() returns uuid language sql security definer as $$
  select id from public.sheet_todos where sheet_id = pg_temp.lyra() order by created_at limit 1;
$$;
create function pg_temp.note() returns uuid language sql security definer as $$
  select id from public.sheet_gm_notes where sheet_id = pg_temp.lyra() order by created_at limit 1;
$$;
create function pg_temp.events() returns bigint language sql security definer as $$ select count(*) from public.sheet_events; $$;
create function pg_temp.sessions() returns bigint language sql security definer as $$ select count(*) from public.game_sessions; $$;
-- Qué contesta la base a una orden: el código y el mensaje del error, o 'bien'
create function pg_temp.answer(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'bien';
exception when others then
  return sqlstate || ' ' || sqlerrm;
end;
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-extras', '11111111-1111-1111-1111-111111111111'),
  ('b0000000-0000-0000-0000-000000000000', 'Otro', 'otro-extras', '44444444-4444-4444-4444-444444444444');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name)
  values ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name)
  values ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f2000000-0000-0000-0000-000000000000');

-- ── Pendientes ───────────────────────────────────────────────────────────
select pg_temp.as_ana();
select ok(public.save_sheet_todo(pg_temp.lyra(), null, ' Magia ', ' Practicar ') is not null, 'la dueña agrega un pendiente');
select is(public.get_sheet_todos(pg_temp.lyra()) -> 0 ->> 'group', 'Magia', 'queda en su grupo, sin espacios de más');
select lives_ok($$ select public.set_sheet_todo_done(pg_temp.todo(), true) $$, 'lo marca');
select lives_ok($$ select public.save_sheet_todo(pg_temp.lyra(), pg_temp.todo(), '', 'Practicar más') $$, 'le cambia el texto');
select is(public.get_sheet_todos(pg_temp.lyra()) -> 0 ->> 'text', 'Practicar más', 'y se lee cambiado');
select is(public.get_sheet_todos(pg_temp.lyra()) -> 0 -> 'done', 'true'::jsonb, 'y sigue marcado');
select throws_ok($$ select public.save_sheet_todo(pg_temp.lyra(), null, '', '  ') $$, '22023', null, 'uno vacío no');

select pg_temp.as_gm();
select is(jsonb_array_length(public.get_sheet_todos(pg_temp.lyra())), 1, 'el GM los ve');
select is(jsonb_array_length(public.get_sheet_todos(pg_temp.lyra(), 'f1000000-0000-0000-0000-000000000000')), 1, '«Ver como» Lyra: los ve');
select is(public.get_sheet_todos(pg_temp.lyra(), 'f2000000-0000-0000-0000-000000000000'), '[]'::jsonb, '«Ver como» Tork: no');

select pg_temp.as_bruno();
select is(public.get_sheet_todos(pg_temp.lyra()), '[]'::jsonb, 'un compañero no se entera de que hay');
select throws_ok($$ select public.save_sheet_todo(pg_temp.lyra(), null, '', 'x') $$, '42501', null, 'ni agrega');
select is(pg_temp.answer($$ select public.set_sheet_todo_done(pg_temp.todo(), false) $$),
          pg_temp.answer($$ select public.set_sheet_todo_done(gen_random_uuid(), false) $$), 'uno ajeno responde como uno que no existe');
select is(pg_temp.answer($$ select public.delete_sheet_todo(pg_temp.todo()) $$),
          pg_temp.answer($$ select public.delete_sheet_todo(gen_random_uuid()) $$), 'también al borrar');
select throws_ok($$ select count(*) from public.sheet_todos $$, '42501', null, 'la tabla no se lee directo');
select throws_ok($$ select public.save_sheet_todo(pg_temp.tork(), pg_temp.todo(), '', 'x') $$, '42501', null, 'ni se lo trae a su ficha');

select pg_temp.as_gm2();
select is(public.get_sheet_todos(pg_temp.lyra()), '[]'::jsonb, 'el GM de otro mundo tampoco');

select pg_temp.as_ana();
select lives_ok($$ select public.delete_sheet_todo(pg_temp.todo()) $$, 'la dueña lo borra');
select is(public.get_sheet_todos(pg_temp.lyra()), '[]'::jsonb, 'y ya no está');

-- ── Historial de vida y maná ─────────────────────────────────────────────
select lives_ok($$ select public.change_sheet_field(pg_temp.vida(), '{"current": 7}') $$, 'la dueña cambia su vida');
select is(public.get_sheet_resource_history(pg_temp.lyra()) -> 0 -> 'to', '7'::jsonb, 'queda en el historial');
select is(public.get_sheet_resource_history(pg_temp.lyra()) -> 0 ->> 'who', 'Ana', 'con quién lo hizo');
select ok(not (public.get_sheet_resource_history(pg_temp.lyra()) -> 0 ? 'id'), 'sin el número de la auditoría');

-- El GM lo oculta, lo cambia y lo vuelve a mostrar: la dueña no se entera de lo que pasó en el medio
select pg_temp.as_gm();
select public.set_sheet_field_hidden(pg_temp.vida(), true);
select public.change_sheet_field(pg_temp.vida(), '{"current": 3}');
select is(public.get_sheet_resource_history(pg_temp.lyra()) -> 0 -> 'to', '3'::jsonb, 'el GM ve todo');
select pg_temp.as_ana();
select is(public.get_sheet_resource_history(pg_temp.lyra()), '[]'::jsonb, 'oculto, la dueña no ve nada de él');
select pg_temp.as_gm();
select public.set_sheet_field_hidden(pg_temp.vida(), false);
select pg_temp.as_ana();
select is(public.get_sheet_resource_history(pg_temp.lyra()) -> 0 -> 'to', '7'::jsonb, 'a la vista otra vez, sin lo que cambió oculto');

select pg_temp.as_bruno();
select is(public.get_sheet_resource_history(pg_temp.lyra()), '[]'::jsonb, 'un compañero no lo ve');
select pg_temp.as_gm2();
select is(public.get_sheet_resource_history(pg_temp.lyra()), '[]'::jsonb, 'el GM de otro mundo tampoco');

-- ── Notas secretas ───────────────────────────────────────────────────────
-- Lyra tiene una nota; Tork, ninguna. Se cuenta lo que un jugador podría notar antes y después de escribirla.
select pg_temp.as_admin();
create temp table before_note as
  select pg_temp.events() as events, pg_temp.sessions() as sessions,
         (select to_jsonb(s) from public.character_sheets s where s.id = pg_temp.lyra()) as sheet,
         (select to_jsonb(p) from public.pages p join public.character_sheets s on s.page_id = p.id
          where s.id = pg_temp.lyra()) as page;

select pg_temp.as_gm();
select ok(public.save_sheet_gm_note(pg_temp.lyra(), null, 'CANARIO-titulo', 'CANARIO-texto') is not null, 'el GM escribe una nota');
select lives_ok($$ select public.save_sheet_gm_note(pg_temp.lyra(), pg_temp.note(), 'CANARIO-titulo', 'CANARIO-otro') $$, 'la cambia');
select is(public.get_sheet_gm_notes(pg_temp.lyra()) -> 0 ->> 'text', 'CANARIO-otro', 'y la lee');
select throws_ok($$ select public.save_sheet_gm_note(pg_temp.tork(), pg_temp.note(), 'x', '') $$, '42501', null, 'una nota no salta de ficha');

select pg_temp.as_admin();
select is((select row(b.events, b.sessions, b.sheet, b.page)::text from before_note b),
          (select row(pg_temp.events(), pg_temp.sessions(), to_jsonb(s), to_jsonb(p))::text
           from public.character_sheets s join public.pages p on p.id = s.page_id where s.id = pg_temp.lyra()),
          'escribirla no avisa, no abre sesión y no toca la ficha ni su página');

-- La dueña de la ficha: ni texto, ni título, ni contador, ni un error distinto
select pg_temp.as_ana();
select is(public.get_sheet_gm_notes(pg_temp.lyra()), '[]'::jsonb, 'la dueña lee una lista vacía');
select is(public.get_sheet_gm_notes(pg_temp.lyra()), public.get_sheet_gm_notes(gen_random_uuid()), 'la misma que la de una ficha que no existe');
select is(pg_temp.answer($$ select count(*) from public.sheet_gm_notes $$), '42501 permission denied for table sheet_gm_notes', 'la tabla no se puede ni contar');
select is(pg_temp.answer($$ select public.delete_sheet_gm_note(pg_temp.note()) $$),
          pg_temp.answer($$ select public.delete_sheet_gm_note(gen_random_uuid()) $$), 'borrar la que existe responde como borrar una inventada');
select is(pg_temp.answer($$ select public.save_sheet_gm_note(pg_temp.lyra(), pg_temp.note(), 'x', 'x') $$),
          pg_temp.answer($$ select public.save_sheet_gm_note(pg_temp.lyra(), gen_random_uuid(), 'x', 'x') $$), 'cambiar la que existe, como cambiar una inventada');
select is(pg_temp.answer($$ select public.save_sheet_gm_note(pg_temp.lyra(), null, '', '') $$),
          pg_temp.answer($$ select public.save_sheet_gm_note(gen_random_uuid(), null, 'x', 'x') $$), 'el permiso se mira antes que los datos');
select is((select count(*) from public.audit_log where table_name = 'sheet_gm_notes'), 0::bigint, 'la auditoría no la nombra');
select ok(public.get_sheet(pg_temp.lyra())::text not like '%CANARIO%', 'la ficha no la trae');
select throws_ok($$ select public.export_world_count('a0000000-0000-0000-0000-000000000000', 'sheet_gm_notes') $$, '42501', null, 'ni se cuenta por la exportación');

select pg_temp.as_bruno();
select is(public.get_sheet_gm_notes(pg_temp.lyra()), public.get_sheet_gm_notes(pg_temp.tork()), 'para un compañero, con notas y sin notas es igual');
select pg_temp.as_gm2();
select is(public.get_sheet_gm_notes(pg_temp.lyra()), '[]'::jsonb, 'el GM de otro mundo no las lee');
select throws_ok($$ select public.delete_sheet_gm_note(pg_temp.note()) $$, '42501', null, 'ni las borra');

select pg_temp.as_admin();
select set_config('role', 'anon', true);
select throws_ok($$ select public.get_sheet_gm_notes(gen_random_uuid()) $$, '42501', null, 'sin sesión no se ejecuta');

select pg_temp.as_gm();
select is(public.export_world_count('a0000000-0000-0000-0000-000000000000', 'sheet_gm_notes'), 1::bigint, 'el GM sí la exporta');
select lives_ok($$ select public.delete_sheet_gm_note(pg_temp.note()) $$, 'el GM la borra');

select * from finish();
rollback;
