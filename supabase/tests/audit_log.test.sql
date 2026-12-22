-- Tests pgTAP de F1.2: auditoría (AUDIT-01, AUDIT-02, AUDIT-08, PERMISSIONS §5.2).
begin;
select plan(12);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}');
-- Estas personas pueden crear mundos (quién puede y quién no lo prueba world_creators.test.sql)
insert into public.world_creators (user_id, is_admin) select id, true from auth.users
on conflict do nothing;

create function pg_temp.act_as(p_user uuid, p_batch text default null) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('request.headers', coalesce(json_build_object('x-batch-id', p_batch)::text, '{}'), true);
$$;

-- El GM crea un mundo con una campaña y añade a Ana
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into public.worlds (id, name, slug, owner_id)
  values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id)
  values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222');
insert into public.campaigns (id, world_id, name)
  values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Norte');

select is(
  (select count(*)::int from public.audit_log
    where world_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and op = 'insert'
      and table_name <> 'sheet_templates'),
  4,
  'se registran las altas: mundo, GM automático, Ana y la campaña (sin los moldes de fábrica)'
);

select is(
  (select actor_user_id from public.audit_log
    where table_name = 'campaigns' and row_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'),
  '11111111-1111-1111-1111-111111111111'::uuid,
  'queda registrado quién hizo el cambio'
);

select is(
  (select row_id from public.audit_log where table_name = 'world_members'
    and new_row ->> 'user_id' = '22222222-2222-2222-2222-222222222222'),
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa:22222222-2222-2222-2222-222222222222',
  'las tablas con clave compuesta guardan su clave completa'
);

-- Un cambio sin lote: entrada con el antes y el después
update public.campaigns set name = 'La guerra del norte' where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
select is(
  (select old_row ->> 'name' || ' → ' || (new_row ->> 'name') from public.audit_log
    where table_name = 'campaigns' and op = 'update'),
  'Norte → La guerra del norte',
  'un cambio guarda el valor anterior y el nuevo'
);

-- Un lote ("Guardar"): varios cambios a la misma fila se juntan en una sola entrada (AUDIT-08)
select set_config('test.batch', public.start_change_batch('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'checkpoint', 'Antes del combate')::text, true);
select pg_temp.act_as('11111111-1111-1111-1111-111111111111', current_setting('test.batch'));
update public.campaigns set name = 'Borrador 1' where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
update public.campaigns set name = 'Borrador 2' where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
update public.campaigns set name = 'Final' where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

select is(
  (select count(*)::int from public.audit_log where batch_id = current_setting('test.batch')::uuid),
  1,
  'tres cambios seguidos dentro de un lote quedan en UNA entrada'
);
select is(
  (select old_row ->> 'name' || ' → ' || (new_row ->> 'name') from public.audit_log
    where batch_id = current_setting('test.batch')::uuid),
  'La guerra del norte → Final',
  'la entrada del lote guarda el primer "antes" y el último "después"'
);

-- Ana intenta colgar sus cambios del lote del GM (cabecera falsificada): se ignora
select pg_temp.act_as('22222222-2222-2222-2222-222222222222', current_setting('test.batch'));
select throws_ok(
  $$ select public.start_change_batch('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') $$,
  '42501', null,
  'no se puede abrir un lote en un mundo del que no eres miembro'
);
update public.profiles set display_name = 'Ana la Exploradora' where id = '22222222-2222-2222-2222-222222222222';

select is((select count(*)::int from public.audit_log), 0, 'una jugadora no puede leer el historial');
select throws_ok(
  $$ insert into public.audit_log (table_name, op) values ('campaigns', 'delete') $$,
  '42501', null,
  'nadie puede escribir en el historial a mano'
);

delete from public.audit_log;  -- RLS: no hay política de borrado, no borra nada

-- El GM sí lee el historial de su mundo
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select ok(
  (select count(*) from public.audit_log) >= 5,
  'el GM lee el historial de su mundo'
);

reset role;
select is(
  (select batch_id from public.audit_log
    where table_name = 'profiles' and op = 'update' and row_id = '22222222-2222-2222-2222-222222222222'),
  null,
  'un lote ajeno en la cabecera se ignora (el cambio de Ana queda sin lote)'
);
select is(
  (select count(*)::int from public.audit_log where table_name = 'campaigns' and world_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  3,
  'el intento de borrar el historial no borró nada'
);

select * from finish();
rollback;
