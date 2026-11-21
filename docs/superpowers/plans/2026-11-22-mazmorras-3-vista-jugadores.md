# Mazmorras 3 — Vista para jugadores (niebla en vivo y pantalla completa): plan de implementación

**Spec base:** `docs/superpowers/specs/2026-11-21-mazmorras-2-3-partida-y-jugadores-design.md` (sección «Vista para jugadores»)
con las correcciones de `docs/superpowers/plans/2026-11-22-mazmorras-2b-pincel-y-fichas.md` (niebla de tres estados, fichas).
Es el **tercer PR**. Pedido: los jugadores ven el plano en una pantalla (login obligatorio; TV con «Pantalla completa»
o su propio dispositivo) y **solo ven lo que el GM mostró**, en vivo.

## Global Constraints

- **No modificar** `maps`, `map_fog`, `map_fog_events` ni sus datos/funciones. Nunca `supabase db reset`/`db push` (lo hace quien coordina).
- **Los jugadores nunca leen tablas de mazmorras.** Solo dos funciones `security definer` (`search_path` vacío), con `execute` solo
  para `authenticated`: `get_player_dungeon` y `list_player_dungeons`. Nunca devuelven descripción, notas del GM, peligro, medidas,
  notas de pines, destinos de pines, salas ocultas, ni nada de otra partida/mundo.
- Quien llama debe pertenecer a la partida (`my_playthrough_ids()`) o ser GM del mundo (vista previa); si no, 42501 sin filtrar nada.
- TDD, vistas puras `*View` con `renderToStaticMarkup`, textos en `src/i18n/es.ts` (`dungeons.player…`, voseo), `pnpm.cmd`.
- Textos de datos del GM (nombres, texto para leer en voz alta) solo como texto, nunca HTML.

## Contrato compartido

**«Casilla visible»** = la fórmula de `src/lib/dungeons/fog.ts` (`visibleGrid`): `cells[i]='1'`, o `'0'` dentro de una sala con
`revealed=true`; `'2'` nunca. La función SQL la reproduce y el pgTAP usa los mismos casos que `fog.test.ts`.

`get_player_dungeon(p_dungeon_id uuid, p_playthrough_id uuid, p_floor_id uuid default null) returns jsonb` — claves **camelCase**:

```
{ "dungeon": { "id", "name" },
  "playthroughId",
  "floors": [ { "id", "name", "cols", "rows", "position" } ],     -- solo pisos con casillas visibles o con una ficha / el grupo
  "floorId": uuid,                                               -- el pedido, o el del grupo, o el primero con algo visible
  "cols", "rows",
  "visible": "0101…",                                            -- cols*rows de '0'/'1' (fila mayor primero)
  "rooms":  [ { "id","x","y","w","h","name","roomType","light","readAloud" } ],  -- SOLO salas con revealed=true y alguna casilla visible
  "doors":  [ { "id","x","y","side","kind","open": bool } ],     -- kind 'normal'|'locked' (una secreta revelada se muestra 'normal'); visible si estado revealed/open, o no secreta con una casilla vecina visible
  "pins":   [ { "id","x","y","pinType","label","quantity","resolved" } ],        -- player_visible y casilla visible (los sin lugar fijo: solo si su sala está revelada; x,y nulos)
  "tokens": [ { "id","label","col","row","colorIndex" } ],       -- fichas del piso sobre casillas visibles; colorIndex = orden por joined_at de las participaciones activas de la partida
  "partyRoomId": uuid|null }                                     -- solo si esa sala está revelada
```
Si no hay NADA visible ni grupo en la mazmorra para ese jugador → devuelve `null` (la página responde 404).
`list_player_dungeons(p_playthrough_id uuid) returns table(id uuid, name text)`: mazmorras del mundo de la partida con alguna casilla visible.
Mirá los nombres reales de columnas de pines/puertas en `supabase/migrations/20261123120000_dungeons.sql`, `…20261126120000_dungeon_play_state.sql`,
`…20261127120000_dungeon_fog_tokens.sql`.

TypeScript: `src/lib/dungeons/player-types.ts` (tipos de arriba + zod `parsePlayerDungeon`) — **lo escribe la Tarea 2 primero** (la 3 lo
importa; si todavía no está, créalo vos con exactamente esa forma y avisá).

## Tareas (se ejecutan en paralelo: 1, 2 y 3 tocan archivos distintos)

