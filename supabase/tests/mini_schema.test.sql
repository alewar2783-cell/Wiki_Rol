-- Tests pgTAP del esquema de las mini-fichas (FM parte 5): el tipo de ficha, la partida, el dueño y sus reglas.
begin;
select plan(13);
-- El seed trae mini-fichas y un modelo de ejemplo (para los e2e): este test cuenta y busca por nombre, así que parte sin ellos
delete from public.character_sheets where kind in ('mini', 'model');

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}');

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-mini-schema', '11111111-1111-1111-1111-111111111111'),
  ('a0000000-0000-0000-0000-000000000001', 'Otro', 'otro-mini-schema', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name) values
  ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte'),
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Sur');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'Las Garzas');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333'),
  ('e3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'Zeta', '22222222-2222-2222-2222-222222222222');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'),
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'e3000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f2000000-0000-0000-0000-000000000000');

-- Una página nueva por cada ficha de prueba
create function pg_temp.new_page(p_world uuid, p_playthrough uuid, p_title text) returns uuid language sql as $$
  insert into public.pages (world_id, playthrough_id, title, position) values (p_world, p_playthrough, p_title, 'a0')
  returning id;
$$;
create function pg_temp.lyra() returns uuid language sql as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;

-- ── Los personajes no cambian ─────────────────────────────────────────────
select is((select kind from public.character_sheets where id = pg_temp.lyra()), 'character',
  'una ficha de personaje es de tipo character');
select is((select playthrough_id from public.character_sheets where id = pg_temp.lyra()),
  'd1000000-0000-0000-0000-000000000000'::uuid, 'y toma la partida de su participación');
select is((select owner_participation_id from public.character_sheets where id = pg_temp.lyra()),
  'f1000000-0000-0000-0000-000000000000'::uuid, 'y su dueño es su propia participación');
select is((select count(*) from public.character_sheets where playthrough_id is null or owner_participation_id is null
                                                              and kind = 'character'), 0::bigint,
  'ninguna ficha quedó sin partida ni dueño');

-- ── Una mini-ficha válida ─────────────────────────────────────────────────
insert into public.character_sheets (world_id, kind, playthrough_id, owner_participation_id, name, page_id)
values ('a0000000-0000-0000-0000-000000000000', 'mini', 'd1000000-0000-0000-0000-000000000000',
        'f1000000-0000-0000-0000-000000000000', 'Lobo gris',
        pg_temp.new_page('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'Lobo gris'));
select is((select count(*) from public.character_sheets where kind = 'mini' and name = 'Lobo gris'), 1::bigint,
  'una mini-ficha con nombre, partida y dueño se puede crear');

-- ── Las reglas de forma ──────────────────────────────────────────────────
select throws_ok(
  $$insert into public.character_sheets (world_id, kind, playthrough_id, page_id)
    values ('a0000000-0000-0000-0000-000000000000', 'mini', 'd1000000-0000-0000-0000-000000000000',
            pg_temp.new_page('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'x'))$$,
  '23514', null, 'una mini-ficha sin nombre no se puede crear');
select throws_ok(
  $$insert into public.character_sheets (world_id, kind, playthrough_id, participation_id, name, page_id)
    values ('a0000000-0000-0000-0000-000000000000', 'mini', 'd1000000-0000-0000-0000-000000000000',
            'f2000000-0000-0000-0000-000000000001', 'Con participación',
            pg_temp.new_page('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'y'))$$,
  null, null, 'una mini-ficha no tiene participación propia');
select throws_ok(
  $$insert into public.character_sheets (world_id, kind, playthrough_id, name, page_id)
    values ('a0000000-0000-0000-0000-000000000000', 'model', 'd1000000-0000-0000-0000-000000000000', 'Modelo',
            pg_temp.new_page('a0000000-0000-0000-0000-000000000000', null, 'z'))$$,
  '23514', null, 'un modelo no tiene partida');
select throws_ok(
  $$insert into public.character_sheets (world_id, kind, playthrough_id, owner_participation_id, name, page_id)
    values ('a0000000-0000-0000-0000-000000000000', 'mini', 'd1000000-0000-0000-0000-000000000000',
            'f3000000-0000-0000-0000-000000000000', 'Ajeno',
            pg_temp.new_page('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'w'))$$,
  '23503', null, 'el dueño de una mini-ficha debe ser del mismo mundo');
select throws_ok(
  $$update public.character_sheets set duration_kind = 'rounds', rounds_left = 2 where id = pg_temp.lyra()$$,
  '23514', null, 'un personaje no tiene duración');
select throws_ok(
  $$update public.character_sheets set duration_kind = 'rounds', rounds_left = 10000 where name = 'Lobo gris'$$,
  '23514', null, 'las rondas llegan hasta 9.999');

-- ── Borrados ─────────────────────────────────────────────────────────────
-- Una participación sin ficha (Nira) que tiene una mini-ficha: al borrarla, la mini-ficha queda suelta
insert into public.characters (id, world_id, name, player_user_id) values
  ('e4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Nira', '22222222-2222-2222-2222-222222222222');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e4000000-0000-0000-0000-000000000000');
insert into public.character_sheets (world_id, kind, playthrough_id, owner_participation_id, name, page_id)
values ('a0000000-0000-0000-0000-000000000000', 'mini', 'd1000000-0000-0000-0000-000000000000',
        'f4000000-0000-0000-0000-000000000000', 'Búho',
        pg_temp.new_page('a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'Búho'));
delete from public.participations where id = 'f4000000-0000-0000-0000-000000000000';
select is((select count(*) from public.character_sheets where name = 'Búho' and owner_participation_id is null),
  1::bigint, 'al borrarse la participación del dueño, la mini-ficha queda suelta y no se borra');

-- Borrar la partida se lleva sus mini-fichas
delete from public.playthroughs where id = 'd1000000-0000-0000-0000-000000000001';
select is((select count(*) from public.character_sheets where playthrough_id = 'd1000000-0000-0000-0000-000000000001'),
  0::bigint, 'borrar la partida no deja fichas de esa partida');

select * from finish();
rollback;
