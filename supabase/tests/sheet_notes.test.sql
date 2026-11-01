-- Tests pgTAP de las notas de la ficha: la dueña escribe en la página de su ficha, y nadie más.
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno), cada uno con su ficha.
begin;
select plan(11);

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
create function pg_temp.sheet_page(p_participation uuid) returns uuid language sql security definer as $$
  select page_id from public.character_sheets where participation_id = p_participation;
$$;
create function pg_temp.visible_blocks(p_participation uuid) returns bigint language sql as $$
  select count(*) from public.blocks where page_id = pg_temp.sheet_page(p_participation);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-notes', '11111111-1111-1111-1111-111111111111');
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

-- Ana en su ficha
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok(format($$ select public.apply_block_ops(%L, '[{"op": "insert", "id": "b1000000-0000-0000-0000-000000000001",
  "type": "paragraph", "content": {"text": "Debo plata en Puerto Niebla."}, "position": "a0"}]') $$,
  pg_temp.sheet_page('f1000000-0000-0000-0000-000000000000')),
  'la dueña escribe una nota en su ficha');
select lives_ok(format($$ select public.apply_block_ops(%L, '[{"op": "update", "id": "b1000000-0000-0000-0000-000000000001",
  "content": {"text": "Ya pagué."}}]') $$, pg_temp.sheet_page('f1000000-0000-0000-0000-000000000000')),
  'y la cambia');
select throws_ok(format($$ select public.apply_block_ops(%L, '[{"op": "setVisibility", "id": "b1000000-0000-0000-0000-000000000001",
  "visibility": "gm", "visible_to": []}]') $$, pg_temp.sheet_page('f1000000-0000-0000-0000-000000000000')),
  '42501', null, 'no puede dejar un bloque «solo al GM»');
select throws_ok(format($$ select public.apply_block_ops(%L, '[{"op": "insert", "id": "b1000000-0000-0000-0000-000000000002",
  "type": "paragraph", "content": {}, "position": "a0"}]') $$, pg_temp.sheet_page('f2000000-0000-0000-0000-000000000000')),
  'P0002', null, 'no escribe en la ficha de otro');

-- Bruno, compañero de partida
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok(format($$ select public.apply_block_ops(%L, '[{"op": "insert", "id": "b1000000-0000-0000-0000-000000000003",
  "type": "paragraph", "content": {}, "position": "a1"}]') $$, pg_temp.sheet_page('f1000000-0000-0000-0000-000000000000')),
  'P0002', null, 'Bruno no escribe en la ficha de Lyra');
select is(pg_temp.visible_blocks('f1000000-0000-0000-0000-000000000000'), 0::bigint, 'ni lee sus notas');

-- El GM deja algo oculto en la ficha de Lyra
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok(format($$ select public.apply_block_ops(%L, '[
  {"op": "insert", "id": "b1000000-0000-0000-0000-000000000004", "type": "paragraph",
   "content": {"text": "CANARIO-7d2e-notas"}, "position": "a2"},
  {"op": "setVisibility", "id": "b1000000-0000-0000-0000-000000000004", "visibility": "gm", "visible_to": []}]') $$,
  pg_temp.sheet_page('f1000000-0000-0000-0000-000000000000')),
  'el GM escribe un bloque oculto en la ficha');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.visible_blocks('f1000000-0000-0000-0000-000000000000'), 1::bigint, 'la dueña lee lo suyo, no lo oculto');
update public.blocks set content = '{"text": "pisado"}' where id = 'b1000000-0000-0000-0000-000000000004';
select pg_temp.as_admin();
select is((select content ->> 'text' from public.blocks where id = 'b1000000-0000-0000-0000-000000000004'),
  'CANARIO-7d2e-notas', 'y no puede pisar lo oculto aunque sepa su id');

-- Con la ficha en la papelera deja de poder escribir
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select ok(public.is_my_sheet_page(pg_temp.sheet_page('f1000000-0000-0000-0000-000000000000')), 'es su ficha');
select pg_temp.as_admin();
update public.pages set deleted_at = now() where id = pg_temp.sheet_page('f1000000-0000-0000-0000-000000000000');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select ok(not public.is_my_sheet_page(pg_temp.sheet_page('f1000000-0000-0000-0000-000000000000')), 'en la papelera, ya no');

select * from finish();
rollback;
