-- Tests pgTAP de los moldes: guardar no toca fichas; la vista previa cuenta la verdad; aplicar
-- conserva valores, correcciones y campos propios.
begin;
select plan(33);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.sheet() returns uuid language sql security definer as $$
  select id from public.character_sheets where participation_id = 'f1000000-0000-0000-0000-000000000000';
$$;
create function pg_temp.field(p_key text) returns public.sheet_fields language sql security definer as $$
  select * from public.sheet_fields where sheet_id = pg_temp.sheet() and key = p_key;
$$;
create function pg_temp.template() returns uuid language sql security definer as $$
  select id from public.sheet_templates where name = 'Mío';
$$;
create function pg_temp.definition(p_extra text default '') returns jsonb language sql as $$
  select ('{"modules": [
    {"key": "identidad", "label": "Identidad", "group": "hud", "fields": [
      {"key": "nivel", "label": "Nivel", "kind": "number", "default": {"number": 1}}]},
    {"key": "atributos", "label": "Atributos", "group": "stats", "public": false, "fields": [
      {"key": "fuerza", "label": "Fuerza", "kind": "number", "default": {"number": 10}},
      {"key": "mod_fuerza", "label": "Mod.", "kind": "number", "formula": "floor((@fuerza - 10) / 2)"}'
      || p_extra || ']}]}')::jsonb;
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-apply', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id)
  values ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');
insert into public.campaigns (id, world_id, name)
  values ('c0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name)
  values ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c0000000-0000-0000-0000-000000000000', 'Los Lobos');
insert into public.characters (id, world_id, name, player_user_id)
  values ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222');
insert into public.participations (id, world_id, playthrough_id, character_id)
  values ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000');

-- ── Crear y guardar moldes ───────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.create_sheet_template('a0000000-0000-0000-0000-000000000000', 'Pirata') $$,
  '42501', null, 'un jugador no crea moldes');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.create_sheet_template('a0000000-0000-0000-0000-000000000000', 'Mío') $$, 'el GM crea un molde');
select lives_ok($$ select public.save_sheet_template(pg_temp.template(), 'Mío',
    pg_temp.definition(',{"key": "campo_quitado", "label": "Quitado", "kind": "text"}')) $$, 'y lo guarda');
select is((select version from public.sheet_templates where id = pg_temp.template()), 2, 'guardar sube la versión');
select is(public.save_sheet_template(pg_temp.template(), 'Mío',
    pg_temp.definition(',{"key": "campo_quitado", "label": "Quitado", "kind": "text"}')), 2, 'guardar sin cambios, no');
select throws_ok($$ select public.save_sheet_template(pg_temp.template(), 'Mío', '{"modules": []}') $$,
  '22023', null, 'un molde sin identidad no se guarda');
select lives_ok($$ select public.set_default_sheet_template('a0000000-0000-0000-0000-000000000000', pg_temp.template()) $$,
  'el GM lo hace predeterminado');
select throws_ok($$ select public.delete_sheet_template(pg_temp.template()) $$,
  '22023', null, 'el predeterminado no se borra');

-- ── La ficha de Lyra, con cosas que hay que conservar ────────────────
select pg_temp.as_admin();
select public.build_participation_sheet('f1000000-0000-0000-0000-000000000000');
update public.sheet_modules set is_public = true where sheet_id = pg_temp.sheet() and key = 'atributos';
update public.sheet_fields set value = '{"number": 17}' where id = (pg_temp.field('fuerza')).id;
update public.sheet_fields set value = '{"override": 9}' where id = (pg_temp.field('mod_fuerza')).id;
update public.sheet_fields set value = '{"text": "viejo"}' where id = (pg_temp.field('campo_quitado')).id;
insert into public.sheet_fields (world_id, sheet_id, page_id, module_id, key, label, kind, value, origin)
select s.world_id, s.id, s.page_id, m.id, 'propio', 'Mi campo', 'number', '{"number": 5}', 'player'
from public.character_sheets s join public.sheet_modules m on m.sheet_id = s.id and m.key = 'atributos'
where s.id = pg_temp.sheet();

-- ── Guardar no toca las fichas ───────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select throws_ok($$ select public.save_sheet_template(pg_temp.template(), 'Mío',
    replace(pg_temp.definition()::text, '"key": "fuerza", "kind": "number"',
            '"key": "fuerza", "kind": "text"')::jsonb) $$,
  'P0001', 'kind_conflict', 'no cambia el tipo de una clave existente');
select is(public.save_sheet_template(pg_temp.template(), 'Mío',
    replace(pg_temp.definition(',{"key": "agilidad", "label": "Agilidad", "kind": "number", "default": {"number": 12}}')::text,
            '"label": "Fuerza"', '"label": "Fuerza nueva"')::jsonb), 3, 'el GM cambia el molde');
select pg_temp.as_admin();
select is((select count(*)::int from public.sheet_fields where sheet_id = pg_temp.sheet()), 5, 'guardar no toca fichas');
select is((select applied_version from public.character_sheets where id = pg_temp.sheet()), 2, 'y la ficha queda desactualizada');

-- ── Vista previa ─────────────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select added from public.preview_sheet_template_apply(pg_temp.template(), array[pg_temp.sheet()])), '{agilidad}', 'la vista previa lista lo nuevo');
select is((select updated from public.preview_sheet_template_apply(pg_temp.template(), array[pg_temp.sheet()])), '{fuerza}', 'lo que cambió');
select is((select archived from public.preview_sheet_template_apply(pg_temp.template(), array[pg_temp.sheet()])), '{campo_quitado}', 'y lo quitado');
select pg_temp.as_admin();
select is((select count(*)::int from public.sheet_fields where sheet_id = pg_temp.sheet()), 5, 'la vista previa no cambia nada');

