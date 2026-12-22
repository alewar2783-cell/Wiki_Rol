-- Tests pgTAP del Bestiario por piezas: bestiary_pieces y bestiary_recipes.
-- Solo el GM lee y escribe; una jugadora, alguien de afuera y el GM de otro mundo no ven ni una fila, ni un
-- contador, ni un error que delate algo. Además: topes, forma mínima, borrado con «Deshacer» y exportación.
begin;
select plan(40);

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
create function pg_temp.as_anon() returns void language sql as $$
  select set_config('role', 'anon', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
-- cuántas filas toca una sentencia
create function pg_temp.changed(p_sql text) returns int language plpgsql as $$
declare n int;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- El mundo del GM (con Ana de jugadora) y otro mundo, de Bruno
insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Uno', 'uno-bestiary', '11111111-1111-1111-1111-111111111111'),
  ('a1000000-0000-0000-0000-000000000000', 'Dos', 'dos-bestiary', '33333333-3333-3333-3333-333333333333');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222');

-- ── El GM ────────────────────────────────────────────────────────────────
select pg_temp.as_gm();
select lives_ok($$
  insert into public.bestiary_pieces (id, world_id, kind, name, data, origin, base_key) values
    ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'species', 'Esqueleto', '{"stats":{}}', 'base', 'esqueleto'),
    ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'modifier', 'Gigante', '{}', 'own', null)
