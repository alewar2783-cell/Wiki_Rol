-- Tests pgTAP de la F11a (calendarios): quién lee y quién escribe, lunas secretas, "ver como", el predeterminado,
-- borrar uno en uso, purgar el mundo y el valor de las propiedades de tipo "date".
begin;
select plan(57);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.as_bruno() returns void language sql as $$ select pg_temp.act_as('33333333-3333-3333-3333-333333333333'); $$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.world() returns uuid language sql as $$ select 'a0000000-0000-0000-0000-000000000000'::uuid; $$;
create function pg_temp.config() returns jsonb language sql as $$
  select '{"months": [{"name": "Brumal", "days": 30}], "weekdays": [], "weekStyle": "continuous", "eras": [], "beforeEra": null}'::jsonb;
$$;
create function pg_temp.two_moons() returns jsonb language sql as $$
  select '[{"name": "Plata", "cycleDays": 28, "offsetDays": 3, "color": "plata", "secret": false},
           {"name": "Sombra", "cycleDays": 91, "offsetDays": 0, "color": "violeta", "secret": true}]'::jsonb;
$$;
create function pg_temp.moons(p_count int) returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', 'L' || n, 'cycleDays', 10, 'offsetDays', 0,
                                              'color', 'rojo', 'secret', false) order by n), '[]')
  from generate_series(1, p_count) n;
$$;
create function pg_temp.cal(p_name text) returns uuid language sql security definer as $$
  select id from public.calendars where name = p_name;
$$;
create function pg_temp.default_name() returns text language sql security definer as $$
  select name from public.calendars where world_id = pg_temp.world() and is_default;
$$;
create function pg_temp.got(p_as uuid default null) returns jsonb language sql as $$
  select public.get_calendars(pg_temp.world(), p_as);
$$;
create function pg_temp.set_value(p_value jsonb) returns void language sql security definer as $$
  insert into public.page_property_values (world_id, page_id, property_id, value)
  values (pg_temp.world(), 'b0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', p_value)
  on conflict (page_id, property_id) do update set value = excluded.value;
$$;

insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-cal', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');
insert into public.campaigns (id, world_id, name)
  values ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Lobos');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');

-- ── El GM crea y lee ──────────────────────────────────────────────────────
select pg_temp.as_gm();
select lives_ok($$select public.save_calendar(pg_temp.world(), null, 'Eldoria', 5, pg_temp.config(), pg_temp.two_moons())$$,
  'el GM crea un calendario con dos lunas');
select is(jsonb_array_length(pg_temp.got() -> 0 -> 'moons'), 2, 'el GM lee las dos lunas');
select is((pg_temp.got() -> 0) - 'id' - 'moons',
  jsonb_build_object('name', 'Eldoria', 'epochDay', 5, 'isDefault', true, 'config', pg_temp.config()),
  'con la forma del motor, y el primero queda predeterminado');
select is((pg_temp.got() -> 0 -> 'moons' -> 0) - 'id',
  '{"name": "Plata", "cycleDays": 28, "offsetDays": 3, "color": "plata", "secret": false}'::jsonb,
  'la luna sale con sus datos, en orden');

-- ── El jugador no ve la secreta ni escribe ────────────────────────────────
select pg_temp.as_ana();
select is(jsonb_array_length(pg_temp.got() -> 0 -> 'moons'), 1, 'Ana recibe una sola luna');
select is((select count(*)::int from public.calendar_moons), 1, 'y en la tabla directa también');
select ok(pg_temp.got()::text not like '%Sombra%', 'el nombre de la luna secreta no viaja');
select is((select count(*)::int from public.calendars), 1, 'Ana lee el calendario');
select throws_ok($$insert into public.calendars (world_id, name, config) values (pg_temp.world(), 'X', '{}')$$,
  '42501', null, 'Ana no inserta calendarios');
select throws_ok($$insert into public.calendar_moons (world_id, calendar_id, name, cycle_days, offset_days, color, position)
  values (pg_temp.world(), pg_temp.cal('Eldoria'), 'X', 10, 0, 'rojo', 2)$$, '42501', null, 'ni lunas');
select throws_ok($$select public.save_calendar(pg_temp.world(), null, 'De Ana', 0, pg_temp.config(), '[]')$$,
  '42501', null, 'ni crea con save_calendar');
select throws_ok($$select public.save_calendar(pg_temp.world(), pg_temp.cal('Eldoria'), 'De Ana', 0, pg_temp.config(), '[]')$$,
  '42501', null, 'ni edita con save_calendar');
select throws_ok($$select public.set_default_calendar(pg_temp.cal('Eldoria'))$$, '42501', null, 'ni cambia el predeterminado');
delete from public.calendars;
select pg_temp.as_admin();
select is((select count(*)::int from public.calendars where world_id = pg_temp.world()), 1, 'ni borra');

