-- pgTAP de las capas de NPC (campaña / partida) y de las notas de jugador compartibles.
--
-- Mundo A: GM; Ana (Lyra) juega en «Lobos» y en «Cuervos» (dos partidas de la MISMA campaña);
-- Cami (Mira) solo en «Lobos»; Beto (Bren) solo en «Cuervos». Mundo B: otro GM.
-- Lo secreto lleva CANARIO: ninguna respuesta a un jugador sin permiso puede contenerlo.
begin;
select plan(39);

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
create function pg_temp.as_anon() returns void language sql as $$
  select set_config('role', 'anon', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111') $$;
create function pg_temp.ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222') $$;
create function pg_temp.beto() returns void language sql as $$ select pg_temp.act_as('33333333-3333-3333-3333-333333333333') $$;
create function pg_temp.cami() returns void language sql as $$ select pg_temp.act_as('55555555-5555-5555-5555-555555555555') $$;

create function pg_temp.w() returns uuid language sql as $$ select 'a0000000-0000-0000-0000-000000000000'::uuid $$;
create function pg_temp.pid(p_title text) returns uuid language sql security definer as $$
  select id from public.pages where title = p_title and world_id = 'a0000000-0000-0000-0000-000000000000';
$$;
-- cuántas capas ve quien llama en una página (por el RPC)
create function pg_temp.nlayers(p_title text) returns integer language sql as $$
  select jsonb_array_length(public.get_page_layers(pg_temp.w(), pg_temp.pid(p_title)));
$$;
create function pg_temp.nnotes(p_title text) returns integer language sql as $$
  select jsonb_array_length(public.get_page_notes(pg_temp.w(), pg_temp.pid(p_title)));
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111'),
  ('b0000000-0000-0000-0000-000000000000', 'Otro', 'otro-test', '44444444-4444-4444-4444-444444444444');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333'),
  ('a0000000-0000-0000-0000-000000000000', '55555555-5555-5555-5555-555555555555');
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
  ('f3000000-0000-0000-0000-000000000000', pg_temp.w(), 'd1000000-0000-0000-0000-000000000000', 'e3000000-0000-0000-0000-000000000000'),
  ('f4000000-0000-0000-0000-000000000000', pg_temp.w(), 'd2000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000');
update public.world_members set active_participation_id = 'f1000000-0000-0000-0000-000000000000'
  where user_id = '22222222-2222-2222-2222-222222222222';
update public.world_members set active_participation_id = 'f3000000-0000-0000-0000-000000000000'
  where user_id = '55555555-5555-5555-5555-555555555555';

insert into public.pages (world_id, title, kind, visibility) values
  (pg_temp.w(), 'Jovi', 'page', 'all'),
  (pg_temp.w(), 'Mimi', 'page', 'all'),
  (pg_temp.w(), 'Oculta', 'page', 'gm'),
  ('b0000000-0000-0000-0000-000000000000', 'Ajena', 'page', 'all');

-- ---------------------------------------------------------------------------
-- Capas: el GM las crea (nacen ocultas)
-- ---------------------------------------------------------------------------
select pg_temp.gm();
select public.save_page_layer(pg_temp.pid('Jovi'), 'playthrough', 'd1000000-0000-0000-0000-000000000000', 'CAPA-lobos');
select public.save_page_layer(pg_temp.pid('Jovi'), 'playthrough', 'd2000000-0000-0000-0000-000000000000', 'CAPA-cuervos');
select public.save_page_layer(pg_temp.pid('Jovi'), 'campaign', 'c1000000-0000-0000-0000-000000000000', 'CAPA-campana');
select public.save_page_layer(pg_temp.pid('Mimi'), 'playthrough', 'd1000000-0000-0000-0000-000000000000', 'CAPA-mimi-lobos');
select public.save_page_layer(pg_temp.pid('Oculta'), 'playthrough', 'd1000000-0000-0000-0000-000000000000', 'CANARIO-capa-pagina-oculta', 'all');

select is(pg_temp.nlayers('Jovi'), 3, 'el GM ve todas las capas, aunque nazcan ocultas');
select ok((public.get_page_layers(pg_temp.w(), pg_temp.pid('Jovi')) -> 0 -> 'manage') is not null,
  'el GM recibe los datos de gestión');

select pg_temp.ana();
select is(pg_temp.nlayers('Jovi'), 0, 'una capa nace oculta: Ana no ve ninguna');
select pg_temp.gm();
select public.save_page_layer(pg_temp.pid('Jovi'), 'playthrough', 'd1000000-0000-0000-0000-000000000000', null, 'all', '{}');
select pg_temp.ana();
select is(pg_temp.nlayers('Jovi'), 1, 'revelada a todos en Lobos: Ana la ve (y solo esa)');
select is((select count(*)::int from public.page_layers where body = 'CAPA-lobos'), 1,
  'la política de lectura deja ver la capa');
select pg_temp.cami();
select is(pg_temp.nlayers('Jovi'), 1, 'Cami, de la misma partida, también la ve');
select pg_temp.beto();
select is(pg_temp.nlayers('Jovi'), 0, 'Beto, de otra partida de la MISMA campaña, no la ve ni revelada a todos');
select is((select count(*)::int from public.page_layers), 0, 'ni por la tabla: Beto no recibe ninguna fila');

-- capa de campaña: la comparten las dos partidas
select pg_temp.gm();
select public.save_page_layer(pg_temp.pid('Jovi'), 'campaign', 'c1000000-0000-0000-0000-000000000000', null, 'all', '{}');
select pg_temp.beto();
select is(pg_temp.nlayers('Jovi'), 1, 'la capa de campaña revelada a todos llega a Beto');
select pg_temp.gm();
select public.save_page_layer(pg_temp.pid('Jovi'), 'playthrough', 'd2000000-0000-0000-0000-000000000000', null, 'all', '{}');
select pg_temp.ana();
select is(pg_temp.nlayers('Jovi'), 3, 'Ana juega las dos partidas: ve su capa de cada una y la de campaña');
select pg_temp.beto();
select is(pg_temp.nlayers('Jovi'), 2, 'Beto ve la de Cuervos y la de campaña, nunca la de Lobos');

-- revelar a una sola participación (por jugador, no por grupo)
select pg_temp.gm();
select public.save_page_layer(pg_temp.pid('Mimi'), 'playthrough', 'd1000000-0000-0000-0000-000000000000', null,
  'custom', array['f1000000-0000-0000-0000-000000000000'::uuid]);
select pg_temp.ana();
select is(pg_temp.nlayers('Mimi'), 1, 'revelada solo a Lyra: Ana la ve');
select is((public.get_page_layers(pg_temp.w(), pg_temp.pid('Mimi')) -> 0 ->> 'revealedToMeOnly')::boolean, true,
  'Ana recibe «revelada solo a vos»');
select ok(not (public.get_page_layers(pg_temp.w(), pg_temp.pid('Mimi')) -> 0 ? 'manage'),
  'y nunca los datos de gestión ni visible_to');
select pg_temp.cami();
select is(pg_temp.nlayers('Mimi'), 0, 'Cami, de la misma partida, no la ve: el grupo no es audiencia');

-- reglas de escritura
select pg_temp.gm();
select throws_ok($$select public.save_page_layer(pg_temp.pid('Mimi'), 'playthrough',
    'd1000000-0000-0000-0000-000000000000', null, 'custom', array['f2000000-0000-0000-0000-000000000000'::uuid])$$,
  '42501', null, 'una capa de partida no acepta participaciones de otra partida');
select pg_temp.as_admin();
select throws_ok($$update public.page_layers set playthrough_id = 'd2000000-0000-0000-0000-000000000000'
    where body = 'CAPA-mimi-lobos'$$, '42501', null, 'una capa no puede saltar de partida');
select pg_temp.ana();
select throws_ok($$select public.save_page_layer(pg_temp.pid('Jovi'), 'playthrough',
    'd1000000-0000-0000-0000-000000000000', 'x')$$, '42501', null, 'un jugador no escribe capas');
select throws_ok($$select public.delete_page_layer((select id from public.page_layers limit 1))$$,
  '42501', null, 'un jugador no borra capas');
select throws_ok($$insert into public.page_layers (world_id, page_id, playthrough_id)
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.pid('Jovi'), 'd1000000-0000-0000-0000-000000000000')$$,
  '42501', null, 'ni por la tabla');

