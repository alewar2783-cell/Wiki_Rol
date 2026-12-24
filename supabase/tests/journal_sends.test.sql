-- Tests pgTAP de lo escrito en el diario sin internet (T6b, receive_journal_send): repetir un envío no duplica nada, un choque
-- deja los dos textos, todo lo agregado nace privado y nadie escribe en el diario de otro.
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
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.entry(p_title text) returns uuid language sql security definer as $$
  select id from public.pages where title = p_title and deleted_at is null
    and world_id = 'a0000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.rich(p_text text) returns jsonb language sql as $$
  select jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
    jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
      jsonb_build_object('type', 'text', 'text', p_text)))));
$$;
create function pg_temp.lines(variadic p_texts text[]) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('type', 'paragraph', 'rich', pg_temp.rich(x)) order by n)
  from unnest(p_texts) with ordinality as t(x, n);
$$;
-- (un jugador no puede leer todas las columnas de pages)
create function pg_temp.page_info(p_page uuid) returns text language sql security definer as $$
  select visibility || ':' || round(extract(epoch from now() - created_at) / 3600) from public.pages where id = p_page;
$$;
-- Los textos de un capítulo, en orden y con su visibilidad (como administrador)
create function pg_temp.texts(p_page uuid) returns text[] language sql security definer as $$
  select coalesce(array_agg(b.visibility || ':' || (
           select string_agg(x #>> '{}', '|') from jsonb_path_query(b.content, 'strict $.**.text', '{}', true) as x)
         order by b.position, b.id), '{}')
  from public.blocks b where b.page_id = p_page and b.deleted_at is null and b.parent_block_id is null;
$$;
create function pg_temp.version_of(p_block uuid) returns timestamptz language sql security definer as $$
  select updated_at from public.blocks where id = p_block;
$$;
create function pg_temp.send(
  p_n int, p_blocks jsonb, p_page uuid default null, p_block uuid default null,
  p_seen timestamptz default null, p_at timestamptz default now(),
  p_part uuid default 'f1000000-0000-0000-0000-000000000000'
) returns jsonb language sql as $$
  select public.receive_journal_send(('50000000-0000-4000-8000-' || lpad(p_n::text, 12, '0'))::uuid,
    p_part, p_at, 'Notas del 23', 'Escrito sin conexión, 23/12 21:40', p_blocks, p_page, p_block, p_seen);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');

-- El capítulo 1 de Ana es de hace dos días y está compartido con Bruno
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.open_journal('f1000000-0000-0000-0000-000000000000');
select public.create_journal_entry('f1000000-0000-0000-0000-000000000000', 'Capítulo 1');
select public.share_journal_entry(pg_temp.entry('Capítulo 1'), array['f2000000-0000-0000-0000-000000000000']::uuid[]);
insert into public.blocks (id, world_id, page_id, type, content, position) values
  ('b1000000-0000-4000-8000-000000000001', 'a0000000-0000-0000-0000-000000000000', pg_temp.entry('Capítulo 1'),
   'todo_item', jsonb_build_object('rich', pg_temp.rich('uno'), 'checked', true), 'a0'),
  ('b1000000-0000-4000-8000-000000000002', 'a0000000-0000-0000-0000-000000000000', pg_temp.entry('Capítulo 1'),
   'paragraph', jsonb_build_object('rich', pg_temp.rich('dos')), 'a0V');
select pg_temp.as_admin();
update public.pages set created_at = now() - interval '2 days' where title in ('Capítulo 1');
update public.pages set created_at = now() - interval '3 days'
  where journal_participation_id = 'f1000000-0000-0000-0000-000000000000' and kind = 'folder';

-- ── Quién puede ──────────────────────────────────────────────────────
select is(has_table_privilege('authenticated', 'public.journal_sends', 'select, insert, update, delete'), false,
  'nadie toca la tabla de envíos directamente');
select is(has_function_privilege('anon', 'public.receive_journal_send(uuid, uuid, timestamptz, text, text, jsonb, uuid, uuid, timestamptz)', 'execute'),
  false, 'sin sesión no se envía nada');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select pg_temp.send(1, pg_temp.lines('x')) $$, '42501', null, 'no se escribe con el personaje de otro');
select throws_ok($$ select pg_temp.send(1, pg_temp.lines('x'), p_part => gen_random_uuid()) $$, '42501', null,
  'y uno que no existe responde igual');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select pg_temp.send(1, pg_temp.lines('x')) $$, '42501', null, 'el GM tampoco escribe diarios ajenos');

-- ── Seguir un capítulo ───────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok($$ select pg_temp.send(1, pg_temp.lines('tres', 'cuatro'), pg_temp.entry('Capítulo 1')) $$, 'sigue su capítulo');
select is(pg_temp.texts(pg_temp.entry('Capítulo 1')), array['all:uno', 'all:dos', 'private:tres', 'private:cuatro'],
  'al final, en orden y privado aunque el capítulo esté compartido');
select is(pg_temp.send(1, pg_temp.lines('tres', 'cuatro'), pg_temp.entry('Capítulo 1')) ->> 'page_id',
  pg_temp.entry('Capítulo 1')::text, 'repetir el envío responde lo mismo');
select is(cardinality(pg_temp.texts(pg_temp.entry('Capítulo 1'))), 4, 'y no duplica nada');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is((select count(*)::int from public.get_page_blocks(pg_temp.entry('Capítulo 1'))), 2,
  'el compañero solo ve lo que ya veía');

-- ── Cambiar un párrafo ───────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((pg_temp.send(2, pg_temp.lines('uno bis'), pg_temp.entry('Capítulo 1'), 'b1000000-0000-4000-8000-000000000001',
    pg_temp.version_of('b1000000-0000-4000-8000-000000000001')) ->> 'clash')::boolean, false, 'si en la web sigue igual, se cambia');
