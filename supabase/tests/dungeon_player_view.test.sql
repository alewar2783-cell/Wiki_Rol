-- Tests pgTAP de Mazmorras 3: la vista para JUGADORES (get_player_dungeon y list_player_dungeons).
--
-- Es la ÚNICA puerta por la que un jugador ve algo de una mazmorra, así que se prueba lo que ve Y lo que NO: los textos
-- «CANARIO-mazmorra-…» están en salas ocultas, notas del GM, descripciones, pines no visibles, fichas ocultas y datos de
-- otra partida, y NINGUNO puede aparecer en lo que recibe Ana (se mira con position() sobre el jsonb::text). Todo se
-- prueba con la identidad real (rol authenticated), así que cuentan los permisos y la búsqueda de esquemas.
--
-- Mundo Eldoria (GM, Ana, Bruno y Eva) y otro mundo Ajeno (su GM es Carla); Zoe no es de ningún mundo.
-- Partidas de Eldoria: Los Lobos (Ana), Los Cuervos (Bruno); partida de Ajeno: Ajena.
--
-- Mazmorra 1 «Cripta» (Eldoria):
--   piso 1 «Planta baja» 10×8: R1 (0,0,3,3) · R2 (3,0,3,3) · R3 (6,0,3,3) · R4 (0,3,3,3) · R5 (3,3,3,3)
--   piso 2 «Sótano» 10×8:      R6 (0,0,4,4) · R7 (4,0,3,3)
--   piso 3 «Torre» 6×6:        R10 (0,0,3,3)
-- Los Lobos revelaron R1, R3 y R6 (R2 solo visitada); Los Cuervos revelaron R5. Mazmorra 2 (R9) la ven solo Los Cuervos;
-- la mazmorra 3 no la ve nadie.
begin;
select plan(197);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'ana@test.local', '{"full_name": "Ana"}'),
  ('33333333-3333-3333-3333-333333333333', 'bruno@test.local', '{"full_name": "Bruno"}'),
  ('44444444-4444-4444-4444-444444444444', 'carla@test.local', '{"full_name": "Carla"}'),
  ('55555555-5555-5555-5555-555555555555', 'eva@test.local', '{"full_name": "Eva"}'),
  ('66666666-6666-6666-6666-666666666666', 'zoe@test.local', '{"full_name": "Zoe"}');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_gm() returns void language sql as $$ select pg_temp.act_as('11111111-1111-1111-1111-111111111111'); $$;
