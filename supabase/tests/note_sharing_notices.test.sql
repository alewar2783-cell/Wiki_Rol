-- pgTAP del aviso «te compartieron una nota» y de pasar una nota a la capa de la partida.
-- GM; Ana (Lyra) y Cami (Mira) juegan en «Lobos»; Beto (Bren) en «Cuervos».
begin;
select plan(22);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'beto@test.local', '{"full_name": "Beto"}'),
  ('55555555-5555-5555-5555-555555555555', 'cami@test.local', '{"full_name": "Cami"}'),
  ('44444444-4444-4444-4444-444444444444', 'gm2@test.local', '{"full_name": "GM2"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111') $$;
create function pg_temp.ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222') $$;
create function pg_temp.beto() returns void language sql as $$ select pg_temp.act_as('33333333-3333-3333-3333-333333333333') $$;
create function pg_temp.cami() returns void language sql as $$ select pg_temp.act_as('55555555-5555-5555-5555-555555555555') $$;
create function pg_temp.w() returns uuid language sql as $$ select 'a0000000-0000-0000-0000-000000000000'::uuid $$;
create function pg_temp.pid(p_title text) returns uuid language sql security definer as $$
  select id from public.pages where title = p_title and world_id = 'a0000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.nid(p_body text) returns uuid language sql security definer as $$
  select id from public.page_player_notes where body = p_body;
$$;
create function pg_temp.unread() returns integer language sql as $$
  select public.my_unread_notifications(pg_temp.w());
$$;
create function pg_temp.layer() returns text language sql security definer as $$
  select body from public.page_layers where playthrough_id = 'd1000000-0000-0000-0000-000000000000';
$$;

insert into public.worlds (id, name, slug, owner_id) values
  (pg_temp.w(), 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111'),
  ('b0000000-0000-0000-0000-000000000000', 'Otro', 'otro-test', '44444444-4444-4444-4444-444444444444');
insert into public.world_members (world_id, user_id) values
  (pg_temp.w(), '22222222-2222-2222-2222-222222222222'),
  (pg_temp.w(), '33333333-3333-3333-3333-333333333333'),
  (pg_temp.w(), '55555555-5555-5555-5555-555555555555');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', pg_temp.w(), 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', pg_temp.w(), 'c1000000-0000-0000-0000-000000000000', 'Lobos'),
  ('d2000000-0000-0000-0000-000000000000', pg_temp.w(), 'c1000000-0000-0000-0000-000000000000', 'Cuervos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', pg_temp.w(), 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', pg_temp.w(), 'Bren', '33333333-3333-3333-3333-333333333333'),
  ('e3000000-0000-0000-0000-000000000000', pg_temp.w(), 'Mira', '55555555-5555-5555-5555-555555555555');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', pg_temp.w(), 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', pg_temp.w(), 'd2000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'),
  ('f3000000-0000-0000-0000-000000000000', pg_temp.w(), 'd1000000-0000-0000-0000-000000000000', 'e3000000-0000-0000-0000-000000000000');
update public.world_members set active_participation_id = 'f1000000-0000-0000-0000-000000000000'
  where user_id = '22222222-2222-2222-2222-222222222222';
insert into public.pages (world_id, title, kind, visibility) values
  (pg_temp.w(), 'Jovi', 'page', 'all'),
  (pg_temp.w(), 'CANARIO-solo-Ana', 'page', 'gm');
update public.pages set visibility = 'custom', visible_to = array['f1000000-0000-0000-0000-000000000000'::uuid]
  where title = 'CANARIO-solo-Ana';

-- Avisos --------------------------------------------------------------------
select pg_temp.ana();
select public.save_page_note(pg_temp.pid('Jovi'), 'pista');
select pg_temp.cami();
select is(pg_temp.unread(), 0, 'una nota sin compartir no avisa');

select pg_temp.ana();
select public.save_page_note(pg_temp.pid('Jovi'), 'pista', array['f3000000-0000-0000-0000-000000000000'::uuid], pg_temp.nid('pista'));
select is(pg_temp.unread(), 0, 'quien comparte no recibe aviso');
select pg_temp.cami();
select is(pg_temp.unread(), 1, 'al compartirla, Cami recibe un aviso');
select results_eq(
  $$select kind, page_title, who from public.my_notifications(pg_temp.w())$$,
  $$values ('note_shared', 'Jovi', 'Lyra')$$, 'dice qué página y quién la compartió');
