-- Tests pgTAP de Mazmorras 2b: niebla pintada por piso (dungeon_fog), fichas (dungeon_tokens), sus avisos del tiempo real
-- (dungeon_events) y la función dungeon_move_token.
--
-- Las dos tablas son SOLO del GM del mundo (RLS): ni Ana (Los Lobos) ni Bruno (Los Cuervos) leen o escriben una fila.
-- Todo se prueba con la identidad real (rol authenticated), así que cuentan las políticas, los permisos y los disparadores.
--
-- Mundo Eldoria (GM, Ana y Bruno) y otro mundo Ajeno (su GM es Carla). Partidas de Eldoria: Los Lobos (Ana),
-- Los Cuervos (Bruno) y Arena (nadie); partida de Ajeno: Ajena. Todos los pisos miden 10 × 8 casillas.
begin;
select plan(158);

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
create function pg_temp.as_anon() returns void language sql as $$
  select set_config('role', 'anon', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;

-- ids legibles: mazmorras da…, pisos db…, salas dc…, fichas df…; partidas d1…, d2…, d3…, d9…; participaciones f1…
create function pg_temp.did(p_n int) returns uuid language sql as $$ select ('da000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.fid(p_n int) returns uuid language sql as $$ select ('db000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.rid(p_n int) returns uuid language sql as $$ select ('dc000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.kid(p_n int) returns uuid language sql as $$ select ('df000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.tid(p_n int) returns uuid language sql as $$ select ('d' || p_n::text || '000000-0000-0000-0000-000000000000')::uuid; $$;
create function pg_temp.pid(p_n int) returns uuid language sql as $$ select ('f' || p_n::text || '000000-0000-0000-0000-000000000000')::uuid; $$;

-- una niebla de 10 × 8 casillas (80 símbolos) con el texto que se diga, repetido o relleno con ceros
create function pg_temp.cells(p_head text) returns text language sql as $$ select rpad(p_head, 80, '0'); $$;

-- cuántas filas toca una sentencia (para probar que un jugador no cambia nada sin que dé error)
create function pg_temp.changed(p_sql text) returns int language plpgsql as $$
declare n int;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- niebla/fichas del mundo Eldoria que ve quien llama
create function pg_temp.seen() returns text language sql as $$
  select (select count(*) from public.dungeon_fog where world_id = 'a0000000-0000-0000-0000-000000000000') || '/'
      || (select count(*) from public.dungeon_tokens where world_id = 'a0000000-0000-0000-0000-000000000000');
$$;
create function pg_temp.n_fog_floor(p_floor uuid) returns int language sql as $$
  select count(*)::int from public.dungeon_fog where floor_id = p_floor;
$$;
create function pg_temp.n_tokens_floor(p_floor uuid) returns int language sql as $$
  select count(*)::int from public.dungeon_tokens where floor_id = p_floor;
$$;

-- avisos de una partida (y de una mazmorra de esa partida)
create function pg_temp.n_events(p_playthrough uuid) returns int language sql as $$
  select count(*)::int from public.dungeon_events where playthrough_id = p_playthrough;
$$;
create function pg_temp.n_events_d(p_playthrough uuid, p_dungeon uuid) returns int language sql as $$
  select count(*)::int from public.dungeon_events where playthrough_id = p_playthrough and dungeon_id = p_dungeon;
$$;

-- ── Mundos, partidas, participaciones ────────────────────────────────────
insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-fog', '11111111-1111-1111-1111-111111111111'),
  ('a1000000-0000-0000-0000-000000000000', 'Ajeno', 'ajeno-fog', '44444444-4444-4444-4444-444444444444');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte'),
  ('c2000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000', 'Sur');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Cuervos'),
  ('d3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Arena'),
  ('d9000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000', 'c2000000-0000-0000-0000-000000000000', 'Ajena');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333'),
  ('e3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Mira', '22222222-2222-2222-2222-222222222222'),
  ('e9000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000', 'Ajeno', '44444444-4444-4444-4444-444444444444');
-- f1: Lyra en Los Lobos · f2: Tork en Los Cuervos · f3: Mira en Los Lobos · f9: personaje del mundo Ajeno
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000'),
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e3000000-0000-0000-0000-000000000000'),
  ('f9000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000', 'd9000000-0000-0000-0000-000000000000', 'e9000000-0000-0000-0000-000000000000');

-- ── Mazmorras de prueba (como servidor) ──────────────────────────────────
-- mazmorra 1: piso 1 (salas 1 y 2), piso 2 (sala 3), piso 3 (sin salas: se achica y se agranda)
-- mazmorra 2: piso 9 (sala 9) · mazmorra 8 (mundo Ajeno): piso 8 (sala 8)
select pg_temp.as_admin();
insert into public.dungeons (id, world_id, name) values
  (pg_temp.did(1), 'a0000000-0000-0000-0000-000000000000', 'Cripta'),
  (pg_temp.did(2), 'a0000000-0000-0000-0000-000000000000', 'Otra mazmorra'),
  (pg_temp.did(8), 'a1000000-0000-0000-0000-000000000000', 'Ajena');
insert into public.dungeon_floors (id, world_id, dungeon_id, name, position, cols, rows) values
  (pg_temp.fid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 'Planta baja', 'a0', 10, 8),
  (pg_temp.fid(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 'Sótano', 'a1', 10, 8),
  (pg_temp.fid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 'Torre', 'a2', 10, 8),
  (pg_temp.fid(9), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(2), 'Otro piso', 'a0', 10, 8),
  (pg_temp.fid(8), 'a1000000-0000-0000-0000-000000000000', pg_temp.did(8), 'Piso ajeno', 'a0', 10, 8);
insert into public.dungeon_rooms (id, world_id, floor_id, x, y, w, h, name) values
  (pg_temp.rid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 0, 0, 3, 3, 'Entrada'),
  (pg_temp.rid(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 3, 0, 3, 3, 'Sala'),
  (pg_temp.rid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(2), 0, 0, 3, 3, 'Sótano'),
  (pg_temp.rid(9), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(9), 0, 0, 3, 3, 'De la otra'),
  (pg_temp.rid(8), 'a1000000-0000-0000-0000-000000000000', pg_temp.fid(8), 0, 0, 3, 3, 'Ajena 1');

-- ── (1) Estructura ───────────────────────────────────────────────────────
select is((select count(*)::int from pg_class
           where relnamespace = 'public'::regnamespace and relname in ('dungeon_fog', 'dungeon_tokens') and relrowsecurity), 2,
  '(1) las dos tablas existen y tienen la seguridad por filas activada');
select is((select count(*)::int from information_schema.columns
           where table_schema = 'public' and column_name in ('created_at', 'updated_at')
             and table_name in ('dungeon_fog', 'dungeon_tokens')), 4,
  '(1) las dos tablas tienen created_at y updated_at');
select is((select count(*)::int from pg_publication_tables
           where pubname = 'supabase_realtime' and schemaname = 'public' and tablename in ('dungeon_fog', 'dungeon_tokens')), 0,
  '(1) ni la niebla ni las fichas viajan por el tiempo real (solo los avisos)');
select is((select count(*)::int from pg_trigger
           where tgrelid in ('public.dungeon_fog'::regclass, 'public.dungeon_tokens'::regclass)
             and tgfoid = 'public.dungeon_state_notify()'::regprocedure), 6,
  '(1) las dos tablas avisan con la misma función que las tablas de estado (alta, cambio y baja)');

-- ── (2) El GM escribe y lee ──────────────────────────────────────────────
select pg_temp.as_gm();
select lives_ok($$
  insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
    values (pg_temp.tid(1), pg_temp.fid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 10, 8, pg_temp.cells(''));
  insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
    values (pg_temp.tid(2), pg_temp.fid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 10, 8, pg_temp.cells('21'));
  insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
    values (pg_temp.tid(1), pg_temp.fid(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 10, 8, pg_temp.cells('1'));
$$, '(2) el GM guarda la niebla de dos partidas en un piso y de un piso más en otra');
select lives_ok($$
  insert into public.dungeon_tokens (id, world_id, playthrough_id, dungeon_id, floor_id, participation_id, label, col, "row")
    values (pg_temp.kid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(1),
            pg_temp.pid(1), 'Lyra', 2, 3)
$$, '(2) el GM pone la ficha de un jugador');
select is(pg_temp.seen(), '3/1', '(2) el GM lee las tres nieblas y la ficha');
select lives_ok($$ update public.dungeon_fog set cells = pg_temp.cells('0121') where playthrough_id = pg_temp.tid(1) and floor_id = pg_temp.fid(1) $$,
  '(2) el GM pinta (cambia el texto de la niebla)');
select is((select substr(cells, 1, 4) from public.dungeon_fog where playthrough_id = pg_temp.tid(1) and floor_id = pg_temp.fid(1)), '0121',
  '(2) y se guarda');
select lives_ok($$ update public.dungeon_tokens set col = 5, "row" = 6, label = 'Lyra II' where id = pg_temp.kid(1) $$,
  '(2) el GM mueve y renombra una ficha');
select is((select col::text || ',' || "row"::text || ',' || label from public.dungeon_tokens where id = pg_temp.kid(1)), '5,6,Lyra II',
  '(2) y se guarda');
select pg_temp.as_admin();
select ok(exists (select 1 from public.audit_log
                  where table_name = 'dungeon_fog'
                    and row_id = 'd1000000-0000-0000-0000-000000000000:' || pg_temp.fid(1)::text),
  '(2) pintar queda en la auditoría (clave partida:piso)');
select ok(exists (select 1 from public.audit_log where table_name = 'dungeon_tokens' and row_id = pg_temp.kid(1)::text),
  '(2) y mover una ficha también (clave: su id)');

-- ── (3) Ana, Bruno, Carla y un anónimo no leen ni escriben nada ───────────
select pg_temp.as_ana();
select is(pg_temp.seen(), '0/0', '(3) Ana lee 0 filas, aunque Los Lobos sea su partida');
select throws_ok($$
  insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
    values (pg_temp.tid(1), pg_temp.fid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 10, 8, pg_temp.cells(''))
$$, '42501', null, '(3) Ana no puede pintar niebla');
select throws_ok($$
  insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
    values (pg_temp.tid(1), pg_temp.fid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 9, 9, 'x')
$$, '42501', null, '(3) y recibe 42501 aunque el tamaño o los símbolos estén mal (no sondea)');
select throws_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(1), 'Intruso', 1, 1)
$$, '42501', null, '(3) Ana no puede poner una ficha');
select throws_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(1), 'Intruso', 99, 99)
$$, '42501', null, '(3) y recibe 42501 aunque la casilla esté fuera del piso');
select is(pg_temp.changed($$update public.dungeon_fog set cells = pg_temp.cells('2')$$), 0, '(3) el update de Ana no toca la niebla');
select is(pg_temp.changed($$update public.dungeon_tokens set col = 0$$), 0, '(3) el update de Ana no toca las fichas');
select is(pg_temp.changed($$delete from public.dungeon_fog$$), 0, '(3) el delete de Ana no toca la niebla');
select is(pg_temp.changed($$delete from public.dungeon_tokens$$), 0, '(3) el delete de Ana no toca las fichas');

select pg_temp.as_bruno();
select is(pg_temp.seen(), '0/0', '(3) Bruno lee 0 filas');
select throws_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(2), pg_temp.did(1), pg_temp.fid(1), 'Intruso', 1, 1)
$$, '42501', null, '(3) Bruno no puede poner una ficha ni en su propia partida');
select is(pg_temp.changed($$delete from public.dungeon_fog$$), 0, '(3) el delete de Bruno no toca la niebla');

