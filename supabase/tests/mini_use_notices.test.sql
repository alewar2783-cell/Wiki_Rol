-- Tests pgTAP de los avisos de uso de una mini-ficha (FM parte 5): quién aparece, quién lo ve y cómo se deshace.
begin;
select plan(10);
-- El seed trae mini-fichas y un modelo de ejemplo (para los e2e): este test cuenta y busca por nombre, así que parte sin ellos
delete from public.character_sheets where kind in ('mini', 'model');

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.as_bruno() returns void language sql as $$ select pg_temp.act_as('33333333-3333-3333-3333-333333333333'); $$;
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.world() returns uuid language sql as $$ select 'a0000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.pt() returns uuid language sql as $$ select 'd1000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.tpl(p_preset text) returns uuid language sql security definer as $$
  select id from public.sheet_templates where world_id = 'a0000000-0000-0000-0000-000000000000' and preset = p_preset;
$$;
create function pg_temp.sheet(p_name text) returns uuid language sql security definer as $$
  select id from public.character_sheets where name = p_name;
$$;
create function pg_temp.lyra() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.ability(p_sheet uuid, p_name text) returns uuid language sql security definer as $$
  select id from public.sheet_abilities where sheet_id = p_sheet and name = p_name;
$$;
-- Los avisos de uso que quien mira recibe
create function pg_temp.uses() returns text language sql as $$
  select coalesce(string_agg(message, ',' order by created_at, id), '')
  from public.get_roll_log(pg_temp.world(), pg_temp.pt(), 50) where kind = 'use' and undone_at is null;
$$;
create function pg_temp.crossed() returns bigint language sql as $$
  select count(*) from public.get_roll_log(pg_temp.world(), pg_temp.pt(), 50)
  where kind = 'use' and undone_at is not null;
$$;
create function pg_temp.participation_of(p_message text) returns uuid language sql security definer as $$
  select participation_id from public.roll_log where message = p_message;
$$;
create function pg_temp.logged(p_message text) returns bigint language sql security definer as $$
  select count(*) from public.roll_log where message = p_message;
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-mini-use', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name) values
  ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos');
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
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f2000000-0000-0000-0000-000000000000');

select pg_temp.as_ana();
select public.create_mini_sheet(pg_temp.pt(), 'Lobo gris', pg_temp.tpl('mini_companero'), 'f1000000-0000-0000-0000-000000000000');
select public.create_sheet_ability(pg_temp.sheet('Lobo gris'), 'Mordisco');
select public.create_sheet_ability(pg_temp.lyra(), 'Bola de fuego');
select pg_temp.as_gm();
select public.create_sheet_ability(pg_temp.sheet('Lobo gris'), 'Zarpazo');
select public.set_sheet_ability_hidden(pg_temp.ability(pg_temp.sheet('Lobo gris'), 'Zarpazo'), true);
select public.create_mini_sheet(pg_temp.pt(), 'Sombra', pg_temp.tpl('mini_invocacion'));
select public.create_sheet_ability(pg_temp.sheet('Sombra'), 'Susurro');

-- ── El dueño usa una habilidad de su mini-ficha ────────────────────────────
select pg_temp.as_ana();
select public.use_sheet_ability(pg_temp.ability(pg_temp.sheet('Lobo gris'), 'Mordisco'));
select is(pg_temp.uses(), 'Lobo gris usó Mordisco', 'el aviso dice el nombre de la mini-ficha, no el del personaje');
select is(pg_temp.participation_of('Lobo gris usó Mordisco'), 'f1000000-0000-0000-0000-000000000000'::uuid,
  'y el registro es del dueño');
select pg_temp.as_bruno();
select is(pg_temp.uses(), 'Lobo gris usó Mordisco', 'Bruno lo ve en el registro');

-- ── Un personaje no cambia ─────────────────────────────────────────────────
select pg_temp.as_ana();
select public.use_sheet_ability(pg_temp.ability(pg_temp.lyra(), 'Bola de fuego'));
select is(pg_temp.uses(), 'Lobo gris usó Mordisco,Lyra usó Bola de fuego', 'un uso de Lyra sigue diciendo «Lyra usó…»');

-- ── Una habilidad oculta sigue siendo solo del GM ──────────────────────────
select pg_temp.as_gm();
select public.use_sheet_ability(pg_temp.ability(pg_temp.sheet('Lobo gris'), 'Zarpazo'));
select ok(pg_temp.uses() like '%Lobo gris usó Zarpazo%', 'el GM ve el uso de la oculta');
select pg_temp.as_bruno();
select ok(pg_temp.uses() not like '%Zarpazo%', 'pero Bruno no');
select pg_temp.as_ana();
select ok(pg_temp.uses() not like '%Zarpazo%', 'ni la dueña de la mini-ficha');

-- ── Una suelta ─────────────────────────────────────────────────────────────
select pg_temp.as_gm();
select public.use_sheet_ability(pg_temp.ability(pg_temp.sheet('Sombra'), 'Susurro'));
select is(pg_temp.logged('Sombra usó Susurro'), 1::bigint, 'el GM usa una habilidad de una suelta y queda el aviso');
select is(pg_temp.participation_of('Sombra usó Susurro'), null::uuid, 'sin participación, porque no tiene dueño');

-- ── Deshacer ───────────────────────────────────────────────────────────────
select pg_temp.as_ana();
select public.undo_sheet_ability_use(pg_temp.sheet('Lobo gris'));
select is(pg_temp.crossed(), 1::bigint, 'deshacer tacha el aviso de la mini-ficha');

select * from finish();
rollback;
