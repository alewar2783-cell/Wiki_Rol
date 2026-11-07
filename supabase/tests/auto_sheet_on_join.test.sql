-- Tests pgTAP: la ficha del jugador se crea sola al unirse, desde el molde predeterminado del mundo.
--
-- Partidas Los Lobos y Halcones del mismo mundo.
begin;
select plan(21);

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
create function pg_temp.part_of(p_name text, p_playthrough uuid) returns uuid language sql security definer as $$
  select pa.id from public.participations pa join public.characters c on c.id = pa.character_id
  where c.name = p_name and pa.playthrough_id = p_playthrough;
$$;
create function pg_temp.page_of(p_name text, p_playthrough uuid) returns uuid language sql security definer as $$
  select pa.sheet_page_id from public.participations pa where pa.id = pg_temp.part_of(p_name, p_playthrough);
$$;
create function pg_temp.sheet_of(p_name text, p_playthrough uuid) returns uuid language sql security definer as $$
  select s.id from public.character_sheets s where s.participation_id = pg_temp.part_of(p_name, p_playthrough);
$$;
create function pg_temp.field(p_sheet uuid, p_key text) returns jsonb language sql security definer as $$
  select f.value from public.sheet_fields f where f.sheet_id = p_sheet and f.key = p_key;
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-fichas', '11111111-1111-1111-1111-111111111111'),
  ('a0000000-0000-0000-0000-000000000009', 'Otro', 'otro-fichas', '11111111-1111-1111-1111-111111111111');
insert into public.campaigns (id, world_id, name) values
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'Los Lobos'),
  ('d0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000001', 'Halcones');
insert into public.playthrough_invites (world_id, playthrough_id, code) values
  ('a0000000-0000-0000-0000-000000000000', 'd0000000-0000-0000-0000-000000000001', 'LOBOS2026'),
  ('a0000000-0000-0000-0000-000000000000', 'd0000000-0000-0000-0000-000000000002', 'HALCON26');

-- ── Ana se une con un personaje nuevo ────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select lives_ok($$ select * from public.join_playthrough('LOBOS2026', null, 'Lyra') $$,
  'Ana se une a Los Lobos con Lyra');
select is((select title from public.pages where id = pg_temp.page_of('Lyra', 'd0000000-0000-0000-0000-000000000001')),
  'Ficha de Lyra · Los Lobos', 'ya tiene ficha, sin esperar al GM, y la ve');
select is(pg_temp.field(pg_temp.sheet_of('Lyra', 'd0000000-0000-0000-0000-000000000001'), 'fuerza'), '{"number": 10}'::jsonb,
  'con los valores del molde predeterminado (D&D)');

select pg_temp.as_admin();
select is((select s.applied_version from public.character_sheets s
           where s.id = pg_temp.sheet_of('Lyra', 'd0000000-0000-0000-0000-000000000001')),
  (select t.version from public.worlds w join public.sheet_templates t on t.id = w.default_sheet_template_id
   where w.id = 'a0000000-0000-0000-0000-000000000000'),
  'queda anotada la versión del molde');
select is((select count(*)::int from public.sheet_modules
           where sheet_id = pg_temp.sheet_of('Lyra', 'd0000000-0000-0000-0000-000000000001')), 13,
  'con todos los módulos del molde (el de habilidades y el de mini-fichas incluidos)');

-- ── Bruno se une a la misma partida ──────────────────────────────────
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select lives_ok($$ select * from public.join_playthrough('LOBOS2026', null, 'Tork') $$,
  'Bruno se une a Los Lobos con Tork');
select is((select count(*)::int from public.pages where id = pg_temp.page_of('Lyra', 'd0000000-0000-0000-0000-000000000001')),
  0, 'Bruno no ve la página de la ficha de Lyra');

select pg_temp.as_admin();
select is((select eff_visibility || '|' || array_to_string(eff_visible_to, ',') from public.pages
           where id = pg_temp.page_of('Tork', 'd0000000-0000-0000-0000-000000000001')),
  'custom|' || pg_temp.part_of('Tork', 'd0000000-0000-0000-0000-000000000001'),
  'la ficha de Tork solo es para Tork en Los Lobos');
select is((select count(distinct position)::int from public.pages
           where id in (pg_temp.page_of('Lyra', 'd0000000-0000-0000-0000-000000000001'),
                        pg_temp.page_of('Tork', 'd0000000-0000-0000-0000-000000000001'))),
  2, 'cada ficha va en su lugar dentro de la carpeta (una detrás de otra)');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.pages
           where id in (pg_temp.page_of('Lyra', 'd0000000-0000-0000-0000-000000000001'),
                        pg_temp.page_of('Tork', 'd0000000-0000-0000-0000-000000000001'))),
  2, 'el GM ve las dos');

