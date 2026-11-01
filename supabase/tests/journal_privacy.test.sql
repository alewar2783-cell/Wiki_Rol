-- Tests pgTAP de F6.2: privacidad de las menciones del diario (DIA-02, DIA-03, DIA-04).
--
-- Los Lobos (Lyra de Ana, Tork de Bruno). Puerto Niebla la ven todos; El traidor solo el GM;
-- La deuda de Tork solo Tork.
begin;
select plan(28);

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
-- Un párrafo con un texto y menciones
create function pg_temp.para(p_text text, variadic p_mentions jsonb[] default '{}') returns jsonb language sql as $$
  select jsonb_build_object('rich', jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
    jsonb_build_object('type', 'paragraph', 'content',
      jsonb_build_array(jsonb_build_object('type', 'text', 'text', p_text))
      || coalesce((select jsonb_agg(m) from unnest(p_mentions) as m), '[]')))));
$$;
create function pg_temp.mention(p_page uuid) returns jsonb language sql as $$
  select jsonb_build_object('type', 'mention', 'attrs', jsonb_build_object('page_id', p_page));
$$;
create function pg_temp.insert_op(p_id uuid, p_content jsonb, p_parent uuid default null) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('op', 'insert', 'id', p_id, 'parent_id', p_parent,
    'type', 'paragraph', 'content', p_content, 'position', 'a0')));
$$;
create function pg_temp.seen(p_block uuid) returns boolean language sql as $$
  select exists (select 1 from public.get_page_blocks(pg_temp.entry('Día 1')) where id = p_block);
$$;
create function pg_temp.backlinks() returns int language sql as $$
  select count(*)::int from public.get_page_backlinks('9a000000-0000-0000-0000-000000000001');
$$;
-- Lo que el lector recibe de las menciones de un bloque
create function pg_temp.mentions_read(p_page uuid, p_block uuid) returns jsonb language sql as $$
  select jsonb_path_query_array(content, 'strict $.** ? (@.type == "mention").attrs')
  from public.get_page_blocks(p_page) where id = p_block;
$$;
create function pg_temp.stored(p_block uuid) returns uuid[] language sql security definer as $$
  select public.mentioned_page_ids(content) from public.blocks where id = p_block;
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
insert into public.pages (id, world_id, title, visibility, visible_to) values
  ('9a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Puerto Niebla', 'all', '{}'),
  ('9a000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'El traidor', 'gm', '{}'),
  ('9a000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', 'La deuda de Tork', 'custom',
   '{f2000000-0000-0000-0000-000000000000}');
-- Un bloque oculto del GM que menciona a El traidor (para los "???" ajenos)
insert into public.blocks (id, world_id, page_id, type, content, position, visibility) values
  ('b9000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', '9a000000-0000-0000-0000-000000000001',
   'paragraph', pg_temp.para('Secreto: ', pg_temp.mention('9a000000-0000-0000-0000-000000000002')), 'a0', 'gm');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.open_journal('f1000000-0000-0000-0000-000000000000');
select public.create_journal_entry('f1000000-0000-0000-0000-000000000000', 'Día 1');
select public.share_journal_entry(pg_temp.entry('Día 1'), array['f2000000-0000-0000-0000-000000000000'::uuid]);
select public.create_journal_entry('f1000000-0000-0000-0000-000000000000', 'Lo que callo');

-- ── Bloques privados en una sección compartida con Tork (DIA-02) ──────────────────
select lives_ok(format($$ select public.apply_block_ops(%L, %L) $$, pg_temp.entry('Día 1'),
  pg_temp.insert_op('b1000000-0000-0000-0000-000000000001',
    pg_temp.para('Llegamos a ', pg_temp.mention('9a000000-0000-0000-0000-000000000001')))
  || pg_temp.insert_op('b1000000-0000-0000-0000-000000000002',
    pg_temp.para('Creo que el capitán miente sobre ', pg_temp.mention('9a000000-0000-0000-0000-000000000001')))
  || '[{"op": "setVisibility", "id": "b1000000-0000-0000-0000-000000000002", "visibility": "private", "visible_to": []}]'::jsonb),
  'Ana escribe en su sección compartida un bloque compartido y otro privado');
select lives_ok(format($$ select public.apply_block_ops(%L, %L) $$, pg_temp.entry('Día 1'),
  pg_temp.insert_op('b1000000-0000-0000-0000-000000000003', pg_temp.para('Y lo sigo pensando.'),
                    'b1000000-0000-0000-0000-000000000002')),
  'y otro dentro del privado');
select throws_ok(format($$ select public.apply_block_ops(%L,
  '[{"op": "setVisibility", "id": "b1000000-0000-0000-0000-000000000001", "visibility": "gm", "visible_to": []}]') $$,
  pg_temp.entry('Día 1')), '42501', null, 'pero no puede ocultar un bloque «solo al GM»');
select throws_ok(format($$ select public.apply_block_ops(%L,
  '[{"op": "setVisibility", "id": "b1000000-0000-0000-0000-000000000001", "visibility": "custom",
     "visible_to": ["f2000000-0000-0000-0000-000000000000"]}]') $$,
  pg_temp.entry('Día 1')), '42501', null, 'ni revelarlo a un personaje');

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is(array[pg_temp.seen('b1000000-0000-0000-0000-000000000001'), pg_temp.seen('b1000000-0000-0000-0000-000000000002'),
                pg_temp.seen('b1000000-0000-0000-0000-000000000003')],
  array[true, false, false], 'Bruno lee el bloque compartido, pero no el privado ni lo que tiene dentro');
