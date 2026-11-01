-- Tests pgTAP de los objetos de una ficha: permisos, límites, espacios y borrado.
--
-- Partida Los Lobos: Lyra (Ana, molde Rolleandou) y Tork (Bruno).
begin;
select plan(31);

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
create function pg_temp.sheet() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.field(p_key text) returns uuid language sql security definer as $$
  select id from public.sheet_fields where sheet_id = pg_temp.sheet() and key = p_key;
$$;
create function pg_temp.item(p_name text) returns uuid language sql security definer as $$
  select id from public.sheet_items where sheet_id = pg_temp.sheet() and name = p_name;
$$;
create function pg_temp.names(p_list jsonb) returns text language sql as $$
  select string_agg(e ->> 'name', ',' order by e ->> 'name') from jsonb_array_elements(p_list) as e;
$$;
create function pg_temp.make_item(p_name text, p_slot text default null, p_cost integer default 1) returns void
language plpgsql as $$
declare v_id uuid;
begin
  v_id := public.create_sheet_item(pg_temp.sheet(), p_name);
  perform public.update_sheet_item(v_id, jsonb_build_object('slot_key', p_slot, 'slot_cost', p_cost));
end;
$$;
-- La pista del último slot_full
create function pg_temp.equip_hint(p_name text) returns text language plpgsql as $$
begin
  perform public.set_sheet_item_equipped(pg_temp.item(p_name), true);
  return null;
exception when others then
  declare v_hint text;
  begin
    get stacked diagnostics v_hint = pg_exception_hint;
    return v_hint;
  end;
end;
$$;
create function pg_temp.equipped(p_name text) returns boolean language sql security definer as $$
  select equipped from public.sheet_items where id = pg_temp.item(p_name);
$$;
create function pg_temp.set_public(p_public boolean) returns void language sql security definer as $$
  update public.sheet_modules set is_public = p_public where sheet_id = pg_temp.sheet() and key = 'objetos';
$$;
create function pg_temp.archive_field(p_key text) returns void language sql security definer as $$
  update public.sheet_fields set archived_at = now() where id = pg_temp.field(p_key);
$$;
create function pg_temp.rolleandou() returns uuid language sql security definer as $$
  select id from public.sheet_templates
  where world_id = 'a0000000-0000-0000-0000-000000000000' and preset = 'rolleandou';
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-items', '11111111-1111-1111-1111-111111111111');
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
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000', pg_temp.rolleandou());
select public.build_participation_sheet('f2000000-0000-0000-0000-000000000000', pg_temp.rolleandou());

-- ── Permisos ─────────────────────────────────────────────────────────
select pg_temp.as_ana();
select lives_ok($$ select public.create_sheet_item(pg_temp.sheet(), 'Anillo') $$, 'la dueña crea');
select pg_temp.as_bruno();
select throws_ok($$ select public.update_sheet_item(pg_temp.item('Anillo'), '{"quantity": 2}') $$, '42501', null, 'un compañero no edita');
select throws_ok($$ insert into public.sheet_items (world_id, sheet_id, name)
                    values ('a0000000-0000-0000-0000-000000000000', pg_temp.sheet(), 'x') $$, '42501', null, 'nadie escribe directo');
select is(public.get_sheet_items(pg_temp.sheet()), null, 'con objetos privado, un compañero no recibe la lista');
select pg_temp.set_public(true);
select is(pg_temp.names(public.get_sheet_items(pg_temp.sheet()) -> 'items'), 'Anillo', 'con objetos público, la recibe');
select is(public.get_sheet_items(pg_temp.sheet()) -> 'items' -> 0 ->> 'pageId', null, 'un compañero nunca recibe la página');
select is(public.get_sheet_items(pg_temp.sheet()) -> 'mates', '[]'::jsonb, 'un compañero no recibe la lista para dar');
select pg_temp.set_public(false);
select pg_temp.as_gm();
select public.apply_view_as('a0000000-0000-0000-0000-000000000000', 'f1000000-0000-0000-0000-000000000000');
select throws_ok($$ select public.update_sheet_item(pg_temp.item('Anillo'), '{"quantity": 2}') $$, '42501', null, 'Ver como no escribe');
select public.apply_view_as('a0000000-0000-0000-0000-000000000000', null);

