-- Tests pgTAP de FP.4: la ficha del jugador se crea sola al unirse a una partida.
--
-- Campaña Norte (con plantilla de ficha) → partida Los Lobos. Campaña Sur (sin plantilla) → Halcones.
begin;
select plan(14);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true);
$$;
create function pg_temp.sheet_of(p_name text, p_playthrough uuid) returns uuid language sql security definer as $$
  select pa.sheet_page_id from public.participations pa join public.characters c on c.id = pa.character_id
  where c.name = p_name and pa.playthrough_id = p_playthrough;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-fichas', '11111111-1111-1111-1111-111111111111');
insert into public.campaigns (id, world_id, name) values
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Norte'),
  ('c0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'Sur');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'Los Lobos'),
  ('d0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000002', 'Halcones');
insert into public.playthrough_invites (world_id, playthrough_id, code) values
  ('a0000000-0000-0000-0000-000000000000', 'd0000000-0000-0000-0000-000000000001', 'LOBOS2026'),
  ('a0000000-0000-0000-0000-000000000000', 'd0000000-0000-0000-0000-000000000002', 'HALCON26');
insert into public.templates (id, world_id, name, blocks) values
  ('70000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Ficha básica',
   '[{"id": "t1", "type": "counter", "content": {"key": "vida", "label": "Vida", "value": 10}, "position": "a0"}]');

-- ── El GM elige la plantilla de ficha de la campaña ──────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ update public.campaigns set sheet_template_id = '70000000-0000-0000-0000-000000000001'
                   where id = 'c0000000-0000-0000-0000-000000000001' $$,
  'el GM elige "Ficha básica" para la campaña Norte');

-- ── Ana se une con un personaje nuevo ────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok($$ select * from public.join_playthrough('LOBOS2026', null, 'Lyra') $$,
  'Ana se une a Los Lobos con Lyra');
select isnt(pg_temp.sheet_of('Lyra', 'd0000000-0000-0000-0000-000000000001'), null,
  'Lyra ya tiene ficha en Los Lobos, sin esperar al GM');
select is((select title from public.pages where id = pg_temp.sheet_of('Lyra', 'd0000000-0000-0000-0000-000000000001')),
  'Ficha de Lyra · Los Lobos', 'Ana la ve');
select is((select string_agg(content ->> 'value', ',') from public.blocks
           where page_id = pg_temp.sheet_of('Lyra', 'd0000000-0000-0000-0000-000000000001')),
  '10', 'y sale de la plantilla de la campaña');

-- ── Bruno se une a la misma partida ──────────────────────────────────
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select lives_ok($$ select * from public.join_playthrough('LOBOS2026', null, 'Tork') $$,
  'Bruno se une a Los Lobos con Tork');
select is((select count(*)::int from public.pages where id = pg_temp.sheet_of('Lyra', 'd0000000-0000-0000-0000-000000000001')),
  0, 'Bruno no ve la ficha de Lyra');

select pg_temp.as_admin();
select is((select eff_visibility || '|' || array_to_string(eff_visible_to, ',') from public.pages
           where id = pg_temp.sheet_of('Tork', 'd0000000-0000-0000-0000-000000000001')),
  'custom|' || (select pa.id::text from public.participations pa join public.characters c on c.id = pa.character_id
                where c.name = 'Tork' and c.world_id = 'a0000000-0000-0000-0000-000000000000'),
  'la ficha de Tork solo es para Tork en Los Lobos');
select is((select count(distinct position)::int from public.pages
           where id in (pg_temp.sheet_of('Lyra', 'd0000000-0000-0000-0000-000000000001'),
                        pg_temp.sheet_of('Tork', 'd0000000-0000-0000-0000-000000000001'))),
  2, 'cada ficha va en su lugar dentro de la carpeta (una detrás de otra)');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.pages
           where id in (pg_temp.sheet_of('Lyra', 'd0000000-0000-0000-0000-000000000001'),
                        pg_temp.sheet_of('Tork', 'd0000000-0000-0000-0000-000000000001'))),
  2, 'el GM ve las dos');

-- ── Un personaje que ya existía, en una campaña sin plantilla ────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.join_playthrough('HALCON26', (select id from public.characters where name = 'Lyra' and world_id = 'a0000000-0000-0000-0000-000000000000'));
select is((select title || '|' || (select count(*) from public.blocks b where b.page_id = p.id)
           from public.pages p where p.id = pg_temp.sheet_of('Lyra', 'd0000000-0000-0000-0000-000000000002')),
  'Ficha de Lyra · Halcones|0', 'Lyra también tiene ficha en Halcones (en blanco: Sur no tiene plantilla)');

-- Volver a usar la invitación no le hace otra ficha
select public.join_playthrough('LOBOS2026', (select id from public.characters where name = 'Lyra' and world_id = 'a0000000-0000-0000-0000-000000000000'));
select pg_temp.as_admin();
select is((select count(*)::int from public.pages
           where title = 'Ficha de Lyra · Los Lobos' and deleted_at is null and world_id = 'a0000000-0000-0000-0000-000000000000'), 1,
  'volver a unirse no duplica la ficha');

-- ── Las piezas internas no se pueden llamar desde la web ─────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.build_participation_sheet(
                      (select id from public.participations limit 1)) $$,
  '42501', null, 'un jugador no puede hacerse fichas a mano');
select throws_ok($$ select public.instantiate_template('70000000-0000-0000-0000-000000000001', 'Copia') $$,
  '42501', null, 'ni usar plantillas por la puerta de atrás');

select * from finish();
rollback;