create function pg_temp.as_ana() returns void language sql as $$ select pg_temp.act_as('22222222-2222-2222-2222-222222222222'); $$;
create function pg_temp.as_bruno() returns void language sql as $$ select pg_temp.act_as('33333333-3333-3333-3333-333333333333'); $$;
create function pg_temp.as_carla() returns void language sql as $$ select pg_temp.act_as('44444444-4444-4444-4444-444444444444'); $$;
create function pg_temp.as_eva() returns void language sql as $$ select pg_temp.act_as('55555555-5555-5555-5555-555555555555'); $$;
create function pg_temp.as_zoe() returns void language sql as $$ select pg_temp.act_as('66666666-6666-6666-6666-666666666666'); $$;
create function pg_temp.as_anon() returns void language sql as $$
  select set_config('role', 'anon', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;

-- ids legibles: mazmorras da…, pisos db…, salas dc…, puertas dd…, pines de…, fichas df…; partidas d1…, d2…, d9…
create function pg_temp.did(p_n int) returns uuid language sql as $$ select ('da000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.fid(p_n int) returns uuid language sql as $$ select ('db000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.rid(p_n int) returns uuid language sql as $$ select ('dc000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.oid(p_n int) returns uuid language sql as $$ select ('dd000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.pid(p_n int) returns uuid language sql as $$ select ('de000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.kid(p_n int) returns uuid language sql as $$ select ('df000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid; $$;
create function pg_temp.tid(p_n int) returns uuid language sql as $$ select ('d' || p_n::text || '000000-0000-0000-0000-000000000000')::uuid; $$;

-- lo que ve Ana (Los Lobos) de la Cripta; con un piso opcional
create function pg_temp.v(p_floor uuid default null) returns jsonb language sql as $$
  select public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(1), p_floor);
$$;
-- las claves de un objeto jsonb, ordenadas, y un arreglo ordenado igual (para comparar sin depender del orden)
create function pg_temp.keys(p_j jsonb) returns text[] language sql as $$
  select array_agg(k order by k collate "C") from jsonb_object_keys(p_j) k;
$$;
create function pg_temp.sorted(p_a text[]) returns text[] language sql as $$
  select array_agg(k order by k collate "C") from unnest(p_a) k;
$$;
-- los ids de una lista del jsonb, en el orden en que llegan
create function pg_temp.ids(p_j jsonb, p_key text) returns text[] language sql as $$
  select coalesce(array_agg(e ->> 'id' order by ord), '{}')
  from jsonb_array_elements(p_j -> p_key) with ordinality as t(e, ord);
$$;
-- el elemento de una lista por su id
create function pg_temp.item(p_j jsonb, p_key text, p_id uuid) returns jsonb language sql as $$
  select e from jsonb_array_elements(p_j -> p_key) e where e ->> 'id' = p_id::text;
$$;
-- ¿aparece el texto en lo que recibe quien llama?
create function pg_temp.has(p_j jsonb, p_text text) returns boolean language sql as $$
  select position(p_text in p_j::text) > 0;
$$;

-- niebla: pinta un rectángulo (columna, fila, ancho, alto) con un símbolo; y la deja guardada (como servidor)
create function pg_temp.paint(p_cells text, p_cols int, p_c0 int, p_r0 int, p_w int, p_h int, p_sym text)
returns text language plpgsql as $$
declare
  v text := p_cells;
  r int;
  c int;
begin
  for r in p_r0 .. p_r0 + p_h - 1 loop
    for c in p_c0 .. p_c0 + p_w - 1 loop
      v := overlay(v placing p_sym from r * p_cols + c + 1 for 1);
    end loop;
  end loop;
  return v;
end;
$$;
create function pg_temp.setfog(p_playthrough uuid, p_floor uuid, p_cols int, p_rows int, p_cells text)
returns void language sql as $$
  insert into public.dungeon_fog (playthrough_id, floor_id, world_id, dungeon_id, cols, rows, cells)
  select p_playthrough, f.id, f.world_id, f.dungeon_id, p_cols, p_rows, p_cells
  from public.dungeon_floors f where f.id = p_floor
  on conflict (playthrough_id, floor_id) do update set cols = excluded.cols, rows = excluded.rows, cells = excluded.cells;
$$;
-- el piso 1 (10×8) de Los Lobos: todo en 0 con un rectángulo pintado
create function pg_temp.fog1(p_c0 int, p_r0 int, p_w int, p_h int, p_sym text) returns void language sql as $$
  select pg_temp.setfog(pg_temp.tid(1), pg_temp.fid(1), 10, 8,
    pg_temp.paint(repeat('0', 80), 10, p_c0, p_r0, p_w, p_h, p_sym));
$$;

-- La fórmula de `visibleGrid` escrita de otra manera (casilla por casilla, con una subconsulta por casilla): sirve de
-- referencia para comparar con lo que devuelve la función. Se llama como administrador (lee las tablas).
create function pg_temp.ref_visible(p_pt uuid, p_floor uuid) returns text language sql as $$
  select string_agg(
           case
             when x.s = '1' then '1'
             when x.s = '0' and exists (
               select 1
               from public.dungeon_rooms r
               join public.dungeon_room_states st on st.room_id = r.id and st.playthrough_id = p_pt
               where r.floor_id = p_floor and st.revealed
                 and i % f.cols >= r.x and i % f.cols < r.x + r.w
                 and i / f.cols >= r.y and i / f.cols < r.y + r.h) then '1'
             else '0'
           end, '' order by i)
  from public.dungeon_floors f
  cross join lateral generate_series(0, f.cols * f.rows - 1) i
  cross join lateral (
    select coalesce((select substr(g.cells, i + 1, 1) from public.dungeon_fog g
                     where g.playthrough_id = p_pt and g.floor_id = p_floor), '0') as s) x
  where f.id = p_floor;
$$;

-- ── Mundos, partidas, participaciones ────────────────────────────────────
insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Eldoria', 'eldoria-pview', '11111111-1111-1111-1111-111111111111'),
  ('a1000000-0000-0000-0000-000000000000', 'Ajeno', 'ajeno-pview', '44444444-4444-4444-4444-444444444444');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333'),
  ('a0000000-0000-0000-0000-000000000000', '55555555-5555-5555-5555-555555555555');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Norte'),
  ('c2000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000', 'Sur');
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Lobos'),
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Los Cuervos'),
  ('d9000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000000', 'c2000000-0000-0000-0000-000000000000', 'Ajena');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Lyra', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Tork', '33333333-3333-3333-3333-333333333333'),
  ('e3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Mira', null),
  ('e4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Vieja', null);
-- Los Lobos: Mira (entró primero), Lyra (Ana) y Vieja (ya se fue: no cuenta); Los Cuervos: Tork
insert into public.participations (id, world_id, playthrough_id, character_id, status, joined_at) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000', 'active', '2026-01-01 10:00+00'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000', 'active', '2026-01-01 10:00+00'),
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e3000000-0000-0000-0000-000000000000', 'active', '2026-01-01 09:00+00'),
  ('f4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e4000000-0000-0000-0000-000000000000', 'left', '2026-01-01 08:00+00');

-- ── Mazmorras de prueba (como servidor) ──────────────────────────────────
select pg_temp.as_admin();
insert into public.dungeons (id, world_id, name, description) values
  (pg_temp.did(1), 'a0000000-0000-0000-0000-000000000000', 'Cripta', 'CANARIO-mazmorra-descripcion'),
  (pg_temp.did(2), 'a0000000-0000-0000-0000-000000000000', 'Otra mazmorra', 'CANARIO-mazmorra-descripcion-otra'),
  (pg_temp.did(3), 'a0000000-0000-0000-0000-000000000000', 'CANARIO-mazmorra-vacia', ''),
  (pg_temp.did(8), 'a1000000-0000-0000-0000-000000000000', 'Ajena', 'CANARIO-mazmorra-descripcion-ajena');
insert into public.dungeon_floors (id, world_id, dungeon_id, name, position, cols, rows) values
  (pg_temp.fid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 'Planta baja', 'a0', 10, 8),
  (pg_temp.fid(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 'Sótano', 'a1', 10, 8),
  (pg_temp.fid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(1), 'Torre', 'a2', 6, 6),
  (pg_temp.fid(9), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(2), 'Otro piso', 'a0', 10, 8),
  (pg_temp.fid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(3), 'Piso vacío', 'a0', 10, 8),
  (pg_temp.fid(8), 'a1000000-0000-0000-0000-000000000000', pg_temp.did(8), 'Piso ajeno', 'a0', 10, 8);
insert into public.dungeon_rooms (id, world_id, floor_id, x, y, w, h, name, room_type, danger, light, length_text, read_aloud, description, gm_notes) values
  (pg_temp.rid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 0, 0, 3, 3, 'Entrada', 'entrance', 'deadly', 'lit', '9 m',
    'Huele a humedad', 'CANARIO-mazmorra-desc-sala', 'CANARIO-mazmorra-notas-sala'),
  (pg_temp.rid(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 3, 0, 3, 3, 'CANARIO-mazmorra-sala-oculta', 'treasure', 'high', 'dark', '',
    'CANARIO-mazmorra-voz-oculta', 'CANARIO-mazmorra-desc-oculta', 'CANARIO-mazmorra-notas-oculta'),
  (pg_temp.rid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 6, 0, 3, 3, 'Gran sala', 'chamber', 'medium', 'dim', '',
    'Una luz roja', 'CANARIO-mazmorra-desc-gran', 'CANARIO-mazmorra-notas-gran'),
  (pg_temp.rid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 0, 3, 3, 3, 'CANARIO-mazmorra-sala-pincel', 'boss', 'deadly', 'dark', '',
    'CANARIO-mazmorra-voz-pincel', 'CANARIO-mazmorra-desc-pincel', 'CANARIO-mazmorra-notas-pincel'),
  (pg_temp.rid(5), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 3, 3, 3, 3, 'CANARIO-mazmorra-otra-partida', 'rest', 'low', 'dim', '',
    'CANARIO-mazmorra-otra-partida-voz', 'CANARIO-mazmorra-otra-partida-desc', 'CANARIO-mazmorra-otra-partida-notas'),
  (pg_temp.rid(6), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(2), 0, 0, 4, 4, 'Catacumba', 'corridor', 'low', 'dark', '',
    'Se oyen goteras', 'CANARIO-mazmorra-desc-catacumba', 'CANARIO-mazmorra-notas-catacumba'),
  (pg_temp.rid(7), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(2), 4, 0, 3, 3, 'CANARIO-mazmorra-sotano-oculto', 'treasure', 'high', 'dark', '',
    'CANARIO-mazmorra-voz-sotano', 'CANARIO-mazmorra-desc-sotano', 'CANARIO-mazmorra-notas-sotano'),
  (pg_temp.rid(10), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(3), 0, 0, 3, 3, 'CANARIO-mazmorra-torre', 'boss', 'deadly', 'dark', '',
    'CANARIO-mazmorra-voz-torre', 'CANARIO-mazmorra-desc-torre', 'CANARIO-mazmorra-notas-torre'),
  (pg_temp.rid(9), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(9), 0, 0, 3, 3, 'CANARIO-mazmorra-sala-otra-mazmorra', 'chamber', 'safe', 'dim', '',
    'CANARIO-mazmorra-voz-otra-mazmorra', '', ''),
  (pg_temp.rid(11), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(4), 0, 0, 3, 3, 'CANARIO-mazmorra-sala-vacia', 'chamber', 'safe', 'dim', '', '', '', ''),
  (pg_temp.rid(8), 'a1000000-0000-0000-0000-000000000000', pg_temp.fid(8), 0, 0, 3, 3, 'CANARIO-mazmorra-sala-ajena', 'chamber', 'safe', 'dim', '',
    'CANARIO-mazmorra-voz-ajena', '', '');
-- O1 secreta · O2 normal · O3 con llave · O5 y O6 normales (piso 1); O8 con llave (piso 2)
insert into public.dungeon_doors (id, world_id, floor_id, x, y, side, kind) values
  (pg_temp.oid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 3, 1, 'w', 'secret'),
  (pg_temp.oid(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 6, 1, 'w', 'normal'),
  (pg_temp.oid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 1, 3, 'n', 'locked'),
  (pg_temp.oid(5), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 3, 3, 'n', 'normal'),
  (pg_temp.oid(6), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(1), 3, 4, 'w', 'normal'),
  (pg_temp.oid(8), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(2), 4, 1, 'w', 'locked');
insert into public.dungeon_pins (id, world_id, room_id, dx, dy, kind, label, quantity, notes, player_visible, target_floor_id) values
  (pg_temp.pid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(1), 1, 1, 'enemy', 'Goblin', 3, 'CANARIO-mazmorra-notas-pin', true, null),
  (pg_temp.pid(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(1), 2, 2, 'loot', 'CANARIO-mazmorra-pin-no-visible', 1, 'CANARIO-mazmorra-notas-pin2', false, null),
  (pg_temp.pid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(2), 0, 0, 'trap', 'CANARIO-mazmorra-pin-en-sala-oculta', 1, 'CANARIO-mazmorra-notas-pin3', true, null),
  (pg_temp.pid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(3), null, null, 'note', 'Rumores', 1, 'CANARIO-mazmorra-notas-pin4', true, null),
  (pg_temp.pid(5), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(2), null, null, 'note', 'CANARIO-mazmorra-pin-sin-lugar-oculto', 1, '', true, null),
  (pg_temp.pid(6), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(1), 0, 0, 'stairs', 'Bajada', 1, 'CANARIO-mazmorra-notas-escalera', true, pg_temp.fid(2)),
  (pg_temp.pid(7), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(3), 1, 1, 'object', 'Palanca', 1, '', true, null),
  (pg_temp.pid(8), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(5), 0, 0, 'object', 'CANARIO-mazmorra-otra-partida-pin', 1, '', true, null),
  (pg_temp.pid(9), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(4), 1, 1, 'puzzle', 'Acertijo', 1, '', true, null);

-- Estado de Los Lobos: reveladas R1, R3 y R6; R2 solo visitada; puerta O5 abierta (entre dos salas ocultas); el pin 1 resuelto
insert into public.dungeon_room_states (playthrough_id, room_id, world_id, revealed, visited) values
  (pg_temp.tid(1), pg_temp.rid(1), 'a0000000-0000-0000-0000-000000000000', true, false),
  (pg_temp.tid(1), pg_temp.rid(3), 'a0000000-0000-0000-0000-000000000000', true, false),
  (pg_temp.tid(1), pg_temp.rid(6), 'a0000000-0000-0000-0000-000000000000', true, false),
  (pg_temp.tid(1), pg_temp.rid(2), 'a0000000-0000-0000-0000-000000000000', false, true),
  -- Los Cuervos: R5 y la sala de la otra mazmorra
  (pg_temp.tid(2), pg_temp.rid(5), 'a0000000-0000-0000-0000-000000000000', true, true),
  (pg_temp.tid(2), pg_temp.rid(9), 'a0000000-0000-0000-0000-000000000000', true, false),
  -- la partida Ajena (otro mundo)
  (pg_temp.tid(9), pg_temp.rid(8), 'a1000000-0000-0000-0000-000000000000', true, false);
insert into public.dungeon_door_states (playthrough_id, door_id, world_id, state) values
  (pg_temp.tid(1), pg_temp.oid(5), 'a0000000-0000-0000-0000-000000000000', 'open');
insert into public.dungeon_pin_states (playthrough_id, pin_id, world_id, resolved) values
  (pg_temp.tid(1), pg_temp.pid(1), 'a0000000-0000-0000-0000-000000000000', true),
  (pg_temp.tid(2), pg_temp.pid(8), 'a0000000-0000-0000-0000-000000000000', true);
-- el grupo de Los Lobos está en la sala R5 (oculta para ellos); el de Los Cuervos, también (revelada para ellos)
insert into public.dungeon_parties (playthrough_id, dungeon_id, world_id, room_id) values
  (pg_temp.tid(1), pg_temp.did(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(5)),
  (pg_temp.tid(2), pg_temp.did(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(5));
-- fichas: T1 Lyra (visible) · T2 Mira (en la sala oculta R2) · T3 suelta (visible) · T4 de quien se fue (visible)
--         T5 suelta en la torre (oculta) · T6 de Tork en Los Cuervos
insert into public.dungeon_tokens (id, world_id, playthrough_id, dungeon_id, floor_id, participation_id, label, col, "row") values
  (pg_temp.kid(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(1), 'f1000000-0000-0000-0000-000000000000', 'Lyra', 1, 1),
  (pg_temp.kid(2), 'a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(1), 'f3000000-0000-0000-0000-000000000000', 'Mira', 4, 1),
  (pg_temp.kid(3), 'a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(1), null, 'Murciélago', 7, 0),
  (pg_temp.kid(4), 'a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(1), 'f4000000-0000-0000-0000-000000000000', 'Vieja', 8, 2),
  (pg_temp.kid(5), 'a0000000-0000-0000-0000-000000000000', pg_temp.tid(1), pg_temp.did(1), pg_temp.fid(3), null, 'CANARIO-mazmorra-ficha-torre', 1, 1),
  (pg_temp.kid(6), 'a0000000-0000-0000-0000-000000000000', pg_temp.tid(2), pg_temp.did(1), pg_temp.fid(1), 'f2000000-0000-0000-0000-000000000000', 'CANARIO-mazmorra-ficha-cuervos', 4, 4);

-- ── (0) Definición y permisos ────────────────────────────────────────────
select is((select count(*)::int from pg_proc where proname = 'get_player_dungeon' and pronamespace = 'public'::regnamespace), 1,
  '(0) hay una sola get_player_dungeon');
select is((select count(*)::int from pg_proc where proname = 'list_player_dungeons' and pronamespace = 'public'::regnamespace), 1,
  '(0) y una sola list_player_dungeons');
select is((select prosecdef from pg_proc where oid = 'public.get_player_dungeon(uuid, uuid, uuid)'::regprocedure), true,
  '(0) get_player_dungeon es security definer');
select is((select prosecdef from pg_proc where oid = 'public.list_player_dungeons(uuid)'::regprocedure), true,
  '(0) list_player_dungeons es security definer');
select is((select array_to_string(proconfig, ',') from pg_proc where oid = 'public.get_player_dungeon(uuid, uuid, uuid)'::regprocedure),
  'search_path=""', '(0) get_player_dungeon tiene la búsqueda de esquemas vacía');
select is((select array_to_string(proconfig, ',') from pg_proc where oid = 'public.list_player_dungeons(uuid)'::regprocedure),
  'search_path=""', '(0) list_player_dungeons también');
select is((select array_to_string(proconfig, ',') from pg_proc where oid = 'public.dungeon_floor_visible(uuid, uuid)'::regprocedure),
  'search_path=""', '(0) y el ayudante dungeon_floor_visible también');
select is((select array_to_string(proconfig, ',') from pg_proc where oid = 'public.dungeon_player_access(uuid)'::regprocedure),
  'search_path=""', '(0) y dungeon_player_access también');
select ok(not has_function_privilege('anon', 'public.get_player_dungeon(uuid, uuid, uuid)', 'execute'),
  '(0) anon no ejecuta get_player_dungeon');
select ok(not has_function_privilege('anon', 'public.list_player_dungeons(uuid)', 'execute'),
  '(0) anon no ejecuta list_player_dungeons');
select ok(has_function_privilege('authenticated', 'public.get_player_dungeon(uuid, uuid, uuid)', 'execute'),
  '(0) authenticated ejecuta get_player_dungeon');
select ok(has_function_privilege('authenticated', 'public.list_player_dungeons(uuid)', 'execute'),
  '(0) authenticated ejecuta list_player_dungeons');
select is((select count(*)::int from pg_proc p, aclexplode(p.proacl) a
           where p.oid in ('public.get_player_dungeon(uuid, uuid, uuid)'::regprocedure, 'public.list_player_dungeons(uuid)'::regprocedure)
             and a.grantee = 0), 0, '(0) PUBLIC no ejecuta ninguna de las dos');
select ok(not has_function_privilege('authenticated', 'public.dungeon_floor_visible(uuid, uuid)', 'execute')
      and not has_function_privilege('anon', 'public.dungeon_floor_visible(uuid, uuid)', 'execute'),
  '(0) los ayudantes no los ejecuta nadie desde afuera (dungeon_floor_visible)');
select ok(not has_function_privilege('authenticated', 'public.dungeon_player_access(uuid)', 'execute')
      and not has_function_privilege('anon', 'public.dungeon_player_access(uuid)', 'execute'),
  '(0) ni dungeon_player_access');
select pg_temp.as_anon();
select throws_ok($$select public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(1))$$, '42501', null,
  '(0) un anónimo no puede llamar a get_player_dungeon');
select throws_ok($$select * from public.list_player_dungeons(pg_temp.tid(1))$$, '42501', null,
  '(0) ni a list_player_dungeons');

-- ── (1) Ana (Los Lobos) ve lo revelado, exactamente con la forma del contrato ──
select pg_temp.as_ana();
select set_config('t.base', pg_temp.v()::text, true);
select is(pg_temp.keys(pg_temp.v()),
  pg_temp.sorted(array['cols', 'doors', 'dungeon', 'floorId', 'floors', 'partyRoomId', 'pins', 'playthroughId',
                       'rooms', 'rows', 'tokens', 'visible']),
  '(1) las claves de primer nivel son las del contrato (camelCase)');
select is(pg_temp.v() -> 'dungeon', jsonb_build_object('id', pg_temp.did(1), 'name', 'Cripta'),
  '(1) la mazmorra: solo id y nombre (sin descripción)');
select is(pg_temp.v() ->> 'playthroughId', pg_temp.tid(1)::text, '(1) playthroughId es el de la partida');
select is(pg_temp.v() -> 'floors',
  jsonb_build_array(
    jsonb_build_object('id', pg_temp.fid(1), 'name', 'Planta baja', 'cols', 10, 'rows', 8, 'position', 'a0'),
    jsonb_build_object('id', pg_temp.fid(2), 'name', 'Sótano', 'cols', 10, 'rows', 8, 'position', 'a1')),
  '(1) los pisos con algo visible, por posición (la Torre, sin nada visible, no está)');
select is(pg_temp.v() ->> 'floorId', pg_temp.fid(1)::text,
  '(1) sin pedido y con el grupo en una sala oculta: el primer piso con algo visible');
select is((pg_temp.v() ->> 'cols')::int * 100 + (pg_temp.v() ->> 'rows')::int, 1008, '(1) cols y rows del piso elegido (10 × 8)');
select is(pg_temp.v() ->> 'visible', repeat('1110001110', 3) || repeat('0', 50),
  '(1) visible: las salas reveladas R1 y R3 (sin niebla pintada), el resto en 0');
select is(pg_temp.v() -> 'partyRoomId', 'null'::jsonb, '(1) el grupo está en una sala sin revelar: partyRoomId es null');

-- salas
select is(pg_temp.ids(pg_temp.v(), 'rooms'), array[pg_temp.rid(1)::text, pg_temp.rid(3)::text],
  '(1) rooms: solo R1 y R3 (reveladas y a la vista), no R2 aunque esté visitada');
select is(pg_temp.keys(pg_temp.item(pg_temp.v(), 'rooms', pg_temp.rid(1))),
  pg_temp.sorted(array['id', 'x', 'y', 'w', 'h', 'name', 'roomType', 'light', 'readAloud']),
  '(1) una sala lleva solo id, x, y, w, h, name, roomType, light y readAloud');
select is(pg_temp.item(pg_temp.v(), 'rooms', pg_temp.rid(1)),
  jsonb_build_object('id', pg_temp.rid(1), 'x', 0, 'y', 0, 'w', 3, 'h', 3, 'name', 'Entrada', 'roomType', 'entrance',
                     'light', 'lit', 'readAloud', 'Huele a humedad'),
  '(1) y R1 trae su nombre, tipo, luz y el texto para leer en voz alta');

-- puertas
select is(pg_temp.ids(pg_temp.v(), 'doors'), array[pg_temp.oid(2)::text, pg_temp.oid(3)::text],
  '(1) doors: la normal O2 y la con llave O3; no la secreta O1 (sin revelar) ni O5 (abierta, pero entre dos salas ocultas) ni O6');
select is(pg_temp.keys(pg_temp.item(pg_temp.v(), 'doors', pg_temp.oid(2))),
  pg_temp.sorted(array['id', 'x', 'y', 'side', 'kind', 'open']), '(1) una puerta lleva solo id, x, y, side, kind y open');
select is(pg_temp.item(pg_temp.v(), 'doors', pg_temp.oid(2)),
  jsonb_build_object('id', pg_temp.oid(2), 'x', 6, 'y', 1, 'side', 'w', 'kind', 'normal', 'open', false),
  '(1) O2: normal, cerrada');
select is(pg_temp.item(pg_temp.v(), 'doors', pg_temp.oid(3)) ->> 'kind', 'locked', '(1) O3 llega como locked');

-- pines
select is(pg_temp.ids(pg_temp.v(), 'pins'),
  array[pg_temp.pid(1)::text, pg_temp.pid(6)::text, pg_temp.pid(4)::text, pg_temp.pid(7)::text],
  '(1) pins: el Goblin, la escalera, los rumores (sin lugar fijo, en sala revelada) y la palanca');
select is(pg_temp.keys(pg_temp.item(pg_temp.v(), 'pins', pg_temp.pid(1))),
  pg_temp.sorted(array['id', 'x', 'y', 'pinType', 'label', 'quantity', 'resolved']),
  '(1) un pin lleva solo id, x, y, pinType, label, quantity y resolved (sin notas ni destinos)');
select is(pg_temp.item(pg_temp.v(), 'pins', pg_temp.pid(1)),
  jsonb_build_object('id', pg_temp.pid(1), 'x', 1, 'y', 1, 'pinType', 'enemy', 'label', 'Goblin', 'quantity', 3, 'resolved', true),
  '(1) el Goblin: en su casilla del piso, cantidad 3 y resuelto para Los Lobos');
select is(pg_temp.item(pg_temp.v(), 'pins', pg_temp.pid(4)),
  jsonb_build_object('id', pg_temp.pid(4), 'x', null, 'y', null, 'pinType', 'note', 'label', 'Rumores', 'quantity', 1, 'resolved', false),
  '(1) un pin sin lugar fijo llega con x e y nulos');
select is(pg_temp.item(pg_temp.v(), 'pins', pg_temp.pid(7)) -> 'x', '7'::jsonb,
  '(1) x e y de un pin son casillas del piso (sala en la columna 6 + dx 1), no relativas a la sala');
select is(pg_temp.item(pg_temp.v(), 'pins', pg_temp.pid(6)) ->> 'pinType', 'stairs', '(1) la escalera llega, sin su destino');

-- fichas
select is(pg_temp.ids(pg_temp.v(), 'tokens'), array[pg_temp.kid(1)::text, pg_temp.kid(3)::text, pg_temp.kid(4)::text],
  '(1) tokens: solo las de casillas visibles (no la de Mira en la sala oculta, ni la de la Torre, ni la de otra partida)');
select is(pg_temp.keys(pg_temp.item(pg_temp.v(), 'tokens', pg_temp.kid(1))),
  pg_temp.sorted(array['id', 'label', 'col', 'row', 'colorIndex']), '(1) una ficha lleva solo id, label, col, row y colorIndex');
select is(pg_temp.item(pg_temp.v(), 'tokens', pg_temp.kid(1)),
  jsonb_build_object('id', pg_temp.kid(1), 'label', 'Lyra', 'col', 1, 'row', 1, 'colorIndex', 1),
  '(1) Lyra es la segunda participación activa (Mira entró antes): colorIndex 1');
select is(pg_temp.item(pg_temp.v(), 'tokens', pg_temp.kid(3)) -> 'colorIndex', '-1'::jsonb,
  '(1) una ficha suelta lleva colorIndex -1 (color apagado)');
select is(pg_temp.item(pg_temp.v(), 'tokens', pg_temp.kid(4)) -> 'colorIndex', '-1'::jsonb,
  '(1) y la de una participación que ya no está activa también');

-- lo que NUNCA llega
select ok(not pg_temp.has(pg_temp.v(), 'CANARIO'), '(1) CANARIO: ninguna cadena prohibida en lo que recibe Ana');
select ok(not pg_temp.has(pg_temp.v(), 'sala-oculta') and not pg_temp.has(pg_temp.v(), 'sala-pincel')
      and not pg_temp.has(pg_temp.v(), 'sotano-oculto') and not pg_temp.has(pg_temp.v(), 'torre'),
  '(1) ni el nombre de una sala oculta');
select ok(not pg_temp.has(pg_temp.v(), 'voz-oculta') and not pg_temp.has(pg_temp.v(), 'voz-pincel'),
  '(1) ni el texto para leer en voz alta de una sala oculta');
select ok(not pg_temp.has(pg_temp.v(), 'desc-') and not pg_temp.has(pg_temp.v(), 'descripcion'),
  '(1) ni la descripción de una sala ni de la mazmorra');
select ok(not pg_temp.has(pg_temp.v(), 'notas'), '(1) ni notas del GM de una sala ni notas de un pin');
select ok(not pg_temp.has(pg_temp.v(), 'pin-no-visible') and not pg_temp.has(pg_temp.v(), 'pin-en-sala-oculta')
      and not pg_temp.has(pg_temp.v(), 'pin-sin-lugar-oculto'),
  '(1) ni la etiqueta de un pin no visible, de uno en una casilla oculta o sin lugar en una sala oculta');
select ok(not pg_temp.has(pg_temp.v(), 'otra-partida') and not pg_temp.has(pg_temp.v(), 'ficha-cuervos'),
  '(1) ni nada de otra partida (sala, pin y ficha de Los Cuervos)');
select ok(not pg_temp.has(pg_temp.v(), 'otra-mazmorra') and not pg_temp.has(pg_temp.v(), 'Otra mazmorra')
      and not pg_temp.has(pg_temp.v(), 'ajena') and not pg_temp.has(pg_temp.v(), 'vacia'),
  '(1) ni de otra mazmorra ni de otro mundo');
select ok(not pg_temp.has(pg_temp.v(), 'description') and not pg_temp.has(pg_temp.v(), 'notes')
      and not pg_temp.has(pg_temp.v(), 'danger') and not pg_temp.has(pg_temp.v(), 'target')
      and not pg_temp.has(pg_temp.v(), 'gm') and not pg_temp.has(pg_temp.v(), 'length'),
  '(1) ni siquiera las claves de descripción, notas, peligro, destino ni medidas');

-- los jugadores no leen las tablas
select is((select count(*)::int from (
             select 1 from public.dungeons union all select 1 from public.dungeon_floors
             union all select 1 from public.dungeon_rooms union all select 1 from public.dungeon_doors
             union all select 1 from public.dungeon_pins union all select 1 from public.dungeon_room_states
             union all select 1 from public.dungeon_door_states union all select 1 from public.dungeon_pin_states
             union all select 1 from public.dungeon_parties union all select 1 from public.dungeon_fog
             union all select 1 from public.dungeon_tokens) t), 0,
  '(1) Ana no lee ninguna fila de ninguna tabla de mazmorras (solo la función)');

-- ── (2) Quién puede llamar ───────────────────────────────────────────────
select throws_ok($$select public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(2))$$, '42501', null,
  '(2) Ana no puede pedir la partida de Los Cuervos');
select throws_ok($$select * from public.list_player_dungeons(pg_temp.tid(2))$$, '42501', null,
  '(2) ni listar las mazmorras de Los Cuervos');
select throws_ok($$select public.get_player_dungeon(pg_temp.did(8), pg_temp.tid(9))$$, '42501', null,
  '(2) ni la partida de otro mundo');
select throws_ok($$select public.get_player_dungeon(pg_temp.did(1), 'ffffffff-ffff-ffff-ffff-ffffffffffff')$$, '42501', null,
  '(2) ni una partida que no existe (igual que una ajena)');
select throws_ok($$select public.get_player_dungeon(pg_temp.did(1), null)$$, '42501', null,
  '(2) ni sin partida');
select pg_temp.as_bruno();
select throws_ok($$select public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(1))$$, '42501', null,
  '(2) Bruno (Los Cuervos) no puede pedir la partida de Los Lobos');
select throws_ok($$select * from public.list_player_dungeons(pg_temp.tid(1))$$, '42501', null,
  '(2) ni listar las de Los Lobos');
select pg_temp.as_eva();
select throws_ok($$select public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(1))$$, '42501', null,
  '(2) Eva, del mundo pero sin personaje en esa partida, no la ve');
select throws_ok($$select * from public.list_player_dungeons(pg_temp.tid(1))$$, '42501', null,
  '(2) ni la lista');
select pg_temp.as_zoe();
select throws_ok($$select public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(1))$$, '42501', null,
  '(2) Zoe, de afuera del mundo, no ve nada');
select throws_ok($$select * from public.list_player_dungeons(pg_temp.tid(1))$$, '42501', null,
  '(2) ni la lista');
select pg_temp.as_carla();
select throws_ok($$select public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(1))$$, '42501', null,
  '(2) el GM de otro mundo no ve la partida de Eldoria');
select throws_ok($$select public.get_player_dungeon(pg_temp.did(8), pg_temp.tid(1))$$, '42501', null,
  '(2) ni con una mazmorra suya (la partida no es de su mundo)');
select is(pg_temp.ids(public.get_player_dungeon(pg_temp.did(8), pg_temp.tid(9)), 'rooms'), array[pg_temp.rid(8)::text],
  '(2) pero Carla sí ve la vista previa de su propio mundo (partida Ajena)');
select is((select array_agg(name) from public.list_player_dungeons(pg_temp.tid(9))), array['Ajena'],
  '(2) y su lista, con lo suyo y nada de Eldoria');

-- el GM de Eldoria: vista previa de cualquier partida de su mundo
select pg_temp.as_gm();
select is(pg_temp.v(), current_setting('t.base')::jsonb, '(2) el GM ve (vista previa) exactamente lo que ve Ana en Los Lobos');
select is(pg_temp.ids(public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(2)), 'rooms'), array[pg_temp.rid(5)::text],
  '(2) y lo de Los Cuervos si pide esa partida');
select throws_ok($$select public.get_player_dungeon(pg_temp.did(8), pg_temp.tid(9))$$, '42501', null,
  '(2) pero no la partida del otro mundo');
select is((select array_agg(name) from public.list_player_dungeons(pg_temp.tid(1))), array['Cripta'],
  '(2) el GM lista lo mismo que Ana');

-- la mazmorra pedida
select pg_temp.as_ana();
select is(public.get_player_dungeon(pg_temp.did(8), pg_temp.tid(1)), null,
  '(2) una mazmorra de otro mundo, con una partida propia: null (no hay nada que ver)');
select is(public.get_player_dungeon('ffffffff-ffff-ffff-ffff-ffffffffffff', pg_temp.tid(1)), null,
  '(2) una mazmorra que no existe: null, igual que la anterior');
select is(public.get_player_dungeon(pg_temp.did(3), pg_temp.tid(1)), null,
  '(2) una mazmorra del mundo sin nada visible: null');
select is(public.get_player_dungeon(pg_temp.did(2), pg_temp.tid(1)), null,
  '(2) una mazmorra que solo vieron Los Cuervos: null para Los Lobos');
select is(public.get_player_dungeon(null, pg_temp.tid(1)), null, '(2) sin mazmorra: null');

-- ── (3) Bruno (Los Cuervos): lo suyo, sin lo de Los Lobos ─────────────────
select pg_temp.as_bruno();
select is((select array_agg(name order by name) from public.list_player_dungeons(pg_temp.tid(2))), array['Cripta', 'Otra mazmorra'],
  '(3) la lista de Bruno: la Cripta y la otra mazmorra (lo que revelaron Los Cuervos)');
select is(public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(2)) ->> 'visible',
  repeat('0', 30) || repeat('0001110000', 3) || repeat('0', 20), '(3) Bruno ve la sala R5 y nada más');
select is(pg_temp.ids(public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(2)), 'rooms'), array[pg_temp.rid(5)::text],
  '(3) su sala: R5');
select is(public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(2)) ->> 'partyRoomId', pg_temp.rid(5)::text,
  '(3) y su grupo está en R5 (revelada para ellos): partyRoomId');
select is(pg_temp.ids(public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(2)), 'doors'),
  array[pg_temp.oid(5)::text, pg_temp.oid(6)::text], '(3) las puertas de R5 con un lado visible: O5 y O6');
