# Mapas: borrar una partida nombrada en una audiencia — diagnóstico y propuesta

**Estado:** autorizado por Alejo el 2026-12-22, opción A; programado en `20261231120000_maps_audience_delete.sql` con su prueba. La migración vale por sobre el SQL de abajo: suma una línea, ver «Lo que apareció al probarlo». Aplicarlo a la base real pide un OK aparte.
**Pendiente:** punto 8 de `docs/ROADMAP.md`. **Fecha buscada:** en `main` antes del 1 de enero de 2027.
**Cómo se hizo:** leyendo las migraciones y el código. Al programarlo se reprodujo el error (`23514`) en la base de pruebas. La prueba final suma dos controles de permisos a la de abajo y purga la partida con el rol del GM.

## La pregunta para Alejo

> **¿Autorizás una migración que, al borrar una partida, campaña, personaje o participación, quite su id de `visible_to` en `maps`, `map_layers` y `map_pins`, y que limpie una sola vez los ids ya borrados que hayan quedado en esas tres tablas?**

- **A. Sí, las dos cosas (recomendada).** Arregla el error y también los restos que ya existan.
- **B. Solo el arreglo, sin limpieza.** No cambia filas al aplicarse, pero un mapa que ya tenga un id muerto seguirá fallando.
- **C. No.** Todo queda como está.

Qué incluye el sí:

- Solo cambian valores de `visible_to` (y lo que la base recalcula a partir de ella: `eff_visible_to`, `updated_at` y el registro de auditoría). No cambian columnas, políticas, permisos ni disparadores de esas tablas.
- La migración no nombra `map_fog`. Pero cuando el borrado funcione, la niebla de la partida borrada se irá con ella, por la cascada que ya existe (`20261121120000_map_fog.sql:35`). Hoy no se va porque el borrado entero se deshace.
- Aplicarla a la base real es un paso aparte, con su propio OK, un respaldo del momento y `--dry-run`.

## Lo que apareció al probarlo

- El arreglo cumple lo pedido: sin él la prueba falla con `23514`; con él pasan los casos de partida, campaña, personaje y limpieza.
- **Pero el SQL de abajo, solo, rompe borrar un mundo.** Si un mapa nombra dos audiencias del mismo mundo (por ejemplo, una campaña y una de sus partidas), borrar el mundo da `23503` y se deshace. Al borrar el mundo se borran sus campañas, y la poda reescribe mapas de un mundo que ya no está. Sin este cambio, ese mismo caso funciona.
- **Con páginas ya pasa hoy**, desde `20261216120000`: una página que nombra dos audiencias impide borrar su mundo para siempre. También frenaría el vaciado nocturno, que borra mundos en la misma operación.
- **Corrección incluida en la migración** (el dueño dijo que sí el 2026-12-22): `prune_deleted_audience()` empieza con

  ```sql
  if not exists (select 1 from public.worlds where id = old.world_id) then
    return old;
  end if;
  ```

  Con esa línea se borra el mundo en los cuatro casos probados (mapa y página, con una y con dos audiencias). Vale para todas las tablas de la función, no solo las de mapas.

## Causa

Ejemplo: un mapa revelado a la «Partida A», que tiene al menos un personaje dentro.

1. «Borrar para siempre» llama a `purge_playthrough`, que borra la fila de la partida (`20261109120000_trash_worlds_campaigns.sql:325`).
2. La base borra en cascada sus participaciones (`20261025170119_worlds_campaigns_characters.sql:103`).
3. Cada participación borrada dispara `refresh_maps_audience_expansion`, que reescribe los mapas, capas y pines que nombran a esa partida (`20261119120000_maps.sql:270-275`, disparador en `:280`).
4. Esa escritura vuelve a validar la lista (`:134` para mapas, `:180` para capas y pines). La lista todavía nombra a la partida, que ya no existe, y la base responde `23514`.
5. El error deshace todo el borrado.

El PR 72 lo resolvió con `prune_deleted_audience()`: **antes** de borrar, quita el id de las listas (`20261216120000_audience_delete.sql:10`). Cubrió ocho tablas y dejó afuera `maps`, `map_layers` y `map_pins` a propósito (`:8`). La versión vigente de la función es la de `20261220120000_anchors_boards.sql:373`, que sumó cuatro tablas de tableros; mapas sigue afuera.

### Cuándo falla y cuándo no

