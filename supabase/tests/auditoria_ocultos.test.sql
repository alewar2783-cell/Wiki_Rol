-- Auditoría de fugas, diciembre 2026: lo que un jugador no debe saber del personaje sin jugador (un NPC que el GM importó
-- y todavía no asignó). La lista de compañeros para dar objetos (`mates` de get_sheet_items) traía su nombre y el id de su ficha.
begin;
select plan(5);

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
create function pg_temp.sheet_of(p_name text) returns uuid language sql security definer as $$
  select s.id from public.character_sheets s join public.participations pa on pa.id = s.participation_id
  join public.characters c on c.id = pa.character_id where c.name = p_name;
$$;
create function pg_temp.mate_names(p_sheet uuid) returns text language sql as $$
  select coalesce(string_agg(m ->> 'characterName', ',' order by m ->> 'characterName'), '')
  from jsonb_array_elements(public.get_sheet_items(p_sheet) -> 'mates') as m;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-auditoria', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name)
  values ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name)
  values ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lysa', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Brun', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f2000000-0000-0000-0000-000000000000');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.create_unassigned_character('d1000000-0000-0000-0000-000000000000', 'CANARIO-Kael');

-- ── Los compañeros para dar objetos ──────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.mate_names(pg_temp.sheet_of('Lysa')), 'Brun', 'Ana solo recibe a los compañeros con jugador, no al personaje sin jugador');
select is(position('CANARIO' in (public.get_sheet_items(pg_temp.sheet_of('Lysa')))::text), 0, 'y el nombre no aparece en ningún otro lugar de la respuesta');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(pg_temp.mate_names(pg_temp.sheet_of('Lysa')), 'Brun,CANARIO-Kael', 'el GM sí lo ve en la lista');
select is(pg_temp.mate_names(pg_temp.sheet_of('CANARIO-Kael')), 'Brun,Lysa', 'y las fichas de los demás, desde la del personaje sin jugador');
select pg_temp.as_admin();
update public.characters set player_user_id = '33333333-3333-3333-3333-333333333333' where name = 'CANARIO-Kael';
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(pg_temp.mate_names(pg_temp.sheet_of('Lysa')), 'Brun,CANARIO-Kael', 'una vez asignado, Ana lo ve como a cualquier compañero');

select * from finish();
rollback;