-- página oculta: sus capas no se ven aunque estén reveladas
select is(public.get_page_layers(pg_temp.w(), pg_temp.pid('Oculta')), null,
  'una página oculta responde null, igual que una inexistente');
select is((select count(*)::int from public.page_layers where body like 'CANARIO%'), 0,
  'la capa revelada de una página oculta no se ve');
select is(public.get_page_layers(pg_temp.w(), 'ffffffff-ffff-ffff-ffff-ffffffffffff'), null,
  'una página que no existe responde lo mismo');

-- la página se oculta después: las capas desaparecen
select pg_temp.gm();
update public.pages set visibility = 'gm' where id = pg_temp.pid('Mimi');
select pg_temp.ana();
select is((select count(*)::int from public.page_layers where page_id = pg_temp.pid('Mimi')), 0,
  'ocultar la página esconde todas sus capas');
select pg_temp.gm();
update public.pages set visibility = 'all' where id = pg_temp.pid('Mimi');

-- alguien entra después a la partida: hereda lo que su mesa ya sabía
select pg_temp.as_admin();
insert into public.characters (id, world_id, name, player_user_id) values
  ('e4000000-0000-0000-0000-000000000000', pg_temp.w(), 'Zed', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f5000000-0000-0000-0000-000000000000', pg_temp.w(), 'd1000000-0000-0000-0000-000000000000',
   'e4000000-0000-0000-0000-000000000000');