select is(pg_temp.item(public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(2)), 'doors', pg_temp.oid(5)) ->> 'open', 'false',
  '(3) O5 está cerrada para Los Cuervos (la abrieron Los Lobos)');
select is(pg_temp.item(public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(2)), 'pins', pg_temp.pid(8)) -> 'resolved', 'true'::jsonb,
  '(3) el pin de R5 está resuelto para Los Cuervos');
select is(pg_temp.item(public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(2)), 'tokens', pg_temp.kid(6)) -> 'colorIndex', '0'::jsonb,
  '(3) la ficha de Tork es la primera participación de Los Cuervos');
select ok(pg_temp.has(public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(2)), 'CANARIO-mazmorra-otra-partida'),
  '(3) Bruno SÍ recibe su propia sala (para que la prueba anterior de Ana tenga sentido)');
select ok(not pg_temp.has(public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(2)), 'Entrada')
      and not pg_temp.has(public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(2)), 'Goblin')
      and not pg_temp.has(public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(2)), 'Rumores')
      and not pg_temp.has(public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(2)), 'Murci')
      and not pg_temp.has(public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(2)), 'Lyra'),
  '(3) ni una sola cosa de Los Lobos llega a Bruno');
select ok(not pg_temp.has(public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(2)), 'sala-oculta')
      and not pg_temp.has(public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(2)), 'notas')
      and not pg_temp.has(public.get_player_dungeon(pg_temp.did(1), pg_temp.tid(2)), 'descripcion'),
  '(3) y tampoco lo oculto para Los Cuervos');

