-- Tests pgTAP de F5.5: fichas de partida (HIER-05, ROLE-09, SHEET-08).
--
-- Partidas Los Lobos (Lyra de Ana, Tork de Bruno) y Solo de Ana (Lyra otra vez).
begin;
select plan(26);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'intruso@test.local', '{"full_name": "Intruso"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true);
$$;
create function pg_temp.sheet(p_participation uuid) returns uuid language sql as $$
  select sheet_page_id from public.participations where id = p_participation;
$$;
create function pg_temp.value_of(p_block uuid) returns text language sql security definer as $$
  select content ->> 'value' from public.blocks where id = p_block;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Solo de Ana');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'),
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000');
update public.world_members set active_participation_id = 'f1000000-0000-0000-0000-000000000000'
  where user_id = '22222222-2222-2222-2222-222222222222';
update public.world_members set active_participation_id = 'f2000000-0000-0000-0000-000000000000'
  where user_id = '33333333-3333-3333-3333-333333333333';

-- ── Crear la ficha ────────────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.create_participation_sheet('f1000000-0000-0000-0000-000000000000') $$,
  '42501', null, 'un jugador no puede crear fichas');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.create_participation_sheet('f1000000-0000-0000-0000-000000000000', null, null, 'a9', 'a0') $$,
  'el GM crea la ficha de Lyra en Los Lobos');
select pg_temp.as_admin();
select is((select p.title || '|' || p.eff_visibility || '|' || array_to_string(p.eff_visible_to, ',') || '|' || p.playthrough_id
           from public.pages p where p.id = pg_temp.sheet('f1000000-0000-0000-0000-000000000000')),
  'Ficha de Lyra · Los Lobos|custom|f1000000-0000-0000-0000-000000000000|d1000000-0000-0000-0000-000000000000',
  'es de la partida y la ve su participación');
select is((select f.title || '|' || f.eff_visibility from public.pages f
           join public.pages p on p.parent_id = f.id
           where p.id = pg_temp.sheet('f1000000-0000-0000-0000-000000000000')),
  'Fichas · Los Lobos|gm', 'dentro de la carpeta de fichas de la partida, oculta');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.create_participation_sheet('f1000000-0000-0000-0000-000000000000') $$,
  'P0001', 'sheet_exists', 'no se crea una segunda ficha');

-- El GM rellena la ficha
insert into public.blocks (id, world_id, page_id, type, content, position, visibility, visible_to)
select x.id::uuid, 'a0000000-0000-0000-0000-000000000000', pg_temp.sheet('f1000000-0000-0000-0000-000000000000'),
       x.type, x.content::jsonb, x.pos, x.vis::public.visibility_level, x.aud::uuid[]
from (values
  ('b1000000-0000-0000-0000-000000000001', 'counter', '{"key": "vida", "label": "Vida", "value": 10, "min": 0, "max": 20, "step": 1}', 'a0', 'all', '{}'),
  ('b1000000-0000-0000-0000-000000000002', 'progress', '{"key": "mana", "label": "Maná", "value": 3, "max": 10, "max_formula": "", "color": "blue"}', 'a1', 'all', '{}'),
  ('b1000000-0000-0000-0000-000000000003', 'status_list', '{"items": [{"key": "veneno", "label": "Envenenada", "on": false}, {"key": "ciega", "label": "Cegada", "on": false}]}', 'a2', 'all', '{}'),
  ('b1000000-0000-0000-0000-000000000004', 'counter', '{"key": "corrupcion", "label": "Corrupción", "value": 4}', 'a3', 'gm', '{}'),
  ('b1000000-0000-0000-0000-000000000005', 'paragraph', '{"text": "Notas"}', 'a4', 'all', '{}'),
  ('b1000000-0000-0000-0000-000000000006', 'paragraph', '{"text": "Para Lyra"}', 'a5', 'custom', '{f1000000-0000-0000-0000-000000000000}'),
  ('b1000000-0000-0000-0000-000000000007', 'paragraph', '{"text": "Para Los Lobos"}', 'a6', 'custom', '{d1000000-0000-0000-0000-000000000000}')
) as x(id, type, content, pos, vis, aud);

-- ── Ana usa su ficha ──────────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select ok(public.can_see_page(pg_temp.sheet('f1000000-0000-0000-0000-000000000000')), 'Ana ve su ficha');
select is(public.use_sheet_block('b1000000-0000-0000-0000-000000000001', '{"value": 15}') ->> 'value', '15',
  'Ana cambia su Vida');
select is(public.use_sheet_block('b1000000-0000-0000-0000-000000000001', '{"value": 99}') ->> 'value', '20',
  'sin pasar del máximo');