select pg_temp.as_anon();
select throws_ok($$select count(*) from public.dungeon_fog$$, '42501', null, '(3) un anónimo no lee la niebla');
select throws_ok($$select count(*) from public.dungeon_tokens$$, '42501', null, '(3) ni las fichas');

select pg_temp.as_carla();
select is(pg_temp.seen(), '0/0', '(3) el GM de otro mundo no lee nada de Eldoria');
select throws_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(1), 'Intruso', 1, 1)
$$, '42501', null, '(3) ni escribe en Eldoria');

select pg_temp.as_admin();
select is(pg_temp.seen(), '3/1', '(3) y las filas siguen ahí');

-- ── (4) Reglas de la niebla (como GM) ────────────────────────────────────
select pg_temp.as_gm();
select throws_ok($$
  insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
    values (pg_temp.tid(3), pg_temp.fid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 10, 8, repeat('0', 79))
$$, '23514', null, '(4) el texto de la niebla no puede ser más corto que cols × rows');
select throws_ok($$
  insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
    values (pg_temp.tid(3), pg_temp.fid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 10, 8, repeat('0', 81))
$$, '23514', null, '(4) ni más largo');
select throws_ok($$
  insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
    values (pg_temp.tid(3), pg_temp.fid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 10, 8, pg_temp.cells('3'))
$$, '23514', null, '(4) solo se admiten los símbolos 0, 1 y 2 (no el 3)');
select throws_ok($$
  insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
    values (pg_temp.tid(3), pg_temp.fid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 10, 8, pg_temp.cells('a'))
$$, '23514', null, '(4) ni letras');
select throws_ok($$
  insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
    values (pg_temp.tid(3), pg_temp.fid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 9, 8, repeat('0', 72))
$$, '23514', null, '(4) cols distinto del ancho del piso falla (aunque el texto cuadre)');
select throws_ok($$
  insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
    values (pg_temp.tid(3), pg_temp.fid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 10, 9, repeat('0', 90))
$$, '23514', null, '(4) y rows distinto del alto del piso también');
select throws_ok($$
  insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
    values (pg_temp.tid(3), pg_temp.fid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 0, 8, '')
$$, '23514', null, '(4) cols y rows van de 1 a 60');
select throws_ok($$
  insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
    values (pg_temp.tid(1), pg_temp.fid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 10, 8, pg_temp.cells(''))
$$, '23505', null, '(4) una sola niebla por partida y piso');
select lives_ok($$
  insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
    values (pg_temp.tid(3), pg_temp.fid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 10, 8, pg_temp.cells('2'))
$$, '(4) pero otra partida sí puede tener la suya en el mismo piso');
select throws_ok($$
  update public.dungeon_fog set cells = repeat('0', 79) where playthrough_id = pg_temp.tid(3) and floor_id = pg_temp.fid(1)
$$, '23514', null, '(4) cambiar el texto por uno de largo equivocado falla');
select throws_ok($$
  update public.dungeon_fog set cols = 9, rows = 8, cells = repeat('0', 72)
  where playthrough_id = pg_temp.tid(3) and floor_id = pg_temp.fid(1)
$$, '23514', null, '(4) cambiar cols o rows para que no coincidan con el piso falla');

