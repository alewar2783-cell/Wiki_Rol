-- Tests pgTAP de cambiar la ficha sin internet (T6c, receive_sheet_sends): los números se suman, repetir la lista no aplica nada
-- dos veces, y lo que no se puede aplicar responde siempre igual, sin delatar que algo está oculto.
begin;
select plan(29);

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
create function pg_temp.sheet(p_part text default 'f1') returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = (p_part || '000000-0000-0000-0000-000000000000')::uuid;
$$;
create function pg_temp.field(p_key text, p_part text default 'f1') returns uuid language sql security definer as $$
  select id from public.sheet_fields where sheet_id = pg_temp.sheet(p_part) and key = p_key;
$$;
create function pg_temp.val(p_key text) returns jsonb language sql security definer as $$
  select value from public.sheet_fields where id = pg_temp.field(p_key);
$$;
create function pg_temp.item(p_name text) returns uuid language sql security definer as $$
  select id from public.sheet_items where sheet_id = pg_temp.sheet() and name = p_name;
$$;
create function pg_temp.ability(p_name text) returns uuid language sql security definer as $$
  select id from public.sheet_abilities where sheet_id = pg_temp.sheet() and name = p_name;
$$;
-- El identificador que puso el dispositivo
create function pg_temp.k(p_n int) returns uuid language sql immutable as $$
  select ('60000000-0000-4000-8000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;
create function pg_temp.c(p_n int, p_do text, p_target uuid, p_rest jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('id', pg_temp.k(p_n), 'do', p_do, 'target', p_target) || p_rest;
$$;
create function pg_temp.minus(p_n int, p_target uuid, p_part text default 'current') returns jsonb language sql as $$
  select pg_temp.c(p_n, 'field', p_target, jsonb_build_object('part', p_part, 'delta', -5));
$$;
-- Envía la lista y devuelve solo los resultados, en orden
create function pg_temp.send(variadic p_changes jsonb[]) returns text language sql as $$
  select string_agg(r ->> 'result', ',' order by n)
  from jsonb_array_elements(public.receive_sheet_sends(pg_temp.sheet(), to_jsonb(p_changes))) with ordinality as t(r, n);
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-sends', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name)
  values ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name)
  values ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f2000000-0000-0000-0000-000000000000');
insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, config, value, origin, position, is_hidden, archived_at)
select s.world_id, s.id, s.page_id, m.id, x.key, x.label, x.kind::public.sheet_field_kind, x.config::jsonb, x.value::jsonb, 'template', x.position, x.hidden, x.archived
from public.character_sheets s
join public.sheet_modules m on m.sheet_id = s.id and m.key = 'identidad'
cross join (values
  ('t_vida', 'Vida', 'resource', '{"display": "bar", "negative": true}', '{"current": 15, "max": 20}', 'z1', false, null::timestamptz),
  ('t_oculta', 'Oculta', 'resource', '{"display": "bar"}', '{"current": 15, "max": 20}', 'z2', true, null),
  ('t_vieja', 'Vieja', 'resource', '{"display": "bar"}', '{"current": 15, "max": 20}', 'z3', false, now()),
  ('t_oro', 'Oro', 'number', '{"coin_value": 1}', '{"number": 4}', 'z4', false, null),
  ('t_apodo', 'Apodo', 'text', '{}', '{"text": "Lince"}', 'z5', false, null),
  ('t_mote', 'Mote', 'text', '{}', '{"text": "SECRETO"}', 'z6', true, null)) as x (key, label, kind, config, value, position, hidden, archived);

select is(has_table_privilege('authenticated', 'public.sheet_sends', 'select, insert, update, delete'), false,
  'nadie lee ni escribe el registro de envíos');

-- ── Los números se suman, y una sola vez ─────────────────────────────
-- Con 20 de vida perdió 5 sin conexión; mientras tanto el GM le subió 3
select pg_temp.as_gm();
select public.change_sheet_field(pg_temp.field('t_vida'), '{"current": 18}');
select pg_temp.as_ana();
select is(pg_temp.send(pg_temp.minus(1, pg_temp.field('t_vida'))), 'applied', 'un cambio de vida se aplica');
select is(pg_temp.val('t_vida') ->> 'current', '13', 'sumado a lo que cambió el GM');
select is(pg_temp.send(pg_temp.minus(1, pg_temp.field('t_vida')), pg_temp.minus(1, pg_temp.field('t_vida'))), 'applied,applied',
  'repetir el envío responde lo mismo');