### Tarea 1 — Base de datos (pgTAP exhaustivo)
Migración `supabase/migrations/20261128120000_dungeon_player_view.sql` + `supabase/tests/dungeon_player_view.test.sql`. Las dos funciones
del contrato, más permitir que los miembros de la partida lean **`dungeon_events`** (ya lo hacen; verificar) para el tiempo real.
pgTAP: Ana (jugadora de Los Lobos) ve lo revelado y NADA más (strings `CANARIO-mazmorra…` de salas ocultas, de notas, de descripción,
de pines no visibles, de otra partida); Bruno (otra partida) y alguien de afuera no ven nada (42501 o `null`); el GM puede llamar
(vista previa); salas sin revelar no aparecen; pincel «mostrar» sobre sala oculta muestra casillas pero no nombre ni texto; pincel
«tapar» sobre sala revelada oculta casillas y su contenido; puertas secretas; pines `player_visible` y sin lugar fijo; fichas fuera
de casillas visibles; partyRoomId solo si revelada; coincidencia con la fórmula de `visibleGrid`; pisos; `p_floor_id` de otra
mazmorra → error; las funciones no tienen `execute` para `anon`. Aplicar con `supabase migration up`; regenerar tipos
(`src/lib/database.types.ts`, solo adiciones).

### Tarea 2 — Servidor, páginas y tiempo real
- `src/lib/dungeons/player-types.ts` (+ zod, tests) y `src/lib/dungeons/player-view.ts` (puro: zoom automático «ajustar» a un
  contenedor, ficha→casilla, etc.).
- `src/server/queries/dungeon-player.ts`: `getPlayerPlaythrough(worldCtx)` (la partida del jugador: participación activa «Jugando como»,
  o la única/más reciente; **mismo helper que la niebla de mapas**, `src/lib/fog/choose.ts`/`map-fog.ts`; el GM con «Ver como…» usa la
  de esa participación), `getPlayerDungeon`, `listPlayerDungeons` (llaman a las funciones por rpc; un error se distingue de «sin nada»).
- Acción `fetchPlayerDungeon({worldSlug,dungeonId,floorId})` para volver a pedir (misma resolución de partida en el servidor).
- Páginas: `/w/<mundo>/mazmorras` y `/mazmorras/<id>` (hoy GM-only): para un **jugador** sirven la lista/vista de jugador (404 si no hay nada
  visible); para el GM siguen siendo el editor. Entrada «Mazmorras» en el menú/shell (`src/components/shell/sidebar.tsx`, `app-shell.tsx`)
  también para jugadores **solo si** `list_player_dungeons` no está vacía.
- Hook `use-player-dungeon-live.ts` (mirá `src/components/maps/use-fog-live.ts`): suscripción postgres_changes a `dungeon_events` filtrada
  por partida, y refetch al aviso, al recuperar el foco y al reconectar; si falla el refetch se **conserva** lo que se veía.

### Tarea 3 — Vista de jugador (UI)
`src/components/dungeons/player-dungeon-view.tsx` (cliente con el hook en vivo) y vistas puras: `player-grid.tsx` (el mismo SVG de la etapa 1
sin herramientas: fondo oscuro `--wiki-bg` en casillas no visibles, salas reveladas con nombre, puertas, pines (resueltos atenuados), fichas con
iniciales y color por `colorIndex` (`tokenColor`), la sala del grupo destacada), `player-panel.tsx` (lista de salas reveladas con su texto
para leer en voz alta, destacando la del grupo; pisos con pestañas si hay varios), `fullscreen-button.tsx` (API Fullscreen sobre el
contenedor; en pantalla completa la grilla se ajusta a todo el alto/ancho y no se muestran menús del sitio; salir con Esc/botón;
si el navegador no lo soporta, el botón se oculta), y `player-list.tsx` (lista de mazmorras visibles). Responsive: en móvil el panel va debajo.
Tests de las vistas puras (qué se dibuja y qué NO: no hay textos de notas ni de salas ocultas) y de las cuentas puras.

### Tarea 4 — Seed, canario, e2e y documentación (después de 1–3)
- Seed: lo necesario para que Ana (Los Lobos) vea la «Cripta de prueba» con lo revelado en la 2a/2b (revisá que haya `CANARIO-mazmorra…` en
  salas ocultas, notas, descripción, pines no visibles) — ajustá `e2e/canary.spec.ts` para que Ana **pueda** ver lo revelado y **nunca** los
  strings prohibidos, ni por red ni en el HTML; Bruno (otra partida) nada.
- e2e `e2e/dungeons-player.spec.ts`: el GM revela una sala/pinta con el pincel y Ana (otra sesión del navegador) la ve aparecer sin recargar;
  lo oculto sigue oculto; el GM mueve una ficha y Ana la ve; modo pantalla completa (si el navegador de prueba lo permite; si no, probar
  la vista en el contenedor), Bruno 404.
- Docs: guía `docs/guias/mazmorras-3-vista-jugadores.md` (cómo se usa en la mesa: abrir en la TV, login con la cuenta del jugador, pantalla
  completa; qué ve y qué no; decisiones y costos; qué probar a mano; límites) y actualizar ROADMAP, DATA_MODEL, PERMISSIONS, DESIGN,
  STRUCTURE, QUESTIONS, y la memoria del proyecto no (la actualiza quien coordina).

## Revisión (económica)
Un implementador Sonnet por tarea; **una revisión conjunta** de 1 (seguridad SQL, la más crítica) y otra de 2+3 (UI/servidor), luego la 4;
revisión final corta de la rama. Antes de `db push`, copia de datos (la coordina quien orquesta).