-- ── Volver a unirse no duplica ───────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select public.join_playthrough('LOBOS2026', (select id from public.characters where name = 'Lyra' and world_id = 'a0000000-0000-0000-0000-000000000000'));
select pg_temp.as_admin();
select is((select count(*)::int from public.character_sheets
           where participation_id = pg_temp.part_of('Lyra', 'd0000000-0000-0000-0000-000000000001')), 1,
  'volver a unirse no duplica la ficha');

-- ── Cambiar el predeterminado solo afecta a quien se une después ─────
select pg_temp.as_admin();
update public.worlds set default_sheet_template_id =
  (select id from public.sheet_templates where world_id = 'a0000000-0000-0000-0000-000000000000' and preset = 'rolleandou')
  where id = 'a0000000-0000-0000-0000-000000000000';
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select public.join_playthrough('HALCON26', null, 'Mira');
select isnt(pg_temp.field(pg_temp.sheet_of('Mira', 'd0000000-0000-0000-0000-000000000002'), 'mana'), null,
  'quien se une después recibe el molde nuevo');
select is(pg_temp.field(pg_temp.sheet_of('Lyra', 'd0000000-0000-0000-0000-000000000001'), 'mana'), null,
  'y la ficha que ya existía no cambia');

-- ── Crear con otro molde ─────────────────────────────────────────────
select pg_temp.as_admin();
insert into public.participations (id, world_id, playthrough_id, character_id)
select 'f0000000-0000-0000-0000-000000000001', world_id, 'd0000000-0000-0000-0000-000000000002', id
from public.characters where name = 'Lyra' and world_id = 'a0000000-0000-0000-0000-000000000000';
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.create_participation_sheet('f0000000-0000-0000-0000-000000000001',
    (select id from public.sheet_templates where world_id = 'a0000000-0000-0000-0000-000000000009' limit 1)) $$,
  '22023', null, 'un molde de otro mundo da error');

-- ── Copiar una ficha ─────────────────────────────────────────────────
select pg_temp.as_admin();
update public.sheet_fields set value = '{"number": 17}'
  where sheet_id = pg_temp.sheet_of('Lyra', 'd0000000-0000-0000-0000-000000000001') and key = 'fuerza';
insert into public.blocks (world_id, page_id, type, content)
values ('a0000000-0000-0000-0000-000000000000', pg_temp.page_of('Lyra', 'd0000000-0000-0000-0000-000000000001'),
        'paragraph', '{"text": "Notas"}');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.create_participation_sheet('f0000000-0000-0000-0000-000000000001', null,
    pg_temp.part_of('Tork', 'd0000000-0000-0000-0000-000000000001')) $$,
  '22023', null, 'copiar de otro personaje da error');
select lives_ok($$ select public.create_participation_sheet('f0000000-0000-0000-0000-000000000001', null,
    pg_temp.part_of('Lyra', 'd0000000-0000-0000-0000-000000000001')) $$,
  'el GM copia la ficha de Lyra a Halcones');
select is(pg_temp.field(pg_temp.sheet_of('Lyra', 'd0000000-0000-0000-0000-000000000002'), 'fuerza'), '{"number": 17}'::jsonb,
  'la copia conserva el valor cambiado');
select is((select count(*)::int from public.blocks
           where page_id = pg_temp.page_of('Lyra', 'd0000000-0000-0000-0000-000000000002')), 1, 'y los bloques de notas');
select pg_temp.as_admin();
update public.sheet_fields set value = '{"number": 3}'
  where sheet_id = pg_temp.sheet_of('Lyra', 'd0000000-0000-0000-0000-000000000002') and key = 'fuerza';
select is(pg_temp.field(pg_temp.sheet_of('Lyra', 'd0000000-0000-0000-0000-000000000001'), 'fuerza'), '{"number": 17}'::jsonb,
  'después cada ficha evoluciona por separado');

-- ── Las piezas internas no se pueden llamar desde la web ─────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.build_participation_sheet(
                      (select id from public.participations limit 1)) $$,
  '42501', null, 'un jugador no puede hacerse fichas a mano');
select throws_ok($$ select public.create_participation_sheet(
                      pg_temp.part_of('Tork', 'd0000000-0000-0000-0000-000000000001')) $$,
  '42501', null, 'ni pedirlas como GM');

select * from finish();
rollback;