select is(pg_temp.val('t_vida') ->> 'current', '13', 'y no lo aplica otra vez');
select is(pg_temp.send(pg_temp.c(2, 'field', pg_temp.field('t_vida'), '{"part": "current", "delta": 99}'),
                       pg_temp.minus(3, pg_temp.field('t_oro'), 'number')), 'applied,applied', 'lo que se pasa de un tope se aplica');
select is((pg_temp.val('t_vida') ->> 'current') || '/' || (pg_temp.val('t_oro') ->> 'number'), '20/0', 'hasta el tope de la ficha');

-- ── Un texto que también cambió en la web ────────────────────────────
select is(pg_temp.send(pg_temp.c(4, 'field', pg_temp.field('t_apodo'), '{"part": "text", "value": "Búho", "seen": "Zorro"}')),
  'changed', 'si en la web dice otra cosa, no se pisa');
select is(pg_temp.val('t_apodo') ->> 'text', 'Lince', 'y queda como estaba');
select is(pg_temp.send(pg_temp.c(4, 'field', pg_temp.field('t_apodo'), '{"part": "text", "value": "Búho", "seen": "Lince"}')),
  'applied', 'al elegir lo suyo, el mismo envío se aplica');

-- ── Nada delata lo oculto ────────────────────────────────────────────
select is(pg_temp.send(
    pg_temp.minus(10, pg_temp.field('t_vida')),
    pg_temp.minus(11, pg_temp.field('t_oculta')),
    pg_temp.minus(12, pg_temp.field('t_vieja')),
    pg_temp.minus(13, pg_temp.field('t_vida', 'f2')),
    pg_temp.minus(14, gen_random_uuid()),
    pg_temp.c(15, 'field', pg_temp.field('t_mote'), '{"part": "text", "value": "x", "seen": "y"}'),
    pg_temp.c(16, 'field', pg_temp.field('t_mote'), '{"part": "text", "value": "x", "seen": "SECRETO"}'),
    pg_temp.minus(17, pg_temp.field('t_vida'))),
  'applied,failed,failed,failed,failed,failed,failed,applied',
  'oculto, archivado, ajeno o inexistente responden lo mismo, y no frenan a los demás');
select is((select string_agg(k, ',' order by k) from jsonb_array_elements(
             public.receive_sheet_sends(pg_temp.sheet(), jsonb_build_array(pg_temp.minus(11, pg_temp.field('t_oculta'))))) as r,
             jsonb_object_keys(r) as k), 'id,result', 'la respuesta no dice por qué');
select is((pg_temp.val('t_vida') ->> 'current') || '/' || (pg_temp.val('t_oculta') ->> 'current') || '/' || (pg_temp.val('t_mote') ->> 'text'),
  '10/15/SECRETO', 'y lo oculto queda como estaba');

-- ── Objetos ──────────────────────────────────────────────────────────
-- Lo que se agregó sin conexión se nombra por el identificador del envío
select is(pg_temp.send(
    jsonb_build_object('id', pg_temp.k(20), 'do', 'add-item', 'name', 'Cuerda', 'patch', '{"quantity": 3, "types": ["Arma"]}'::jsonb),
    pg_temp.c(21, 'item', pg_temp.k(20), '{"part": "equipped", "value": true, "seen": false}'),
    pg_temp.c(22, 'item', pg_temp.k(20), '{"part": "quantity", "delta": -1}')),
  'applied,applied,applied', 'un objeto nuevo llega, equipado y con lo que se gastó');
select is(pg_temp.send(
    jsonb_build_object('id', pg_temp.k(20), 'do', 'add-item', 'name', 'Cuerda', 'patch', '{}'::jsonb),
    pg_temp.c(23, 'item', pg_temp.k(20), '{"part": "quantity", "delta": -1}')), 'applied,applied',
  'si se repite el envío no se agrega otro, y lo que sigue lo encuentra');