select is((select count(*)::int from public.blocks where page_id = pg_temp.entry('Día 1')), 1,
  'tampoco leyendo la tabla directamente');
select is((select visibility::text from public.get_page_blocks(pg_temp.entry('Día 1')) limit 1), null,
  'y no recibe la visibilidad de los bloques');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.get_page_blocks(pg_temp.entry('Día 1'))), 3, 'el GM lee los tres');
select is((select count(*)::int from public.get_page_blocks(pg_temp.entry('Día 1'), 'f2000000-0000-0000-0000-000000000000')), 1,
  '«Ver como» Tork, solo el compartido');
select throws_ok($$ select public.apply_block_ops('9a000000-0000-0000-0000-000000000001',
  '[{"op": "setVisibility", "id": "b9000000-0000-0000-0000-000000000001", "visibility": "private", "visible_to": []}]') $$,
  '23514', null, 'fuera del diario no hay bloques privados (ni para el GM)');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select string_agg(coalesce(visibility::text, '-'), ',' order by block_position, id)
           from public.get_page_blocks(pg_temp.entry('Día 1'))),
  'all,private,all', 'Ana sabe cuáles de sus bloques son privados');

-- ── Backlinks con privacidad dual (DIA-03) ────────────────────────────
select lives_ok(format($$ select public.apply_block_ops(%L, %L) $$, pg_temp.entry('Lo que callo'),
  pg_temp.insert_op('b1000000-0000-0000-0000-000000000004',
    pg_temp.para('En ', pg_temp.mention('9a000000-0000-0000-0000-000000000001'), pg_temp.mention('9a000000-0000-0000-0000-000000000001')))),
  'Ana menciona Puerto Niebla también en su entrada privada');
select is(pg_temp.backlinks(), 3, 'en Puerto Niebla, Ana ve los tres backlinks de su diario');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is((select string_agg(source_title, ',') from public.get_page_backlinks('9a000000-0000-0000-0000-000000000001')),
  'Día 1', 'Bruno solo el del bloque compartido');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(pg_temp.backlinks(), 3, 'el GM, los tres');

-- ── Solo se mencionan páginas que se ven (DIA-04) ─────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok(format($$ select public.apply_block_ops(%L, %L) $$, pg_temp.entry('Día 1'),
  pg_temp.insert_op('b1000000-0000-0000-0000-000000000005', pg_temp.para('', pg_temp.mention('9a000000-0000-0000-0000-000000000002')))),
  '42501', 'Solo puedes mencionar páginas que ves', 'Ana no puede mencionar una página oculta aunque sepa su id');
select throws_ok(format($$ select public.apply_block_ops(%L, %L) $$, pg_temp.entry('Día 1'),
  pg_temp.insert_op('b1000000-0000-0000-0000-000000000005', pg_temp.para('', pg_temp.mention('9a000000-0000-0000-0000-000000000003')))),
  '42501', 'Solo puedes mencionar páginas que ves', 'ni una que solo conoce Tork');