| Qué se borra | Qué nombra el mapa, la capa o el pin | Resultado hoy |
|---|---|---|
| Partida con participantes | La partida o una de sus participaciones | Error `23514`, no se borra |
| Partida sin participantes | La partida | Se borra, pero queda un **id muerto** en la lista |
| Campaña | Una de sus partidas con participantes, o una participación | Error `23514`, no se borra |
| Campaña | Solo la campaña | Se borra y queda un id muerto |
| Personaje o participación (hoy sin botón en la web) | Ese personaje, si participa en algo, o esa participación | Error `23514`, no se borra |
| Mundo entero | Cualquiera | No debería fallar: los mapas se borran antes de recalcular |

## Qué ve el GM

- **Nada que explique el problema.** Confirma «Borrar para siempre», la página se recarga y la partida sigue en la papelera. `purgePlaythrough` y `purgeCampaign` no miran el error (`src/server/actions/trash.ts:20` y `:30`).
- Mandar la partida a la papelera y recuperarla sí funciona: solo cambia una fecha.

## Riesgos

- **¿Queda visible algo oculto? No, por lo leído.** Si falla, no cambia nada. Si queda un id muerto, `expand_audiences` no lo traduce a nadie (`20261025175750_pages_and_visibility.sql:61`).
- **La papelera deja de vaciarse sola.** `purge_expired_trash()` borra mundos, campañas, partidas, tableros y páginas en una sola operación (`20261220120000_anchors_boards.sql:409`). Una partida trabada más de 30 días hace fallar todo, cada noche. El respaldo no se pierde: se guarda antes (`.github/workflows/respaldo.yml`, último paso), pero la tarea sale en rojo.
- **Un id muerto rompe cosas después.** Si un mapa nombra una partida borrada y otra viva:
  - quien intente unirse a la viva recibe `23514`, que la invitación muestra como nombre de personaje inválido (`src/server/actions/invites.ts:65`);
  - activar la expansión de ese mapa falla (`20261202120000_timelines.sql:318`);
  - si el id muerto está en una capa o un pin, falla cambiar quién ve el mapa que lo contiene.

## SQL propuesto

Archivo sugerido: `supabase/migrations/20261231120000_maps_audience_delete.sql`, o el siguiente número libre (`20261229120000` es de mazmorras, y `20261230120000` y `20261230130000`, de plantillas). **Antes de escribirlo, buscar la última versión de `prune_deleted_audience()`** y partir de ella: si otra migración la cambió, copiar este cuerpo borraría ese cambio.

```sql
-- Borrar una campaña, partida, personaje o participación nombrada en la audiencia de un mapa, una capa
-- o un pin fallaba con 23514 (lo que 20261216120000 arregló en las demás tablas).
-- La visibilidad sigue siendo "custom": si la lista queda vacía, solo la ve el GM. Borrar nunca abre nada.
-- Autorizado por el dueño: toca visible_to en maps / map_layers / map_pins. No toca map_fog.

-- 1) Igual que en 20261220120000, más las tres tablas de mapas
-- DEFINER: la llama un disparador y tiene que alcanzar todas las filas del mundo.
create or replace function public.prune_deleted_audience()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.pages set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.blocks set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.property_definitions set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.page_property_values set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.infobox_images set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.links set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.timelines set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.timeline_events set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.boards set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.anchors set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.board_nodes set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.board_edges set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.maps set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.map_layers set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  update public.map_pins set visible_to = array_remove(visible_to, old.id)
    where world_id = old.world_id and visible_to @> array[old.id];
  return old;
end;
$$;

-- 2) Limpieza única (solo con la opción A): saca los ids que ya no existen.
-- De abajo hacia arriba: un cambio en el mapa revalida sus capas y pines, que ya tienen que estar limpios.
update public.map_pins t
set visible_to = array(select a.id from unnest(t.visible_to) as a(id)
                       where public.audiences_belong_to_world(t.world_id, array[a.id]))
where t.visibility = 'custom' and not public.audiences_belong_to_world(t.world_id, t.visible_to);

update public.map_layers t
set visible_to = array(select a.id from unnest(t.visible_to) as a(id)
                       where public.audiences_belong_to_world(t.world_id, array[a.id]))
where t.visibility = 'custom' and not public.audiences_belong_to_world(t.world_id, t.visible_to);

update public.maps t
set visible_to = array(select a.id from unnest(t.visible_to) as a(id)
                       where public.audiences_belong_to_world(t.world_id, array[a.id]))
where t.visibility = 'custom' and not public.audiences_belong_to_world(t.world_id, t.visible_to);
```

Los cuatro disparadores `*_before_delete_prune_audience` ya existen y llaman a esta función, y `create or replace` conserva sus permisos: no hay que crear nada más.