select pg_temp.as_admin();
select is((select string_agg(concat_ws('/', name, quantity, equipped, types), ',') from public.sheet_items
           where sheet_id = pg_temp.sheet() and name = 'Cuerda'), 'Cuerda/1/t/{Arma}', 'hay una sola cuerda');
select pg_temp.as_ana();
select is(pg_temp.send(jsonb_build_object('id', pg_temp.k(24), 'do', 'add-item', 'name', 'Rota', 'patch', '{"grade": 99}'::jsonb)),
  'failed', 'un objeto con un dato que no vale no se aplica');
select is(pg_temp.item('Rota'), null, 'ni queda a medias');
select is(pg_temp.send(pg_temp.c(25, 'delete-item', pg_temp.item('Cuerda')),
                       pg_temp.c(26, 'item', pg_temp.item('Cuerda'), '{"part": "quantity", "delta": 1}')),
  'applied,failed', 'uno borrado ya no se cambia, y responde como lo oculto');

-- ── Habilidades ──────────────────────────────────────────────────────
select is(pg_temp.send(
    jsonb_build_object('id', pg_temp.k(30), 'do', 'add-ability', 'name', 'Bola',
      'patch', jsonb_build_object('costs', jsonb_build_array(jsonb_build_object('kind', 'resource', 'key', 't_vida', 'amount', 4)))),
    pg_temp.c(31, 'use', pg_temp.k(30)), pg_temp.c(31, 'use', pg_temp.k(30)), pg_temp.c(32, 'use', pg_temp.k(30)),
    pg_temp.c(33, 'use', pg_temp.k(30))),
  'applied,applied,applied,applied,confirm', 'usar una habilidad gasta una sola vez, y avisa si no alcanza');
select is(pg_temp.val('t_vida') ->> 'current', '2', 'el gasto es el de siempre');
select is(pg_temp.send(pg_temp.c(34, 'ability', pg_temp.ability('Bola'), '{"part": "usesMax", "value": 3, "seen": null}'),
                       pg_temp.c(35, 'ability', pg_temp.ability('Bola'), '{"part": "usesCurrent", "delta": -1}'),
                       pg_temp.c(37, 'ability', pg_temp.ability('Bola'), '{"part": "usesCurrent", "delta": 5}')),
  'applied,applied,applied', 'editar una habilidad y recuperar usos');
select pg_temp.as_admin();
select is((select uses_current from public.sheet_abilities where id = pg_temp.ability('Bola')), 3, 'los usos no pasan del máximo');
select pg_temp.as_ana();
select is(pg_temp.send(pg_temp.c(36, 'delete-ability', pg_temp.ability('Bola'))), 'applied', 'borrar una habilidad');

-- ── Quién puede, y la auditoría ──────────────────────────────────────
select pg_temp.as_bruno();
select throws_ok($$ select public.receive_sheet_sends(pg_temp.sheet(), jsonb_build_array(pg_temp.minus(1, pg_temp.field('t_vida')))) $$,
  '42501', null, 'un compañero no cambia la ficha de otro');
select throws_ok($$ select public.receive_sheet_sends(gen_random_uuid(), jsonb_build_array(pg_temp.minus(1, pg_temp.field('t_vida')))) $$,
  '42501', null, 'una ficha que no existe responde lo mismo');
select pg_temp.as_gm();
select throws_ok($$ select public.receive_sheet_sends(pg_temp.sheet(), jsonb_build_array(pg_temp.minus(1, pg_temp.field('t_vida')))) $$,
  '42501', null, 'el GM no usa este camino');
select pg_temp.as_admin();
select is((select string_agg(distinct a.via, ',') from public.audit_log a
           where a.table_name in ('sheet_fields', 'sheet_items', 'sheet_abilities')
             and a.actor_user_id = '22222222-2222-2222-2222-222222222222'), 'offline', 'en la auditoría queda «Sin conexión»');
select is((select count(*)::int from public.change_batches b where b.via = 'offline'
           and not exists (select 1 from public.audit_log a where a.batch_id = b.id)), 0, 'un envío en el que nada cambió no deja rastro');

select * from finish();
rollback;