select is(public.use_sheet_block('b1000000-0000-0000-0000-000000000001', '{"value": -5}') ->> 'value', '0',
  'ni bajar del mínimo');
select is(public.use_sheet_block('b1000000-0000-0000-0000-000000000002', '{"value": 50}') ->> 'value', '10',
  'la barra no pasa de su máximo fijo');
select is(public.use_sheet_block('b1000000-0000-0000-0000-000000000003', '{"index": 1, "on": true}') -> 'items' -> 1 ->> 'on',
  'true', 'marca una casilla de estado');
select throws_ok($$ select public.use_sheet_block('b1000000-0000-0000-0000-000000000004', '{"value": 0}') $$,
  '42501', null, 'no puede tocar un contador oculto (ni sabe que existe)');
select is(pg_temp.value_of('b1000000-0000-0000-0000-000000000004'), '4', 'que sigue igual');
select throws_ok($$ select public.use_sheet_block('b1000000-0000-0000-0000-000000000005', '{"value": 1}') $$,
  '22023', null, 'un párrafo no es un bloque de ficha');
select throws_ok($$ select public.use_sheet_block('b1000000-0000-0000-0000-000000000001', '{"value": "mucho"}') $$,
  '22023', null, 'un valor que no es un número, tampoco');
select throws_ok($$ select public.use_sheet_block('b1000000-0000-0000-0000-000000000003', '{"index": 7, "on": true}') $$,
  '22023', null, 'ni una casilla que no existe');
select ok((select count(*) >= 5 from public.sheet_events), 'cada cambio avisa a quien mira la ficha (tiempo real)');
select is((select count(*)::int from public.participations
           where id = 'f1000000-0000-0000-0000-000000000000' and sheet_page_id is null), 0, 'su ficha sigue enlazada');
update public.participations set sheet_page_id = null where id = 'f1000000-0000-0000-0000-000000000000';
select isnt(pg_temp.sheet('f1000000-0000-0000-0000-000000000000'), null, 'y no puede desenlazarla');

-- ── Bruno, con la ficha de otra ───────────────────────────────────────
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select throws_ok($$ select public.use_sheet_block('b1000000-0000-0000-0000-000000000001', '{"value": 1}') $$,
  '42501', null, 'Bruno no puede usar la ficha de Lyra');
select is((select count(*)::int from public.sheet_events), 0, 'ni recibe sus avisos');

-- ── Copiar la ficha a otra partida del mismo personaje ────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$
  select public.create_participation_sheet('f2000000-0000-0000-0000-000000000000', null, 'f1000000-0000-0000-0000-000000000000')
$$, '22023', null, 'no se copia la ficha de otro personaje');
select lives_ok($$
  select public.create_participation_sheet('f3000000-0000-0000-0000-000000000000', null, 'f1000000-0000-0000-0000-000000000000')
$$, 'el GM copia la ficha de Lyra a Solo de Ana');
select pg_temp.as_admin();
select is((select string_agg(coalesce(content ->> 'value', content ->> 'text', 'casillas') || ':' || eff_visibility
                             || coalesce(':' || array_to_string(visible_to, ','), ''), ', ' order by position)
           from public.blocks where page_id = pg_temp.sheet('f3000000-0000-0000-0000-000000000000')),
  '0:custom:, 10:custom:, casillas:custom:, 4:gm:, Notas:custom:, Para Lyra:custom:f3000000-0000-0000-0000-000000000000, Para Los Lobos:gm:',
  'con sus valores; lo de Lyra en Los Lobos pasa a Lyra en Solo de Ana y lo de la partida Los Lobos queda oculto (F-25)');

-- ── Desde un molde ────────────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$
  select public.create_participation_sheet('f2000000-0000-0000-0000-000000000000',
    (select id from public.sheet_templates where world_id = 'a0000000-0000-0000-0000-000000000000' and preset = 'rolleandou'))
$$, 'la ficha de Tork sale de un molde');
select pg_temp.as_admin();
select is((select (select count(*) from public.sheet_fields f join public.character_sheets s on s.id = f.sheet_id
                   where s.page_id = p.id and f.key = 'mana')::text || '|'
                  || p.eff_visibility || '|' || array_to_string(p.eff_visible_to, ',') || '|' || p.playthrough_id
           from public.pages p where p.id = pg_temp.sheet('f2000000-0000-0000-0000-000000000000')),
  '1|custom|f2000000-0000-0000-0000-000000000000|d1000000-0000-0000-0000-000000000000',
  'con los campos del molde y revelada solo a Tork en Los Lobos');

select * from finish();
rollback;