-- ── Ver como ──────────────────────────────────────────────────────────────
select pg_temp.as_gm();
select is(jsonb_array_length(pg_temp.got('f1000000-0000-0000-0000-000000000000') -> 0 -> 'moons'), 1,
  'el GM viendo como Lyra recibe una luna');
select is(jsonb_array_length(pg_temp.got() -> 0 -> 'moons'), 2, 'y al dejar de ver como, las dos');
select pg_temp.as_ana();
select throws_ok($$select pg_temp.got('f1000000-0000-0000-0000-000000000000')$$, '42501', null, 'un jugador no usa "ver como"');
select is((select count(*)::int from public.audit_log where table_name = 'calendar_moons'), 0,
  'ni lee las lunas en el historial');
select pg_temp.as_admin();
select cmp_ok((select count(*) from public.audit_log where table_name = 'calendar_moons'), '>', 0::bigint,
  'y filas de lunas en el historial sí hay');

-- ── Alguien de afuera y anónimo ───────────────────────────────────────────
select pg_temp.as_bruno();
select is(pg_temp.got(), '[]'::jsonb, 'Bruno, de afuera, recibe una lista vacía');
select is((select count(*)::int from public.calendars) + (select count(*)::int from public.calendar_moons), 0,
  'y cero filas');
select pg_temp.as_admin();
select ok(not has_table_privilege('anon', 'public.calendars', 'select')
  and not has_table_privilege('anon', 'public.calendar_moons', 'select')
  and not has_function_privilege('anon', 'public.get_calendars(uuid, uuid)', 'execute'), 'anon no tiene permisos');

-- ── El predeterminado y la edición ────────────────────────────────────────
select pg_temp.as_gm();
select public.save_calendar(pg_temp.world(), null, 'Otro', 0, pg_temp.config(), '[]');
select is(pg_temp.default_name(), 'Eldoria', 'el segundo no es predeterminado');
select lives_ok($$select public.set_default_calendar(pg_temp.cal('Otro'))$$, 'el GM cambia el predeterminado');
select is(pg_temp.default_name(), 'Otro', 'y queda el otro, solo uno');
select lives_ok($$select public.save_calendar(pg_temp.world(), pg_temp.cal('Eldoria'), 'Eldoria', 7, pg_temp.config(), pg_temp.moons(6))$$,
  'editar reemplaza las lunas, hasta seis');
select pg_temp.as_admin();
select is((select count(*)::int from public.calendar_moons where world_id = pg_temp.world()), 6, 'quedan las seis nuevas');
select pg_temp.as_gm();
select throws_ok($$select public.save_calendar(pg_temp.world(), pg_temp.cal('Eldoria'), 'Eldoria', 7, pg_temp.config(), pg_temp.moons(7))$$,
  '23514', null, 'siete lunas se rechazan');
select throws_ok($$select public.save_calendar(pg_temp.world(), null, 'Mala', 0, pg_temp.config(),
  '[{"name": "X", "cycleDays": 1, "offsetDays": 0, "color": "rojo", "secret": false}]')$$,
  '23514', null, 'un ciclo de 1 día se rechaza');
select throws_ok($$select public.save_calendar(pg_temp.world(), null, '', 0, pg_temp.config(), '[]')$$,
  '23514', null, 'un nombre vacío se rechaza');
select throws_ok($$select public.save_calendar(pg_temp.world(), null, 'Mala', 0,
  jsonb_build_object('x', repeat('a', 20000)), '[]')$$, '23514', null, 'una configuración enorme se rechaza');
select is(jsonb_array_length(pg_temp.got()), 2, 'los guardados fallidos no dejan nada');
select throws_ok($$select public.save_calendar(pg_temp.world(), null, 'Mala', 1000000000001, pg_temp.config(), '[]')$$,
  '23514', null, 'un día de arranque fuera de rango se rechaza');
select throws_ok($$select public.save_calendar(pg_temp.world(), null, 'Mala', 0, pg_temp.config(),
  '[{"name": "X", "cycleDays": 10, "offsetDays": -1000000000001, "color": "rojo", "secret": false}]')$$,
  '23514', null, 'un desfase fuera de rango se rechaza');

-- un calendario de otro mundo del mismo GM
select pg_temp.as_admin();
insert into public.worlds (id, name, slug, owner_id) values
  ('a1000000-0000-0000-0000-000000000000', 'Otra tierra', 'otra-cal', '11111111-1111-1111-1111-111111111111');
select pg_temp.as_gm();
select public.save_calendar('a1000000-0000-0000-0000-000000000000', null, 'Ajeno', 0, pg_temp.config(), '[]');
select throws_ok($$select public.save_calendar(pg_temp.world(), pg_temp.cal('Ajeno'), 'Robado', 0, pg_temp.config(), '[]')$$,
  '22023', null, 'no se edita el calendario de otro mundo');
