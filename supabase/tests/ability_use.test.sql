-- Tests pgTAP de Usar y Deshacer (FM parte 4): costos de recurso, usos y objeto, negativos, política del
-- mundo, todo o nada, lo oculto y el rastro.
--
-- Partida Los Lobos: Lyra (Ana) y Tork (Bruno). Lyra tiene «mana» (puede quedar en negativo, 10/100),
-- «aliento» (10/100, sin la marca), «vigor» (con fórmula, 2) y un objeto «Poción» (cantidad 2).
begin;
select plan(42);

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
create function pg_temp.lyra() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.ability(p_name text) returns uuid language sql security definer as $$
  select id from public.sheet_abilities where sheet_id = pg_temp.lyra() and name = p_name;
$$;
create function pg_temp.item(p_name text) returns uuid language sql security definer as $$
  select id from public.sheet_items where sheet_id = pg_temp.lyra() and name = p_name;
$$;
create function pg_temp.current_of(p_key text) returns numeric language sql security definer as $$
  select (value ->> 'current')::numeric from public.sheet_fields where sheet_id = pg_temp.lyra() and key = p_key;
$$;
create function pg_temp.quantity() returns integer language sql security definer as $$
  select quantity from public.sheet_items where sheet_id = pg_temp.lyra() and name = 'Poción';
$$;
create function pg_temp.uses_left(p_name text) returns integer language sql security definer as $$
  select uses_current from public.sheet_abilities where id = pg_temp.ability(p_name);
$$;
-- Crea una habilidad de Lyra con esos costos (y otros datos)
create function pg_temp.mk(p_name text, p_costs jsonb, p_extra jsonb default '{}') returns void language plpgsql as $$
declare v_id uuid;
begin
  v_id := public.create_sheet_ability(pg_temp.lyra(), p_name);
  perform public.update_sheet_ability(v_id, jsonb_build_object('costs', p_costs) || p_extra);
end;
$$;
create function pg_temp.mana(p_amount integer) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('kind', 'resource', 'key', 'mana', 'amount', p_amount));
$$;
-- El resultado de usar, o la pista del error («Faltan 2 de Maná.»)
create function pg_temp.use(p_name text, p_confirm boolean default false, p_maxes jsonb default '{}') returns jsonb
language sql as $$ select public.use_sheet_ability(pg_temp.ability(p_name), p_confirm, p_maxes); $$;
create function pg_temp.hint_of(p_name text, p_maxes jsonb default '{}') returns text language plpgsql as $$
declare v_hint text;
begin
  perform public.use_sheet_ability(pg_temp.ability(p_name), false, p_maxes);
  return 'sin error';
exception when others then
  get stacked diagnostics v_hint = pg_exception_hint;
  return v_hint;
end;
$$;
-- Los avisos de uso que quien mira recibe
create function pg_temp.uses() returns text language sql as $$
  select coalesce(string_agg(message, ',' order by created_at, id), '')
  from public.get_roll_log(pg_temp.world(), 'd1000000-0000-0000-0000-000000000000', 50) where kind = 'use';
$$;
create function pg_temp.crossed() returns bigint language sql as $$
  select count(*) from public.get_roll_log(pg_temp.world(), 'd1000000-0000-0000-0000-000000000000', 50)
  where kind = 'use' and undone_at is not null;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-ability-use', '11111111-1111-1111-1111-111111111111');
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
update public.world_members set active_participation_id = 'f1000000-0000-0000-0000-000000000000'
  where user_id = '22222222-2222-2222-2222-222222222222';
update public.world_members set active_participation_id = 'f2000000-0000-0000-0000-000000000000'
  where user_id = '33333333-3333-3333-3333-333333333333';
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f2000000-0000-0000-0000-000000000000');

insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, config, value, formula, origin, position)
select s.world_id, s.id, s.page_id, m.id, x.key, x.label, 'resource', x.config::jsonb, x.value::jsonb, x.formula, 'template', x.position
from public.character_sheets s
join public.sheet_modules m on m.sheet_id = s.id and m.key = 'identidad'
cross join (values
  ('mana', 'Maná', '{"display": "bar", "negative": true}', '{"current": 10, "max": 100}', null, 'z1'),
  ('aliento', 'Aliento', '{"display": "bar"}', '{"current": 10, "max": 100}', null, 'z2'),
  ('vigor', 'Vigor', '{"display": "bar", "negative": true}', '{"current": 2}', '10', 'z3')) as x (key, label, config, value, formula, position)
