-- Tests pgTAP del ciclo de vida de una mini-ficha (FM parte 5): asignar, soltar, despedir, traer de vuelta, borrar y editar.
begin;
select plan(37);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'cora@test.local', '{"full_name": "Cora"}');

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
create function pg_temp.tpl(p_preset text) returns uuid language sql security definer as $$
  select id from public.sheet_templates where world_id = 'a0000000-0000-0000-0000-000000000000' and preset = p_preset;
$$;
create function pg_temp.sheet(p_name text) returns uuid language sql security definer as $$
  select id from public.character_sheets where name = p_name;
$$;
create function pg_temp.item(p_name text) returns uuid language sql security definer as $$
  select id from public.sheet_items where name = p_name;
$$;
create function pg_temp.pt1() returns uuid language sql as $$ select 'd1000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.lyra() returns uuid language sql as $$ select 'f1000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.tork() returns uuid language sql as $$ select 'f2000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.notes_page(p_name text) returns uuid language sql security definer as $$
  select page_id from public.character_sheets where name = p_name;
$$;
create function pg_temp.item_page(p_name text) returns uuid language sql security definer as $$
  select page_id from public.sheet_items where name = p_name;
$$;
create function pg_temp.page_visible(p_page uuid) returns bigint language sql as $$
  select count(*) from public.pages where id = p_page;
$$;
create function pg_temp.alive(p_pt uuid) returns bigint language sql security definer as $$
  select count(*) from public.character_sheets where kind = 'mini' and playthrough_id = p_pt and dismissed_at is null;
$$;
create function pg_temp.leftovers(p_sheet uuid) returns bigint language sql security definer as $$
  select (select count(*) from public.character_sheets where id = p_sheet)
       + (select count(*) from public.sheet_modules where sheet_id = p_sheet)
       + (select count(*) from public.sheet_fields where sheet_id = p_sheet)
       + (select count(*) from public.sheet_items where sheet_id = p_sheet)
       + (select count(*) from public.sheet_abilities where sheet_id = p_sheet)
       + (select count(*) from public.sheet_ability_uses where sheet_id = p_sheet)
       + (select count(*) from public.sheet_temp_effects where sheet_id = p_sheet);
$$;
create function pg_temp.page_exists(p_page uuid) returns boolean language sql security definer as $$
  select exists (select 1 from public.pages where id = p_page);
$$;
create function pg_temp.field_of(p_name text, p_col text) returns text language sql security definer as $$
  select to_jsonb(s) ->> p_col from public.character_sheets s where s.name = p_name;
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-mini-lifecycle', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333'),
  ('a0000000-0000-0000-0000-000000000000', '44444444-4444-4444-4444-444444444444');
insert into public.campaigns (id, world_id, name) values
  ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Las Garzas');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333'),
  ('e3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Mira', '44444444-4444-4444-4444-444444444444');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'),
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000001', 'e3000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f2000000-0000-0000-0000-000000000000');
select public.build_participation_sheet('f3000000-0000-0000-0000-000000000000');

-- El GM prepara una suelta con un objeto, y Ana crea la suya con otro objeto y su página
select pg_temp.as_gm();
select public.create_mini_sheet(pg_temp.pt1(), 'Sombra', pg_temp.tpl('mini_companero'));
select public.create_sheet_item(pg_temp.sheet('Sombra'), 'Capa');
select pg_temp.as_ana();
select public.create_mini_sheet(pg_temp.pt1(), 'Lobo', pg_temp.tpl('mini_companero'), pg_temp.lyra());
select public.create_sheet_item(pg_temp.sheet('Lobo'), 'Collar');
select public.ensure_item_page(pg_temp.item('Collar'));

-- ── Asignar: solo el GM ───────────────────────────────────────────────────
select throws_ok($$select public.assign_mini_sheet(pg_temp.sheet('Sombra'), pg_temp.lyra())$$, '42501', null,
  'Ana no asigna mini-fichas');
select pg_temp.as_gm();
select lives_ok($$select public.assign_mini_sheet(pg_temp.sheet('Sombra'), pg_temp.lyra())$$,
  'el GM asigna Sombra a Lyra');
select throws_ok($$select public.assign_mini_sheet(pg_temp.sheet('Sombra'), 'f3000000-0000-0000-0000-000000000000')$$,
  '22023', null, 'pero no a un personaje de otra partida');
select pg_temp.as_ana();
select is(public.sheet_viewer(pg_temp.sheet('Sombra')), 'owner', 'Ana pasa a manejarla');
select is(pg_temp.page_visible(pg_temp.notes_page('Sombra')), 1::bigint, 'y lee sus notas');
select pg_temp.as_bruno();
select is(public.sheet_viewer(pg_temp.sheet('Sombra')), 'mate', 'Bruno la ve como compañero');

-- ── Reasignar: el acceso cambia en el acto, también el de las páginas ─────────
select pg_temp.as_ana();
select is(pg_temp.page_visible(pg_temp.item_page('Collar')), 1::bigint, 'Ana lee la página del collar de su Lobo');
select pg_temp.as_gm();
select public.assign_mini_sheet(pg_temp.sheet('Lobo'), pg_temp.tork());
select pg_temp.as_ana();
select is(public.sheet_viewer(pg_temp.sheet('Lobo')), 'mate', 'reasignado a Tork, Ana deja de manejarlo');
select is(pg_temp.page_visible(pg_temp.notes_page('Lobo')), 0::bigint, 'ya no lee sus notas');
select is(pg_temp.page_visible(pg_temp.item_page('Collar')), 0::bigint, 'ni la página del collar');
select pg_temp.as_bruno();
select is(public.sheet_viewer(pg_temp.sheet('Lobo')), 'owner', 'y Bruno pasa a manejarlo');
select is(pg_temp.page_visible(pg_temp.item_page('Collar')), 1::bigint, 'con la página del collar');

