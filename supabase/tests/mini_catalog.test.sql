-- Tests pgTAP del catálogo de modelos de mini-ficha (FM parte 5): crear, publicar, invocar y guardar como modelo.
begin;
select plan(35);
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
create function pg_temp.lyra() returns uuid language sql as $$ select 'f1000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.tpl(p_preset text) returns uuid language sql security definer as $$
  select id from public.sheet_templates where world_id = 'a0000000-0000-0000-0000-000000000000' and preset = p_preset;
$$;
create function pg_temp.model(p_name text) returns uuid language sql security definer as $$
  select id from public.character_sheets where kind = 'model' and name = p_name order by created_at limit 1;
$$;
create function pg_temp.mini(p_name text) returns uuid language sql security definer as $$
  select id from public.character_sheets where kind = 'mini' and name = p_name order by created_at limit 1;
$$;
create function pg_temp.item_of(p_sheet uuid, p_name text) returns uuid language sql security definer as $$
  select id from public.sheet_items where sheet_id = p_sheet and name = p_name;
$$;
create function pg_temp.quantity_of(p_sheet uuid, p_name text) returns integer language sql security definer as $$
  select quantity from public.sheet_items where sheet_id = p_sheet and name = p_name;
$$;
create function pg_temp.ability_of(p_sheet uuid, p_name text) returns uuid language sql security definer as $$
  select id from public.sheet_abilities where sheet_id = p_sheet and name = p_name;
$$;
create function pg_temp.cost_item(p_sheet uuid, p_name text) returns uuid language sql security definer as $$
  select (costs -> 0 ->> 'itemId')::uuid from public.sheet_abilities where sheet_id = p_sheet and name = p_name;
$$;
create function pg_temp.temps_of(p_sheet uuid) returns bigint language sql security definer as $$
  select count(*) from public.sheet_temp_effects where sheet_id = p_sheet and name = 'Furia';
$$;
create function pg_temp.hidden_of(p_sheet uuid, p_key text) returns boolean language sql security definer as $$
  select is_hidden from public.sheet_fields where sheet_id = p_sheet and key = p_key;
$$;
create function pg_temp.owner_of(p_sheet uuid) returns uuid language sql security definer as $$
  select owner_participation_id from public.character_sheets where id = p_sheet;
$$;
create function pg_temp.source_of(p_sheet uuid) returns uuid language sql security definer as $$
  select source_model_id from public.character_sheets where id = p_sheet;
$$;
create function pg_temp.public_of(p_sheet uuid) returns boolean language sql security definer as $$
  select is_public from public.character_sheets where id = p_sheet;
$$;
create function pg_temp.sheet_exists(p_sheet uuid) returns boolean language sql security definer as $$
  select exists (select 1 from public.character_sheets where id = p_sheet);
$$;
create function pg_temp.name_of(p_sheet uuid) returns text language sql security definer as $$
  select name from public.character_sheets where id = p_sheet;
$$;
create function pg_temp.field_keys(p_sheet uuid) returns text language sql as $$
  select string_agg(f ->> 'key', ',' order by f ->> 'key') from jsonb_array_elements(public.get_sheet(p_sheet) -> 'fields') f;
$$;
create function pg_temp.model_count() returns bigint language sql security definer as $$
  select count(*) from public.character_sheets where kind = 'model';
$$;
create function pg_temp.fill_models() returns void language plpgsql as $$
begin
  for i in 1 .. 100 - pg_temp.model_count() loop
    perform public.create_world_mini(pg_temp.world(), 'Relleno ' || i, pg_temp.tpl('mini_invocacion'));
  end loop;
end;
$$;
create function pg_temp.fill_minis() returns void language plpgsql as $$
begin
  for i in 1 .. 39 loop
    perform public.create_mini_sheet(pg_temp.pt(), 'Suelta ' || i, pg_temp.tpl('mini_invocacion'));
  end loop;
end;
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-mini-catalog', '11111111-1111-1111-1111-111111111111');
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
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f2000000-0000-0000-0000-000000000000');