-- ── (4) Pisos y grupo ────────────────────────────────────────────────────
select pg_temp.as_ana();
select is(pg_temp.v(pg_temp.fid(2)) ->> 'floorId', pg_temp.fid(2)::text, '(4) un piso pedido con algo visible se muestra');
select is(pg_temp.v(pg_temp.fid(2)) ->> 'visible', repeat('1111000000', 4) || repeat('0', 40), '(4) y sus casillas visibles (R6)');
select is(pg_temp.ids(pg_temp.v(pg_temp.fid(2)), 'rooms'), array[pg_temp.rid(6)::text], '(4) sus salas: solo la Catacumba, no R7');
select is(pg_temp.ids(pg_temp.v(pg_temp.fid(2)), 'doors'), array[pg_temp.oid(8)::text],
  '(4) sus puertas: la O8 con llave (da a la Catacumba), no las del otro piso');
select is(pg_temp.ids(pg_temp.v(pg_temp.fid(2)), 'pins') || pg_temp.ids(pg_temp.v(pg_temp.fid(2)), 'tokens'), '{}'::text[],
  '(4) y ningún pin ni ficha del otro piso');
select is(pg_temp.v(pg_temp.fid(2)) -> 'floors', pg_temp.v() -> 'floors', '(4) la lista de pisos no cambia con el piso pedido');
select is(pg_temp.v(pg_temp.fid(3)) ->> 'floorId', pg_temp.fid(1)::text,
  '(4) un piso de la mazmorra sin nada visible (la Torre): se ignora y se muestra el de siempre, sin error ni pista');
