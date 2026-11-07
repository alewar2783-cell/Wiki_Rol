-- Tests pgTAP de las tarjetas de mini-fichas (FM parte 5): lo que ve el dueño, un compañero y el GM.
begin;
select plan(20);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'cora@test.local', '{"full_name": "Cora"}');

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
create function pg_temp.tpl(p_preset text) returns uuid language sql security definer as $$
  select id from public.sheet_templates where world_id = 'a0000000-0000-0000-0000-000000000000' and preset = p_preset;
$$;
create function pg_temp.sheet(p_name text) returns uuid language sql security definer as $$
  select id from public.character_sheets where name = p_name;
$$;
create function pg_temp.lyra_sheet() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.pt1() returns uuid language sql as $$ select 'd1000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.pt2() returns uuid language sql as $$ select 'd1000000-0000-0000-0000-000000000001'::uuid; $$;
create function pg_temp.lyra() returns uuid language sql as $$ select 'f1000000-0000-0000-0000-000000000000'::uuid; $$;
-- La tarjeta de una mini-ficha dentro de una lista
create function pg_temp.card(p_list jsonb, p_name text) returns jsonb language sql as $$
  select c from jsonb_array_elements(p_list) as c where c ->> 'name' = p_name;
$$;
create function pg_temp.set_field(p_sheet text, p_key text, p_value jsonb, p_hidden boolean default false)
returns void language sql security definer as $$
  update public.sheet_fields set value = p_value, is_hidden = p_hidden
  where sheet_id = (select id from public.character_sheets where name = p_sheet) and key = p_key;
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-mini-reads', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333'),
  ('a0000000-0000-0000-0000-000000000000', '44444444-4444-4444-4444-444444444444');
insert into public.campaigns (id, world_id, name) values
  ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Las Garzas');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333'),
  ('e3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Mira', '44444444-4444-4444-4444-444444444444');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'),
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000001', 'e3000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f2000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f3000000-0000-0000-0000-000000000000');

-- Ana tiene un Lobo y un Búho; el GM, una suelta; y hay otra en la otra partida
select pg_temp.as_ana();
select public.create_mini_sheet(pg_temp.pt1(), 'Lobo', pg_temp.tpl('mini_companero'), pg_temp.lyra());
select public.create_mini_sheet(pg_temp.pt1(), 'Búho', pg_temp.tpl('mini_invocacion'), pg_temp.lyra());
select pg_temp.as_gm();
select public.create_mini_sheet(pg_temp.pt1(), 'Sombra', pg_temp.tpl('mini_invocacion'));
select public.create_mini_sheet(pg_temp.pt2(), 'Garza', pg_temp.tpl('mini_invocacion'), 'f3000000-0000-0000-0000-000000000000');
select pg_temp.as_admin();
select pg_temp.set_field('Lobo', 'vida', '{"current": 12, "max": 20}');
select pg_temp.set_field('Lobo', 'herido', '{"on": true}');

-- ── El dueño ──────────────────────────────────────────────────────────────
select pg_temp.as_ana();
select is(jsonb_array_length(public.get_owned_minis(pg_temp.lyra_sheet())), 2, 'Ana ve sus dos mini-fichas');
select is(pg_temp.card(public.get_owned_minis(pg_temp.lyra_sheet()), 'Lobo') -> 'primaryResource',
  '{"label": "Vida", "current": 12, "max": 20}'::jsonb, 'con la vida del Lobo');
select is(pg_temp.card(public.get_owned_minis(pg_temp.lyra_sheet()), 'Lobo') -> 'statuses', '["Herido"]'::jsonb,
  'y sus estados prendidos');
select is(pg_temp.card(public.get_owned_minis(pg_temp.lyra_sheet()), 'Lobo') ->> 'templateName', 'Compañero',
  'y el nombre de su molde');

-- Un campo oculto nunca aparece: la tarjeta usa el siguiente recurso visible
select pg_temp.as_admin();
select pg_temp.set_field('Lobo', 'vida', '{"current": 12, "max": 20}', true);
select pg_temp.as_ana();
select is(pg_temp.card(public.get_owned_minis(pg_temp.lyra_sheet()), 'Lobo') -> 'primaryResource' ->> 'label', 'Aguante',
  'con la vida oculta, Ana ve el siguiente recurso');