-- ── El GM crea un modelo con de todo ───────────────────────────────────────
select pg_temp.as_gm();
select lives_ok($$select public.create_world_mini(pg_temp.world(), 'Lobo modelo', pg_temp.tpl('mini_companero'))$$,
  'el GM crea un modelo de mini-ficha');
select public.create_sheet_item(pg_temp.model('Lobo modelo'), 'Hueso');
select public.update_sheet_item(pg_temp.item_of(pg_temp.model('Lobo modelo'), 'Hueso'), '{"quantity": 2}');
select public.create_sheet_ability(pg_temp.model('Lobo modelo'), 'Mordisco');
select public.update_sheet_ability(pg_temp.ability_of(pg_temp.model('Lobo modelo'), 'Mordisco'),
  jsonb_build_object('costs', jsonb_build_array(jsonb_build_object('kind', 'item',
    'itemId', pg_temp.item_of(pg_temp.model('Lobo modelo'), 'Hueso'), 'amount', 1))));
select public.add_temp_effect(pg_temp.model('Lobo modelo'), 'Furia', 'rest', null, '[]');
select pg_temp.as_admin();
update public.sheet_fields set is_hidden = true where sheet_id = pg_temp.model('Lobo modelo') and key = 'instinto';
select pg_temp.as_gm();
select is(pg_temp.public_of(pg_temp.model('Lobo modelo')), false, 'un modelo nuevo no es público');
select is(pg_temp.model_count(), 1::bigint, 'y hay un modelo en el mundo');

-- ── Lo que ve cada quien ───────────────────────────────────────────────────
select pg_temp.as_ana();
select is(public.get_world_minis(pg_temp.world()), '[]'::jsonb, 'Ana no ve el modelo mientras no sea público');
select throws_ok($$select public.set_world_mini_public(pg_temp.model('Lobo modelo'), true)$$, '42501', null,
  'y no lo publica');
select pg_temp.as_gm();
select public.set_world_mini_public(pg_temp.model('Lobo modelo'), true);
select is((public.get_world_minis(pg_temp.world()) -> 0 ->> 'isPublic')::boolean, true, 'el GM ve el modelo con su marca de público');
select pg_temp.as_ana();
select is(jsonb_array_length(public.get_world_minis(pg_temp.world())), 1, 'publicado, Ana lo ve');
select is(public.get_world_minis(pg_temp.world()) -> 0 ->> 'templateName', 'Compañero', 'con el nombre de su molde');
select is((select string_agg(k, ',' order by k) from jsonb_object_keys(public.get_world_minis(pg_temp.world()) -> 0) k),
  'id,name,primaryResourceLabel,templateName', 'y nada más: ni campos ni página ni la marca de público');
select is(public.get_sheet(pg_temp.model('Lobo modelo')), null, 'Ana no abre la ficha del modelo');

-- ── Ana lo invoca ──────────────────────────────────────────────────────────
select lives_ok($$select public.take_world_mini(pg_temp.pt(), pg_temp.model('Lobo modelo'))$$,
  'Ana invoca el modelo para su personaje');
select is(pg_temp.owner_of(pg_temp.mini('Lobo modelo')), pg_temp.lyra(), 'la copia es de Lyra');
select is(pg_temp.source_of(pg_temp.mini('Lobo modelo')), pg_temp.model('Lobo modelo'), 'y guarda de qué modelo salió');
select is(pg_temp.quantity_of(pg_temp.mini('Lobo modelo'), 'Hueso'), 2, 'trae el objeto con su cantidad');
select ok(pg_temp.cost_item(pg_temp.mini('Lobo modelo'), 'Mordisco') = pg_temp.item_of(pg_temp.mini('Lobo modelo'), 'Hueso'),
  'la habilidad cuesta el objeto nuevo');
select ok(pg_temp.cost_item(pg_temp.mini('Lobo modelo'), 'Mordisco') <> pg_temp.item_of(pg_temp.model('Lobo modelo'), 'Hueso'),
  'no el del modelo');