select ok(not pg_temp.has(pg_temp.v(pg_temp.fid(3)), 'torre'), '(4) y no llega nada de la Torre');
select throws_ok($$select pg_temp.v(pg_temp.fid(9))$$, '22023', null, '(4) un piso de otra mazmorra: error');
select throws_ok($$select pg_temp.v(pg_temp.fid(8))$$, '22023', null, '(4) un piso de otro mundo: error');
select throws_ok($$select pg_temp.v('ffffffff-ffff-ffff-ffff-ffffffffffff')$$, '22023', null, '(4) un piso que no existe: error');

-- el grupo decide el piso por omisión, pero solo si su sala está revelada
select pg_temp.as_admin();
update public.dungeon_parties set room_id = pg_temp.rid(6) where playthrough_id = pg_temp.tid(1);
select pg_temp.as_ana();
select is(pg_temp.v() ->> 'floorId', pg_temp.fid(2)::text, '(4) con el grupo en una sala revelada del sótano: ese piso por omisión');
select is(pg_temp.v() ->> 'partyRoomId', pg_temp.rid(6)::text, '(4) y partyRoomId es esa sala');
select is(pg_temp.v(pg_temp.fid(1)) ->> 'floorId', pg_temp.fid(1)::text, '(4) pero un piso pedido manda sobre el del grupo');
select is(pg_temp.v(pg_temp.fid(1)) -> 'partyRoomId', 'null'::jsonb,
  '(4) y si se mira otro piso, la sala del grupo no está entre las que se ven: null');
