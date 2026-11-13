-- Tests pgTAP de F9b (Niebla de guerra): tablas map_fog y map_fog_events.
-- La niebla es de UN mapa y UNA partida. Solo el GM la escribe; la lee el GM y los jugadores de ESA partida
-- (si ven el mapa). El aviso (map_fog_events) nace solo de un disparador y NUNCA lleva la máscara.
-- Los jugadores se prueban con la identidad real (rol authenticated): cuentan las políticas, los permisos por
-- columna y los disparadores.
--
-- Mundo Eldoria con la campaña Norte y dos partidas: Los Lobos (Ana) y Los Cuervos (Bruno).
-- Mapa 1 (1000×800, visible a todos) · mapa 2 (1000×800, oculto) · mapa 3 (5130×800, visible; para cols = 513).
-- Con celda 100: el mapa 1 es de 10 × 8 = 80 celdas = 10 bytes → 16 caracteres base64.
begin;
select plan(51);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'carla@test.local', '{"full_name": "Carla"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.as_bruno() returns void language sql as $$ select pg_temp.act_as('33333333-3333-3333-3333-333333333333'); $$;
create function pg_temp.as_carla() returns void language sql as $$ select pg_temp.act_as('44444444-4444-4444-4444-444444444444'); $$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;

-- ids legibles: mapas b1…, archivos c0…
create function pg_temp.mid(p_n int) returns uuid language sql as $$ select ('b1000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.aid(p_n int) returns uuid language sql as $$ select ('c0000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;

-- cuántas filas toca una sentencia (para probar que un jugador no cambia nada sin que dé error)
create function pg_temp.changed(p_sql text) returns int language plpgsql as $$
declare n int;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- una máscara de n bytes (todo oculto), en base64: 4 × ceil(n / 3) caracteres
-- (encode parte en líneas cada 76 caracteres: se quitan los saltos)
create function pg_temp.mask(p_bytes int, p_byte text default 'ff') returns text language sql as $$
  select replace(encode(decode(repeat(p_byte, p_bytes), 'hex'), 'base64'), chr(10), '');
$$;

-- avisos de una partida
create function pg_temp.n_events(p_playthrough uuid) returns int language sql as $$
  select count(*)::int from public.map_fog_events where playthrough_id = p_playthrough;
$$;

-- ── Mundos, partidas, participaciones ────────────────────────────────────
insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-fog', '11111111-1111-1111-1111-111111111111'),
  -- un mundo de OTRA persona: quien lo lleva es GM allí, pero no en Eldoria
  ('a2000000-0000-0000-0000-000000000000', 'Ajeno', 'ajeno-fog', '44444444-4444-4444-4444-444444444444');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Cuervos'),
  ('d3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Arena');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');

insert into public.assets (id, world_id, storage_path, kind, mime, size_bytes, width, height) values
  (pg_temp.aid(1), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/f1.webp', 'map', 'image/webp', 100, 1000, 800),
  (pg_temp.aid(2), 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/f2.webp', 'map', 'image/webp', 100, 5130, 800);

-- mapa 1 y 3 visibles para todos; el 2, oculto (nace «gm»)
insert into public.maps (id, world_id, name, base_asset_id, width, height, visibility) values
  (pg_temp.mid(1), 'a0000000-0000-0000-0000-000000000000', 'Visible', pg_temp.aid(1), 1000, 800, 'all'),
  (pg_temp.mid(2), 'a0000000-0000-0000-0000-000000000000', 'Oculto', pg_temp.aid(1), 1000, 800, 'gm'),
  (pg_temp.mid(3), 'a0000000-0000-0000-0000-000000000000', 'Ancho', pg_temp.aid(2), 5130, 800, 'all');

-- ── El GM activa la niebla, la lee y la cambia ───────────────────────────
select pg_temp.as_gm();
select lives_ok(format($$
  insert into public.map_fog (map_id, playthrough_id, world_id, cols, rows, cell, mask)
  values (%L, 'd1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 10, 8, 100, %L)
$$, pg_temp.mid(1), pg_temp.mask(10)), 'el GM activa la niebla de Los Lobos en el mapa 1');
select is((select count(*)::int from public.map_fog), 1, 'el GM la lee');
select is((select updated_by from public.map_fog), '11111111-1111-1111-1111-111111111111'::uuid,
  'updated_by lo pone la base (auth.uid())');
select lives_ok(format($$
  update public.map_fog set mask = %L where map_id = %L
$$, pg_temp.mask(10, '00'), pg_temp.mid(1)), 'el GM actualiza la máscara');
select is((select mask from public.map_fog where map_id = pg_temp.mid(1)),
  pg_temp.mask(10, '00'), 'y la máscara cambió');

-- ── Lecturas ─────────────────────────────────────────────────────────────
select pg_temp.as_ana();
select is((select count(*)::int from public.map_fog), 1, 'Ana (Los Lobos) lee la niebla de su partida');
select pg_temp.as_bruno();
select is((select count(*)::int from public.map_fog), 0, 'Bruno (Los Cuervos) no lee la niebla de Los Lobos');
select pg_temp.as_carla();
select is((select count(*)::int from public.map_fog), 0, 'el GM de otro mundo no lee la niebla de Eldoria');

-- un mapa oculto: ni siquiera la partida dueña de la niebla la lee
select pg_temp.as_gm();
select lives_ok(format($$
  insert into public.map_fog (map_id, playthrough_id, world_id, cols, rows, cell, mask)
  values (%L, 'd1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 10, 8, 100, %L)
$$, pg_temp.mid(2), pg_temp.mask(10)), 'el GM activa una niebla en un mapa oculto');
select is((select count(*)::int from public.map_fog), 2, 'el GM ve las dos');
select pg_temp.as_ana();
select is((select count(*)::int from public.map_fog where map_id = pg_temp.mid(2)), 0,
  'Ana no lee la niebla de un mapa oculto aunque la partida sea suya');

-- ── Un jugador no escribe ────────────────────────────────────────────────
select throws_ok(format($$
  insert into public.map_fog (map_id, playthrough_id, world_id, cols, rows, cell, mask)
  values (%L, 'd2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 10, 8, 100, %L)
$$, pg_temp.mid(1), pg_temp.mask(10)), '42501', null, 'un jugador no puede activar la niebla');
-- (con medidas que NO corresponden al mapa: sigue siendo 42501, no 23514; quien no es GM no sondea los mapas)
select throws_ok(format($$
  insert into public.map_fog (map_id, playthrough_id, world_id, cols, rows, cell, mask)
  values (%L, 'd2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 5, 4, 100, %L)
$$, pg_temp.mid(1), pg_temp.mask(3)), '42501', null, 'un jugador con medidas erróneas recibe 42501, no 23514');
select is(pg_temp.changed(format($$ update public.map_fog set mask = %L $$, pg_temp.mask(10))), 0,
  'un jugador no actualiza ninguna niebla');
select is(pg_temp.changed($$ delete from public.map_fog $$), 0, 'un jugador no borra ninguna niebla');
select pg_temp.as_admin();
-- (solo las de este mundo: el seed trae la niebla de Arena en el mundo real)
select is((select count(*)::int from public.map_fog where world_id = 'a0000000-0000-0000-0000-000000000000'), 2,
  'y las filas siguen ahí');

-- GM de otro mundo: 42501 al insertar en Eldoria
select pg_temp.as_carla();
select throws_ok(format($$
  insert into public.map_fog (map_id, playthrough_id, world_id, cols, rows, cell, mask)
  values (%L, 'd2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 10, 8, 100, %L)
$$, pg_temp.mid(1), pg_temp.mask(10)), '42501', null, 'el GM de otro mundo no puede activar la niebla en Eldoria');
select throws_ok(format($$
  insert into public.map_fog (map_id, playthrough_id, world_id, cols, rows, cell, mask)
  values (%L, 'd2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 5, 4, 100, %L)
$$, pg_temp.mid(1), pg_temp.mask(3)), '42501', null, 'el GM de otro mundo con medidas erróneas recibe 42501, no 23514');

-- ── Reglas de la base (como GM) ──────────────────────────────────────────
select pg_temp.as_gm();
select throws_ok(format($$
  insert into public.map_fog (map_id, playthrough_id, world_id, cols, rows, cell, mask)
  values (%L, 'd1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 10, 8, 100, %L)
$$, pg_temp.mid(1), pg_temp.mask(10)), '23505', null, 'una sola niebla por mapa y partida (clave primaria)');
select throws_ok(format($$
  insert into public.map_fog (map_id, playthrough_id, world_id, cols, rows, cell, mask)
  values (%L, 'd2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 10, 8, 100, %L)
$$, pg_temp.mid(1), pg_temp.mask(13)), '23514', null, 'la máscara tiene que medir exactamente lo de la grilla (larga)');
select throws_ok(format($$
  insert into public.map_fog (map_id, playthrough_id, world_id, cols, rows, cell, mask)
  values (%L, 'd2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 10, 8, 100, 'AAAA')
$$, pg_temp.mid(1)), '23514', null, 'la máscara tiene que medir exactamente lo de la grilla (corta)');
select throws_ok(format($$
  insert into public.map_fog (map_id, playthrough_id, world_id, cols, rows, cell, mask)
  values (%L, 'd2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 10, 8, 100, %L)
$$, pg_temp.mid(1), repeat('*', 16)), '23514', null, 'la máscara solo lleva caracteres base64');
select throws_ok(format($$
  insert into public.map_fog (map_id, playthrough_id, world_id, cols, rows, cell, mask)
  values (%L, 'd2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 513, 80, 10, %L)
$$, pg_temp.mid(3), pg_temp.mask(5130)), '23514', null, 'cols no pasa de 512');
select throws_ok(format($$
  insert into public.map_fog (map_id, playthrough_id, world_id, cols, rows, cell, mask)
  values (%L, 'd2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 5, 4, 100, %L)
$$, pg_temp.mid(1), pg_temp.mask(3)), '23514', 'La niebla (5 × 4 celdas de 100 px) no corresponde al mapa de 1000 × 800 px (10 × 8 celdas)',
  'las medidas tienen que corresponder al mapa');
select throws_ok(format($$
  update public.map_fog set cols = 20, rows = 8, cell = 50, mask = %L where map_id = %L
$$, pg_temp.mask(20), pg_temp.mid(1)), '23514', null, 'y también al actualizar (20 columnas de 50 px sí, pero 8 filas de 50 px no cubren 800 px)');
select lives_ok(format($$
  update public.map_fog set cols = 20, rows = 16, cell = 50, mask = %L where map_id = %L
$$, pg_temp.mask(40), pg_temp.mid(1)), 'una grilla más fina que sí corresponde al mapa se acepta');
select throws_ok(format($$
  insert into public.map_fog (map_id, playthrough_id, world_id, cols, rows, cell, mask, updated_by)
  values (%L, 'd2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 10, 8, 100, %L,
          '22222222-2222-2222-2222-222222222222')
$$, pg_temp.mid(1), pg_temp.mask(10)), '42501', null, 'el GM no puede fijar updated_by al insertar');
select throws_ok($$
  update public.map_fog set updated_by = '22222222-2222-2222-2222-222222222222'
$$, '42501', null, 'ni al actualizar');
select throws_ok(format($$
  update public.map_fog set playthrough_id = 'd2000000-0000-0000-0000-000000000000' where map_id = %L
$$, pg_temp.mid(1)), '42501', null, 'no se cambia de partida (sin permiso de update)');

-- una `cell` fuera de rango la rechaza el CHECK de la columna (23514), no una división por cero (22012) ni un desbordamiento (22003)
select throws_ok(format($$
  insert into public.map_fog (map_id, playthrough_id, world_id, cols, rows, cell, mask)
  values (%L, 'd2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 10, 8, 0, %L)
$$, pg_temp.mid(1), pg_temp.mask(10)), '23514', null, 'cell = 0 da 23514 (no divide por cero)');
select throws_ok(format($$
  insert into public.map_fog (map_id, playthrough_id, world_id, cols, rows, cell, mask)
  values (%L, 'd2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 1, 1, 2147483647, 'AAAA')
$$, pg_temp.mid(1)), '23514', null, 'una cell enorme da 23514 (no desborda)');

-- ── Avisos: alta, cambio y baja; sin máscara ─────────────────────────────
-- (hasta aquí, Los Lobos: alta mapa 1, cambio, alta mapa 2, cambio de rejilla = 4 avisos)
select pg_temp.as_admin();
select is(pg_temp.n_events('d1000000-0000-0000-0000-000000000000'), 4,
  'cada alta y cada cambio crearon un aviso');
select is((select count(*)::int from information_schema.columns
           where table_schema = 'public' and table_name = 'map_fog_events'
             and column_name in ('mask', 'cols', 'rows', 'cell')), 0,
  'el aviso no tiene columna con la máscara ni con la grilla');
select is((select array_agg(column_name::text order by column_name)
           from information_schema.columns where table_schema = 'public' and table_name = 'map_fog_events'),
  array['created_at', 'id', 'map_id', 'playthrough_id', 'world_id'],
  'el aviso solo lleva id, world_id, map_id, playthrough_id y created_at');

-- baja: borrar la niebla crea un aviso
select pg_temp.as_gm();
select is(pg_temp.changed(format($$ delete from public.map_fog where map_id = %L $$, pg_temp.mid(2))), 1,
  'el GM desactiva la niebla del mapa 2');
select pg_temp.as_admin();
select is(pg_temp.n_events('d1000000-0000-0000-0000-000000000000'), 5, 'y la baja también creó un aviso');

-- ── Quién lee los avisos ─────────────────────────────────────────────────
select pg_temp.as_ana();
select is(pg_temp.n_events('d1000000-0000-0000-0000-000000000000'), 5, 'Ana lee los avisos de su partida');
select pg_temp.as_bruno();
select is(pg_temp.n_events('d1000000-0000-0000-0000-000000000000'), 0, 'Bruno no lee los avisos de otra partida');
select throws_ok($$
  insert into public.map_fog_events (world_id, map_id, playthrough_id)
  values ('a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000000')
$$, '42501', null, 'nadie escribe un aviso directamente');
select pg_temp.as_gm();
select is(pg_temp.n_events('d1000000-0000-0000-0000-000000000000'), 5, 'el GM lee los avisos');

-- ── Los avisos de más de una hora se borran en el siguiente cambio ───────
select pg_temp.as_admin();
update public.map_fog_events set created_at = now() - interval '2 hours'
  where playthrough_id = 'd1000000-0000-0000-0000-000000000000';
select pg_temp.as_gm();
update public.map_fog set mask = pg_temp.mask(40) where map_id = pg_temp.mid(1);
select pg_temp.as_admin();
select is(pg_temp.n_events('d1000000-0000-0000-0000-000000000000'), 1,
  'los avisos de más de una hora se borraron; queda solo el del cambio nuevo');

-- ── Cascadas ─────────────────────────────────────────────────────────────
delete from public.maps where id = pg_temp.mid(1);
select is((select count(*)::int from public.map_fog where map_id = pg_temp.mid(1)), 0,
  'borrar el mapa borra su niebla');
select pg_temp.as_gm();
insert into public.map_fog (map_id, playthrough_id, world_id, cols, rows, cell, mask)
values (pg_temp.mid(3), 'd3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 52, 8, 100, pg_temp.mask(52));
select pg_temp.as_admin();
select is((select count(*)::int from public.map_fog where playthrough_id = 'd3000000-0000-0000-0000-000000000000'), 1,
  'el GM activó la niebla de Arena en el mapa 3');
delete from public.playthroughs where id = 'd3000000-0000-0000-0000-000000000000';
select is((select count(*)::int from public.map_fog where playthrough_id = 'd3000000-0000-0000-0000-000000000000'), 0,
  'borrar la partida borra su niebla (y el disparador de baja no rompe la cascada)');

-- ── Si la imagen del mapa cambia de medidas, su niebla se borra ──────────
-- (mapa 2: oculto, 1000×800; el mapa 3 tiene 5130×800 y su archivo también)
select pg_temp.as_gm();
insert into public.map_fog (map_id, playthrough_id, world_id, cols, rows, cell, mask)
values (pg_temp.mid(2), 'd2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 10, 8, 100, pg_temp.mask(10));
select pg_temp.as_admin();
select is((select count(*)::int from public.map_fog where map_id = pg_temp.mid(2)), 1, 'el mapa 2 tiene niebla');
update public.maps set name = 'Oculto (renombrado)' where id = pg_temp.mid(2);
select is((select count(*)::int from public.map_fog where map_id = pg_temp.mid(2)), 1,
  'cambiar otras columnas del mapa no toca la niebla');

-- updated_by: si quien la tocó se borra, queda a null y el disparador no lo «restaura»
insert into auth.users (id, email, raw_user_meta_data)
values ('55555555-5555-5555-5555-555555555555', 'efimero@test.local', '{"full_name": "Efimero"}');
update public.map_fog set updated_by = '55555555-5555-5555-5555-555555555555' where map_id = pg_temp.mid(2);
select is((select updated_by from public.map_fog where map_id = pg_temp.mid(2)),
  '55555555-5555-5555-5555-555555555555'::uuid, 'el servidor (sin sesión) conserva el updated_by que pone');
delete from auth.users where id = '55555555-5555-5555-5555-555555555555';
select is((select updated_by from public.map_fog where map_id = pg_temp.mid(2)), null,
  'borrar a quien la tocó deja updated_by a null (el disparador no lo deshace)');

create temp table pg_temp_ev as select coalesce(max(id), 0) as m from public.map_fog_events;
select lives_ok(format($$
  update public.maps set base_asset_id = %L, width = 5130, height = 800 where id = %L
$$, pg_temp.aid(2), pg_temp.mid(2)), 'se cambia la imagen del mapa 2 por otra de otras medidas');
select is((select count(*)::int from public.map_fog where map_id = pg_temp.mid(2)), 0,
  'y su niebla se borró (la rejilla ya no correspondía)');
select is((select count(*)::int from public.map_fog_events
           where map_id = pg_temp.mid(2) and id > (select m from pg_temp_ev)), 1,
  'y la baja avisó a los jugadores');

select * from finish();
rollback;