select pg_temp.as_gm();
select is(pg_temp.card(public.get_owned_minis(pg_temp.lyra_sheet()), 'Lobo') -> 'primaryResource' ->> 'label', 'Vida',
  'pero el GM sigue viendo la vida');
select pg_temp.as_admin();
select pg_temp.set_field('Lobo', 'vida', '{"current": 12, "max": 20}', false);

-- ── Un compañero ──────────────────────────────────────────────────────────
select pg_temp.as_bruno();
select is(public.get_owned_minis(pg_temp.lyra_sheet()), '[]'::jsonb, 'sin el módulo público, Bruno no ve ninguna');
select pg_temp.as_admin();
update public.sheet_modules set is_public = true where sheet_id = pg_temp.lyra_sheet() and key = 'minifichas';
select pg_temp.as_bruno();
select is(public.get_owned_minis(pg_temp.lyra_sheet()), '[]'::jsonb,
  'con el módulo público, pero sin módulos públicos en las mini-fichas, tampoco ve ninguna');
select pg_temp.as_admin();
update public.sheet_modules set is_public = true
where sheet_id in (pg_temp.sheet('Lobo'), pg_temp.sheet('Búho')) and key = 'estadisticas';
select pg_temp.as_bruno();
select is(jsonb_array_length(public.get_owned_minis(pg_temp.lyra_sheet())), 2, 'con un módulo público en cada una, ve las dos tarjetas');
select is(pg_temp.card(public.get_owned_minis(pg_temp.lyra_sheet()), 'Lobo') -> 'primaryResource', 'null'::jsonb,
  'pero sin la vida: su módulo no es público');
select pg_temp.as_admin();
update public.sheet_modules set is_public = true
where sheet_id = pg_temp.sheet('Lobo') and key = 'recursos';
select pg_temp.as_bruno();
select is(pg_temp.card(public.get_owned_minis(pg_temp.lyra_sheet()), 'Lobo') -> 'primaryResource' ->> 'label', 'Vida',
  'con el módulo de recursos público, sí');
select pg_temp.as_ana();
select public.dismiss_mini_sheet(pg_temp.sheet('Búho'));
select pg_temp.as_bruno();
select is(jsonb_array_length(public.get_owned_minis(pg_temp.lyra_sheet())), 1, 'una despedida no le llega');
select pg_temp.as_ana();
select is(jsonb_array_length(public.get_owned_minis(pg_temp.lyra_sheet())), 2, 'a Ana sí, con su marca de despedida');
select is(pg_temp.card(public.get_owned_minis(pg_temp.lyra_sheet()), 'Búho') -> 'dismissed', 'true'::jsonb,
  'la tarjeta dice que está despedida');

-- ── El GM ─────────────────────────────────────────────────────────────────
select pg_temp.as_ana();
select throws_ok($$select public.get_playthrough_minis(pg_temp.pt1())$$, '42501', null,
  'Ana no pide la lista de la partida');
select pg_temp.as_gm();
select is(jsonb_array_length(public.get_playthrough_minis(pg_temp.pt1())), 3,
  'el GM ve las tres de su partida: Lobo, Búho y la suelta');
select is(pg_temp.card(public.get_playthrough_minis(pg_temp.pt1()), 'Sombra') -> 'ownerParticipationId', 'null'::jsonb,
  'la suelta no tiene dueño');
select is(pg_temp.card(public.get_playthrough_minis(pg_temp.pt1()), 'Lobo') ->> 'ownerName', 'Lyra',
  'y el de cada una asignada es el nombre de su personaje');
select is(jsonb_array_length(public.get_playthrough_minis(pg_temp.pt2())), 1, 'la otra partida tiene la suya sola');
select is(public.get_owned_minis(pg_temp.sheet('Sombra')), '[]'::jsonb,
  'pedir las mini-fichas de algo que no es un personaje da una lista vacía');

select * from finish();
rollback;