select pg_temp.as_admin();
update public.dungeon_parties set room_id = pg_temp.rid(1) where playthrough_id = pg_temp.tid(1);
select pg_temp.as_ana();
select is(pg_temp.v() ->> 'floorId', pg_temp.fid(1)::text, '(4) con el grupo en R1: la planta baja');
select is(pg_temp.v() ->> 'partyRoomId', pg_temp.rid(1)::text, '(4) y partyRoomId es R1 (revelada)');
select pg_temp.as_admin();
update public.dungeon_parties set room_id = pg_temp.rid(2) where playthrough_id = pg_temp.tid(1);
select pg_temp.as_ana();
select is(pg_temp.v() -> 'partyRoomId', 'null'::jsonb, '(4) el grupo en una sala solo visitada (R2): partyRoomId null');
select ok(not pg_temp.has(pg_temp.v(), pg_temp.rid(2)::text), '(4) y el id de esa sala tampoco aparece en ninguna parte');
select pg_temp.as_admin();
update public.dungeon_parties set room_id = null where playthrough_id = pg_temp.tid(1);
select pg_temp.as_ana();
select is(pg_temp.v() -> 'partyRoomId', 'null'::jsonb, '(4) el grupo sin sala marcada: null');
select pg_temp.as_admin();
delete from public.dungeon_parties where playthrough_id = pg_temp.tid(1);
select pg_temp.as_ana();
select is(pg_temp.v() ->> 'floorId', pg_temp.fid(1)::text, '(4) sin grupo: el primer piso con algo visible');
-- el grupo en una sala revelada pero tapada por completo con el pincel: nadie la ve
select pg_temp.as_admin();
insert into public.dungeon_parties (playthrough_id, dungeon_id, world_id, room_id)
  values (pg_temp.tid(1), pg_temp.did(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(1));
select pg_temp.fog1(0, 0, 3, 3, '2');
select pg_temp.as_ana();
select is(pg_temp.v() -> 'partyRoomId', 'null'::jsonb, '(4) el grupo en una sala revelada pero tapada del todo con el pincel: partyRoomId null');
select pg_temp.as_admin();
delete from public.dungeon_fog where playthrough_id = pg_temp.tid(1);
delete from public.dungeon_parties where playthrough_id = pg_temp.tid(1);
insert into public.dungeon_parties (playthrough_id, dungeon_id, world_id, room_id)
  values (pg_temp.tid(1), pg_temp.did(1), 'a0000000-0000-0000-0000-000000000000', pg_temp.rid(5));

-- ── (5) Niebla pintada: la misma fórmula que visibleGrid ─────────────────
-- una fila de niebla toda en 0 es lo mismo que no tener fila
select pg_temp.as_admin();
select pg_temp.fog1(0, 0, 10, 8, '0');
select pg_temp.as_ana();
select is(pg_temp.v(), current_setting('t.base')::jsonb, '(5) niebla toda en 0 = sin niebla');
-- una niebla que no mide lo mismo que el piso (un caso imposible con los disparadores puestos) cuenta como «sin niebla»
select pg_temp.as_admin();
alter table public.dungeon_fog disable trigger dungeon_fog_before_write_check_valid;
update public.dungeon_fog set cols = 5, rows = 5, cells = repeat('2', 25) where playthrough_id = pg_temp.tid(1);
alter table public.dungeon_fog enable trigger dungeon_fog_before_write_check_valid;
select pg_temp.as_ana();
select is(pg_temp.v(), current_setting('t.base')::jsonb, '(5) una niebla con otras medidas que el piso se ignora (como sin niebla)');
select pg_temp.as_admin();
delete from public.dungeon_fog where playthrough_id = pg_temp.tid(1);

-- pincel «mostrar» sobre la sala oculta R4: se ven sus casillas, pero no su nombre ni su texto
select pg_temp.fog1(0, 3, 3, 3, '1');
select pg_temp.as_ana();
select is(pg_temp.v() ->> 'visible', repeat('1110001110', 3) || repeat('1110000000', 3) || repeat('0', 20),
  '(5) mostrar sobre R4 (oculta): sus casillas se ven');
select is(pg_temp.ids(pg_temp.v(), 'rooms'), array[pg_temp.rid(1)::text, pg_temp.rid(3)::text],
  '(5) pero R4 no aparece entre las salas (no está revelada)');
select ok(not pg_temp.has(pg_temp.v(), 'CANARIO'), '(5) ni su nombre ni su texto ni nada con CANARIO');
select is(pg_temp.ids(pg_temp.v(), 'pins'),
  array[pg_temp.pid(1)::text, pg_temp.pid(6)::text, pg_temp.pid(4)::text, pg_temp.pid(7)::text, pg_temp.pid(9)::text],
  '(5) el pin visible de R4 (en una casilla mostrada) llega; los demás pines de salas ocultas, no');
select is(pg_temp.ids(pg_temp.v(), 'doors'), array[pg_temp.oid(2)::text, pg_temp.oid(3)::text, pg_temp.oid(6)::text],
  '(5) la puerta O6 (un lado en R4, ahora visible) llega; O5 (sus dos lados siguen ocultos) no');

-- pincel «mostrar» sobre una casilla de R2 (oculta): aparece la ficha de Mira, no la sala, ni su puerta secreta
select pg_temp.as_admin();
select pg_temp.fog1(4, 1, 1, 1, '1');
select pg_temp.as_ana();
select is(pg_temp.ids(pg_temp.v(), 'tokens'),
  array[pg_temp.kid(1)::text, pg_temp.kid(2)::text, pg_temp.kid(3)::text, pg_temp.kid(4)::text],
  '(5) mostrar la casilla de Mira: su ficha aparece');
select is(pg_temp.item(pg_temp.v(), 'tokens', pg_temp.kid(2)) -> 'colorIndex', '0'::jsonb,
  '(5) Mira es la primera participación activa de Los Lobos (la que se fue no cuenta): colorIndex 0');
select is(pg_temp.ids(pg_temp.v(), 'rooms'), array[pg_temp.rid(1)::text, pg_temp.rid(3)::text], '(5) R2 sigue sin aparecer');
select ok(not pg_temp.has(pg_temp.v(), 'CANARIO'), '(5) ni nada suyo');
select is(pg_temp.ids(pg_temp.v(), 'doors'), array[pg_temp.oid(2)::text, pg_temp.oid(3)::text],
  '(5) la puerta secreta O1 sigue oculta aunque un lado se vea; O6 y O5 también (ocultos sus lados)');
select pg_temp.as_admin();
select pg_temp.fog1(5, 2, 1, 1, '1');
select pg_temp.as_ana();
select is(pg_temp.ids(pg_temp.v(), 'doors'), array[pg_temp.oid(2)::text, pg_temp.oid(3)::text],
  '(5) y O2 sigue igual (su lado de R3 ya se veía)');

-- pincel «tapar» sobre una sola casilla de la sala revelada R1: la sala sigue, la casilla no, y su contenido se va
select pg_temp.as_admin();
select pg_temp.fog1(1, 1, 1, 1, '2');
select pg_temp.as_ana();
select is(substr(pg_temp.v() ->> 'visible', 12, 1), '0', '(5) la casilla tapada (1,1) deja de verse aunque R1 esté revelada');
select is(substr(pg_temp.v() ->> 'visible', 1, 3), '111', '(5) y el resto de la fila 0 de R1 se ve');
select ok(pg_temp.ids(pg_temp.v(), 'rooms') = array[pg_temp.rid(1)::text, pg_temp.rid(3)::text], '(5) R1 sigue entre las salas (le quedan casillas)');
select ok(not (pg_temp.ids(pg_temp.v(), 'pins') @> array[pg_temp.pid(1)::text]), '(5) el Goblin (casilla tapada) desaparece');
select ok(pg_temp.ids(pg_temp.v(), 'pins') @> array[pg_temp.pid(6)::text], '(5) la escalera (otra casilla de R1) sigue');
select ok(not (pg_temp.ids(pg_temp.v(), 'tokens') @> array[pg_temp.kid(1)::text]), '(5) la ficha de Lyra, sobre la casilla tapada, desaparece');

-- pincel «tapar» sobre toda la sala revelada R1: sale de la lista y se llevan todo lo suyo
select pg_temp.as_admin();
select pg_temp.fog1(0, 0, 3, 3, '2');
select pg_temp.as_ana();
select is(pg_temp.v() ->> 'visible', repeat('0000001110', 3) || repeat('0', 50), '(5) tapar R1 entera: solo queda R3');
select is(pg_temp.ids(pg_temp.v(), 'rooms'), array[pg_temp.rid(3)::text], '(5) R1 sale de las salas (revelada pero sin una casilla a la vista)');
select ok(not pg_temp.has(pg_temp.v(), 'Entrada') and not pg_temp.has(pg_temp.v(), 'humedad') and not pg_temp.has(pg_temp.v(), 'Goblin')
      and not pg_temp.has(pg_temp.v(), 'Bajada') and not pg_temp.has(pg_temp.v(), 'Lyra'),
  '(5) ni su nombre, ni su texto, ni sus pines, ni sus fichas');
select is(pg_temp.ids(pg_temp.v(), 'doors'), array[pg_temp.oid(2)::text],
  '(5) la puerta con llave O3 (R1 tapada, R4 oculta) deja de verse; O2 sigue');
select is(pg_temp.ids(pg_temp.v(), 'pins'), array[pg_temp.pid(4)::text, pg_temp.pid(7)::text], '(5) solo quedan los pines de R3');

-- tapar R3 entera y mostrar todo R1 con un '1' (un '1' dentro de una sala revelada no cambia nada); el piso 1 sin nada a la vista
select pg_temp.as_admin();
select pg_temp.setfog(pg_temp.tid(1), pg_temp.fid(1), 10, 8, repeat('2', 80));
select pg_temp.as_ana();
select is(pg_temp.v() -> 'floors', jsonb_build_array(jsonb_build_object('id', pg_temp.fid(2), 'name', 'Sótano', 'cols', 10, 'rows', 8, 'position', 'a1')),
  '(5) con el piso 1 tapado del todo, el piso no figura en la lista (solo el sótano)');
select is(pg_temp.v(pg_temp.fid(1)) ->> 'floorId', pg_temp.fid(2)::text,
  '(5) y pedirlo no lo muestra: se cae al piso que sí tiene algo (sin error)');
select ok(not pg_temp.has(pg_temp.v(pg_temp.fid(1)), 'Planta baja') and not pg_temp.has(pg_temp.v(pg_temp.fid(1)), 'Gran sala'),
  '(5) del piso tapado no llega ni el nombre ni sus salas');
select is((select array_agg(name) from public.list_player_dungeons(pg_temp.tid(1))), array['Cripta'],
  '(5) la mazmorra se sigue listando (el sótano se ve)');
-- tapado todo: la mazmorra entera desaparece
select pg_temp.as_admin();
select pg_temp.setfog(pg_temp.tid(1), pg_temp.fid(2), 10, 8, repeat('2', 80));
select pg_temp.as_ana();
select is(pg_temp.v(), null, '(5) sin ninguna casilla visible en ningún piso: null');
select is((select count(*)::int from public.list_player_dungeons(pg_temp.tid(1))), 0, '(5) y la lista queda vacía');
select pg_temp.as_admin();
delete from public.dungeon_fog where playthrough_id = pg_temp.tid(1);

-- «mostrar» fuera de toda sala se ve, y un piso con solo eso aparece (y su mazmorra en la lista)
select pg_temp.setfog(pg_temp.tid(1), pg_temp.fid(3), 6, 6, pg_temp.paint(repeat('0', 36), 6, 5, 5, 1, 1, '1'));
select pg_temp.as_ana();
select is((select array_agg(e ->> 'name' order by ord) from jsonb_array_elements(pg_temp.v() -> 'floors') with ordinality t(e, ord)),
  array['Planta baja', 'Sótano', 'Torre'], '(5) un piso con una sola casilla mostrada fuera de toda sala aparece en la lista');
select is(pg_temp.v(pg_temp.fid(3)) ->> 'visible', repeat('0', 35) || '1', '(5) y su visible es solo esa casilla');
select is(pg_temp.ids(pg_temp.v(pg_temp.fid(3)), 'rooms') || pg_temp.ids(pg_temp.v(pg_temp.fid(3)), 'tokens'), '{}'::text[],
  '(5) sin salas ni fichas (la ficha suelta de la Torre sigue en una casilla oculta)');
select ok(not pg_temp.has(pg_temp.v(pg_temp.fid(3)), 'CANARIO'), '(5) ni la sala de la Torre');
select pg_temp.as_admin();
select pg_temp.setfog(pg_temp.tid(1), pg_temp.fid(3), 6, 6, pg_temp.paint(repeat('0', 36), 6, 1, 1, 1, 1, '1'));
select pg_temp.as_ana();
select is(pg_temp.ids(pg_temp.v(pg_temp.fid(3)), 'tokens'), array[pg_temp.kid(5)::text],
  '(5) mostrar la casilla de la ficha suelta de la Torre: aparece (con su nombre, que eligió el GM al ponerla)');
select pg_temp.as_admin();
delete from public.dungeon_fog where playthrough_id = pg_temp.tid(1);

-- «mostrar» sobre la mazmorra «vacía» para Los Lobos: aparece en la lista y se puede pedir, con su nombre (lo pintó el GM)
select pg_temp.setfog(pg_temp.tid(1), pg_temp.fid(4), 10, 8, pg_temp.paint(repeat('0', 80), 10, 0, 0, 1, 1, '1'));
select pg_temp.as_ana();
select is((select array_agg(name order by name) from public.list_player_dungeons(pg_temp.tid(1))),
  array['CANARIO-mazmorra-vacia', 'Cripta'], '(5) una mazmorra con una sola casilla mostrada entra en la lista');
select is(pg_temp.ids(public.get_player_dungeon(pg_temp.did(3), pg_temp.tid(1)), 'rooms'), '{}'::text[],
  '(5) y su vista no trae la sala (no revelada)');
select ok(not pg_temp.has(public.get_player_dungeon(pg_temp.did(3), pg_temp.tid(1)), 'sala-vacia'), '(5) ni su nombre');
select pg_temp.as_admin();
delete from public.dungeon_fog where playthrough_id = pg_temp.tid(1);

-- una mazmorra con una sala revelada pero tapada del todo no se lista
select pg_temp.as_bruno();
select is((select array_agg(name order by name) from public.list_player_dungeons(pg_temp.tid(2))), array['Cripta', 'Otra mazmorra'],
  '(5) antes de tapar: Bruno lista dos');
select pg_temp.as_admin();
select pg_temp.setfog(pg_temp.tid(2), pg_temp.fid(9), 10, 8, repeat('2', 80));
select pg_temp.as_bruno();
select is((select array_agg(name order by name) from public.list_player_dungeons(pg_temp.tid(2))), array['Cripta'],
  '(5) con la sala revelada tapada del todo, la mazmorra deja de listarse');
select is(public.get_player_dungeon(pg_temp.did(2), pg_temp.tid(2)), null, '(5) y pedirla da null');
select pg_temp.as_admin();
delete from public.dungeon_fog where playthrough_id = pg_temp.tid(2);

-- la misma fórmula, comparada con una referencia escrita casilla por casilla (dos nieblas «al azar» sobre el piso 1 y el 2)
select pg_temp.as_admin();
select pg_temp.setfog(pg_temp.tid(1), pg_temp.fid(1), 10, 8,
  (select string_agg(substr('012', 1 + (get_byte(decode(md5('a' || i::text), 'hex'), 0) % 3), 1), '' order by i)
   from generate_series(0, 79) i));
select pg_temp.setfog(pg_temp.tid(1), pg_temp.fid(2), 10, 8,
  (select string_agg(substr('012', 1 + (get_byte(decode(md5('b' || i::text), 'hex'), 0) % 3), 1), '' order by i)
   from generate_series(0, 79) i));
select pg_temp.as_ana();
select set_config('t.vis1', pg_temp.v(pg_temp.fid(1)) ->> 'visible', true);
select set_config('t.vis2', pg_temp.v(pg_temp.fid(2)) ->> 'visible', true);
select pg_temp.as_admin();
select is(current_setting('t.vis1'), pg_temp.ref_visible(pg_temp.tid(1), pg_temp.fid(1)),
  '(5) la grilla coincide con la fórmula de visibleGrid casilla por casilla (niebla al azar, piso 1)');
select is(current_setting('t.vis2'), pg_temp.ref_visible(pg_temp.tid(1), pg_temp.fid(2)),
  '(5) y en el piso 2');
select ok(current_setting('t.vis1') like '%1%' and current_setting('t.vis1') like '%0%', '(5) (y la prueba al azar no es trivial: hay unos y ceros)');
-- ninguna de las salas ocultas se cuela con esa niebla
select pg_temp.as_ana();
select ok(not pg_temp.has(pg_temp.v(pg_temp.fid(1)) -> 'rooms', 'CANARIO') and not pg_temp.has(pg_temp.v(pg_temp.fid(2)) -> 'rooms', 'CANARIO'),
  '(5) con esa niebla al azar ninguna sala oculta llega (los pines visibles de casillas mostradas sí pueden)');
select pg_temp.as_admin();
delete from public.dungeon_fog where playthrough_id = pg_temp.tid(1);

-- ── (6) Puertas secretas, abiertas y estados ─────────────────────────────
select pg_temp.as_admin();
insert into public.dungeon_door_states (playthrough_id, door_id, world_id, state) values
  (pg_temp.tid(1), pg_temp.oid(1), 'a0000000-0000-0000-0000-000000000000', 'revealed');
select pg_temp.as_ana();
select is(pg_temp.ids(pg_temp.v(), 'doors'), array[pg_temp.oid(1)::text, pg_temp.oid(2)::text, pg_temp.oid(3)::text],
  '(6) una secreta revelada, con un lado a la vista, aparece (por fila y columna: O1, O2, O3)');
select is(pg_temp.item(pg_temp.v(), 'doors', pg_temp.oid(1)) ->> 'kind', 'normal', '(6) y llega como normal (no se sabe que era secreta)');
select is(pg_temp.item(pg_temp.v(), 'doors', pg_temp.oid(1)) -> 'open', 'false'::jsonb, '(6) cerrada');
select pg_temp.as_admin();
update public.dungeon_door_states set state = 'open' where door_id = pg_temp.oid(1) and playthrough_id = pg_temp.tid(1);
select pg_temp.as_ana();
select is(pg_temp.item(pg_temp.v(), 'doors', pg_temp.oid(1)) -> 'open', 'true'::jsonb, '(6) y abierta');
select pg_temp.as_admin();
insert into public.dungeon_door_states (playthrough_id, door_id, world_id, state) values
  (pg_temp.tid(1), pg_temp.oid(3), 'a0000000-0000-0000-0000-000000000000', 'open');
select pg_temp.as_ana();
select is(pg_temp.item(pg_temp.v(), 'doors', pg_temp.oid(3)), jsonb_build_object('id', pg_temp.oid(3), 'x', 1, 'y', 3, 'side', 'n', 'kind', 'locked', 'open', true),
  '(6) una con llave abierta sigue siendo locked y open');
-- el estado de una puerta de Los Cuervos no es el de Los Lobos
select pg_temp.as_admin();
insert into public.dungeon_door_states (playthrough_id, door_id, world_id, state) values
  (pg_temp.tid(2), pg_temp.oid(6), 'a0000000-0000-0000-0000-000000000000', 'open');
select pg_temp.as_ana();
select is(pg_temp.ids(pg_temp.v(), 'doors'), array[pg_temp.oid(1)::text, pg_temp.oid(2)::text, pg_temp.oid(3)::text],
  '(6) el estado de una puerta de otra partida no cambia lo que ve Ana');
-- una secreta revelada entre dos salas ocultas: nadie la ve, tampoco
select pg_temp.as_admin();
update public.dungeon_doors set kind = 'secret' where id = pg_temp.oid(5);
select pg_temp.as_ana();
select ok(not (pg_temp.ids(pg_temp.v(), 'doors') @> array[pg_temp.oid(5)::text]),
  '(6) una puerta secreta abierta entre dos salas ocultas no aparece');
select pg_temp.as_admin();
update public.dungeon_doors set kind = 'normal' where id = pg_temp.oid(5);

-- ── (7) Pines ────────────────────────────────────────────────────────────
select pg_temp.as_ana();
select is(pg_temp.item(pg_temp.v(), 'pins', pg_temp.pid(1)) -> 'resolved', 'true'::jsonb, '(7) el pin resuelto llega como resuelto');
select pg_temp.as_admin();
update public.dungeon_pins set player_visible = false where id = pg_temp.pid(1);
select pg_temp.as_ana();
select ok(not (pg_temp.ids(pg_temp.v(), 'pins') @> array[pg_temp.pid(1)::text]), '(7) si el GM lo oculta (player_visible = false), deja de llegar');
select ok(not pg_temp.has(pg_temp.v(), 'Goblin'), '(7) ni su etiqueta');
select pg_temp.as_admin();
update public.dungeon_pins set player_visible = true where id = pg_temp.pid(1);
-- un pin que perdió su lugar al achicarse la sala (x e y nulos) se ve solo si la sala se ve
update public.dungeon_pins set dx = null, dy = null where id = pg_temp.pid(2);
update public.dungeon_pins set player_visible = true where id = pg_temp.pid(2);
select pg_temp.as_ana();
select ok(pg_temp.ids(pg_temp.v(), 'pins') @> array[pg_temp.pid(2)::text],
  '(7) un pin sin lugar fijo en una sala revelada y visible para jugadores aparece (R1)');
select is(pg_temp.item(pg_temp.v(), 'pins', pg_temp.pid(2)) -> 'x', 'null'::jsonb, '(7) con x nulo');
select pg_temp.as_admin();
update public.dungeon_pins set player_visible = false where id = pg_temp.pid(2);
update public.dungeon_pins set dx = 2, dy = 2 where id = pg_temp.pid(2);

-- ── (8) Cambios de estado y avisos ───────────────────────────────────────
select pg_temp.as_admin();
update public.dungeon_room_states set revealed = true where playthrough_id = pg_temp.tid(1) and room_id = pg_temp.rid(2);
select pg_temp.as_ana();
select is(pg_temp.ids(pg_temp.v(), 'rooms'), array[pg_temp.rid(1)::text, pg_temp.rid(2)::text, pg_temp.rid(3)::text],
  '(8) cuando el GM revela R2, aparece (y con su nombre real, ahora que es para los jugadores)');
select ok(pg_temp.has(pg_temp.v(), 'CANARIO-mazmorra-sala-oculta') and pg_temp.has(pg_temp.v(), 'CANARIO-mazmorra-voz-oculta'),
  '(8) con su nombre y su texto para leer en voz alta');
select ok(not pg_temp.has(pg_temp.v(), 'CANARIO-mazmorra-desc-oculta') and not pg_temp.has(pg_temp.v(), 'CANARIO-mazmorra-notas-oculta'),
  '(8) pero nunca su descripción ni las notas del GM, aunque la sala esté revelada');
select is(pg_temp.item(pg_temp.v(), 'pins', pg_temp.pid(5)) ->> 'label', 'CANARIO-mazmorra-pin-sin-lugar-oculto',
  '(8) y el pin sin lugar fijo de R2 aparece (la sala se ve; lo que dice lo eligió el GM)');
select ok(pg_temp.ids(pg_temp.v(), 'pins') @> array[pg_temp.pid(3)::text], '(8) y el de su casilla, también');
select ok(pg_temp.ids(pg_temp.v(), 'tokens') @> array[pg_temp.kid(2)::text], '(8) y la ficha de Mira');
select pg_temp.as_admin();
update public.dungeon_room_states set revealed = false where playthrough_id = pg_temp.tid(1) and room_id = pg_temp.rid(2);

-- los avisos del tiempo real: quienes juegan en la partida los leen, los de otra partida no
select pg_temp.as_ana();
select ok((select count(*) from public.dungeon_events where playthrough_id = pg_temp.tid(1)) > 0, '(8) Ana lee los avisos de Los Lobos (para el tiempo real)');
select is((select count(*)::int from public.dungeon_events where playthrough_id = pg_temp.tid(2)), 0, '(8) y ninguno de Los Cuervos');
select pg_temp.as_bruno();
select is((select count(*)::int from public.dungeon_events where playthrough_id = pg_temp.tid(1)), 0, '(8) Bruno no lee los de Los Lobos');
select ok((select count(*) from public.dungeon_events where playthrough_id = pg_temp.tid(2)) > 0, '(8) pero sí los suyos');
select pg_temp.as_eva();
select is((select count(*)::int from public.dungeon_events), 0, '(8) Eva (sin partida) no lee ninguno');
select pg_temp.as_gm();
select ok((select count(*) from public.dungeon_events where playthrough_id = pg_temp.tid(1)) > 0, '(8) el GM lee los de todas las partidas');
select pg_temp.as_admin();
select ok(exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'dungeon_events'),
  '(8) dungeon_events sigue en la publicación del tiempo real');