select pg_temp.beto();
select is(pg_temp.nlayers('Jovi'), 3, 'Beto entra a Lobos con otro personaje y hereda su capa');

-- anon
select pg_temp.as_anon();
select throws_ok($$select count(*) from public.page_layers$$, '42501', null, 'anon no lee capas');

-- ---------------------------------------------------------------------------
-- Notas de jugador
-- ---------------------------------------------------------------------------
select pg_temp.ana();
select public.save_page_note(pg_temp.pid('Jovi'), 'NOTA-privada');
select public.save_page_note(pg_temp.pid('Jovi'), 'NOTA-compartida', array['f3000000-0000-0000-0000-000000000000'::uuid]);

select is(pg_temp.nnotes('Jovi'), 2, 'Ana ve sus dos notas');
select pg_temp.cami();
select is(pg_temp.nnotes('Jovi'), 1, 'Cami ve solo la que le compartieron');
select is(public.get_page_notes(pg_temp.w(), pg_temp.pid('Jovi')) -> 0 ->> 'authorName', 'Lyra',
  'y ve quién la escribió');
select is(public.get_page_notes(pg_temp.w(), pg_temp.pid('Jovi')) -> 0 -> 'sharedWith' -> 0 ->> 'name', 'Mira',
  'y con quiénes se compartió');
select pg_temp.beto();
select is(pg_temp.nnotes('Jovi'), 0, 'Beto no ve ninguna');
select is((select count(*)::int from public.page_player_notes), 0, 'ni por la tabla');
select pg_temp.gm();
select is(pg_temp.nnotes('Jovi'), 2, 'el GM ve todas las notas');

select pg_temp.ana();
select throws_ok($$select public.save_page_note(pg_temp.pid('Jovi'), 'x', array['f2000000-0000-0000-0000-000000000000'::uuid])$$,
  '42501', null, 'compartir con alguien de otra partida da 42501');
select throws_ok($$select public.save_page_note(pg_temp.pid('Jovi'), 'x', array['f4000000-0000-0000-0000-000000000000'::uuid])$$,
  '42501', null, 'compartir con la propia participación de otra partida también');
select pg_temp.cami();
select throws_ok($$select public.save_page_note(pg_temp.pid('Jovi'), 'robada', '{}',
    (select id from public.page_player_notes where body = 'NOTA-compartida'))$$,
  '42501', null, 'el compañero no edita una nota ajena');
select throws_ok($$select public.delete_page_note((select id from public.page_player_notes where body = 'NOTA-compartida'))$$,
  '42501', null, 'ni la borra');

select pg_temp.gm();
update public.pages set visibility = 'gm' where id = pg_temp.pid('Jovi');
select pg_temp.cami();
select is(public.get_page_notes(pg_temp.w(), pg_temp.pid('Jovi')), null,
  'si la página se oculta, las notas tampoco salen');
select pg_temp.gm();
select lives_ok($$select public.delete_page_note((select id from public.page_player_notes where body = 'NOTA-privada'))$$,
  'el GM puede borrar una nota (moderación)');

select * from finish();
rollback;