select pg_temp.beto();
select is(pg_temp.unread(), 0, 'Beto, de otra partida, no recibe nada');
select pg_temp.gm();
select is(pg_temp.unread(), 0, 'el GM tampoco');

select pg_temp.ana();
select public.save_page_note(pg_temp.pid('Jovi'), 'pista', '{}', pg_temp.nid('pista'));
select pg_temp.cami();
select is(pg_temp.unread(), 0, 'si se deja de compartir, el aviso desaparece');
select pg_temp.ana();
select public.save_page_note(pg_temp.pid('Jovi'), 'pista', array['f3000000-0000-0000-0000-000000000000'::uuid], pg_temp.nid('pista'));
select public.save_page_note(pg_temp.pid('Jovi'), 'pista', array['f3000000-0000-0000-0000-000000000000'::uuid], pg_temp.nid('pista'));
select pg_temp.cami();
select is(pg_temp.unread(), 1, 'volver a compartir o editar no acumula avisos');
select public.mark_notifications_read(pg_temp.w());
select is(pg_temp.unread(), 0, 'se marca como leído');

-- compartir una nota de una página que el otro no ve: ni aviso, ni contador, ni título
select pg_temp.ana();
select lives_ok($$select public.save_page_note(pg_temp.pid('CANARIO-solo-Ana'), 'secreta',
    array['f3000000-0000-0000-0000-000000000000'::uuid])$$, 'Ana comparte sin enterarse de que Mira no ve la página');
select pg_temp.cami();
select is(pg_temp.unread(), 0, 'Cami no ve la página: el contador no cambia');
select is((select count(*)::int from public.my_notifications(pg_temp.w()) where page_title is distinct from 'Jovi'), 0,
  'ni aparece un aviso con «???»');
select throws_ok($$select count(*) from public.notifications$$, '42501', null, 'la tabla de avisos sigue cerrada');

-- Pasar una nota a la capa ----------------------------------------------------
select throws_ok($$select public.add_note_to_layer(pg_temp.nid('pista'))$$, '42501', null,
  'un jugador no pasa notas a la capa');
select throws_ok($$select public.add_note_to_layer('ffffffff-ffff-ffff-ffff-ffffffffffff')$$, '42501', null,
  'una nota que no existe responde lo mismo');
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select throws_ok($$select public.add_note_to_layer(pg_temp.nid('pista'))$$, '42501', null,
  'el GM de otro mundo tampoco');

select pg_temp.gm();
select public.add_note_to_layer(pg_temp.nid('pista'));
select is(pg_temp.layer(), 'pista', 'el GM la pasa: la capa nace con ese texto');
select pg_temp.cami();
select is(public.get_page_layers(pg_temp.w(), pg_temp.pid('Jovi')), '[]'::jsonb, 'y nace oculta para los jugadores');
select pg_temp.gm();
select public.save_page_layer(pg_temp.pid('Jovi'), 'playthrough', 'd1000000-0000-0000-0000-000000000000', 'Antes', 'all');
select public.add_note_to_layer(pg_temp.nid('pista'));
select public.add_note_to_layer(pg_temp.nid('pista'));
select is(pg_temp.layer(), E'Antes\n\npista', 'si ya había texto se suma al final, una sola vez');
select pg_temp.cami();
select is(jsonb_array_length(public.get_page_layers(pg_temp.w(), pg_temp.pid('Jovi'))), 1,
  'la capa conserva quién la ve');
select is(jsonb_array_length(public.get_page_notes(pg_temp.w(), pg_temp.pid('Jovi'))), 1,
  'la nota del jugador queda como estaba');
select pg_temp.gm();
select public.save_page_layer(pg_temp.pid('Jovi'), 'playthrough', 'd1000000-0000-0000-0000-000000000000', repeat('x', 7998));
select throws_ok($$select public.add_note_to_layer(pg_temp.nid('pista'))$$, '54000', null,
  'si no entra, avisa y no corta el texto');

select * from finish();
rollback;