select is((select count(*)::int from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public'
           and tablename like 'dungeon\_%' and tablename <> 'dungeon_events'), 0,
  '(8) y no hay ninguna otra tabla de mazmorras publicada');

-- ── (9) Papelera ─────────────────────────────────────────────────────────
select pg_temp.as_admin();
update public.playthroughs set deleted_at = now() where id = pg_temp.tid(1);
select pg_temp.as_ana();
select throws_ok($$select pg_temp.v()$$, '42501', null, '(9) una partida en la papelera: Ana no la ve');
select throws_ok($$select * from public.list_player_dungeons(pg_temp.tid(1))$$, '42501', null, '(9) ni la lista');
select pg_temp.as_gm();
select throws_ok($$select pg_temp.v()$$, '42501', null, '(9) ni el GM (vista previa) mientras está en la papelera');
select pg_temp.as_admin();
update public.playthroughs set deleted_at = null where id = pg_temp.tid(1);
update public.worlds set deleted_at = now() where id = 'a0000000-0000-0000-0000-000000000000';
select pg_temp.as_ana();
select throws_ok($$select pg_temp.v()$$, '42501', null, '(9) un mundo en la papelera: Ana no ve nada');
select pg_temp.as_gm();
select throws_ok($$select pg_temp.v()$$, '42501', null, '(9) ni el GM');
select pg_temp.as_admin();
update public.worlds set deleted_at = null where id = 'a0000000-0000-0000-0000-000000000000';
select pg_temp.as_ana();
select is(pg_temp.v() ->> 'floorId', pg_temp.fid(1)::text, '(9) y al recuperar todo, vuelve a verse');

