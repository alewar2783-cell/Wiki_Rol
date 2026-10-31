-- Tests pgTAP de F6.5: menciones a bloques y pedir información desde un "???" (NAV-09, REQ-01c,
-- REQ-04, REQ-08).
--
-- Los Lobos (Lyra de Ana, Tork de Bruno). «Aldric» la ven todos: su «Trasfondo» se ve y su
-- «Secreto» no. «El traidor» solo la ve el GM.
begin;
select plan(20);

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
create function pg_temp.para(p_text text, p_mention jsonb default null) returns jsonb language sql as $$
  select jsonb_build_object('rich', jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
    jsonb_build_object('type', 'paragraph', 'content',
      jsonb_build_array(jsonb_build_object('type', 'text', 'text', p_text))
      || case when p_mention is null then '[]'::jsonb else jsonb_build_array(p_mention) end))));
$$;
create function pg_temp.mention(p_page uuid, p_block uuid default null) returns jsonb language sql as $$
  select jsonb_build_object('type', 'mention', 'attrs',
    jsonb_strip_nulls(jsonb_build_object('page_id', p_page, 'block_id', p_block)));
$$;
create function pg_temp.entry() returns uuid language sql security definer as $$
  select id from public.pages where title = 'Día 1';
$$;
-- La mención (attrs) de un bloque tal como le llega a quien lee
create function pg_temp.read(p_page uuid, p_block uuid) returns jsonb language sql as $$
  select jsonb_path_query_first(content, 'strict $.** ? (@.type == "mention").attrs')
  from public.get_page_blocks(p_page) where id = p_block;
$$;
create function pg_temp.stored(p_block uuid) returns jsonb language sql security definer as $$
  select jsonb_path_query_first(content, 'strict $.** ? (@.type == "mention").attrs') from public.blocks where id = p_block;
$$;
create function pg_temp.req(p_message text) returns uuid language sql security definer as $$
  select id from public.knowledge_requests where message = p_message;