-- ── Límites ──────────────────────────────────────────────────────────
select pg_temp.as_ana();
select throws_ok($$ select public.update_sheet_item(pg_temp.item('Anillo'), '{"quantity": -1}') $$, '22023', null, 'cantidad no negativa');
select throws_ok($$ select public.update_sheet_item(pg_temp.item('Anillo'), '{"desconocido": 1}') $$, '22023', null, 'clave desconocida');
select throws_ok($$ select public.create_sheet_item(pg_temp.sheet(), '   ') $$, '22023', null, 'un nombre vacío no');
select is(public.get_sheet_items(pg_temp.sheet()) -> 'options' -> 'rarities' ->> 0, 'Común', 'las listas salen del molde');
select is(public.get_sheet_items(pg_temp.sheet()) -> 'mates' -> 0 ->> 'characterName', 'Tork', 'la dueña ve a quién puede dar');

-- ── Espacios: esp_lentes con capacidad 1 y esp_guantes con 2 ─────────
select pg_temp.make_item('Lentes A', 'esp_lentes');
select pg_temp.make_item('Lentes B', 'esp_lentes');
select pg_temp.make_item('Guante', 'esp_guantes');
select pg_temp.make_item('Sin espacio');
select pg_temp.make_item('Raro', 'esp_que_no_existe');
select lives_ok($$ select public.set_sheet_item_equipped(pg_temp.item('Lentes A'), true) $$, 'entra en el último lugar');
select throws_ok($$ select public.set_sheet_item_equipped(pg_temp.item('Lentes B'), true) $$, 'P0001', 'slot_full', 'el siguiente bloquea');
select matches(pg_temp.equip_hint('Lentes B'), 'Lentes.*1/1', 'dice qué espacio y cuánto ocupa');
select pg_temp.as_gm();
select throws_ok($$ select public.set_sheet_item_equipped(pg_temp.item('Lentes B'), true) $$, 'P0001', 'slot_full', 'también para el GM');
select pg_temp.as_ana();
select lives_ok($$ select public.set_sheet_item_equipped(pg_temp.item('Lentes A'), true) $$, 'volver a equipar lo equipado no suma');
select lives_ok($$ select public.set_sheet_item_equipped(pg_temp.item('Sin espacio'), true) $$, 'sin espacio no tiene límite');
select lives_ok($$ select public.set_sheet_item_equipped(pg_temp.item('Raro'), true) $$, 'un espacio que no existe tampoco');
select public.set_sheet_item_equipped(pg_temp.item('Guante'), true);
select throws_ok($$ select public.update_sheet_item(pg_temp.item('Guante'), '{"slot_cost": 3}') $$, 'P0001', 'slot_full', 'cambiar lo que ocupa sigue la regla');
select pg_temp.as_gm();
select lives_ok($$ select public.change_sheet_field(pg_temp.field('esp_lentes'), '{"capacity": 0}') $$, 'el GM puede bajar el límite');
select ok(pg_temp.equipped('Lentes A'), 'nada se desequipa');
select pg_temp.as_ana();
select throws_ok($$ select public.set_sheet_item_equipped(pg_temp.item('Lentes B'), true) $$, 'P0001', 'slot_full', 'y no entra nada más');
select lives_ok($$ select public.update_sheet_item(pg_temp.item('Lentes A'), '{"quantity": 2}') $$, 'igual se edita lo que ya estaba');
select pg_temp.archive_field('esp_lentes');
select lives_ok($$ select public.set_sheet_item_equipped(pg_temp.item('Lentes B'), true) $$, 'un espacio archivado deja equipar');

-- ── Borrar ───────────────────────────────────────────────────────────
select lives_ok($$ select public.delete_sheet_item(pg_temp.item('Lentes A')) $$, 'borra');
select is(pg_temp.names(public.get_sheet_items(pg_temp.sheet()) -> 'deleted'), 'Lentes A', 'aparece entre los borrados');
select pg_temp.set_public(true);
select pg_temp.as_bruno();
select is(public.get_sheet_items(pg_temp.sheet()) -> 'deleted', '[]'::jsonb, 'un compañero no ve borrados');
select pg_temp.as_ana();
select lives_ok($$ select public.restore_sheet_item(pg_temp.item('Lentes A')) $$, 'restaura');
select ok(not pg_temp.equipped('Lentes A'), 'vuelve desequipado');

select * from finish();
rollback;