select is((select type || ':' || (content ->> 'checked') || ':' || (content #>> '{rich,content,0,content,0,text}')
           from public.blocks where id = 'b1000000-0000-4000-8000-000000000001'), 'todo_item:true:uno bis',
  'sin perder su tipo ni si estaba tildado');
select is((pg_temp.send(3, pg_temp.lines('uno del celular'), pg_temp.entry('Capítulo 1'), 'b1000000-0000-4000-8000-000000000001',
    '2026-01-01T00:00:00Z') ->> 'clash')::boolean, true, 'si en la web es otro, hay un choque');
select is((pg_temp.texts(pg_temp.entry('Capítulo 1')))[1:3],
  array['all:uno bis', 'private:Escrito sin conexión, 23/12 21:40|uno del celular', 'all:dos'],
  'y quedan los dos: el de la web y debajo el del celular, con su marca y privado');
select is((pg_temp.send(4, pg_temp.lines('uno bis'), pg_temp.entry('Capítulo 1'), 'b1000000-0000-4000-8000-000000000001',
    '2026-01-01T00:00:00Z') ->> 'clash')::boolean, false, 'si en la web ya dice lo mismo, no agrega nada');
select is(cardinality(pg_temp.texts(pg_temp.entry('Capítulo 1'))), 5, '(sigue habiendo cinco)');
update public.blocks set deleted_at = now() where id = 'b1000000-0000-4000-8000-000000000002';
select pg_temp.send(5, pg_temp.lines('dos del celular'), pg_temp.entry('Capítulo 1'), 'b1000000-0000-4000-8000-000000000002', now());
select is((pg_temp.texts(pg_temp.entry('Capítulo 1')))[3], 'private:Escrito sin conexión, 23/12 21:40|dos del celular',
  'un párrafo borrado en la web: el texto queda en su lugar');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select public.open_journal('f2000000-0000-0000-0000-000000000000');
select pg_temp.send(1, pg_temp.lines('intruso'), pg_temp.entry('Capítulo 1'), 'b1000000-0000-4000-8000-000000000001',
  pg_temp.version_of('b1000000-0000-4000-8000-000000000001'), p_part => 'f2000000-0000-0000-0000-000000000000');
select is(cardinality(pg_temp.texts(pg_temp.entry('Capítulo 1'))), 5, 'pedir el capítulo o el párrafo de otro no lo toca');
select is(pg_temp.texts((select id from public.pages where title = 'Notas del 23'
    and journal_participation_id = 'f2000000-0000-0000-0000-000000000000')),
  array['private:Escrito sin conexión, 23/12 21:40|intruso'], 'va a uno suyo (y el mismo id en otra cuenta no choca)');

-- ── Notas nuevas: el capítulo de cuando se escribió ──────────────────
select pg_temp.as_admin();
update public.pages set title = 'De Tork' where title = 'Notas del 23';
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.send(6, pg_temp.lines('esa noche'), p_at => now() - interval '40 hours') ->> 'page_id',
  pg_temp.entry('Capítulo 1')::text, 'una nota de esa noche va a ese capítulo');
select is((pg_temp.texts(pg_temp.entry('Capítulo 1')))[6], 'private:esa noche', 'privada, aunque esté compartido');
select isnt(pg_temp.send(7, pg_temp.lines('ayer'), p_at => now() - interval '20 hours') ->> 'page_id',
  pg_temp.entry('Capítulo 1')::text, 'una de otro día abre un capítulo');
select is(pg_temp.page_info(pg_temp.entry('Notas del 23')), 'private:20', 'privado y con la fecha de cuando se escribió');
select is(pg_temp.send(8, pg_temp.lines('ayer, más tarde'), p_at => now() - interval '19 hours') ->> 'page_id',
  pg_temp.entry('Notas del 23')::text, 'la siguiente de ese día va al mismo');
select is(pg_temp.texts(pg_temp.entry('Notas del 23')), array['private:ayer', 'private:ayer, más tarde'], 'en orden');

-- ── El capítulo se borró mientras tanto ──────────────────────────────
select pg_temp.as_admin();
create temp table gone as select pg_temp.entry('Capítulo 1') as id, pg_temp.entry('Notas del 23') as other;
grant select on gone to authenticated;
update public.pages set deleted_at = now() where id = (select id from gone);
update public.pages set title = 'Ayer' where id = (select other from gone);
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select pg_temp.send(9, pg_temp.lines('sigue'), (select id from gone));
select pg_temp.send(10, pg_temp.lines('y sigue'), (select id from gone));
select is(pg_temp.texts(pg_temp.entry('Notas del 23')), array['private:sigue', 'private:y sigue'],
  'va a uno nuevo, y lo que sigue, al mismo');
select is(pg_temp.page_info(pg_temp.entry('Notas del 23')), 'private:0', 'que es privado');

-- ── Lo que no se acepta ──────────────────────────────────────────────
select throws_ok($$ select pg_temp.send(11, jsonb_build_array(jsonb_build_object('type', 'image', 'rich', pg_temp.rich('x')))) $$,
  '22023', null, 'solo texto, títulos y listas');
select throws_ok($$ select pg_temp.send(11, jsonb_build_array(jsonb_build_object('type', 'paragraph', 'rich',
    '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"mention","attrs":{"page_id":"b1000000-0000-4000-8000-000000000001"}}]}]}'::jsonb))) $$,
  '22023', null, 'ni menciones');
select throws_ok($$ select pg_temp.send(11, '[]') $$, '22023', null, 'ni un envío vacío');
select throws_ok($$ select pg_temp.send(11, null) $$, '22023', null, 'ni nada');

select * from finish();
rollback;