-- claves compuestas con el mundo
select throws_ok($$
  insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
    values (pg_temp.tid(9), pg_temp.fid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 10, 8, pg_temp.cells(''))
$$, '23503', null, '(4) una partida de otro mundo no encaja');
select throws_ok($$
  insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
    values (pg_temp.tid(3), pg_temp.fid(8), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 10, 8, pg_temp.cells(''))
$$, '23503', null, '(4) un piso de otro mundo tampoco');
select throws_ok($$
  insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
    values (pg_temp.tid(3), pg_temp.fid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(2), 10, 8, pg_temp.cells(''))
$$, '23503', null, '(4) ni una mazmorra que no es la del piso');
select throws_ok($$
  insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
    values (pg_temp.tid(9), pg_temp.fid(8), 'a1000000-0000-0000-0000-000000000000', pg_temp.did(8), 10, 8, pg_temp.cells(''))
$$, '42501', null, '(4) el GM de Eldoria no escribe niebla en el mundo Ajeno');

-- las columnas que atan la niebla no cambian nunca
select throws_ok($$ update public.dungeon_fog set playthrough_id = pg_temp.tid(2) where playthrough_id = pg_temp.tid(3) $$,
  '23514', null, '(4) la niebla no se pasa a otra partida');
select throws_ok($$ update public.dungeon_fog set floor_id = pg_temp.fid(3) where playthrough_id = pg_temp.tid(3) $$,
  '23514', null, '(4) ni a otro piso');
select throws_ok($$ update public.dungeon_fog set dungeon_id = pg_temp.did(2) where playthrough_id = pg_temp.tid(3) $$,
  '23514', null, '(4) ni a otra mazmorra');
