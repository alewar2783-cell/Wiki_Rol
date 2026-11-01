-- Tests pgTAP de las fichas viejas hechas con bloques: una participación que llega con su página
-- de antes, sin ficha modular, puede recibir la ficha nueva. La página vieja no se toca.
begin;
select plan(6);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222');
insert into public.pages (id, world_id, playthrough_id, title) values
  ('b1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'Ficha de antes');
insert into public.participations (id, world_id, playthrough_id, character_id, sheet_page_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000000');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.create_participation_sheet('f1000000-0000-0000-0000-000000000000') $$,
  'una página vieja de ficha no impide crear la ficha nueva');
select is((select count(*)::int from public.character_sheets
           where participation_id = 'f1000000-0000-0000-0000-000000000000'),
  1, 'la participación ya tiene su ficha modular');
select isnt((select sheet_page_id from public.participations
             where id = 'f1000000-0000-0000-0000-000000000000'),
  'b1000000-0000-0000-0000-000000000000'::uuid, 'la participación apunta a la página nueva');
select set_config('role', 'postgres', true);
select is((select deleted_at from public.pages where id = 'b1000000-0000-0000-0000-000000000000'),
  null, 'la página vieja sigue donde estaba');
select is((select title from public.pages where id = 'b1000000-0000-0000-0000-000000000000'),
  'Ficha de antes', 'y sin cambios');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.create_participation_sheet('f1000000-0000-0000-0000-000000000000') $$,
  'P0001', 'sheet_exists', 'con la ficha nueva ya no se crea otra');

select * from finish();
rollback;