### Contar los restos antes de aplicar

Solo lectura y sin nombres. Dice cuántas filas tocaría la limpieza; después de aplicar tiene que dar 0 en las tres.

```sql
select 'maps' as tabla, count(*) from public.maps
  where visibility = 'custom' and not public.audiences_belong_to_world(world_id, visible_to)
union all
select 'map_layers', count(*) from public.map_layers
  where visibility = 'custom' and not public.audiences_belong_to_world(world_id, visible_to)
union all
select 'map_pins', count(*) from public.map_pins
  where visibility = 'custom' and not public.audiences_belong_to_world(world_id, visible_to);
```

## Pruebas pgTAP

Archivo sugerido: `supabase/tests/maps_audience_delete.test.sql`. Primero se corre **sin** la migración, para confirmar el diagnóstico: la prueba 1 tiene que fallar con `23514`. Todos los nombres son inventados.

```sql
-- Borrar una audiencia nombrada en mapas, capas y pines no falla, no abre nada y no deja ids muertos.
begin;
select plan(24);

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
-- 'visibilidad {lista} {lista efectiva}' de un mapa
create function pg_temp.vis(p_name text) returns text language sql as $$
  select visibility::text || ' ' || visible_to::text || ' ' || eff_visible_to::text
  from public.maps where name = p_name;
$$;
-- filas de mapas con algún id que ya no existe
create function pg_temp.dead() returns int language sql as $$
  select ((select count(*) from public.maps where not public.audiences_belong_to_world(world_id, visible_to))
        + (select count(*) from public.map_layers where not public.audiences_belong_to_world(world_id, visible_to))
        + (select count(*) from public.map_pins where not public.audiences_belong_to_world(world_id, visible_to)))::int;
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'gm@test.local', '{"full_name": "GM"}'),
  ('22222222-2222-2222-2222-222222222222', 'uno@test.local', '{"full_name": "Jugador Uno"}'),
  ('33333333-3333-3333-3333-333333333333', 'dos@test.local', '{"full_name": "Jugador Dos"}');
insert into public.worlds (id, name, slug, owner_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Mundo de prueba', 'prueba-mapas-ad', '11111111-1111-1111-1111-111111111111');
insert into public.world_members (world_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222'),
  ('a0000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333');
insert into public.campaigns (id, world_id, name) values
  ('c1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Campaña 1'),
  ('c2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Campaña 2');
-- A y B tienen gente; C y D están vacías
insert into public.playthroughs (id, world_id, campaign_id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Partida A'),
  ('d2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Partida B'),
  ('d3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c1000000-0000-0000-0000-000000000000', 'Partida C'),
  ('d4000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'c2000000-0000-0000-0000-000000000000', 'Partida D');
insert into public.characters (id, world_id, name, player_user_id) values
  ('e1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Personaje 1', '22222222-2222-2222-2222-222222222222'),
  ('e2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Personaje 2', '33333333-3333-3333-3333-333333333333'),
  ('e3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'Personaje 3', '33333333-3333-3333-3333-333333333333');
insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f1000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd1000000-0000-0000-0000-000000000000', 'e1000000-0000-0000-0000-000000000000'),
  ('f2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e2000000-0000-0000-0000-000000000000');
insert into public.assets (id, world_id, storage_path, kind, mime, size_bytes, width, height) values
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/m1.webp', 'map', 'image/webp', 100, 100, 100),
  ('c0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000/m2.webp', 'image', 'image/webp', 100, 100, 100);

insert into public.maps (id, world_id, name, base_asset_id, width, height, visibility, visible_to) values
  ('b1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'M1', 'c0000000-0000-0000-0000-000000000001', 100, 100, 'custom', '{d1000000-0000-0000-0000-000000000000,d2000000-0000-0000-0000-000000000000}'),
  ('b1000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'M2', 'c0000000-0000-0000-0000-000000000001', 100, 100, 'all', '{}'),
  ('b1000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', 'M3', 'c0000000-0000-0000-0000-000000000001', 100, 100, 'custom', '{d1000000-0000-0000-0000-000000000000}'),
  ('b1000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000000', 'M4', 'c0000000-0000-0000-0000-000000000001', 100, 100, 'custom', '{f1000000-0000-0000-0000-000000000000,e2000000-0000-0000-0000-000000000000}'),
  ('b1000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000000', 'M5', 'c0000000-0000-0000-0000-000000000001', 100, 100, 'custom', '{d3000000-0000-0000-0000-000000000000,d2000000-0000-0000-0000-000000000000}'),
  ('b1000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000000', 'M6', 'c0000000-0000-0000-0000-000000000001', 100, 100, 'custom', '{c1000000-0000-0000-0000-000000000000}'),
  ('b1000000-0000-0000-0000-000000000007', 'a0000000-0000-0000-0000-000000000000', 'M7', 'c0000000-0000-0000-0000-000000000001', 100, 100, 'custom', '{d4000000-0000-0000-0000-000000000000,c2000000-0000-0000-0000-000000000000}');
insert into public.map_layers (id, world_id, map_id, name, asset_id, visibility, visible_to) values
  ('b2000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000002', 'L1', 'c0000000-0000-0000-0000-000000000002', 'custom', '{d1000000-0000-0000-0000-000000000000,d2000000-0000-0000-0000-000000000000}'),
  ('b2000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000007', 'L2', 'c0000000-0000-0000-0000-000000000002', 'custom', '{d4000000-0000-0000-0000-000000000000}');
insert into public.map_pins (id, world_id, map_id, layer_id, x, y, label, visibility, visible_to) values
  ('b3000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000002', null, 10, 10, 'P1', 'custom', '{d1000000-0000-0000-0000-000000000000,d2000000-0000-0000-0000-000000000000}'),
  ('b3000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000002', 'b2000000-0000-0000-0000-000000000001', 20, 20, 'P2', 'custom', '{d1000000-0000-0000-0000-000000000000}'),
  ('b3000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', 'b1000000-0000-0000-0000-000000000007', 'b2000000-0000-0000-0000-000000000002', 30, 30, 'P3', 'custom', '{d4000000-0000-0000-0000-000000000000}');
insert into public.map_fog (map_id, playthrough_id, world_id, cols, rows, cell, mask) values
  ('b1000000-0000-0000-0000-000000000001', 'd2000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 1, 1, 100, 'AA==');

-- 1) Partida con gente: es el error original
select lives_ok($$ delete from public.playthroughs where id = 'd1000000-0000-0000-0000-000000000000' $$,
  'borrar una partida nombrada en mapas, capas y pines no falla');
select is((select visible_to from public.maps where name = 'M1'), '{d2000000-0000-0000-0000-000000000000}'::uuid[], 'el mapa conserva solo la otra partida');
select is((select visible_to from public.map_layers where name = 'L1'), '{d2000000-0000-0000-0000-000000000000}'::uuid[], 'la capa también');
select is((select visible_to from public.map_pins where label = 'P1'), '{d2000000-0000-0000-0000-000000000000}'::uuid[], 'el pin suelto también');
select is((select visibility::text || ' ' || eff_visible_to::text from public.map_pins where label = 'P2'), 'custom {}', 'un pin de capa que solo nombraba a la borrada queda para el GM');
select is(pg_temp.vis('M3'), 'custom {} {}', 'un mapa sin audiencias sigue custom: no se abre');
select is((select visible_to from public.maps where name = 'M4'), '{e2000000-0000-0000-0000-000000000000}'::uuid[], 'la participación arrastrada también sale de la lista');
select is((select count(*)::int from public.map_fog where playthrough_id = 'd2000000-0000-0000-0000-000000000000' and mask = 'AA=='), 1, 'la niebla de la otra partida queda igual');

-- 2) Qué ve cada jugador después
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select string_agg(name, ',' order by name) from public.maps where world_id = 'a0000000-0000-0000-0000-000000000000'), 'M2', 'quien jugaba en la borrada solo ve el mapa de todos');
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is((select string_agg(name, ',' order by name) from public.maps where world_id = 'a0000000-0000-0000-0000-000000000000'), 'M1,M2,M4,M5,M6', 'el otro jugador ve lo mismo que antes, sin M3 ni M7');
select pg_temp.as_admin();

-- 3) Partida vacía: hoy no falla, pero deja un id muerto que después impide unirse a otra
select lives_ok($$ delete from public.playthroughs where id = 'd3000000-0000-0000-0000-000000000000' $$, 'borrar una partida sin participantes no falla');
select is((select visible_to from public.maps where name = 'M5'), '{d2000000-0000-0000-0000-000000000000}'::uuid[], 'y no deja su id en el mapa');
select lives_ok($$ insert into public.participations (id, world_id, playthrough_id, character_id) values
  ('f3000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-000000000000', 'd2000000-0000-0000-0000-000000000000', 'e3000000-0000-0000-0000-000000000000') $$,
  'después alguien se puede unir a la otra partida');
select ok((select eff_visible_to @> '{f3000000-0000-0000-0000-000000000000}'::uuid[] from public.maps where name = 'M5'), 'y hereda el mapa de su grupo');

-- 4) Personaje y campaña
select lives_ok($$ delete from public.characters where id = 'e2000000-0000-0000-0000-000000000000' $$, 'borrar un personaje nombrado en un mapa no falla');
select is(pg_temp.vis('M4'), 'custom {} {}', 'el mapa queda solo para el GM');
select lives_ok($$ delete from public.campaigns where id = 'c1000000-0000-0000-0000-000000000000' $$, 'borrar una campaña con partidas nombradas no falla');
select is(pg_temp.vis('M6'), 'custom {} {}', 'el mapa de la campaña queda solo para el GM');

-- 5) Limpieza única: se fabrica el resto antiguo apagando la poda y se corre el SQL de la migración
alter table public.playthroughs disable trigger playthroughs_before_delete_prune_audience;
delete from public.playthroughs where id = 'd4000000-0000-0000-0000-000000000000';
alter table public.playthroughs enable trigger playthroughs_before_delete_prune_audience;
select is(pg_temp.dead(), 3, 'control: quedan tres filas con un id muerto');
select lives_ok($$
  update public.map_pins t
  set visible_to = array(select a.id from unnest(t.visible_to) as a(id) where public.audiences_belong_to_world(t.world_id, array[a.id]))
  where t.visibility = 'custom' and not public.audiences_belong_to_world(t.world_id, t.visible_to);
  update public.map_layers t
  set visible_to = array(select a.id from unnest(t.visible_to) as a(id) where public.audiences_belong_to_world(t.world_id, array[a.id]))
  where t.visibility = 'custom' and not public.audiences_belong_to_world(t.world_id, t.visible_to);
  update public.maps t
  set visible_to = array(select a.id from unnest(t.visible_to) as a(id) where public.audiences_belong_to_world(t.world_id, array[a.id]))
  where t.visibility = 'custom' and not public.audiences_belong_to_world(t.world_id, t.visible_to);
$$, 'la limpieza corre sin error');
select is(pg_temp.dead(), 0, 'no queda ningún id muerto');
select is((select visible_to from public.maps where name = 'M7'), '{c2000000-0000-0000-0000-000000000000}'::uuid[], 'la audiencia que sí existe se conserva');

-- 6) El mundo entero
select lives_ok($$ delete from public.worlds where id = 'a0000000-0000-0000-0000-000000000000' $$, 'borrar el mundo con mapas custom no falla');
select is((select count(*)::int from public.maps where world_id = 'a0000000-0000-0000-0000-000000000000'), 0, 'y se lleva sus mapas');

select * from finish();
rollback;
```

