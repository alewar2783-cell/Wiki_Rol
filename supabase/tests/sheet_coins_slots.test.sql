-- Tests pgTAP de monedas y espacios: quién cambia qué, y convertir en una sola operación.
--
-- Partida Los Lobos: Lyra (Ana) con el molde Rolleandou; Bruno es un compañero.
begin;
select plan(26);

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
create function pg_temp.field(p_key text) returns uuid language sql security definer as $$
  select f.id from public.sheet_fields f join public.character_sheets s on s.id = f.sheet_id
  where s.participation_id = 'f1000000-0000-0000-0000-000000000000' and f.key = p_key;
$$;
create function pg_temp.module(p_key text) returns uuid language sql security definer as $$
  select m.id from public.sheet_modules m join public.character_sheets s on s.id = m.sheet_id
  where s.participation_id = 'f1000000-0000-0000-0000-000000000000' and m.key = p_key;
$$;
create function pg_temp.sheet() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.value(p_key text) returns jsonb language sql security definer as $$
  select value from public.sheet_fields where id = pg_temp.field(p_key);
$$;
create function pg_temp.config(p_key text) returns jsonb language sql security definer as $$
  select config from public.sheet_fields where id = pg_temp.field(p_key);
$$;
create function pg_temp.rolleandou() returns uuid language sql security definer as $$
  select id from public.sheet_templates
  where world_id = 'a0000000-0000-0000-0000-000000000000' and preset = 'rolleandou';
$$;
create function pg_temp.apply_template() returns integer language sql as $$
  select public.apply_sheet_template(pg_temp.rolleandou(), array[pg_temp.sheet()]);
$$;
-- La última entrada del historial de cada moneda: tienen que compartir un mismo lote
create function pg_temp.batches_of_last_conversion() returns bigint language sql security definer as $$
  select count(distinct last.batch_id)
  from unnest(array['cobre', 'plata']) as coin (key)
  cross join lateral (
    select a.batch_id from public.audit_log a
    where a.table_name = 'sheet_fields' and a.row_id = pg_temp.field(coin.key)::text
    order by a.id desc limit 1
  ) last;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-coins', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name)
  values ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name)
  values ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000', pg_temp.rolleandou());

-- ── Como dueña: sus monedas ──────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok($$ select public.change_sheet_field(pg_temp.field('cobre'), '{"number": 15}') $$, 'la dueña cambia su moneda');
select throws_ok($$ select public.change_sheet_field(pg_temp.field('cobre'), '{"number": -1}') $$, '22023', null, 'sin negativos');
select throws_ok($$ select public.change_sheet_field(pg_temp.field('cobre'), '{"number": 1.5}') $$, '22023', null, 'sin decimales');
select throws_ok($$ select public.change_sheet_field(pg_temp.field('cobre'), '{"number": 2000000000000}') $$, '22023', null, 'con tope');
select throws_ok($$ select public.change_sheet_field(pg_temp.field('cobre'), '{"number": 1, "override": 5}') $$, '22023', null, 'una moneda no admite corrección');
select lives_ok($$ select public.change_sheet_field(pg_temp.field('platino'), '{"number": 5000000}') $$, 'una moneda admite más que un número común');
select throws_ok($$ select public.change_sheet_field(pg_temp.field('esp_anillos'), '{"capacity": 99}') $$, '42501', null, 'la dueña no cambia un límite');

-- ── Como GM: los límites ─────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.change_sheet_field(pg_temp.field('esp_anillos'), '{"capacity": 25}') $$, 'el GM cambia el límite');
select is(pg_temp.value('esp_anillos') ->> 'capacity', '25', 'queda 25');
select throws_ok($$ select public.change_sheet_field(pg_temp.field('esp_anillos'), '{"capacity": 1000}') $$, '22023', null, 'un límite tiene tope');
select pg_temp.apply_template();
select is(pg_temp.value('esp_anillos') ->> 'capacity', '25', 'aplicar el molde lo conserva');
select throws_ok($$ select public.update_sheet_field(pg_temp.field('cobre'), 'Cobre', null, '{"coin_value": 5}') $$, '42501', null, 'el valor de una moneda se cambia en el molde');
select lives_ok($$ select public.update_sheet_field(pg_temp.field('cobre'), 'Cobre viejo', null, '{}') $$, 'el GM renombra una moneda');
select is(pg_temp.config('cobre') ->> 'coin_value', '1', 'y sigue siendo una moneda');

-- ── Como dueña: lo que no puede agregar ──────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.add_sheet_field(pg_temp.module('economia'), 'gema', 'Gema', 'slot') $$, '42501', null, 'la dueña no agrega espacios');
select throws_ok($$ select public.add_sheet_field(pg_temp.module('economia'), 'gema', 'Gema', 'number', '{"coin_value": 5}') $$, '42501', null, 'ni monedas');
select throws_ok($$ select public.add_sheet_field(pg_temp.module('objetos'), 'x', 'X', 'number') $$, '22023', null, 'el módulo objetos no admite campos');

-- ── Convertir ────────────────────────────────────────────────────────
select public.change_sheet_field(pg_temp.field('cobre'), '{"number": 200}');
select is(public.convert_sheet_currency(pg_temp.sheet(), 'cobre', 'plata', 150),
  '{"used": 100, "received": 1}'::jsonb, 'usa lo justo y recibe 1');
select is(pg_temp.value('cobre') ->> 'number', '100', 'el sobrante queda en cobre');
select is(pg_temp.value('plata') ->> 'number', '1', 'la plata sube');
select is(pg_temp.batches_of_last_conversion(), 1::bigint, 'los dos cambios quedan en un lote');
select throws_ok($$ select public.convert_sheet_currency(pg_temp.sheet(), 'cobre', 'plata', 5000) $$, 'P0001', null, 'sin saldo avisa');
select throws_ok($$ select public.convert_sheet_currency(pg_temp.sheet(), 'cobre', 'plata', 10) $$, 'P0001', null, 'si recibiría 0, avisa');
select throws_ok($$ select public.convert_sheet_currency(pg_temp.sheet(), 'vida', 'plata', 1) $$, '22023', null, 'solo monedas');

-- ── Como Bruno ───────────────────────────────────────────────────────
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select public.convert_sheet_currency(pg_temp.sheet(), 'cobre', 'plata', 100) $$, '42501', null, 'un compañero no convierte');
select pg_temp.as_admin();
select is(pg_temp.value('cobre') ->> 'number', '100', 'lo rechazado no cambió nada');

select * from finish();
rollback;