where s.id = pg_temp.lyra();
insert into public.sheet_items (world_id, sheet_id, name, quantity)
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.lyra(), 'Poción', 2);

-- Las habilidades de Lyra (las crea Ana; la oculta, el GM)
select pg_temp.as_ana();
select pg_temp.mk('Bola', pg_temp.mana(3));
select pg_temp.mk('Doble', pg_temp.mana(3) || jsonb_build_array(jsonb_build_object('kind', 'item', 'itemId', pg_temp.item('Poción'), 'amount', 5)));
select pg_temp.mk('Cargas', '[]', '{"usesMax": 1}');
select pg_temp.mk('Gran', pg_temp.mana(12));
select pg_temp.mk('Enorme', pg_temp.mana(150));
select pg_temp.mk('Pesado', jsonb_build_array(jsonb_build_object('kind', 'resource', 'key', 'aliento', 'amount', 12)));
select pg_temp.mk('Vigoroso', jsonb_build_array(jsonb_build_object('kind', 'resource', 'key', 'vigor', 'amount', 10)));
select pg_temp.mk('Tomar', jsonb_build_array(jsonb_build_object('kind', 'item', 'itemId', pg_temp.item('Poción'), 'amount', 1)));
select pg_temp.mk('Secreta', pg_temp.mana(1), '{"notify": "gm"}');
select pg_temp.mk('Oculta', pg_temp.mana(1));
select pg_temp.as_gm();
select public.set_sheet_ability_hidden(pg_temp.ability('Oculta'), true);

-- ── Usar y descontar ────────────────────────────────────────────────────
select pg_temp.as_ana();
select is(pg_temp.use('Bola') ->> 'status', 'used', 'Ana usa una habilidad de 3 de Maná');
select is(pg_temp.current_of('mana'), 7::numeric, 'el Maná baja de 10 a 7');
select pg_temp.as_bruno();
select is(pg_temp.uses(), 'Lyra usó Bola', 'un compañero ve el aviso en el registro');

-- ── Todo o nada ─────────────────────────────────────────────────────────
select pg_temp.as_ana();
select is(pg_temp.hint_of('Doble'), 'Falta 3 de Poción.', 'sin el objeto suficiente, bloquea y dice cuánto falta');
select is(pg_temp.current_of('mana'), 7::numeric, 'y el primer costo (Maná) no se descontó');
select is(pg_temp.quantity(), 2, 'ni se tocó el objeto');

-- ── Usos propios ────────────────────────────────────────────────────────
select is(pg_temp.use('Cargas') ->> 'status', 'used', 'una habilidad de un solo uso se usa');
select is(pg_temp.uses_left('Cargas'), 0, 'y se queda sin usos');
select is(pg_temp.hint_of('Cargas'), 'No quedan usos.', 'el segundo toque se bloquea');

-- ── Negativos con confirmación ──────────────────────────────────────────
select is(pg_temp.use('Gran') ->> 'message', 'Quedaría en −5/100.', 'bajo 0 pide confirmar y dice cuánto quedaría');
select is(pg_temp.use('Gran') ->> 'status', 'confirm', 'con el estado «confirm»');
select is(pg_temp.use('Gran', false, '{"mana": 200}') ->> 'message', 'Quedaría en −5/200.',
  'y con el máximo que calculó la app (efectos incluidos) también en un recurso sin fórmula');
select is(pg_temp.current_of('mana'), 7::numeric, 'y no cambió nada');
select is(pg_temp.use('Gran', true) ->> 'status', 'used', 'confirmado, se usa');
select is(pg_temp.current_of('mana'), -5::numeric, 'y el Maná queda en −5');
select pg_temp.as_admin();
update public.worlds set ability_use_policy = 'block' where id = pg_temp.world();
select pg_temp.as_ana();
select is(pg_temp.hint_of('Gran'), 'Faltan 17 de Maná.', 'con la política «bloquear», no deja quedar bajo 0');
select pg_temp.as_admin();
update public.worlds set ability_use_policy = 'warn' where id = pg_temp.world();
select pg_temp.as_ana();
select is(pg_temp.hint_of('Enorme'), 'Faltan 56 de Maná.', 'pasado el mínimo (−99) se bloquea siempre');
select is(pg_temp.hint_of('Pesado'), 'Faltan 2 de Aliento.', 'una barra sin la marca de negativo no baja de 0');
select is(pg_temp.current_of('aliento'), 10::numeric, 'y no se tocó');
select is(pg_temp.use('Vigoroso', false, '{"vigor": 50}') ->> 'message', 'Quedaría en −8/50.',
  'un recurso con fórmula usa el máximo que calculó la app');