select is((select count(*)::int from public.calendars where name = 'Ajeno'), 1, 'y queda como estaba');

-- ── No se borra un calendario en uso ──────────────────────────────────────
select pg_temp.as_admin();
insert into public.pages (id, world_id, title, visibility)
  values ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Reina', 'all');
insert into public.property_definitions (id, world_id, page_id, key, label, type, config)
  values ('d0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000',
          'b0000000-0000-0000-0000-000000000001', 'nacio', 'Nació', 'date',
          jsonb_build_object('calendar_id', pg_temp.cal('Eldoria')));
insert into public.templates (world_id, name, infobox)
  values (pg_temp.world(), 'Rey', jsonb_build_object('properties', jsonb_build_array(
    jsonb_build_object('type', 'date', 'config', jsonb_build_object('calendar_id', pg_temp.cal('Otro'))))));

-- ── El valor de una fecha ─────────────────────────────────────────────────
select lives_ok($$select pg_temp.set_value('{"day": -400, "precision": "day"}')$$, 'una fecha completa vale');
select lives_ok($$select pg_temp.set_value('{"day": null, "precision": "year"}')$$, 'una fecha vacía vale');
select lives_ok($$select pg_temp.set_value('{"day": 1000000000000, "precision": "month"}')$$, 'el límite vale');
select throws_ok($$select pg_temp.set_value('{"day": 1000000000001, "precision": "day"}')$$, '23514', null, 'fuera de rango no');
select throws_ok($$select pg_temp.set_value('{"day": 1.5, "precision": "day"}')$$, '23514', null, 'un día con decimales no');
select throws_ok($$select pg_temp.set_value('{"day": "3", "precision": "day"}')$$, '23514', null, 'un día como texto no');
select throws_ok($$select pg_temp.set_value('{"day": 3, "precision": "hour"}')$$, '23514', null, 'una precisión desconocida no');
select throws_ok($$select pg_temp.set_value('{"precision": "day"}')$$, '23514', null, 'sin día no');
select throws_ok($$select pg_temp.set_value('{"day": 3}')$$, '23514', null, 'sin precisión no');

select pg_temp.as_gm();
select throws_ok($$delete from public.calendars where name = 'Eldoria'$$, '23503', null, 'lo usa una propiedad');
select throws_ok($$delete from public.calendars where name = 'Otro'$$, '23503', null, 'lo usa una plantilla');

-- ── Borrar el predeterminado promueve al más antiguo ──────────────────────
select public.save_calendar(pg_temp.world(), null, 'Viejo', 0, pg_temp.config(), '[]');
select public.save_calendar(pg_temp.world(), null, 'Libre', 0, pg_temp.config(), pg_temp.moons(1));
select pg_temp.as_admin();
update public.calendars set created_at = now() - interval '2 days' where name = 'Viejo';
update public.calendars set created_at = now() - interval '1 day' where name = 'Eldoria';
select pg_temp.as_gm();
select public.set_default_calendar(pg_temp.cal('Libre'));
select lives_ok($$delete from public.calendars where name = 'Libre'$$, 'el GM borra el predeterminado sin uso');
select is(pg_temp.default_name(), 'Viejo', 'pasa a serlo el más antiguo');
select pg_temp.as_admin();
select is((select count(*)::int from public.calendar_moons m join public.calendars c on c.id = m.calendar_id
           where c.world_id = pg_temp.world()), 6, 'las lunas del borrado se fueron con él');
select cmp_ok((select count(*) from public.audit_log where world_id = pg_temp.world()
               and table_name in ('calendars', 'calendar_moons')), '>', 0::bigint, 'queda en el historial');
select is((select count(*)::int from pg_indexes where indexname = 'calendars_one_default'), 1, 'índice de predeterminado');
select throws_ok($$update public.calendars set is_default = true where name = 'Otro'$$, '23505', null,
  'un solo predeterminado por mundo');

-- ── Purgar el mundo con calendarios en uso ────────────────────────────────
select pg_temp.as_gm();
select public.trash_world(pg_temp.world());
select is(pg_temp.got(), '[]'::jsonb, 'un mundo en la papelera no entrega calendarios');
select lives_ok($$select public.purge_world(pg_temp.world())$$, 'purgar el mundo funciona con calendarios en uso');
select pg_temp.as_admin();
select is((select count(*)::int from public.calendars where world_id = pg_temp.world()), 0, 'no queda ningún calendario');
select is((select count(*)::int from public.calendar_moons where world_id = pg_temp.world()), 0, 'ni lunas');

select * from finish();
rollback;