select throws_ok($$ update public.dungeon_fog set world_id = 'a1000000-0000-0000-0000-000000000000' where playthrough_id = pg_temp.tid(3) $$,
  '23514', null, '(4) ni el mundo cambia');
select pg_temp.as_admin();
delete from public.dungeon_fog where playthrough_id = pg_temp.tid(3);

-- ── (5) Achicar o agrandar un piso recorta o completa su niebla; achicarlo borra las fichas que quedan afuera ─
-- piso 3: niebla de Los Lobos y de Los Cuervos; fichas en (9,7), (2,2) y (5,7)
select pg_temp.as_gm();
insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells) values
  (pg_temp.tid(1), pg_temp.fid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 10, 8, pg_temp.cells('1')),
  (pg_temp.tid(2), pg_temp.fid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 10, 8, pg_temp.cells('2'));
insert into public.dungeon_tokens (id, world_id, playthrough_id, dungeon_id, floor_id, label, col, "row") values
  (pg_temp.kid(31), 'a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(3), 'A', 9, 7),
  (pg_temp.kid(32), 'a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(3), 'B', 2, 2),
  (pg_temp.kid(33), 'a0000000-0000-0000-0000-000000000000', pg_temp.tid(2), pg_temp.did(1), pg_temp.fid(3), 'C', 5, 7);
select lives_ok($$ update public.dungeon_floors set name = 'Torre alta' where id = pg_temp.fid(3) $$, '(5) renombrar el piso no toca nada');
select lives_ok($$ update public.dungeon_floors set cols = cols, rows = rows where id = pg_temp.fid(3) $$,
  '(5) ni «cambiar» el tamaño por el mismo');
select is(pg_temp.n_fog_floor(pg_temp.fid(3)) || '/' || pg_temp.n_tokens_floor(pg_temp.fid(3)), '2/3',
  '(5) la niebla y las fichas del piso siguen igual');
select lives_ok($$ update public.dungeon_floors set cols = 8 where id = pg_temp.fid(3) $$, '(5) achicar el ancho del piso a 8');
select is((select array_agg(cells order by cells) from public.dungeon_fog where floor_id = pg_temp.fid(3)),
  array['1' || repeat('0', 63), '2' || repeat('0', 63)], '(5) la niebla se recortó en las dos partidas');
select is((select array_agg(label order by label) from public.dungeon_tokens where floor_id = pg_temp.fid(3)), array['B', 'C'],
  '(5) y las fichas que quedaron fuera (col 9) se borraron; las otras siguen');
select is(pg_temp.n_fog_floor(pg_temp.fid(1)) || '/' || pg_temp.n_fog_floor(pg_temp.fid(2)), '2/1',
  '(5) la niebla de los otros pisos no se tocó');
select lives_ok($$ update public.dungeon_fog set cells = repeat('0', 56) || '10000001'
  where floor_id = pg_temp.fid(3) and playthrough_id = pg_temp.tid(1) $$, '(5) con el tamaño nuevo se sigue pintando (8 × 8)');
select lives_ok($$ update public.dungeon_floors set rows = 7 where id = pg_temp.fid(3) $$, '(5) achicar el alto del piso a 7');
select is((select cells from public.dungeon_fog where floor_id = pg_temp.fid(3) and playthrough_id = pg_temp.tid(1)),
  repeat('0', 56), '(5) la fila que se fue se llevó lo suyo y nada más');
select is((select array_agg(label order by label) from public.dungeon_tokens where floor_id = pg_temp.fid(3)), array['B'],
  '(5) y la ficha de la fila 7 quedó fuera y se borró');
select lives_ok($$
  update public.dungeon_fog set cells = repeat('00000002', 7) where floor_id = pg_temp.fid(3) and playthrough_id = pg_temp.tid(2)
$$, '(5) se pinta con 8 × 7');
select lives_ok($$ update public.dungeon_floors set cols = 12, rows = 9 where id = pg_temp.fid(3) $$, '(5) agrandar el piso a 12 × 9');
select is((select cells from public.dungeon_fog where floor_id = pg_temp.fid(3) and playthrough_id = pg_temp.tid(2))
    || '/' || pg_temp.n_tokens_floor(pg_temp.fid(3)), repeat('000000020000', 7) || repeat('0', 24) || '/1',
  '(5) agrandar completa con casillas sin pintar, cada una en su lugar, y no toca las fichas');
select pg_temp.as_admin();
select is((select count(*)::int from public.dungeon_events
           where playthrough_id in (pg_temp.tid(1), pg_temp.tid(2)) and dungeon_id is null), 0,
  '(5) los avisos de esos borrados traen la mazmorra (salen de la propia fila)');
select is(pg_temp.n_events_d(pg_temp.tid(2), pg_temp.did(1)), 1, '(5) y Los Cuervos siguen con uno solo, el de la casilla que vieron en la sección 2: lo demás no se veía');
select pg_temp.as_gm();
select throws_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(3), 'D', 12, 0)
$$, '23514', null, '(5) la casilla (12,0) sigue fuera de un piso de 12 columnas (van de 0 a 11)');
select lives_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(3), 'D', 11, 8)
$$, '(5) pero la (11,8) cae dentro: las fichas usan el tamaño nuevo del piso');
select lives_ok($$ update public.dungeon_floors set cols = 10, rows = 8 where id = pg_temp.fid(3) $$, '(5) se deja el piso en 10 × 8');
select is(pg_temp.n_tokens_floor(pg_temp.fid(3)), 1, '(5) y la ficha en la columna 11 quedó fuera y se borró (queda B)');