select is(pg_temp.hint_of('Vigoroso'), 'Faltan 8 de Vigor.', 'y sin ese dato el piso es 0');

-- ── Costo de objeto ─────────────────────────────────────────────────────
select is(pg_temp.use('Tomar') ->> 'status', 'used', 'un costo de objeto se usa');
select is(pg_temp.quantity(), 1, 'y baja la cantidad');
select pg_temp.use('Tomar');
select is(pg_temp.hint_of('Tomar'), 'Falta 1 de Poción.', 'sin cantidad suficiente se bloquea');
select public.delete_sheet_item(pg_temp.item('Poción'));
select is(pg_temp.hint_of('Tomar'), 'El costo apunta a algo que ya no existe.', 'un objeto borrado también bloquea');

-- ── Avisos: solo al GM, y habilidades ocultas ───────────────────────────
select pg_temp.use('Secreta', true);
select pg_temp.as_bruno();
select is(position('Secreta' in pg_temp.uses()), 0, 'un aviso «solo GM» no le llega a un compañero');
select pg_temp.as_gm();
select ok(position('Lyra usó Secreta' in pg_temp.uses()) > 0, 'el GM lo ve');
select pg_temp.as_ana();
select throws_ok($$ select pg_temp.use('Oculta') $$, '42501', null, 'Ana no usa una habilidad oculta');
select pg_temp.as_gm();
select is(pg_temp.use('Oculta', true) ->> 'status', 'used', 'el GM sí la usa');
select ok(position('Lyra usó Oculta' in pg_temp.uses()) > 0, 'y el GM ve el aviso');
select pg_temp.as_ana();
select is(position('Oculta' in pg_temp.uses()), 0, 'Ana no ve el aviso de una habilidad oculta, aunque sea «para todos»');
select pg_temp.as_bruno();
select throws_ok($$ select pg_temp.use('Bola') $$, '42501', null, 'Bruno no usa en la ficha de Ana');
select pg_temp.as_gm();
select public.apply_view_as(pg_temp.world(), 'f1000000-0000-0000-0000-000000000000');
select throws_ok($$ select pg_temp.use('Bola') $$, '42501', null, '«Ver como…» no usa');
select public.apply_view_as(pg_temp.world(), null);

-- ── Deshacer ────────────────────────────────────────────────────────────
select pg_temp.as_ana();
select is(public.get_sheet_abilities(pg_temp.lyra()) #>> '{lastUse,id}' is not null, true,
  'Ana tiene un último uso para deshacer');
select ok(public.undo_sheet_ability_use(pg_temp.lyra()) ->> 'message' like '%Secreta%',
  'deshace el último uso suyo, y no el de la habilidad oculta que hizo el GM');
select is(pg_temp.current_of('mana'), -6::numeric, 'y suma de vuelta lo que había restado (−7 → −6)');
select pg_temp.as_gm();
select is(pg_temp.crossed(), 1::bigint, 'el aviso queda en el registro, marcado como deshecho');
select pg_temp.as_ana();
select ok(public.undo_sheet_ability_use(pg_temp.lyra()) ->> 'message' like '%No se pudo devolver%Poción%',
  'un objeto borrado se omite con aviso y el resto se deshace');
select pg_temp.as_admin();
update public.sheet_fields set value = '{"current": 95, "max": 100}' where sheet_id = pg_temp.lyra() and key = 'mana';
select pg_temp.as_ana();
select public.undo_sheet_ability_use(pg_temp.lyra());
select public.undo_sheet_ability_use(pg_temp.lyra());
select public.undo_sheet_ability_use(pg_temp.lyra());
select is(pg_temp.current_of('mana'), 100::numeric, 'devolver nunca pasa del máximo');
select is(pg_temp.uses_left('Cargas'), 1, 'y los usos de una habilidad vuelven');
select public.undo_sheet_ability_use(pg_temp.lyra());
select throws_ok($$ select public.undo_sheet_ability_use(pg_temp.lyra()) $$, 'P0001', null,
  'sin más usos propios, Ana no tiene nada que deshacer');
select pg_temp.as_gm();
select ok(public.undo_sheet_ability_use(pg_temp.lyra()) ->> 'message' like '%Oculta%', 'el GM sí deshace el de la habilidad oculta');

select * from finish();
rollback;
