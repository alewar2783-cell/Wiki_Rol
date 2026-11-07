-- Tests pgTAP de los moldes de mini-ficha propios del GM (FM parte 5): crear, guardar y quién puede.
begin;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
create function pg_temp.world() returns uuid language sql as $$ select 'a0000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.tpl(p_preset text) returns uuid language sql security definer as $$
  select id from public.sheet_templates where world_id = 'a0000000-0000-0000-0000-000000000000' and preset = p_preset;
$$;
create function pg_temp.kind_of(p_name text) returns text language sql security definer as $$
  select kind from public.sheet_templates where name = p_name;
$$;
create function pg_temp.definition_of(p_name text) returns jsonb language sql security definer as $$
  select definition from public.sheet_templates where name = p_name;
$$;
create function pg_temp.id_of(p_name text) returns uuid language sql security definer as $$
  select id from public.sheet_templates where name = p_name;
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-mini-templates', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');

select pg_temp.as_gm();
select lives_ok($$select public.create_sheet_template(pg_temp.world(), 'Bestia propia', pg_temp.tpl('mini_companero'), 'mini')$$,
  'el GM crea un molde de mini-ficha partiendo del de Compañero');
select is(pg_temp.kind_of('Bestia propia'), 'mini', 'y es de tipo mini');
select is(pg_temp.definition_of('Bestia propia'), pg_temp.definition_of('Compañero'), 'con la definición del de fábrica');
select throws_ok($$select public.create_sheet_template(pg_temp.world(), 'Sin base', null, 'mini')$$, '22023', null,
  'un molde de mini-ficha parte siempre de otro');
select throws_ok($$select public.create_sheet_template(pg_temp.world(), 'Cruzado', pg_temp.tpl('dnd_simplificado'), 'mini')$$, '22023', null,
  'y no de uno de personaje');
select throws_ok($$select public.create_sheet_template(pg_temp.world(), 'Cruzado 2', pg_temp.tpl('mini_companero'))$$, '22023', null,
  'ni uno de personaje de uno de mini-ficha');
select lives_ok($$select public.create_sheet_template(pg_temp.world(), 'Personaje propio', pg_temp.tpl('dnd_simplificado'))$$,
  'sin decir el tipo, sigue siendo de personaje');
select throws_ok(
  $$select public.save_sheet_template(pg_temp.id_of('Bestia propia'), 'Bestia propia',
      pg_temp.definition_of('Bestia propia') || jsonb_build_object('modules',
        (pg_temp.definition_of('Bestia propia') -> 'modules') ||
        '[{"key": "minifichas", "label": "Mini-fichas", "group": "minifichas", "enabled": true, "hud": false, "public": false, "fields": []}]'::jsonb))$$,
  '22023', null, 'un molde de mini-ficha no puede llevar el módulo de mini-fichas');
select pg_temp.as_ana();
select throws_ok($$select public.create_sheet_template(pg_temp.world(), 'De Ana', pg_temp.tpl('mini_companero'), 'mini')$$, '42501', null,
  'una jugadora no crea moldes');

select * from finish();
rollback;