-- ── (6) Reglas de las fichas (como GM) ───────────────────────────────────
select throws_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(1), '', 1, 1)
$$, '23514', null, '(6) el rótulo no puede estar vacío');
select throws_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(1), '   ', 1, 1)
$$, '23514', null, '(6) ni solo espacios');
select throws_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(1), repeat('a', 41), 1, 1)
$$, '23514', null, '(6) ni más de 40 letras');
select lives_ok($$
  insert into public.dungeon_tokens (id, world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values (pg_temp.kid(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(1), repeat('a', 40), 9, 7)
$$, '(6) 40 letras y la última casilla del piso (9,7) están bien');
select throws_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(1), 'X', -1, 0)
$$, '23514', null, '(6) la columna no puede ser negativa');
select throws_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(1), 'X', 0, -1)
$$, '23514', null, '(6) ni la fila');
select throws_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(1), 'X', 10, 0)
$$, '23514', null, '(6) una ficha no puede estar en la columna 10 de un piso de 10 columnas');
select throws_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(1), 'X', 0, 8)
$$, '23514', null, '(6) ni en la fila 8 de un piso de 8 filas');
select throws_ok($$ update public.dungeon_tokens set col = 10 where id = pg_temp.kid(2) $$,
  '23514', null, '(6) mover una ficha fuera del piso falla');
select throws_ok($$ update public.dungeon_tokens set "row" = 8 where id = pg_temp.kid(2) $$,
  '23514', null, '(6) también por la fila');
select lives_ok($$ update public.dungeon_tokens set floor_id = pg_temp.fid(2), col = 0, "row" = 0 where id = pg_temp.kid(2) $$,
  '(6) una ficha pasa a otro piso de la misma mazmorra');
select throws_ok($$ update public.dungeon_tokens set floor_id = pg_temp.fid(9) where id = pg_temp.kid(2) $$,
  '23503', null, '(6) pero no a un piso de otra mazmorra');
select throws_ok($$ update public.dungeon_tokens set floor_id = pg_temp.fid(8) where id = pg_temp.kid(2) $$,
  '23503', null, '(6) ni a uno de otro mundo');
select throws_ok($$ update public.dungeon_tokens set floor_id = pg_temp.fid(3), col = 11 where id = pg_temp.kid(2) $$,
  '23514', null, '(6) y al cambiar de piso se mira el tamaño del piso nuevo (el 3 mide 10 de ancho)');

-- una ficha por participación; todas del mismo mundo y partida
select throws_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, participation_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(2), pg_temp.pid(1), 'Otra Lyra', 1, 1)
$$, '23505', null, '(6) una participación tiene una sola ficha por partida (aunque sea en otro piso)');
select lives_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(1), 'Sin dueño', 1, 1),
           ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(1), 'Sin dueño', 1, 1)
$$, '(6) en cambio puede haber varias fichas sin participación (monstruos, aliados), hasta en la misma casilla');
select throws_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, participation_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(1), pg_temp.pid(2), 'Tork', 1, 1)
$$, '23503', null, '(6) la participación de otra partida del mismo mundo no encaja');
select throws_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, participation_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(1), pg_temp.pid(9), 'Ajeno', 1, 1)
$$, '23503', null, '(6) ni la de otro mundo');
select throws_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(9), pg_temp.did(1), pg_temp.fid(1), 'X', 1, 1)
$$, '23503', null, '(6) una partida de otro mundo no encaja');
select throws_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(8), 'X', 1, 1)
$$, '23503', null, '(6) un piso de otro mundo tampoco');
select throws_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(2), pg_temp.fid(1), 'X', 1, 1)
$$, '23503', null, '(6) ni una mazmorra que no es la del piso');
select throws_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a1000000-0000-0000-0000-000000000000', pg_temp.tid(9), pg_temp.did(8), pg_temp.fid(8), 'X', 1, 1)
$$, '42501', null, '(6) el GM de Eldoria no pone fichas en el mundo Ajeno');

-- las columnas que atan la ficha a su partida, mazmorra y participación no cambian nunca
select throws_ok($$ update public.dungeon_tokens set playthrough_id = pg_temp.tid(2) where id = pg_temp.kid(2) $$,
  '23514', null, '(6) una ficha no se pasa a otra partida');
select throws_ok($$ update public.dungeon_tokens set dungeon_id = pg_temp.did(2) where id = pg_temp.kid(2) $$,
  '23514', null, '(6) ni a otra mazmorra');
select throws_ok($$ update public.dungeon_tokens set participation_id = pg_temp.pid(3) where id = pg_temp.kid(2) $$,
  '23514', null, '(6) ni a otra participación');
select throws_ok($$ update public.dungeon_tokens set world_id = 'a1000000-0000-0000-0000-000000000000' where id = pg_temp.kid(2) $$,
  '23514', null, '(6) ni el mundo cambia');
select throws_ok($$ update public.dungeon_tokens set participation_id = pg_temp.pid(1) where id = pg_temp.kid(2) $$,
  '23514', null, '(6) ni se le pone participación a una ficha que no tenía (se borra y se crea otra)');

-- ── (7) Avisos del tiempo real ───────────────────────────────────────────
-- Arena no ve nada todavía. Avisa solo lo que cambia algo que se ve, con la mazmorra de la fila.
select pg_temp.as_admin();
create temp table pg_temp_base as
  select pg_temp.n_events(pg_temp.tid(3)) as total, pg_temp.n_events_d(pg_temp.tid(3), pg_temp.did(1)) as d1,
         pg_temp.n_events_d(pg_temp.tid(3), pg_temp.did(2)) as d2;
