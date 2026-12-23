-- Tests pgTAP del diario por capítulos: mover un día (move_journal_day) conserva ids, hijos,
-- privacidad y menciones, solo lo hace su autor y el editor viejo no puede revivir lo movido.
begin;
select plan(16);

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
  select id from public.pages where title = p_title and world_id = 'a0000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.paragraph(p_text text) returns jsonb language sql as $$
  select jsonb_build_object('rich', jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
    jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
      jsonb_build_object('type', 'text', 'text', p_text))))));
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
update public.world_members set active_participation_id = 'f1000000-0000-0000-0000-000000000000'
  where user_id = '22222222-2222-2222-2222-222222222222';
update public.world_members set active_participation_id = 'f2000000-0000-0000-0000-000000000000'
  where user_id = '33333333-3333-3333-3333-333333333333';

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select public.open_journal('f2000000-0000-0000-0000-000000000000');
select public.create_journal_entry('f2000000-0000-0000-0000-000000000000', 'De Tork');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.open_journal('f1000000-0000-0000-0000-000000000000');
select public.create_journal_entry('f1000000-0000-0000-0000-000000000000', 'Capítulo 1');
select public.create_journal_entry('f1000000-0000-0000-0000-000000000000', 'Día 2');
select public.share_journal_entry(pg_temp.entry('Capítulo 1'), array['f2000000-0000-0000-0000-000000000000']::uuid[]);

-- «Día 2»: un párrafo y otro privado; en el capítulo, un párrafo que menciona al primero
insert into public.blocks (id, world_id, page_id, type, content, position) values
  ('b1000000-0000-4000-8000-000000000001', 'a0000000-0000-0000-0000-000000000000', pg_temp.entry('Día 2'), 'paragraph', pg_temp.paragraph('Llegamos'), 'a0');
insert into public.blocks (id, world_id, page_id, type, content, position, visibility) values
  ('b1000000-0000-4000-8000-000000000002', 'a0000000-0000-0000-0000-000000000000', pg_temp.entry('Día 2'), 'paragraph', pg_temp.paragraph('Solo mío'), 'a1', 'private');
insert into public.blocks (id, world_id, page_id, type, content, position) values
  ('b1000000-0000-4000-8000-000000000003', 'a0000000-0000-0000-0000-000000000000', pg_temp.entry('Capítulo 1'), 'paragraph',
   jsonb_build_object('rich', jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
     jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
       jsonb_build_object('type', 'mention', 'attrs', jsonb_build_object(
         'page_id', pg_temp.entry('Día 2'), 'block_id', 'b1000000-0000-4000-8000-000000000001'))))))), 'a0');

-- ── Solo su autor ────────────────────────────────────────────────────
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select public.move_journal_day(pg_temp.entry('Día 2'),
    array['b1000000-0000-4000-8000-000000000001']::uuid[], array['a5'], pg_temp.entry('Capítulo 1')) $$,
  '42501', null, 'un compañero no mueve días ajenos');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.move_journal_day(pg_temp.entry('Día 2'),
    array['b1000000-0000-4000-8000-000000000001']::uuid[], array['a5'], pg_temp.entry('Capítulo 1')) $$,
  '42501', null, 'el GM tampoco (no es su diario)');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.move_journal_day(pg_temp.entry('Día 2'),
    array['b1000000-0000-4000-8000-000000000001']::uuid[], array['a5'], pg_temp.entry('De Tork')) $$,
  '42501', null, 'ni se manda al diario de otro');

-- ── Una sección suelta pasa a ser un día del capítulo ────────────────
select lives_ok($$ select public.move_journal_day(pg_temp.entry('Día 2'),
    array['b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002']::uuid[],
    array['a0', 'a1'], pg_temp.entry('Capítulo 1'), 'Día 2', 'a5', null, true) $$,
  'Ana mueve su día');
select pg_temp.as_admin();
select is((select count(*)::int from public.blocks b join public.blocks t on t.id = b.parent_block_id
           where t.type = 'toggle' and t.page_id = pg_temp.entry('Capítulo 1')
             and b.id in ('b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002')),
  2, 'con sus ids, dentro de un desplegable del capítulo');
select is((select eff_visibility::text from public.blocks where id = 'b1000000-0000-4000-8000-000000000001'),
  'custom', 'lo normal pasa a verlo quien ve el capítulo');
select is((select eff_visibility::text from public.blocks where id = 'b1000000-0000-4000-8000-000000000002'),
  'private', 'lo privado sigue privado');
select isnt((select deleted_at from public.pages where title = 'Día 2'), null,
  'la sección vacía va a la papelera');
select is((select content #>> '{rich,content,0,content,0,attrs,page_id}' from public.blocks
           where id = 'b1000000-0000-4000-8000-000000000003'),
  pg_temp.entry('Capítulo 1')::text, 'la mención al bloque movido lo sigue');

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is((select count(*)::int from public.get_page_blocks(pg_temp.entry('Capítulo 1'))
           where id = 'b1000000-0000-4000-8000-000000000001'), 1, 'Bruno lee el día compartido');
select is((select count(*)::int from public.get_page_blocks(pg_temp.entry('Capítulo 1'))
           where id = 'b1000000-0000-4000-8000-000000000002'), 0, 'y no lo privado');

-- ── Un editor que seguía abierto no revive nada ──────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.create_journal_entry('f1000000-0000-0000-0000-000000000000', 'Vieja');
select throws_ok($$ select public.apply_block_ops(pg_temp.entry('Vieja'),
    '[{"op":"restore","id":"b1000000-0000-4000-8000-000000000001","type":"paragraph","content":{},"position":"a0"}]') $$,
  'P0002', null, 'restaurar en la página vieja falla');
select throws_ok($$ select public.move_journal_day(pg_temp.entry('Vieja'),
    array['b1000000-0000-4000-8000-000000000001']::uuid[], array['a0'], pg_temp.entry('Capítulo 1')) $$,
  'P0002', null, 'y lo que ya no está no se mueve dos veces');

-- ── Sacar del capítulo: sección propia y privada ─────────────────────
select lives_ok($$ select public.move_journal_day(pg_temp.entry('Capítulo 1'),
    array[(select id from public.blocks where type = 'toggle' and page_id = pg_temp.entry('Capítulo 1'))],
    array['a0'], null, null, null, 'Día 2 de vuelta') $$,
  'Ana saca el día');
select pg_temp.as_admin();
select is((select visibility::text from public.pages where id = pg_temp.entry('Día 2 de vuelta')),
  'private', 'la sección nueva es privada');
select is((select eff_visibility::text from public.blocks where id = 'b1000000-0000-4000-8000-000000000001'),
  'private', 'y sus bloques también');

select * from finish();
rollback;
