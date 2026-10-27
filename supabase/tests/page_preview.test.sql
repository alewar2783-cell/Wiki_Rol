-- Tests pgTAP de F3.3: tarjeta de vista previa (get_page_preview).
-- Página "Aldric" (todos) con un párrafo oculto arriba y uno para todos debajo que menciona a
-- "Secreta" (solo GM). Ana juega con Lyra.
begin;
select plan(8);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.rich(p_nodes jsonb) returns jsonb language sql as $$
  select jsonb_build_object('rich', jsonb_build_object('type', 'doc', 'content',
    jsonb_build_array(jsonb_build_object('type', 'paragraph', 'content', p_nodes))));
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id)
  values ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');
insert into public.campaigns (id, world_id, name)
  values ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name)
  values ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id)
  values ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222');
insert into public.participations (id, world_id, playthrough_id, character_id)
  values ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into public.pages (id, world_id, parent_id, title, kind, visibility) values
  ('b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', null, 'Carpeta oculta', 'folder', 'gm'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', null, 'Secreta', 'page', 'gm');
insert into public.pages (id, world_id, parent_id, title, kind, visibility) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-000000000003', 'Aldric', 'page', 'all');
select public.apply_block_ops('b0000000-0000-0000-0000-000000000001', jsonb_build_array(
  jsonb_build_object('op', 'insert', 'id', '00000000-0000-0000-0000-0000000000a1', 'type', 'paragraph', 'position', 'a0',
    'content', pg_temp.rich('[{"type":"text","text":"Traidor en secreto"}]'::jsonb)),
  jsonb_build_object('op', 'setVisibility', 'id', '00000000-0000-0000-0000-0000000000a1', 'visibility', 'gm', 'visible_to', '[]'::jsonb),
  jsonb_build_object('op', 'insert', 'id', '00000000-0000-0000-0000-0000000000a2', 'type', 'paragraph', 'position', 'a1',
    'content', pg_temp.rich(jsonb_build_array(
      jsonb_build_object('type', 'text', 'text', 'Rey del norte, amigo de '),
      jsonb_build_object('type', 'mention', 'attrs', jsonb_build_object('page_id', 'b0000000-0000-0000-0000-000000000002')))))
));

-- ── GM ───────────────────────────────────────────────────────────────
select is(public.get_page_preview('b0000000-0000-0000-0000-000000000001') ->> 'summary', 'Traidor en secreto',
  'el GM ve como resumen el primer párrafo, aunque esté oculto');
select is(public.get_page_preview('b0000000-0000-0000-0000-000000000001') -> 'crumbs',
  '[{"id": "b0000000-0000-0000-0000-000000000003", "title": "Carpeta oculta"}]'::jsonb, 'y la ruta completa');
select is(public.get_page_preview('b0000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000000') ->> 'summary',
  'Rey del norte, amigo de ???', 'viendo como Lyra, el resumen es lo que ve Ana');

-- ── Ana ──────────────────────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(public.get_page_preview('b0000000-0000-0000-0000-000000000001') ->> 'summary', 'Rey del norte, amigo de ???',
  'Ana no recibe el párrafo oculto: su resumen es el primero que ve, con ??? en la mención oculta');
select is(public.get_page_preview('b0000000-0000-0000-0000-000000000001') -> 'crumbs', '[{"hidden": true}]'::jsonb,
  'la carpeta oculta de la ruta es ???');
select is(public.get_page_preview('b0000000-0000-0000-0000-000000000002'), null,
  'Ana no recibe la tarjeta de una página que no ve');
select is(public.get_page_preview('b0000000-0000-0000-0000-0000000000ff'), null,
  'ni de una que no existe (misma respuesta)');
select throws_ok(
  $$select public.get_page_preview('b0000000-0000-0000-0000-000000000002', 'f1000000-0000-0000-0000-000000000000')$$,
  '42501', null, 'un jugador no puede pedir "ver como"');

select * from finish();
rollback;