select is((select total from pg_temp_base), 0, '(7) Arena arranca sin avisos: la niebla de la sección 4 no mostraba nada');
select pg_temp.as_gm();
insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
  values (pg_temp.tid(3), pg_temp.fid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 10, 8, pg_temp.cells(''));
select pg_temp.as_admin();
select is(pg_temp.n_events_d(pg_temp.tid(3), pg_temp.did(1)) - (select d1 from pg_temp_base), 0, '(7) una niebla que no muestra nada no avisa');
select pg_temp.as_gm();
update public.dungeon_fog set cells = pg_temp.cells('12') where playthrough_id = pg_temp.tid(3);
select pg_temp.as_admin();
select is(pg_temp.n_events_d(pg_temp.tid(3), pg_temp.did(1)) - (select d1 from pg_temp_base), 1, '(7) mostrar una casilla avisa con la mazmorra del piso');
select pg_temp.as_gm();
insert into public.dungeon_tokens (id, world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
  values (pg_temp.kid(71), 'a0000000-0000-0000-0000-000000000000', pg_temp.tid(3), pg_temp.did(2), pg_temp.fid(9), 'Aviso', 1, 1);
select pg_temp.as_admin();
select is(pg_temp.n_events_d(pg_temp.tid(3), pg_temp.did(2)), 0, '(7) poner una ficha donde nadie ve no avisa');
select pg_temp.as_gm();
update public.dungeon_tokens set col = 2 where id = pg_temp.kid(71);
select pg_temp.as_admin();
select is(pg_temp.n_events_d(pg_temp.tid(3), pg_temp.did(2)), 0, '(7) ni moverla');
select pg_temp.as_gm();
delete from public.dungeon_tokens where id = pg_temp.kid(71);
delete from public.dungeon_fog where playthrough_id = pg_temp.tid(3);
select pg_temp.as_admin();
select is(pg_temp.n_events(pg_temp.tid(3)) - (select total from pg_temp_base), 2, '(7) quitar esa ficha tampoco; borrar la niebla que mostraba algo sí (total 2)');
select is((select array_agg(column_name::text order by column_name)
           from information_schema.columns where table_schema = 'public' and table_name = 'dungeon_events'),
  array['created_at', 'dungeon_id', 'id', 'playthrough_id', 'world_id'],
  '(7) el aviso sigue llevando solo id, world_id, dungeon_id, playthrough_id y created_at (nada de la niebla ni las fichas)');
select pg_temp.as_ana();
select ok(pg_temp.n_events(pg_temp.tid(1)) > 0, '(7) Ana lee los avisos de su partida (la niebla y las fichas de Los Lobos avisaron)');
select is(pg_temp.n_events(pg_temp.tid(3)), 0, '(7) y no los de otra partida');
select pg_temp.as_bruno();
select is(pg_temp.n_events(pg_temp.tid(1)), 0, '(7) Bruno no lee los avisos de Los Lobos');

-- ── (8) dungeon_move_token: mover la ficha y, si se pide, revelar y marcar visitada la sala, todo junto ──
select pg_temp.as_gm();
insert into public.dungeon_tokens (id, world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
  values (pg_temp.kid(5), 'a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(1), 'Mover', 9, 4);
select lives_ok($$ select public.dungeon_move_token(pg_temp.kid(5), pg_temp.fid(1), 1, 1, true) $$,
  '(8) el GM mueve una ficha a la sala 1 revelándola');
select is((select col::text || ',' || "row"::text from public.dungeon_tokens where id = pg_temp.kid(5)), '1,1', '(8) la ficha quedó en (1,1)');
select is((select revealed::text || '/' || visited::text from public.dungeon_room_states
           where playthrough_id = pg_temp.tid(1) and room_id = pg_temp.rid(1)), 'true/true',
  '(8) y la sala 1 quedó revelada y visitada');
select lives_ok($$ select public.dungeon_move_token(pg_temp.kid(5), pg_temp.fid(1), 3, 0, false) $$,
  '(8) sin revelar: la ficha va a (3,0), el borde de la sala 2');
select is((select col::text || ',' || "row"::text from public.dungeon_tokens where id = pg_temp.kid(5)), '3,0', '(8) la ficha quedó en (3,0)');
select is((select count(*)::int from public.dungeon_room_states where playthrough_id = pg_temp.tid(1) and room_id = pg_temp.rid(2)), 0,
  '(8) y la sala 2 no tiene estado (no se reveló)');
select lives_ok($$ select public.dungeon_move_token(pg_temp.kid(5), pg_temp.fid(1), 4, 1, null) $$,
  '(8) con reveal nulo se trata como falso');
select is((select count(*)::int from public.dungeon_room_states where playthrough_id = pg_temp.tid(1) and room_id = pg_temp.rid(2)), 0,
  '(8) y tampoco se revela');
select lives_ok($$ select public.dungeon_move_token(pg_temp.kid(5), pg_temp.fid(1), 8, 5, true) $$,
  '(8) mover a una casilla sin sala (pasillo, vacío) con reveal solo mueve');
select is((select col::text || ',' || "row"::text from public.dungeon_tokens where id = pg_temp.kid(5)), '8,5', '(8) la ficha quedó en (8,5)');
select is((select count(*)::int from public.dungeon_room_states where playthrough_id = pg_temp.tid(1)), 1,
  '(8) y no apareció ningún estado nuevo (solo el de la sala 1)');
select lives_ok($$ select public.dungeon_move_token(pg_temp.kid(5), pg_temp.fid(1), 3, 2, true) $$,
  '(8) (3,2) es de la sala 2 y no de la 1: los bordes de cada sala se respetan');
select is((select string_agg(room_id::text, ',' order by room_id) from public.dungeon_room_states where playthrough_id = pg_temp.tid(1)),
  pg_temp.rid(1)::text || ',' || pg_temp.rid(2)::text, '(8) quedaron reveladas las salas 1 y 2');
-- la sala ya tenía estado (oculta y sin visitar): se actualiza
update public.dungeon_room_states set revealed = false, visited = false
  where playthrough_id = pg_temp.tid(1) and room_id = pg_temp.rid(1);
select lives_ok($$ select public.dungeon_move_token(pg_temp.kid(5), pg_temp.fid(1), 2, 2, true) $$,
  '(8) mover y revelar una sala que ya tenía estado lo actualiza (no choca con la clave)');
select is((select revealed::text || '/' || visited::text from public.dungeon_room_states
           where playthrough_id = pg_temp.tid(1) and room_id = pg_temp.rid(1)), 'true/true', '(8) y queda revelada y visitada');
-- cambio de piso
select lives_ok($$ select public.dungeon_move_token(pg_temp.kid(5), pg_temp.fid(2), 1, 1, true) $$,
  '(8) la ficha pasa al piso 2 (misma mazmorra) y revela la sala 3');
select is((select floor_id from public.dungeon_tokens where id = pg_temp.kid(5)), pg_temp.fid(2), '(8) ahora está en el piso 2');
select is((select revealed::text || '/' || visited::text from public.dungeon_room_states
           where playthrough_id = pg_temp.tid(1) and room_id = pg_temp.rid(3)), 'true/true', '(8) y la sala 3 quedó revelada y visitada');
-- el movimiento avisa
select pg_temp.as_admin();
select ok(pg_temp.n_events_d(pg_temp.tid(1), pg_temp.did(1)) >= 8, '(8) moverla creó avisos para Los Lobos');

-- fallos: nada cambia
select pg_temp.as_gm();
select throws_ok($$ select public.dungeon_move_token(pg_temp.kid(5), pg_temp.fid(2), 10, 0, true) $$,
  '23514', null, '(8) una casilla fuera del piso falla');
select throws_ok($$ select public.dungeon_move_token(pg_temp.kid(5), pg_temp.fid(2), 0, 8, true) $$,
  '23514', null, '(8) también por la fila');
select throws_ok($$ select public.dungeon_move_token(pg_temp.kid(5), pg_temp.fid(2), -1, 0, true) $$,
  '23514', null, '(8) y una columna negativa');
select is((select floor_id::text || '/' || col::text || ',' || "row"::text from public.dungeon_tokens where id = pg_temp.kid(5)),
  pg_temp.fid(2)::text || '/1,1', '(8) y la ficha sigue donde estaba');
select throws_ok($$ select public.dungeon_move_token(pg_temp.kid(5), pg_temp.fid(9), 1, 1, true) $$,
  '23503', null, '(8) un piso de otra mazmorra falla');
select is((select count(*)::int from public.dungeon_room_states where room_id = pg_temp.rid(9)), 0,
  '(8) y no reveló la sala de ese piso (todo o nada)');
select throws_ok($$ select public.dungeon_move_token(pg_temp.kid(5), pg_temp.fid(8), 1, 1, true) $$,
  '23503', null, '(8) un piso de otro mundo falla');
select is((select count(*)::int from public.dungeon_room_states where room_id = pg_temp.rid(8)), 0, '(8) y no deja estado en el otro mundo');
select throws_ok($$ select public.dungeon_move_token(pg_temp.kid(99), pg_temp.fid(1), 1, 1, true) $$,
  '42501', null, '(8) una ficha que no existe responde 42501');

select pg_temp.as_ana();
select throws_ok($$ select public.dungeon_move_token(pg_temp.kid(5), pg_temp.fid(1), 1, 1, true) $$,
  '42501', null, '(8) Ana (jugadora de esa partida) no mueve fichas');
select pg_temp.as_bruno();
select throws_ok($$ select public.dungeon_move_token(pg_temp.kid(5), pg_temp.fid(1), 1, 1, true) $$,
  '42501', null, '(8) Bruno tampoco');
select pg_temp.as_carla();
select throws_ok($$ select public.dungeon_move_token(pg_temp.kid(5), pg_temp.fid(1), 1, 1, true) $$,
  '42501', null, '(8) el GM de otro mundo tampoco');
select pg_temp.as_anon();
select throws_ok($$ select public.dungeon_move_token(pg_temp.kid(5), pg_temp.fid(1), 1, 1, true) $$,
  '42501', null, '(8) un anónimo no tiene permiso de ejecución');
select pg_temp.as_admin();
select is((select floor_id::text || '/' || col::text || ',' || "row"::text from public.dungeon_tokens where id = pg_temp.kid(5)),
  pg_temp.fid(2)::text || '/1,1', '(8) y la ficha sigue donde la dejó el GM');
select is((select prosecdef from pg_proc where oid = 'public.dungeon_move_token(uuid, uuid, integer, integer, boolean)'::regprocedure), false,
  '(8) dungeon_move_token es security invoker (manda la RLS)');
select is((select count(*)::int from pg_proc where proname = 'dungeon_move_token' and pronamespace = 'public'::regnamespace), 1,
  '(8) y hay una sola');

-- ── (9) Tope de 40 fichas por partida y mazmorra ─────────────────────────
select pg_temp.as_gm();
select lives_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
  select 'a0000000-0000-0000-0000-000000000000', pg_temp.tid(3), pg_temp.did(1), pg_temp.fid(1), 'F' || g, g % 10, g / 10
  from generate_series(0, 39) g
$$, '(9) 40 fichas en una partida y mazmorra entran');
select throws_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(3), pg_temp.did(1), pg_temp.fid(2), 'F40', 0, 0)
$$, '23514', null, '(9) la 41 falla (aunque sea en otro piso de la misma mazmorra)');
select lives_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(3), pg_temp.did(2), pg_temp.fid(9), 'Otra', 0, 0)
$$, '(9) el tope es por mazmorra: en otra mazmorra de la misma partida entra');
select lives_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(2), pg_temp.did(1), pg_temp.fid(1), 'Otra partida', 0, 0)
$$, '(9) y por partida: otra partida en la misma mazmorra también');
select lives_ok($$ delete from public.dungeon_tokens where playthrough_id = pg_temp.tid(3) and label = 'F0' $$,
  '(9) al quitar una ficha...');