$$;
create function pg_temp.insert(p_id uuid, p_content jsonb) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('op', 'insert', 'id', p_id, 'type', 'paragraph',
    'content', p_content, 'position', 'a0'));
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
insert into public.pages (id, world_id, title, visibility) values
  ('9a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Aldric', 'all'),
  ('9a000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'El traidor', 'gm');
insert into public.blocks (id, world_id, page_id, type, content, position, visibility) values
  ('b1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000001', 'heading_2', pg_temp.para('Trasfondo'), 'a0', 'all'),
  ('b1000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000001', 'heading_2', pg_temp.para('Secreto de Aldric'), 'a1', 'gm'),
  -- un párrafo que todos ven, con una mención al bloque oculto y otro a la página oculta
  ('b1000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000001', 'paragraph',
   pg_temp.para('Ver ', pg_temp.mention('9a000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000002')), 'a2', 'all'),
  ('b1000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000001', 'paragraph',
   pg_temp.para('Habla con ', pg_temp.mention('9a000000-0000-0000-0000-000000000002')), 'a3', 'all');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.open_journal('f1000000-0000-0000-0000-000000000000');
select public.create_journal_entry('f1000000-0000-0000-0000-000000000000', 'Día 1', true);

-- ── Menciones a bloques (NAV-09) ──────────────────────────────────────
select lives_ok(format($$ select public.apply_block_ops(%L, %L) $$, pg_temp.entry(),
  pg_temp.insert('b2000000-0000-0000-0000-000000000001',
    pg_temp.para('Leí ', pg_temp.mention('9a000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000001')))),
  'Ana menciona un bloque que ve: @Aldric › Trasfondo');
select is(pg_temp.stored('b2000000-0000-0000-0000-000000000001'),
  '{"page_id": "9a000000-0000-0000-0000-000000000001", "block_id": "b1000000-0000-0000-0000-000000000001"}'::jsonb,
  'se guardan solo los dos ids');
select is(pg_temp.read(pg_temp.entry(), 'b2000000-0000-0000-0000-000000000001') - 'page_id' - 'block_id',
  '{"title": "Aldric", "block_label": "Trasfondo"}'::jsonb, 'y se lee con el título de la página y el texto del bloque');
select throws_ok(format($$ select public.apply_block_ops(%L, %L) $$, pg_temp.entry(),
  pg_temp.insert('b2000000-0000-0000-0000-000000000002',
    pg_temp.para('', pg_temp.mention('9a000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000002')))),
  '42501', 'Solo puedes mencionar páginas que ves', 'pero no un bloque oculto de una página que ve (DIA-04)');
select ok((pg_temp.read('9a000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000003') ->> 'hidden')::boolean
          and pg_temp.read('9a000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000003') - 'hidden' - 'ref' = '{}',
  'una mención a un bloque que no ve es «???», sin página ni bloque (S-02)');
select is((select string_agg(label, ',') from public.find_page_blocks('9a000000-0000-0000-0000-000000000001', '')),
  'Trasfondo,Ver ???,Habla con ???', 'el selector solo ofrece los bloques que ve (los títulos primero)');
select is((select count(*)::int from public.find_page_blocks('9a000000-0000-0000-0000-000000000001', 'secreto')), 0,
  'y buscar el oculto no da nada');
select is((select count(*)::int from public.find_page_blocks('9a000000-0000-0000-0000-000000000002', '')), 0,
  'ni los de una página que no ve');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(pg_temp.read('9a000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000003') ->> 'block_label',
  'Secreto de Aldric', 'el GM sí ve adónde apunta');

-- Si el GM oculta el bloque mencionado, la mención de Ana sigue ahí al guardar
update public.blocks set visibility = 'gm' where id = 'b1000000-0000-0000-0000-000000000001';
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
create temp table read_back as select content from public.get_page_blocks(pg_temp.entry())
  where id = 'b2000000-0000-0000-0000-000000000001';
grant select on read_back to authenticated;
select ok((select content::text not like '%b1000000-0000-0000-0000-000000000001%' and content::text not like '%Trasfondo%' from read_back),
  'el GM oculta el «Trasfondo»: Ana recibe «???» sin ids ni texto');
select lives_ok(format($$ select public.apply_block_ops(%L, %L) $$, pg_temp.entry(),
  jsonb_build_array(jsonb_build_object('op', 'update', 'id', 'b2000000-0000-0000-0000-000000000001',
    'content', jsonb_set((select content from read_back), '{rich,content,0,content,0,text}', '"Releí "')))),
  'Ana sigue escribiendo en ese bloque');
select is(pg_temp.stored('b2000000-0000-0000-0000-000000000001') ->> 'block_id', 'b1000000-0000-0000-0000-000000000001',
  'y la mención sigue apuntando al mismo bloque');

-- ── Pedir información desde un "???" (REQ-01c) ────────────────────────
create temp table refs as
  select id, jsonb_path_query_first(content, 'strict $.** ? (@.type == "mention").attrs.ref') #>> '{}' as ref
  from public.get_page_blocks('9a000000-0000-0000-0000-000000000001')
  where id in ('b1000000-0000-0000-0000-000000000003', 'b1000000-0000-0000-0000-000000000004');
grant select on refs to authenticated;
select lives_ok($$ select public.create_knowledge_request_from_mention(
  (select ref from refs where id = 'b1000000-0000-0000-0000-000000000004'), 'Lo nombraron en la taberna') $$,
  'Ana pide información sobre el «???» de «Habla con ???»');
select lives_ok($$ select public.create_knowledge_request_from_mention(
  (select ref from refs where id = 'b1000000-0000-0000-0000-000000000003'), 'Quiero saber más') $$,
  'y sobre el del bloque oculto');
select lives_ok($$ select public.create_knowledge_request_from_mention(
  (select ref from refs where id = 'b1000000-0000-0000-0000-000000000004'), 'Otra vez') $$,
  'pedir dos veces el mismo «???» no avisa de nada (no delata si dos «???» son lo mismo)');
select throws_ok($$ select public.create_knowledge_request_from_mention(
  'b1000000-0000-0000-0000-000000000004:00000000000000000000000000000000', 'x') $$,
  'P0002', 'mention not found', 'una firma inventada da «no encontrado»');
select is((select string_agg(coalesce(page_title, '???') || '|' || coalesce(page_id::text, '-') || '|' || source_snippet, ' / ' order by message)
           from public.my_knowledge_requests('a0000000-0000-0000-0000-000000000000') where message <> 'Otra vez'),
  '???|-|Habla con ??? / ???|-|Ver ???',
  'en «Mis solicitudes» ve «???» y la frase donde estaba, nunca el título ni el id (REQ-04)');

-- ── El GM ve el enlace real y desde dónde se pidió (REQ-08) ────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select page_title from public.gm_knowledge_requests('a0000000-0000-0000-0000-000000000000')
           where message = 'Lo nombraron en la taberna'), 'El traidor', 'el GM ve la página real');
select is(public.knowledge_request_source(pg_temp.req('Lo nombraron en la taberna')) ->> 'text', 'Habla con El traidor',
  'y el bloque desde donde se pidió, con la mención resuelta');
select is(public.knowledge_request_review(pg_temp.req('Quiero saber más')) -> 'request' ->> 'target_block_id',
  'b1000000-0000-0000-0000-000000000002', 'si la mención era a un bloque, la revisión lo señala');

select * from finish();
rollback;