-- ── Soltar ────────────────────────────────────────────────────────────────
select lives_ok($$select public.release_mini_sheet(pg_temp.sheet('Lobo'))$$, 'Bruno suelta el Lobo');
select is(pg_temp.field_of('Lobo', 'owner_participation_id'), null, 'queda sin dueño');
select is(public.sheet_viewer(pg_temp.sheet('Lobo')), null, 'Bruno ya no lo ve');
select pg_temp.as_gm();
select is(public.sheet_viewer(pg_temp.sheet('Lobo')), 'gm', 'el GM sí');
select is(jsonb_array_length(public.get_sheet_items(pg_temp.sheet('Lobo')) -> 'items'), 1, 'y conserva su collar');
select public.assign_mini_sheet(pg_temp.sheet('Lobo'), pg_temp.lyra());

-- ── Despedir y traer de vuelta ────────────────────────────────────────────
select pg_temp.as_ana();
select lives_ok($$select public.dismiss_mini_sheet(pg_temp.sheet('Lobo'))$$, 'Ana despide a su Lobo');
select lives_ok($$select public.dismiss_mini_sheet(pg_temp.sheet('Lobo'))$$, 'y despedirlo dos veces no falla');
select pg_temp.as_bruno();
select is(public.sheet_viewer(pg_temp.sheet('Lobo')), null, 'un compañero no ve una despedida');
select pg_temp.as_gm();
-- La partida se llena hasta 40 vivas: traer de vuelta una más ya no entra
select count(public.create_mini_sheet(pg_temp.pt1(), 'R' || g, pg_temp.tpl('mini_invocacion')))
from generate_series(1, 40 - pg_temp.alive(pg_temp.pt1())::integer) g;
select pg_temp.as_ana();
select throws_ok($$select public.restore_mini_sheet(pg_temp.sheet('Lobo'))$$, 'P0001', 'mini_limit',
  'con 40 vivas no se trae de vuelta otra');
select pg_temp.as_admin();
update public.character_sheets set dismissed_at = now() where name = 'R1';
select pg_temp.as_ana();
select lives_ok($$select public.restore_mini_sheet(pg_temp.sheet('Lobo'))$$, 'con lugar, vuelve');
select is(pg_temp.field_of('Lobo', 'dismissed_at'), null, 'y ya no está despedida');

-- ── Editar ────────────────────────────────────────────────────────────────
select lives_ok(
  $$select public.update_mini_sheet(pg_temp.sheet('Lobo'),
      '{"name": "Lobo plateado", "starred": true, "durationKind": "rounds", "roundsLeft": 3}')$$,
  'Ana lo renombra, le pone estrella y 3 rondas');
select is(pg_temp.field_of('Lobo plateado', 'rounds_left'), '3', 'quedan 3 rondas');
select is(pg_temp.field_of('Lobo plateado', 'starred'), 'true', 'con estrella');
select throws_ok(
  $$select public.update_mini_sheet(pg_temp.sheet('Lobo plateado'), '{"durationKind": "rest", "roundsLeft": 2}')$$,
  '22023', null, 'las rondas solo van con una duración en rondas');
select throws_ok($$select public.update_mini_sheet(pg_temp.sheet('Lobo plateado'), '{"foo": 1}')$$, '22023', null,
  'una clave desconocida no se acepta');
select throws_ok($$select public.update_mini_sheet(pg_temp.sheet('Lobo plateado'), '{"name": " "}')$$, '22023', null,
  'el nombre no puede quedar vacío');
select lives_ok($$select public.update_mini_sheet(pg_temp.sheet('Lobo plateado'), '{"durationKind": "rest"}')$$,
  'pasarlo a «hasta descansar»');
select is(pg_temp.field_of('Lobo plateado', 'rounds_left'), null, 'borra las rondas');
select pg_temp.as_bruno();
select throws_ok($$select public.update_mini_sheet(pg_temp.sheet('Lobo plateado'), '{"starred": false}')$$, '42501', null,
  'Bruno no edita la mini-ficha de Ana');

-- ── Borrar ────────────────────────────────────────────────────────────────
select pg_temp.as_admin();
create temp table gone as
  select pg_temp.sheet('Lobo plateado') as sheet, pg_temp.notes_page('Lobo plateado') as page,
         pg_temp.item_page('Collar') as item_page;
grant select on gone to authenticated;
select pg_temp.as_bruno();
select throws_ok($$select public.delete_mini_sheet((select sheet from gone))$$, '42501', null,
  'Bruno no borra la mini-ficha de Ana');
select pg_temp.as_ana();
select lives_ok($$select public.delete_mini_sheet((select sheet from gone))$$, 'Ana borra su Lobo');
select is(pg_temp.leftovers((select sheet from gone)), 0::bigint, 'no queda ninguna fila suya');
select is(pg_temp.page_exists((select page from gone)), false, 'ni su página de notas');
select is(pg_temp.page_exists((select item_page from gone)), false, 'ni la página de su collar');

select * from finish();
rollback;