select throws_ok(format($$ select public.apply_block_ops(%L, %L) $$, pg_temp.entry('Día 1'),
  pg_temp.insert_op('b1000000-0000-0000-0000-000000000005', pg_temp.para('', pg_temp.mention('9a000000-0000-0000-0000-0000000000ff')))),
  '42501', 'Solo puedes mencionar páginas que ves', 'y una que no existe da el mismo error (no delata nada)');

-- ── Un "???" no se pierde al guardar ──────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.pages set visibility = 'gm' where id = '9a000000-0000-0000-0000-000000000001';
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
create temp table read_back as
  select id, content from public.get_page_blocks(pg_temp.entry('Lo que callo'));
grant select on read_back to authenticated;
select is((select count(*)::int from jsonb_path_query((select content from read_back), 'strict $.** ? (@.type == "mention")') as m
           where m -> 'attrs' ->> 'hidden' = 'true' and m -> 'attrs' ->> 'ref' like 'b1000000-0000-0000-0000-000000000004:%'), 2,
  'el GM oculta Puerto Niebla: Ana recibe dos «???» con su ref');
select ok((select content::text from read_back) not like '%9a000000-0000-0000-0000-000000000001%'
          and (select content::text from read_back) not like '%Puerto Niebla%',
  'sin el id ni el título de la página');
select isnt((select jsonb_path_query_array(content, 'strict $.** ? (@.type == "mention").attrs.ref') -> 0 from read_back),
            (select jsonb_path_query_array(content, 'strict $.** ? (@.type == "mention").attrs.ref') -> 1 from read_back),
  'y los dos «???» no se delatan como la misma página');
select lives_ok(format($$ select public.apply_block_ops(%L, %L) $$, pg_temp.entry('Lo que callo'),
  jsonb_build_array(jsonb_build_object('op', 'update', 'id', 'b1000000-0000-0000-0000-000000000004',
    'content', jsonb_set((select content from read_back), '{rich,content,0,content,0,text}', '"Ya no estoy en "')))),
  'Ana sigue escribiendo en ese bloque');
select is(pg_temp.stored('b1000000-0000-0000-0000-000000000004'), array['9a000000-0000-0000-0000-000000000001'::uuid],
  'y la mención sigue apuntando a Puerto Niebla');
select lives_ok(format($$ select public.apply_block_ops(%L, %L) $$, pg_temp.entry('Lo que callo'),
  pg_temp.insert_op('b1000000-0000-0000-0000-000000000006',
    pg_temp.para('Partido: ', (select jsonb_path_query_first(content, 'strict $.** ? (@.type == "mention")') from read_back),
      '{"type": "mention", "attrs": {"hidden": true, "ref": "b1000000-0000-0000-0000-000000000004:00000000000000000000000000000000"}}'))),
  'Ana parte el bloque (el «???» pasa a uno nuevo) junto a un ref inventado');
select is(pg_temp.stored('b1000000-0000-0000-0000-000000000006'), array['9a000000-0000-0000-0000-000000000001'::uuid],
  'el «???» movido se conserva y el inventado desaparece');
-- Un ref auténtico, pero de un bloque oculto del GM (Ana no lo ve)
select pg_temp.as_admin();
create temp table gm_ref as select public.mention_ref('b9000000-0000-0000-0000-000000000001',
  '9a000000-0000-0000-0000-000000000002', 1) as ref; -- (F6.5: firma "página" o "página#bloque")
grant select on gm_ref to authenticated;
select set_config('request.jwt.claims', '{"sub": "11111111-1111-1111-1111-111111111111"}', true); -- el GM, con permisos de admin
select is(public.mention_ref_target((select ref from gm_ref), 'a0000000-0000-0000-0000-000000000000'),
  '9a000000-0000-0000-0000-000000000002', '(control: el ref de ese bloque del GM es válido)');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok(format($$ select public.apply_block_ops(%L, %L) $$, pg_temp.entry('Lo que callo'),
  pg_temp.insert_op('b1000000-0000-0000-0000-000000000007',
    pg_temp.para('Robado: ', jsonb_build_object('type', 'mention', 'attrs',
      jsonb_build_object('hidden', true, 'ref', (select ref from gm_ref)))))),
  'Ana pega un ref de un bloque que no ve');
select is(pg_temp.stored('b1000000-0000-0000-0000-000000000007'), '{}'::uuid[],
  'y no se traduce: no puede enlazar a El traidor');

select * from finish();
rollback;