La sección 5 necesita que quien corre las pruebas sea dueño de `playthroughs`. Con la opción B, se quita esa sección (con `M7`, `L2` y `P3`) y el plan baja a 20.

## Cómo volver atrás

- **La función:** una migración nueva con el cuerpo anterior de `prune_deleted_audience()`, sin los tres `update` de mapas. Vuelve el error original y nada más.
- **La limpieza:** no hace falta deshacerla. Solo quita ids que no nombran a nadie, y la base rechazaría volver a ponerlos. Los valores anteriores quedan en `audit_log.old_row`.
- **Lo que no tiene vuelta:** las partidas que se borren para siempre una vez que funcione. Eso es lo que promete el botón; solo se recuperan desde un respaldo.

## Pasos si Alejo dice que sí

1. Rama desde `main`, prueba primero (falla con `23514`), después la migración.
2. Actualizar `docs/PERMISSIONS.md` §3.3 y quitar el punto 8 de `docs/ROADMAP.md`.
3. `pnpm verificar`, un solo push y PR.
4. Contar los restos en la base real, respaldo del momento, `--dry-run` y, con el OK de Alejo, aplicar.
5. Volver a contar (0, 0, 0). Si había una partida trabada en la papelera, borrarla desde la web.

Para llegar antes del 1 de enero conviene tener la respuesta a más tardar el 29 de diciembre.

## Fuera de este arreglo

- **`page_layers` parece tener un problema parecido.** Valida `visible_to` contra las participaciones de su alcance (`20261224140000_page_layers.sql`) y la poda tampoco la incluye. Por lectura: borrar una participación nombrada en una capa daría `42501`, y borrar una partida nombrada en una capa de campaña dejaría un id muerto. No necesita el permiso de mapas, pero usa la misma función: conviene coordinar el orden.
- **La papelera no avisa cuando falla** (`src/server/actions/trash.ts`). Con este arreglo desaparece esta causa, no el silencio.