select lives_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(3), pg_temp.did(1), pg_temp.fid(2), 'F40', 0, 0)
$$, '(9) ...vuelve a entrar otra');
select throws_ok($$
  insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
    values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(3), pg_temp.did(1), pg_temp.fid(2), 'F41', 0, 0)
$$, '23514', null, '(9) y otra vez el tope');
select pg_temp.as_admin();
delete from public.dungeon_tokens where playthrough_id = pg_temp.tid(3);

-- ── (10) Cascadas ────────────────────────────────────────────────────────
-- participación: se va su ficha (y solo la suya)
insert into public.dungeon_tokens (id, world_id, playthrough_id, dungeon_id, floor_id, participation_id, label, col, "row")
  values (pg_temp.kid(61), 'a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(1), pg_temp.pid(3), 'Mira', 4, 4);
delete from public.participations where id = pg_temp.pid(3);
select is((select count(*)::int from public.dungeon_tokens where id = pg_temp.kid(61)), 0, '(10) borrar una participación borra su ficha');
select is((select count(*)::int from public.dungeon_tokens where id = pg_temp.kid(1)), 1, '(10) y no las de otras participaciones');
select is((select count(*)::int from public.dungeon_tokens where playthrough_id = pg_temp.tid(1) and participation_id is null), 5,
  '(10) ni las fichas sin participación (B, la de 40 letras, Mover y «Sin dueño» × 2)');

-- piso: se va su niebla y sus fichas
insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
  values (pg_temp.tid(2), pg_temp.fid(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 10, 8, pg_temp.cells('1'));
select is(pg_temp.n_fog_floor(pg_temp.fid(2)) || '/' || pg_temp.n_tokens_floor(pg_temp.fid(2)), '2/2',
  '(10) el piso 2 tiene niebla de dos partidas y dos fichas');
create temp table pg_temp_ev as select coalesce(max(id), 0) as m from public.dungeon_events;
delete from public.dungeon_floors where id = pg_temp.fid(2);
select is(pg_temp.n_fog_floor(pg_temp.fid(2)) || '/' || pg_temp.n_tokens_floor(pg_temp.fid(2)), '0/0',
  '(10) borrar un piso borra su niebla y sus fichas');
select ok((select count(*) from public.dungeon_events where id > (select m from pg_temp_ev) and playthrough_id = pg_temp.tid(2) and dungeon_id = pg_temp.did(1)) = 1,
  '(10) borrar un piso que se veía avisa una vez (sin romper aunque el piso ya no exista)');

-- partida: se va todo lo suyo
select is((select count(*)::int from public.dungeon_fog where playthrough_id = pg_temp.tid(2))
        + (select count(*)::int from public.dungeon_tokens where playthrough_id = pg_temp.tid(2)), 3,
  '(10) Los Cuervos tienen niebla (piso 1 y 3) y fichas (C y «Otra partida»)... ');
delete from public.playthroughs where id = pg_temp.tid(2);
select is((select count(*)::int from public.dungeon_fog where playthrough_id = pg_temp.tid(2))
        + (select count(*)::int from public.dungeon_tokens where playthrough_id = pg_temp.tid(2)), 0,
  '(10) borrar una partida borra su niebla y sus fichas (y los avisos no rompen la cascada)');

-- mazmorra descartable con niebla y fichas
insert into public.dungeons (id, world_id, name) values (pg_temp.did(3), 'a0000000-0000-0000-0000-000000000000', 'Descartable');
insert into public.dungeon_floors (id, world_id, dungeon_id, name, position, cols, rows) values
  (pg_temp.fid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(3), 'Piso', 'a0', 10, 8);
insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
  values (pg_temp.tid(1), pg_temp.fid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(3), 10, 8, pg_temp.cells('2'));
insert into public.dungeon_tokens (world_id, playthrough_id, dungeon_id, floor_id, label, col, "row")
  values ('a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(3), pg_temp.fid(4), 'Descartable', 0, 0);
delete from public.dungeons where id = pg_temp.did(3);
select is((select count(*)::int from public.dungeon_fog where dungeon_id = pg_temp.did(3))
        + (select count(*)::int from public.dungeon_tokens where dungeon_id = pg_temp.did(3)), 0,
  '(10) borrar una mazmorra borra su niebla y sus fichas');

-- mundo: se va todo
delete from public.worlds where id = 'a0000000-0000-0000-0000-000000000000';
-- (solo las filas de ESE mundo: el seed trae niebla y fichas de otros mundos, que no se tocan)
select is((select count(*)::int from public.dungeon_fog where world_id = 'a0000000-0000-0000-0000-000000000000')
        + (select count(*)::int from public.dungeon_tokens where world_id = 'a0000000-0000-0000-0000-000000000000'), 0,
  '(10) borrar el mundo borra toda la niebla y todas las fichas');

select * from finish();
rollback;