$$, 'el GM crea piezas');
select lives_ok($$
  insert into public.bestiary_recipes (id, world_id, kind, data) values
    ('b1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'combo', '{"items":[]}')
$$, 'el GM guarda una combinación');
select is((select count(*) from public.bestiary_pieces)::int, 2, 'el GM lee sus piezas');
select is((select count(*) from public.bestiary_recipes)::int, 1, 'el GM lee sus recetas');
select is(pg_temp.changed($$ update public.bestiary_pieces set name = 'Huesudo', starred = true, hidden = true where id = 'b0000000-0000-0000-0000-000000000001' $$),
  1, 'el GM edita una pieza');

-- Una pieza de fábrica no se carga dos veces, aunque se haya renombrado
select throws_ok($$ insert into public.bestiary_pieces (world_id, kind, name, origin, base_key)
  values ('a0000000-0000-0000-0000-000000000000', 'species', 'Esqueleto', 'base', 'esqueleto') $$,
  '23505', null, 'la misma pieza de fábrica no entra dos veces');

-- Borrar es marcar; «Deshacer» la devuelve
select is(pg_temp.changed($$ update public.bestiary_pieces set deleted_at = now() where id = 'b0000000-0000-0000-0000-000000000001' $$),
  1, 'borrar marca la fila');
select is(pg_temp.changed($$ update public.bestiary_pieces set deleted_at = null where id = 'b0000000-0000-0000-0000-000000000001' $$),
  1, 'y «Deshacer» la devuelve');
select throws_ok($$ delete from public.bestiary_pieces $$, '42501', null, 'nadie borra piezas de verdad');
select throws_ok($$ delete from public.bestiary_recipes $$, '42501', null, 'ni recetas');

-- Lo que no cambia nunca
select throws_ok($$ update public.bestiary_pieces set world_id = 'a1000000-0000-0000-0000-000000000000' $$,
  '42501', null, 'una pieza no se muda de mundo');
select throws_ok($$ update public.bestiary_pieces set kind = 'gear' $$, '42501', null, 'ni cambia de clase');
select throws_ok($$ update public.bestiary_recipes set kind = 'group' $$, '42501', null, 'una receta tampoco');

-- Forma mínima y tamaño
select throws_ok($$ insert into public.bestiary_pieces (world_id, kind, name) values ('a0000000-0000-0000-0000-000000000000', 'dragon', 'X') $$,
  '23514', null, 'una clase inventada no entra');
select throws_ok($$ insert into public.bestiary_pieces (world_id, kind, name) values ('a0000000-0000-0000-0000-000000000000', 'species', '   ') $$,
  '23514', null, 'sin nombre no entra');
select throws_ok($$ insert into public.bestiary_pieces (world_id, kind, name, data) values ('a0000000-0000-0000-0000-000000000000', 'species', 'X', '[]') $$,
  '23514', null, 'los datos son un objeto');
select throws_ok($$ insert into public.bestiary_pieces (world_id, kind, name, data) values ('a0000000-0000-0000-0000-000000000000', 'species', 'X', jsonb_build_object('t', repeat('x', 12001))) $$,
  '23514', null, 'una pieza tiene un tamaño máximo');
select throws_ok($$ insert into public.bestiary_recipes (world_id, kind, data) values ('a0000000-0000-0000-0000-000000000000', 'combo', jsonb_build_object('t', repeat('x', 24001))) $$,
  '23514', null, 'una receta también');
select throws_ok($$ insert into public.bestiary_pieces (world_id, kind, name, origin) values ('a0000000-0000-0000-0000-000000000000', 'species', 'X', 'base') $$,
  '23514', null, 'una pieza de fábrica dice cuál es');

-- El mundo de otro GM
select throws_ok($$ insert into public.bestiary_pieces (world_id, kind, name) values ('a1000000-0000-0000-0000-000000000000', 'species', 'X') $$,
  '42501', null, 'el GM no escribe en un mundo ajeno');

-- ── Una jugadora: ni filas, ni contadores, ni errores distintos ──────────
select pg_temp.as_ana();
select is((select count(*) from public.bestiary_pieces)::int, 0, 'Ana no ve piezas');
select is((select count(*) from public.bestiary_recipes)::int, 0, 'ni recetas');
select is(pg_temp.changed($$ update public.bestiary_pieces set name = 'x' $$), 0, 'no edita piezas');
select is(pg_temp.changed($$ update public.bestiary_recipes set name = 'x' $$), 0, 'ni recetas');
select throws_ok($$ insert into public.bestiary_pieces (world_id, kind, name) values ('a0000000-0000-0000-0000-000000000000', 'species', 'X') $$,
  '42501', null, 'no crea piezas');
select throws_ok($$ insert into public.bestiary_recipes (world_id, kind, data) values ('a0000000-0000-0000-0000-000000000000', 'combo', '{}') $$,
  '42501', null, 'ni recetas');
-- repetir una pieza de fábrica que existe da lo mismo que inventar una: no se puede sondear
select throws_ok($$ insert into public.bestiary_pieces (world_id, kind, name, origin, base_key) values ('a0000000-0000-0000-0000-000000000000', 'species', 'X', 'base', 'esqueleto') $$,
  '42501', null, 'el error no delata qué piezas existen');
select throws_ok($$ select public.export_world_count('a0000000-0000-0000-0000-000000000000', 'bestiary_pieces') $$,
  '42501', null, 'tampoco las cuenta por la exportación');
select is((select count(*) from public.audit_log where table_name like 'bestiary%')::int, 0,
  'ni las encuentra en la auditoría');

-- ── Alguien de afuera y sin sesión ───────────────────────────────────────
select pg_temp.as_bruno();
select is((select count(*) from public.bestiary_pieces)::int, 0, 'el GM de otro mundo no ve nada');
select is(pg_temp.changed($$ update public.bestiary_pieces set deleted_at = now() $$), 0, 'ni borra nada');
select pg_temp.as_anon();
select throws_ok($$ select count(*) from public.bestiary_pieces $$, '42501', null, 'sin sesión no hay acceso');
select throws_ok($$ select count(*) from public.bestiary_recipes $$, '42501', null, 'ni a las recetas');

-- ── Topes, limpieza y exportación ────────────────────────────────────────
select pg_temp.as_gm();
select lives_ok($$ insert into public.bestiary_pieces (world_id, kind, name)
  select 'a0000000-0000-0000-0000-000000000000', 'ability', 'H' || n from generate_series(1, 598) n $$,
  'entran 600 piezas');
select throws_ok($$ insert into public.bestiary_pieces (world_id, kind, name) values ('a0000000-0000-0000-0000-000000000000', 'ability', 'Una más') $$,
  '54000', null, 'la 601 no');
update public.bestiary_pieces set deleted_at = now() - interval '31 days' where name in ('H1', 'H2');
insert into public.bestiary_pieces (world_id, kind, name) values ('a0000000-0000-0000-0000-000000000000', 'ability', 'Nueva');
select is((select count(*) from public.bestiary_pieces where name in ('H1', 'H2'))::int, 0,
  'lo borrado hace más de 30 días se vacía solo');
select throws_ok($$ insert into public.bestiary_recipes (world_id, kind, data)
  select 'a0000000-0000-0000-0000-000000000000', 'combo', '{}' from generate_series(1, 300) $$,
  '54000', null, 'más de 300 recetas no entran');
select is(public.export_world_count('a0000000-0000-0000-0000-000000000000', 'bestiary_recipes'), 1::bigint,
  'el GM exporta el bestiario');

select pg_temp.as_admin();
select ok(exists (select 1 from public.audit_log where table_name = 'bestiary_pieces' and row_id = 'b0000000-0000-0000-0000-000000000001'),
  'los cambios quedan en la auditoría');
delete from public.worlds where id = 'a0000000-0000-0000-0000-000000000000';
select is((select count(*) from public.bestiary_pieces
  where world_id = 'a0000000-0000-0000-0000-000000000000')::int, 0, 'borrar el mundo borra su bestiario');

select * from finish();
rollback;
