-- Tests pgTAP de las opciones del inventario: colores en el molde y qué opciones recibe cada quien.
--
-- Partida Los Lobos: Lyra (Ana, molde Rolleandou) y Tork (Bruno).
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


-- Los colores: solo los 8 del tema, y el molde viejo (sin colores) sigue valiendo
create function pg_temp.def(p_options jsonb) returns jsonb language sql as $$
  select jsonb_build_object('modules', jsonb_build_array(
    jsonb_build_object('key', 'identidad', 'label', 'Identidad', 'group', 'hud', 'fields', '[]'::jsonb)),
    'itemOptions', p_options);
$$;
select ok(public.sheet_definition_is_valid(pg_temp.def('{"types":["Arma"],"rarities":[],"colors":{"Arma":"danger"}}')),
  'un color del tema vale');
select ok(public.sheet_definition_is_valid(pg_temp.def('{"types":["Arma"],"rarities":[]}')), 'sin colores vale (moldes viejos)');
select ok(not public.sheet_definition_is_valid(pg_temp.def('{"types":["Arma"],"rarities":[],"colors":{"Arma":"#ff0000"}}')),
  'un color libre no vale');
select ok(not public.sheet_definition_is_valid(pg_temp.def('{"types":[],"rarities":[],"colors":["danger"]}')),
  'los colores son un objeto');
select ok(not public.sheet_definition_is_valid(pg_temp.def('{"types":[],"rarities":[],"otra":1}')),
  'itemOptions no admite claves de más');

-- Un molde con una rareza CANARIO que ningún objeto usa
update public.sheet_templates
set definition = jsonb_set(definition, '{itemOptions}',
  '{"types":["Arma","Poli","CANARIO-tipo"],"rarities":["Común","Raro","CANARIO-rareza"],
    "colors":{"Arma":"danger","Raro":"accent","CANARIO-tipo":"muted","CANARIO-rareza":"muted"}}')
where id = pg_temp.rolleandou();

select pg_temp.as_ana();
select public.create_sheet_item(pg_temp.sheet(), 'Daga');
select public.update_sheet_item(pg_temp.item('Daga'), '{"types": ["Arma"], "rarity": "Raro"}');
select public.update_sheet_item(pg_temp.item('Daga'), '{"types": ["Arma", "Antiguo"]}');

-- La dueña recibe las listas completas y todos los colores
select is(public.get_sheet_items(pg_temp.sheet()) #> '{options,rarities}',
  '["Común","Raro","CANARIO-rareza"]'::jsonb, 'la dueña recibe la lista completa de rarezas');
select is(public.get_sheet_items(pg_temp.sheet()) #>> '{options,colors,CANARIO-tipo}', 'muted',
  'la dueña recibe todos los colores');

-- El GM también
select pg_temp.as_gm();
select is(jsonb_array_length(public.get_sheet_items(pg_temp.sheet()) #> '{options,types}'), 3,
  'el GM recibe la lista completa de tipos');

-- Un compañero con el módulo privado no recibe nada
select pg_temp.set_public(false);
select pg_temp.as_bruno();
select is(public.get_sheet_items(pg_temp.sheet()), null, 'con el módulo privado el compañero no recibe nada');

-- Con el módulo público recibe solo las opciones que usan los objetos que ve
select pg_temp.set_public(true);
select is(public.get_sheet_items(pg_temp.sheet()) #> '{options,types}', '["Arma"]'::jsonb,
  'el compañero recibe solo el tipo en uso');
select is(public.get_sheet_items(pg_temp.sheet()) #> '{options,rarities}', '["Raro"]'::jsonb,
  'el compañero recibe solo la rareza en uso');
select is(public.get_sheet_items(pg_temp.sheet()) #> '{options,colors}', '{"Arma":"danger","Raro":"accent"}'::jsonb,
  'el compañero recibe solo los colores de lo que usa');
select ok(position('CANARIO' in public.get_sheet_items(pg_temp.sheet())::text) = 0,
  'nada con CANARIO llega al compañero');
select ok(public.get_sheet_items(pg_temp.sheet()) #>> '{items,0,name}' = 'Daga'
  and jsonb_array_length(public.get_sheet_items(pg_temp.sheet()) -> 'items') = 1,
  'el compañero sigue viendo sus objetos');

select * from finish();
rollback;