-- ── Aplicar ──────────────────────────────────────────────────────────
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select throws_ok($$ select public.apply_sheet_template(pg_temp.template(), array[pg_temp.sheet()]) $$,
  '42501', null, 'solo el GM aplica');
select throws_ok($$ select * from public.preview_sheet_template_apply(pg_temp.template(), array[pg_temp.sheet()]) $$,
  '42501', null, 'y previsualiza');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(public.apply_sheet_template(pg_temp.template(), array[pg_temp.sheet()]), 1, 'una ficha actualizada');
select pg_temp.as_admin();
select is((pg_temp.field('agilidad')).value, '{"number": 12}'::jsonb, 'campo nuevo con su valor por defecto');
select is((pg_temp.field('fuerza')).label, 'Fuerza nueva', 'cambia el nombre');
select is((pg_temp.field('fuerza')).value, '{"number": 17}'::jsonb, 'el valor se conserva');
select is((pg_temp.field('mod_fuerza')).value ->> 'override', '9', 'la corrección se conserva');
select isnt((pg_temp.field('campo_quitado')).archived_at, null, 'lo quitado se oculta');
select is((pg_temp.field('campo_quitado')).value, '{"text": "viejo"}'::jsonb, 'sin borrar su valor');
select is((pg_temp.field('propio')).label, 'Mi campo', 'el campo propio no se toca');
select is((select is_public from public.sheet_modules where sheet_id = pg_temp.sheet() and key = 'atributos'), true,
  'aplicar no cambia lo público ya decidido');
select is((select applied_version from public.character_sheets where id = pg_temp.sheet()), 3, 'la ficha queda al día');
select is((select count(distinct batch_id)::int from public.audit_log
           where table_name = 'sheet_fields' and batch_id is not null and page_id = (pg_temp.field('fuerza')).page_id), 1,
  'todo en un lote del historial');

-- ── Aplicar dos veces no duplica ─────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.apply_sheet_template(pg_temp.template(), array[pg_temp.sheet()]);
select pg_temp.as_admin();
select is((select count(*)::int from public.sheet_fields where sheet_id = pg_temp.sheet()), 6, 'aplicar dos veces no duplica');

-- ── Se vuelve a agregar; y una clave que choca con un campo propio ───
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.save_sheet_template(pg_temp.template(), 'Mío', pg_temp.definition(
  ',{"key": "campo_quitado", "label": "Quitado", "kind": "text"},{"key": "propio", "label": "Del molde", "kind": "number", "default": {"number": 1}}'));
select is((select conflicts from public.preview_sheet_template_apply(pg_temp.template(), array[pg_temp.sheet()])), '{propio}', 'la vista previa avisa la colisión');
select public.apply_sheet_template(pg_temp.template(), array[pg_temp.sheet()]);
select pg_temp.as_admin();
select is((pg_temp.field('campo_quitado')).value, '{"text": "viejo"}'::jsonb, 'lo quitado vuelve con su valor');
select is((pg_temp.field('propio_propio')).value, '{"number": 5}'::jsonb, 'colisión: el campo propio cambia de clave');

select * from finish();
rollback;