select is(pg_temp.temps_of(pg_temp.mini('Lobo modelo')), 1::bigint, 'trae el temporal');
select is(pg_temp.hidden_of(pg_temp.mini('Lobo modelo'), 'instinto'), true, 'y el campo oculto sigue oculto');
select ok(pg_temp.field_keys(pg_temp.mini('Lobo modelo')) not like '%instinto%', 'Ana no lo ve');
select pg_temp.as_gm();
select ok(pg_temp.field_keys(pg_temp.mini('Lobo modelo')) like '%instinto%', 'pero el GM sí');

-- ── Copia y modelo son independientes ──────────────────────────────────────
select pg_temp.as_ana();
select public.update_sheet_item(pg_temp.item_of(pg_temp.mini('Lobo modelo'), 'Hueso'), '{"quantity": 5}');
select public.update_mini_sheet(pg_temp.mini('Lobo modelo'), '{"name": "Colmillo"}');
select is(pg_temp.quantity_of(pg_temp.model('Lobo modelo'), 'Hueso'), 2, 'cambiar la copia no toca el modelo');
select pg_temp.as_gm();
select is(pg_temp.name_of(pg_temp.model('Lobo modelo')), 'Lobo modelo', 'ni su nombre');

-- ── Quién puede invocar y cuánto ───────────────────────────────────────────
select public.create_world_mini(pg_temp.world(), 'Privado', pg_temp.tpl('mini_invocacion'));
select pg_temp.as_ana();
select throws_ok($$select public.take_world_mini(pg_temp.pt(), pg_temp.model('Privado'))$$, '42501', null,
  'Ana no invoca un modelo que no es público');
select pg_temp.as_bruno();
select throws_ok($$select public.take_world_mini(pg_temp.pt(), pg_temp.model('Lobo modelo'), pg_temp.lyra())$$, '42501', null,
  'Bruno no invoca a nombre de Ana');
select pg_temp.as_gm();
select pg_temp.fill_minis();
select pg_temp.as_ana();
select throws_ok($$select public.take_world_mini(pg_temp.pt(), pg_temp.model('Lobo modelo'))$$, 'P0001', 'mini_limit',
  'con 40 vivas en la partida no entra otra');

-- ── Guardar una mini-ficha como modelo ─────────────────────────────────────
select throws_ok($$select public.save_mini_as_model(pg_temp.mini('Colmillo'))$$, '42501', null, 'Ana no guarda modelos');
select pg_temp.as_gm();
select lives_ok($$select public.save_mini_as_model(pg_temp.mini('Colmillo'))$$, 'el GM guarda una mini-ficha como modelo');
select is(pg_temp.public_of(pg_temp.model('Colmillo')), false, 'el modelo nuevo no es público');
select is(pg_temp.quantity_of(pg_temp.model('Colmillo'), 'Hueso'), 5, 'e idéntico a la mini-ficha');
select ok(not exists (select 1 from jsonb_array_elements(public.get_playthrough_minis(pg_temp.pt())) c
                      where (c ->> 'id')::uuid = pg_temp.model('Colmillo')),
  'un modelo no aparece entre las mini-fichas de una partida');

-- ── Borrar el modelo no toca la copia ──────────────────────────────────────
select pg_temp.as_ana();
select throws_ok($$select public.delete_world_mini(pg_temp.model('Lobo modelo'))$$, '42501', null, 'Ana no borra modelos');
select pg_temp.as_gm();
select public.delete_world_mini(pg_temp.model('Lobo modelo'));
select is(pg_temp.sheet_exists(pg_temp.model('Lobo modelo')), false, 'el GM borra el modelo');
select is(pg_temp.quantity_of(pg_temp.mini('Colmillo'), 'Hueso'), 5, 'y la copia sigue entera');

-- ── Hasta 100 modelos ──────────────────────────────────────────────────────
select pg_temp.fill_models();
select is(pg_temp.model_count(), 100::bigint, 'el mundo llega a 100 modelos');
select throws_ok($$select public.create_world_mini(pg_temp.world(), 'Uno más', pg_temp.tpl('mini_invocacion'))$$, 'P0001', 'model_limit',
  'el modelo 101 no entra');

select * from finish();
rollback;