-- ── (10) Una participación que no está activa no da acceso ───────────────
select pg_temp.as_admin();
update public.participations set status = 'left' where id = 'f1000000-0000-0000-0000-000000000000';
select pg_temp.as_ana();
select throws_ok($$select pg_temp.v()$$, '42501', null, '(10) Ana con su participación en «left»: no ve la mazmorra');
select throws_ok($$select * from public.list_player_dungeons(pg_temp.tid(1))$$, '42501', null, '(10) ni la lista');
select pg_temp.as_admin();
update public.participations set status = 'dead' where id = 'f1000000-0000-0000-0000-000000000000';
select pg_temp.as_ana();
select throws_ok($$select pg_temp.v()$$, '42501', null, '(10) tampoco con su participación en «dead»');
select pg_temp.as_gm();
select ok(pg_temp.v() is not null, '(10) el GM sigue entrando (vista previa)');
select pg_temp.as_admin();
update public.participations set status = 'active' where id = 'f1000000-0000-0000-0000-000000000000';
select pg_temp.as_ana();
select ok(pg_temp.v() is not null, '(10) y al volver a estar activa, Ana vuelve a ver');

-- ── (11) Un piso pedido inválido en una mazmorra sin nada visible: null (no error) ──
select is(public.get_player_dungeon(pg_temp.did(3), pg_temp.tid(1), pg_temp.fid(9)), null,
  '(11) mazmorra sin nada visible + piso de otra mazmorra: null, igual que sin piso');
select is(public.get_player_dungeon(pg_temp.did(2), pg_temp.tid(1), 'ffffffff-ffff-ffff-ffff-ffffffffffff'), null,
  '(11) otra mazmorra sin nada visible para Los Lobos + piso inexistente: null');

-- ── (12) Un piso grande (60×60) con niebla al azar coincide con la referencia casilla por casilla ──
select pg_temp.as_admin();
insert into public.dungeon_floors (id, world_id, dungeon_id, name, position, cols, rows) values
  (pg_temp.fid(5), 'a0000000-0000-0000-0000-000000000000', pg_temp.did(3), 'Grande', 'a1', 60, 60);
insert into public.dungeon_rooms (id, world_id, floor_id, x, y, w, h, name) values
  (pg_temp.rid(12), 'a0000000-0000-0000-0000-000000000000', pg_temp.fid(5), 10, 10, 20, 20, 'Salón enorme');
insert into public.dungeon_room_states (playthrough_id, room_id, world_id, revealed) values
  (pg_temp.tid(1), pg_temp.rid(12), 'a0000000-0000-0000-0000-000000000000', true);
select pg_temp.setfog(pg_temp.tid(1), pg_temp.fid(5), 60, 60,
  (select string_agg(substr('012', 1 + (get_byte(decode(md5('g' || i::text), 'hex'), 0) % 3), 1), '' order by i)
   from generate_series(0, 3599) i));
select pg_temp.as_ana();
select set_config('t.big', public.get_player_dungeon(pg_temp.did(3), pg_temp.tid(1), pg_temp.fid(5)) ->> 'visible', true);
select pg_temp.as_admin();
select is(current_setting('t.big'), pg_temp.ref_visible(pg_temp.tid(1), pg_temp.fid(5)),
  '(12) piso de 60×60 con niebla al azar: la grilla coincide con la referencia');
select is(char_length(current_setting('t.big')), 3600, '(12) y mide cols × rows');
select ok(current_setting('t.big') like '%1%' and current_setting('t.big') like '%0%', '(12) (con unos y ceros)');

select * from finish();
rollback;
