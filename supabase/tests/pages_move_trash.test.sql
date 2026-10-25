-- Tests pgTAP de F1.6: mover páginas (TREE-04), carpeta ↔ página (TREE-02) y papelera (TREE-05).
--
-- Mundo Eldoria (GM) con Ana como jugadora. Árbol inicial:
--   Lugares (carpeta) › Puerto › Muelle
--   Mapa
--   Suelta
begin;
select plan(18);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.tree_titles() returns text language sql as $$
  select coalesce(string_agg(title, ',' order by title), '')
  from public.get_world_tree('a0000000-0000-0000-0000-000000000000');
$$;

insert into public.worlds (id, name, slug, owner_id)
  values ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-test', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into public.pages (id, world_id, title, visibility, kind, parent_id) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Lugares', 'all', 'folder', null),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'Puerto', 'all', 'page', 'b0000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', 'Muelle', 'all', 'page', 'b0000000-0000-0000-0000-000000000002'),
  ('b0000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000000', 'Mapa', 'all', 'page', null),
  ('b0000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000000', 'Suelta', 'all', 'page', null);

-- ── Mover ────────────────────────────────────────────────────────────
select lives_ok(
  $$ update public.pages set parent_id = 'b0000000-0000-0000-0000-000000000002', position = 'a1'
     where id = 'b0000000-0000-0000-0000-000000000004' $$,
  'el GM mueve Mapa dentro de Puerto'
);
select is(
  (select visible_parent_id from public.get_world_tree('a0000000-0000-0000-0000-000000000000') where title = 'Mapa'),
  'b0000000-0000-0000-0000-000000000002'::uuid,
  'Mapa cuelga ahora de Puerto'
);
select throws_ok(
  $$ update public.pages set parent_id = 'b0000000-0000-0000-0000-000000000003'
     where id = 'b0000000-0000-0000-0000-000000000001' $$,
  '23514', null,
  'no se puede meter una carpeta dentro de su propia nieta (ciclo)'
);
select throws_ok(
  $$ update public.pages set parent_id = id where id = 'b0000000-0000-0000-0000-000000000005' $$,
  '23514', null,
  'una página no puede ser su propio padre'
);
select lives_ok(
  $$ update public.pages set kind = 'folder' where id = 'b0000000-0000-0000-0000-000000000002' $$,
  'el GM convierte una página en carpeta (TREE-02)'
);

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
update public.pages set parent_id = null where id = 'b0000000-0000-0000-0000-000000000004';
select is(
  (select visible_parent_id from public.get_world_tree('a0000000-0000-0000-0000-000000000000') where title = 'Mapa'),
  'b0000000-0000-0000-0000-000000000002'::uuid,
  'la jugadora no puede mover páginas'
);
select throws_ok(
  $$ select public.trash_page('b0000000-0000-0000-0000-000000000005') $$,
  '42501', null,
  'la jugadora no puede mandar a la papelera'
);

-- ── Papelera ─────────────────────────────────────────────────────────
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.trash_page('b0000000-0000-0000-0000-000000000001');
select is(pg_temp.tree_titles(), 'Suelta', 'borrar Lugares se lleva todo lo que tiene dentro');
select is(
  (select title || ':' || inner_count from public.list_trash('a0000000-0000-0000-0000-000000000000')),
  'Lugares:3',
  'la papelera muestra solo Lugares, con sus 3 páginas dentro'
);
select throws_ok(
  $$ update public.pages set parent_id = 'b0000000-0000-0000-0000-000000000001'
     where id = 'b0000000-0000-0000-0000-000000000005' $$,
  '23514', null,
  'no se puede mover nada dentro de algo que está en la papelera'
);

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is(
  (select count(*)::int from public.list_trash('a0000000-0000-0000-0000-000000000000')),
  0,
  'la jugadora no ve la papelera (F-11)'
);
select throws_ok(
  $$ select public.purge_page('b0000000-0000-0000-0000-000000000001') $$,
  '42501', null,
  'la jugadora no puede borrar de verdad'
);

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.restore_page('b0000000-0000-0000-0000-000000000002');
select is(
  pg_temp.tree_titles(),
  'Mapa,Muelle,Puerto,Suelta',
  'restaurar Puerto devuelve también lo que se borró con él'
);
select is(
  (select visible_parent_id from public.get_world_tree('a0000000-0000-0000-0000-000000000000') where title = 'Puerto'),
  null,
  'como Lugares sigue en la papelera, Puerto vuelve a la raíz'
);
select is(
  (select title || ':' || inner_count from public.list_trash('a0000000-0000-0000-0000-000000000000')),
  'Lugares:0',
  'en la papelera queda solo Lugares, vacía'
);
select throws_ok(
  $$ select public.purge_page('b0000000-0000-0000-0000-000000000002') $$,
  '42501', null,
  'no se puede borrar de verdad algo que no está en la papelera'
);

select public.trash_page('b0000000-0000-0000-0000-000000000005');
select public.empty_trash('a0000000-0000-0000-0000-000000000000');
select is(
  (select count(*)::int from public.list_trash('a0000000-0000-0000-0000-000000000000')),
  0,
  'vaciar la papelera la deja vacía'
);
select throws_ok(
  $$ select public.purge_expired_trash() $$,
  '42501', null,
  'el borrado automático a los 30 días solo lo puede lanzar el servidor'
);

select * from finish();
rollback;
