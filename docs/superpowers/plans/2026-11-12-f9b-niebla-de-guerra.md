# F9b — Niebla de guerra: plan de implementación

Estado: implementada (PR 55, 2026-11-13). Guía: `docs/guias/F9b-niebla.md`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que el GM active una niebla por (mapa, partida en curso), la revele u oculte con pincel o formas, y que los jugadores de esa partida la vean abrirse en tiempo real sin recibir nunca la de otra partida.

**Architecture:** Tabla `map_fog` (una fila por mapa y partida) con la máscara como grilla de bits de baja resolución en base64, y una tabla de avisos sin datos `map_fog_events` en la publicación de Realtime (patrón de `roll_events`). Funciones puras en `src/lib/fog/` (máscara, historial, esquema, elección de partida). El servidor decide qué partida ve cada quien y entrega la máscara bajo RLS. Una capa Leaflet propia dibuja la niebla sobre los pines; el GM edita con un modo «Niebla» (puntero captura el mapa). Un hook suscribe al aviso y vuelve a pedir la máscara.

**Tech Stack:** Next.js 16.4 (Cache Components), React 19.3, Leaflet 1.9.4 + react-leaflet 5.0.0, Supabase (RLS + pgTAP + Realtime), Zod, Vitest (`renderToStaticMarkup`, sin DOM), Playwright, pnpm (`pnpm.cmd` en Windows).

**Spec:** `docs/superpowers/specs/2026-11-12-f9b-niebla-de-guerra-design.md`

**Antes de escribir código de Next:** leer `node_modules/next/dist/docs/01-app/` (AGENTS.md: esta versión tiene cambios incompatibles). Modelos del repo a imitar: `supabase/migrations/20261030120000_roll_log.sql` (`roll_events`, política, publicación) + `src/components/dice/dice-panel.tsx` (suscripción con `getRealtimeClient`), `supabase/migrations/20261120120000_image_edits.sql` (tabla solo-GM, claves foráneas compuestas, disparadores, auditoría), `src/components/maps/map-canvas.tsx` / `map-screen.tsx` / `map-viewer.tsx` / `map-embed.tsx` (visor, modo edición, remontaje bajo `Activity`), `src/server/actions/maps.ts` (`settle`, `.select("id")`), `src/server/queries/view-as.ts` (`getViewAs`).

## Global Constraints

- Grilla: lado mayor **`MAX_FOG_CELLS = 512`** celdas; `cell = ceil(max(ancho, alto) / 512)` píxeles del mapa; `cols = ceil(ancho / cell)`, `rows = ceil(alto / cell)`; 1 bit por celda (**1 = revelada**), orden fila por fila, el bit 0 de cada byte es la celda más a la izquierda de ese grupo de 8 (definirlo una sola vez en `mask.ts` y probarlo). `mask` = base64 estándar con relleno; longitud exacta `4 × ceil(ceil(cols × rows / 8) / 3)`.
- `map_fog`: PK `(map_id, playthrough_id)`; `cols`, `rows` entre 1 y 512; `cell` entre 1 y 8 000; `mask` solo caracteres base64 y longitud exacta; las medidas deben corresponder al mapa (`cols = ceil(width/cell)`, `rows = ceil(height/cell)`).
- Lectura (RLS): partida propia (`my_playthrough_ids()`, W-10) **o** GM del mundo, **y** el mapa visible para quien pregunta. Escritura: solo GM; sin `update` de `world_id`, `map_id`, `playthrough_id`.
- `map_fog_events`: solo `id`, `world_id`, `map_id`, `playthrough_id`, `created_at`; **nunca** lleva la máscara; alta solo por disparador de `map_fog` (alta, cambio y baja); el disparador borra avisos de más de 1 hora; lectura igual que `roll_events`; dentro de `supabase_realtime`.
- Historial deshacer: **20** instantáneas. Guardado: espera de **400 ms** tras el último trazo (`FOG_SAVE_DELAY_MS`).
- Aspecto: jugadores = negro opaco (alfa 255) donde está oculto; GM = negro con alfa 0,55 (`GM_FOG_ALPHA = 140`) y el interruptor «Ver como jugador» lo pasa a opaco; la capa está **por encima de los pines**, deja pasar los clics y no se dibuja nada para el jugador sobre celdas ocultas: los **pines cuyo centro cae en una celda oculta no se renderizan** para los jugadores.
- Qué partida ve cada quien: GM edita la **partida en curso** (`world.currentPlaythrough`); con «Ver como…» activo ve la de la participación simulada, opaca y sin herramientas. Jugador: la de su participación activa; si no hay activa y solo una de sus partidas tiene niebla en ese mapa, esa; si hay varias y ninguna coincide, la de `updated_at` más reciente; sin niebla en ninguna → mapa entero.
- Solo visual (S-05): no se intenta ocultar los datos de pines ni de capas. Edición solo en escritorio (debajo de `md`, sin botón «Niebla»).
- Textos en `src/i18n/es.ts` (`maps.fog`), tokens del tema (`bg-wiki-*`, `rounded-wiki`, `wiki-surface`). NUNCA commitear `supabase/config.toml`; `git add` siempre por archivo. Comandos: `pnpm.cmd`; pgTAP `pnpm.cmd db:test`; migraciones al DB local `pnpm.cmd exec supabase migration up --include-all` (nunca `db reset`); SQL local `docker exec -i supabase_db_wiki-rol psql -U postgres`. NO correr `pnpm build` local (pisa `.next` del servidor de desarrollo); CI valida el build y el e2e. Salidas largas a archivo y leer la cola. Archivos grandes: herramienta Write.

## Review Focus

- Un jugador de Arena pidiendo la niebla de Los Lobos (o al revés), por la acción, por PostgREST o por el aviso: nunca la recibe (Tasks 3, 4, 7).
- Máscara con longitud mal calculada, caracteres no base64, `cols/rows` que no corresponden al mapa o `cell` 0: la base y la acción la rechazan sin guardar (Tasks 2, 3, 4).
- Pincel en los bordes del mapa, radio 0 o enorme, coordenadas fuera de la imagen o `NaN`: no explota ni escribe fuera de la grilla (Task 1).
- Mapa sin niebla activada / niebla desactivada mientras un jugador lo mira: el mapa vuelve entero sin recargar (Tasks 4, 5).
- Aviso que llega pero la nueva consulta falla, o dos avisos seguidos: la última máscara gana, sin parpadeo a «sin niebla» (Task 5).
- GM sin partida en curso, o en «Ver como…»: sin herramientas de edición, mensaje claro (Tasks 4, 6).
- Pantalla oculta por `Activity` y vuelta a mostrar: la capa de niebla y la suscripción se reconstruyen (Tasks 5, 6, 7).
- Bloque «Mapa» (`map_embed`) y pantalla del mapa muestran la misma niebla (Tasks 5, 7).
- Borrar el mapa o la partida: la niebla y sus avisos desaparecen (Task 3).

---

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `src/lib/fog/mask.ts` | Grilla, máscara de bits, base64, pincel/rectángulo/elipse/llenar, consulta por píxel, `pinsVisible`, `toRgba` |
| `src/lib/fog/history.ts` | Instantáneas de la máscara (20) |
| `src/lib/fog/schema.ts` | Zod de las acciones y `packedLength` |
| `src/lib/fog/choose.ts` | `chooseFogRow`: qué niebla ve cada quien |
| `supabase/migrations/20261121120000_map_fog.sql` | `map_fog`, `map_fog_events`, RLS, disparadores, publicación |
| `src/server/queries/map-fog.ts` | `getFogForViewer` (bajo RLS) |
| `src/server/actions/map-fog.ts` | `enableFog`, `saveFog`, `disableFog`, `fetchFog` |
| `src/components/maps/fog-layer.tsx` | Capa Leaflet de la niebla (canvas → imagen) |
| `src/components/maps/use-fog-live.ts` | Suscripción al aviso, reconsulta al volver el foco |
| `src/components/maps/fog-panel.tsx`, `fog-tools.ts` | Panel del GM (+ vista pura) y pincel sobre el mapa |
| `src/components/maps/map-canvas.tsx`, `map-viewer.tsx`, `map-screen.tsx`, `map-embed.tsx`, `src/app/w/[worldSlug]/mapas/[mapId]/page.tsx`, `src/server/actions/maps.ts` (`loadMapEmbed`) | Integración |
| `e2e/fog.spec.ts`, `supabase/seed.sql` | e2e, semilla y canario |

---

### Task 1: Máscara de bits

**Files:**
- Create: `src/lib/fog/mask.ts`
- Test: `src/lib/fog/mask.test.ts`

**Interfaces:**
- Produces (todo exportado):
  - `MAX_FOG_CELLS = 512`; `type FogGrid = { cols: number; rows: number; cell: number }`; `type FogMask = FogGrid & { bits: Uint8Array }` (`bits.length = ceil(cols*rows/8)`).
  - `gridFor(width: number, height: number): FogGrid`.
  - `packedLength(cols: number, rows: number): number` (longitud base64 exacta).
  - `createMask(grid: FogGrid, revealed: boolean): FogMask`.
  - `packMask(mask: FogMask): string` y `unpackMask(grid: FogGrid, packed: string): FogMask | null` (null si la longitud o los caracteres no corresponden).
  - `applyCircle(mask: FogMask, cx: number, cy: number, radius: number, reveal: boolean): void`, `applyRect(mask, x0, y0, x1, y1, reveal): void`, `applyEllipse(mask, x0, y0, x1, y1, reveal): void` (coordenadas en píxeles del mapa, cualquier orden de esquinas, se recortan a la grilla; valores no finitos se ignoran sin tocar nada), `fillMask(mask: FogMask, revealed: boolean): void`.
  - `isRevealedAt(mask: FogMask, x: number, y: number): boolean` (fuera del mapa → `true`: no tapa lo que no existe).
  - `pinsVisible<T extends { x: number; y: number }>(pins: T[], mask: FogMask | null): T[]` (sin máscara devuelve todos).
  - `toRgba(mask: FogMask, hiddenAlpha: number): Uint8ClampedArray` (`cols*rows*4`, negro con `hiddenAlpha` donde está oculta y alfa 0 donde está revelada).
  - `cloneMask(mask: FogMask): FogMask`.

- [ ] **Step 1: Test que falla** (`mask.test.ts`): `gridFor(8000, 4000)` = `{cols: 512, rows: 256, cell: 16}`, `gridFor(300, 200)` = celda 1 y 300×200, nunca más de 512 en ningún lado; `packedLength(512, 512)` = 43 692 (4·ceil(32768/3)); ida y vuelta `unpackMask(packMask(m))` igual bit a bit para una máscara con un patrón; `unpackMask` con una cadena de longitud errónea o con `*` devuelve `null`; orden de bits (la celda 0 de la fila 0 es el bit 0 del byte 0); `applyCircle` revela solo las celdas cuyo centro cae dentro del radio, en el borde derecho/inferior no pasa de la grilla, radio 0 revela como mucho la celda del centro o ninguna (fijar el criterio en el test), `NaN`/`Infinity` no cambian nada; `applyRect` con esquinas al revés y parcialmente fuera del mapa; `applyEllipse` inscrita en su caja; `fillMask` a true/false; `isRevealedAt` convierte píxeles a celda y fuera del mapa da `true`; `pinsVisible` filtra los de centro oculto y con `null` devuelve todos; `toRgba` con `hiddenAlpha = 255` da `[0,0,0,255]` en oculta y `[0,0,0,0]` en revelada, y largo `cols*rows*4`.
- [ ] **Step 2:** `pnpm.cmd vitest run src/lib/fog/mask.test.ts` → FAIL.
- [ ] **Step 3: Implementar** `mask.ts` (sin DOM; `btoa/atob` no, usar `Buffer` solo si el módulo corre en Node — para que sirva en el navegador y en pruebas implementar el base64 a mano o con `btoa` sobre una cadena binaria, que existen en Node ≥ 18 y en el navegador).
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** — `git add src/lib/fog/mask.ts src/lib/fog/mask.test.ts && git commit -m "feat(fog): máscara de bits de la niebla"` (con la línea Co-Authored-By de la sesión).

---

### Task 2: Historial, esquema y elección de partida

**Files:**
- Create: `src/lib/fog/history.ts`, `schema.ts`, `choose.ts`
- Test: `history.test.ts`, `schema.test.ts`, `choose.test.ts` (misma carpeta)

**Interfaces:**
- Consumes: `FogMask`, `FogGrid`, `cloneMask`, `packedLength`, `unpackMask` (Task 1).
- Produces:
  - `history.ts`: `FOG_HISTORY_LIMIT = 20`; `type FogHistory = { past: FogMask[] }`; `emptyHistory(): FogHistory`; `pushSnapshot(history: FogHistory, mask: FogMask): FogHistory` (guarda un clon, recorta a 20 descartando el más viejo); `undoSnapshot(history: FogHistory): { history: FogHistory; mask: FogMask | null }`; `canUndo(history): boolean`.
  - `schema.ts`: `saveFogInput` (Zod: `mapId` y `playthroughId` uuid, `cols` y `rows` enteros 1..512, `cell` entero 1..8000, `mask` base64 con la longitud exacta de `packedLength(cols, rows)`), tipos `SaveFogInput`; `fogMatchesMap(input: { cols: number; rows: number; cell: number }, map: { width: number; height: number }): boolean` (`cols = ceil(width/cell)` y `rows = ceil(height/cell)`).
  - `choose.ts`: `type FogRow = { playthroughId: string; updatedAt: string }`; `chooseFogRow(rows: FogRow[], activePlaythroughId: string | null): FogRow | null` (la de la partida activa; si no hay activa y hay una sola, esa; si hay varias y ninguna coincide, la de `updatedAt` más reciente; sin filas → `null`).

- [ ] **Step 1: Tests que fallan:** historial — `pushSnapshot` guarda un clon (mutar el original después no cambia el snapshot), 25 pushes dejan 20 y se pierden los más viejos, `undoSnapshot` devuelve el último y lo quita, en vacío devuelve `mask: null`; esquema — aceptar una entrada válida de un mapa de 8000×4000 (512×256×16), rechazar longitud ±1, caracteres `*`, `cols: 513`, `cell: 0`, uuid mal formado, y `fogMatchesMap` true/false (celda y medidas que no corresponden, mapa de 300×200 con celda 2 y 150×100 ok); `chooseFogRow` — los cuatro casos de la constraint más el vacío y empates.
- [ ] **Step 2:** `pnpm.cmd vitest run src/lib/fog` → FAIL.
- [ ] **Step 3: Implementar** los tres archivos.
- [ ] **Step 4:** → PASS (toda la carpeta).
- [ ] **Step 5: Commit** — `feat(fog): historial, esquema y elección de la niebla`.

---

### Task 3: Migración `map_fog` y avisos + pgTAP

**Files:**
- Create: `supabase/migrations/20261121120000_map_fog.sql`, `supabase/tests/map_fog.test.sql`
- Modify: `src/lib/database.types.ts` (regenerar con `pnpm.cmd db:types`; revisar que solo cambian las tablas nuevas)

**Interfaces:**
- Produces: tablas `public.map_fog` y `public.map_fog_events` con las columnas y reglas de las Global Constraints. `map_fog`: claves foráneas compuestas `(map_id, world_id)` → `maps (id, world_id)` y `(playthrough_id, world_id)` → `playthroughs (id, world_id)` ambas `on delete cascade`; `updated_by uuid default auth.uid()`; `updated_at` mantenido por disparador; disparador `before insert or update` que comprueba que `cols/rows/cell` correspondan a `maps.width/height` (error `23514` con texto propio) y que el GM sea del mundo (`42501`, primero y sin filtrar datos de otros mundos: mismo cuidado que `image_edits_check_insert`, usar `coalesce(... , false)`); `check` de longitud y de base64 (`mask ~ '^[A-Za-z0-9+/]*={0,2}$'`). RLS: política de lectura `playthrough_id = any ((select public.my_playthrough_ids())::uuid[]) or world_id = any ((select public.my_gm_world_ids())::uuid[])` **y** `exists (select 1 from public.maps m where m.id = map_id)` (el mapa visible bajo RLS); políticas de escritura solo GM; `revoke all` + `grant select`, `grant insert (map_id, playthrough_id, world_id, cols, rows, cell, mask)`, `grant update (cols, rows, cell, mask)`, `grant delete`; auditoría como `maps`/`image_edits` (`audit_row('map_id', 'playthrough_id')` — verificar cómo `audit_row` arma la clave con dos columnas, ver `world_members`). `map_fog_events`: política de lectura copiada de `roll_events`, `revoke all`/`grant select`, `alter publication supabase_realtime add table`. Disparador `after insert or update or delete on map_fog` (security definer, `set search_path = ''`) que inserta el aviso con `coalesce(new, old)` y borra avisos de más de 1 hora.

- [ ] **Step 1: Test pgTAP que falla** (`map_fog.test.sql`; estilo de `image_edits.test.sql` con `act_as`/`as_admin` y el rol `authenticated` real): el GM inserta, lee y actualiza; un jugador de la partida lee su fila; un jugador de **otra** partida lee 0 filas; un jugador no inserta ni actualiza ni borra (`42501`); un mapa oculto para el jugador → 0 filas aunque la partida sea suya; GM de otro mundo: 0 filas y `42501` al insertar; `mask` con longitud errónea, con `*`, `cols` 513, medidas que no corresponden al mapa → error de check/disparador; PK duplicada; borrar el mapa borra la fila; borrar la partida borra la fila; alta, cambio y baja crean un aviso cada uno; el aviso solo lo lee un jugador de esa partida (otro jugador 0) y el GM; los avisos de más de 1 hora se borran en el siguiente cambio; `map_fog_events` no tiene columna con la máscara; `created_by`/`updated_by` no se puede fijar desde el cliente. Plan de ≈ 25 pruebas.
- [ ] **Step 2:** `pnpm.cmd db:test` → FAIL (tabla inexistente).
- [ ] **Step 3: Escribir la migración** con todo lo anterior; aplicar con `pnpm.cmd exec supabase migration up --include-all`.
- [ ] **Step 4:** `pnpm.cmd db:test` → todo PASS; `pnpm.cmd db:types` y revisar que `database.types.ts` solo gana las tablas nuevas.
- [ ] **Step 5: Commit** — `git add supabase/migrations/20261121120000_map_fog.sql supabase/tests/map_fog.test.sql src/lib/database.types.ts && git commit -m "feat(fog): tablas map_fog y avisos con RLS"`.

---

### Task 4: Servidor — consulta y acciones

**Files:**
- Create: `src/server/queries/map-fog.ts`, `src/server/actions/map-fog.ts`
- Modify: `src/i18n/es.ts` (`maps.fog.errors`), `src/server/actions/maps.ts` (`loadMapEmbed` devuelve también la niebla del que mira)
- Test: `src/server/queries/map-fog.test.ts`, `src/server/actions/map-fog.test.ts`, ampliar `src/server/actions/maps.test.ts`

**Interfaces:**
- Consumes: `saveFogInput`, `fogMatchesMap` (Task 2), `chooseFogRow` (Task 2), `getWorldContext` (devuelve `myRole`, `currentPlaythrough`, `myParticipations: {id, playthroughId, …}`, `activeParticipationId`), `getViewAs(world)` de `@/server/queries/view-as`.
- Produces:
  - `type FogData = { playthroughId: string; cols: number; rows: number; cell: number; mask: string; updatedAt: string; mode: "player" | "gm" }`; `type FogViewer = { fog: FogData | null; editable: { playthroughId: string; playthroughName: string } | null; reason: "no-playthrough" | "view-as" | null }`.
  - `getFogForViewer(world: WorldContext, mapId: string): Promise<FogViewer>` en `map-fog.ts` (con `import "server-only"`): el **GM** sin «Ver como…» → partida en curso (si no hay, `editable: null, reason: "no-playthrough"`, `fog: null`; si hay, `fog` = su fila si existe con `mode: "gm"`, y `editable` con esa partida); el **GM en «Ver como…»** → la partida de esa participación (se obtiene de la tabla `participations` bajo RLS), `fog` con `mode: "player"`, `editable: null, reason: "view-as"`; un **jugador** → las filas de ese mapa visibles bajo RLS, `chooseFogRow` con la partida de su participación activa, `mode: "player"`, `editable: null`.
  - Acciones (`"use server"`, solo funciones async; devuelven `{ ok: true } | { ok: false; error: string }`): `enableFog(input: { worldId; mapId; playthroughId })` (crea la fila con **todo oculto**, grilla calculada desde el mapa leído bajo RLS); `saveFog(input: SaveFogInput & { worldId })` (valida con `saveFogInput` y `fogMatchesMap` contra el mapa leído, `update ... .select(...)` y 0 filas = `notFound`); `disableFog(input: { worldId; mapId; playthroughId })` (`delete ... .select(...)`); `fetchFog(worldSlug: string, mapId: string): Promise<FogViewer>` para las reconsultas del cliente. Todas comprueban GM del mundo antes de tocar la base (salvo `fetchFog`, que solo lee bajo RLS), validando la forma de la entrada primero. Textos de error en `es.maps.fog.errors` (`notAllowed`, `invalid`, `notFound`, `generic`).
  - `loadMapEmbed(worldSlug, mapId)` pasa a devolver `{ data: MapData; fog: FogViewer } | null` (actualizar su único consumidor en la Task 5; mantener una función `loadMapEmbed` retrocompatible solo si el test existente lo necesita: preferir cambiar el contrato y el test).

- [ ] **Step 1: Tests que fallan** (mocks de Supabase como en `src/server/actions/maps.test.ts` y `src/server/queries/maps.test.ts`): `getFogForViewer` — GM sin partida en curso → `reason: "no-playthrough"`; GM con partida y sin fila → `fog: null` y `editable` con la partida; con fila → `mode: "gm"`; GM en «Ver como…» → `mode: "player"`, sin `editable`; jugador con activa → su fila; jugador sin activa y una sola fila → esa; dos filas sin activa → la más reciente; jugador sin filas → `fog: null`; filas de otra partida nunca elegidas. Acciones — no GM → `notAllowed` sin tocar la base; entrada mala (mask corta, `cols` 513) → `invalid` sin tocar la base; `saveFog` con medidas que no corresponden al mapa → `invalid`; `enableFog` inserta `mask` todo en 0 con la longitud exacta; 0 filas en update/delete → `notFound`; camino feliz de los tres con `refresh()` y `revalidatePath` de `/w/[worldSlug]/mapas/[mapId]` y de `/w/[worldSlug]/p/[pageId]`; el guard de GM filtra por `world_id`, `user_id` y rol `gm` (asserts de los `.eq`).
- [ ] **Step 2:** `pnpm.cmd vitest run src/server` → FAIL.
- [ ] **Step 3: Implementar** consulta, acciones y el cambio de `loadMapEmbed`.
- [ ] **Step 4:** → PASS; `pnpm.cmd typecheck`, `pnpm.cmd exec eslint src/server src/lib/fog src/i18n`.
- [ ] **Step 5: Commit** — `feat(fog): consulta y acciones de la niebla`.

---

### Task 5: Capa de niebla y tiempo real (vista del jugador y del GM)

**Files:**
- Create: `src/components/maps/fog-layer.tsx`, `src/components/maps/use-fog-live.ts`, `src/components/maps/fog-state.ts`
- Modify: `src/components/maps/map-canvas.tsx`, `map-viewer.tsx`, `map-embed.tsx`, `map-screen.tsx`, `src/app/w/[worldSlug]/mapas/[mapId]/page.tsx`, `src/lib/maps/types.ts` (solo si hace falta), `src/i18n/es.ts` (`maps.fog`)
- Test: `src/components/maps/fog-state.test.ts`, `fog-live.test.ts` (lógica pura)

**Interfaces:**
- Consumes: Tasks 1–4; `getRealtimeClient` de `@/lib/supabase-browser`; patrón de suscripción de `dice-panel.tsx`.
- Produces:
  - `fog-state.ts` (puro): `type FogView = { fog: FogData | null; editable: …; reason: … }` (el de la Task 4) y funciones `fogToMask(fog: FogData | null): FogMask | null` (usa `unpackMask`; inválida → `null` y no tapa nada), `fogHiddenAlpha(mode: "player" | "gm", asPlayer: boolean): number` (255 para jugador o para GM con «Ver como jugador», `GM_FOG_ALPHA = 140` para el GM), `shouldKeepPrevious(prev: FogData | null, next: FogData | null | "error"): FogData | null` (si la reconsulta falla se conserva la máscara anterior; una respuesta `null` explícita sí quita la niebla).
  - `use-fog-live.ts`: `useFogLive(args: { worldSlug: string; mapId: string; initial: FogViewer; enabled?: boolean }): { view: FogViewer; reload: () => Promise<void> }`: estado inicial desde el servidor; se suscribe a `postgres_changes` `INSERT` en `public.map_fog_events` con `filter: map_id=eq.<mapId>` (canal `fog:<mapId>`, sin enviar nada) y, ante cada aviso, llama a `fetchFog`; también reconsulta al volver el foco (`visibilitychange`/`focus`) y cuando el canal vuelve a `SUBSCRIBED` tras una caída; descarta respuestas que lleguen fuera de orden (contador de petición); limpia la suscripción al desmontar o al ocultarse por `Activity` (patrón de `dice-panel.tsx`: `getRealtimeClient().then(...)`, `removeChannel`).
  - `fog-layer.tsx`: componente dentro de `MapContainer` (usa `useMap()` y Leaflet directo): crea un `pane` propio por encima de `markerPane` (z-index 650), con `pointer-events: none`; dibuja un `<canvas>` de `cols × rows` con `toRgba(mask, alpha)` → `ImageData` → `canvas.toDataURL()` y lo pone en un `L.imageOverlay` sobre `imageBounds({width,height})` con `interactive: false`; al cambiar la máscara actualiza la URL del overlay sin recrear la capa; CSS: `image-rendering: auto` y `filter: blur(1px)` (valor fijo a decidir mirando el resultado, documentarlo). Props: `{ mask: FogMask | null; alpha: number; size: {width: number; height: number} }`. Sin máscara no hay capa.
  - `MapViewer`/`MapCanvas` aceptan `fog?: { mask: FogMask | null; alpha: number }` y filtran los pines con `pinsVisible(pins, mask)` **solo** cuando `alpha === 255` (vista de jugador); `MapScreen` y la página usan `useFogLive` con `getFogForViewer` del servidor como inicial; `MapEmbed` usa la niebla que devuelve `loadMapEmbed` y también `useFogLive`.
- Pruebas: Vitest solo de lo puro (`fog-state`, y la parte del hook que se pueda extraer: orden de respuestas, conservación del estado previo). La capa Leaflet y la suscripción se verifican en el e2e (Task 7) y con una comprobación real de navegador con Playwright (hacer una captura temporal, borrarla).

- [ ] **Step 1: Tests que fallan** (`fog-state.test.ts`): `fogToMask` con datos válidos/ inválidos (longitud mala → `null`); `fogHiddenAlpha` tabla de casos; `shouldKeepPrevious` (error conserva, `null` quita, dato nuevo reemplaza); orden de respuestas (función pura `acceptResponse(latestRequest: number, response: number): boolean`).
- [ ] **Step 2:** `pnpm.cmd vitest run src/components/maps/fog-state.test.ts` → FAIL.
- [ ] **Step 3: Implementar** `fog-state.ts`, `use-fog-live.ts`, `fog-layer.tsx` e integrar en visor, pantalla, bloque y página (la página pasa `initialFog = await getFogForViewer(world, mapId)`). Leer `map-canvas.tsx` entero antes de editarlo: la capa va **dentro** de `MapContainer` (se reconstruye con el remontaje por `generation` bajo `Activity`) y los pines filtrados deben mantener el `key`.
- [ ] **Step 4:** → PASS; `pnpm.cmd typecheck`, `pnpm.cmd exec eslint src/components/maps src/app`; comprobación en navegador real (Playwright/Chromium, no el panel integrado de Claude: no carga imágenes servidas por el service worker): con una niebla sembrada a mano en la base local se ve la capa negra, los pines tapados desaparecen y al cambiar la fila en SQL el mapa se actualiza solo (anotar el resultado en el mensaje del commit).
- [ ] **Step 5: Commit** — `feat(fog): capa de niebla y tiempo real en el visor`.

---

### Task 6: Modo «Niebla» del GM (panel y pincel)

**Files:**
- Create: `src/components/maps/fog-panel.tsx`, `src/components/maps/fog-tools.ts`
- Modify: `src/components/maps/map-screen.tsx`, `map-canvas.tsx`, `src/i18n/es.ts` (`maps.fog` completo)
- Test: `src/components/maps/fog-panel.test.tsx`, `fog-tools.test.ts`

**Interfaces:**
- Consumes: Tasks 1–5 (`applyCircle/Rect/Ellipse/fillMask`, historial, `saveFog/enableFog/disableFog`, `useFogLive`, `FogLayer`).
- Produces:
  - `fog-tools.ts` (puro): `type FogTool = "brush-reveal" | "brush-hide" | "rect-reveal" | "rect-hide" | "ellipse-reveal" | "ellipse-hide"`; `type FogGesture`; `beginGesture(tool, point, brushSize): FogGesture`, `extendGesture(gesture, point): FogGesture`, `applyGesture(mask: FogMask, gesture: FogGesture, brushSize: number): void` (el pincel pinta en cada punto un círculo y une los puntos entre sí para que el trazo no deje huecos al moverse rápido; rectángulo/elipse aplican la caja entre inicio y fin al soltar y muestran vista previa: función `previewMask(base, gesture)` que devuelve una copia), `brushSizeBounds(grid): { min: number; max: number; default: number }` (en píxeles del mapa: mínimo una celda, máximo ~ un quinto del lado mayor, por defecto ~ 3 % del lado mayor), `SAVE_DELAY_MS = 400`.
  - `fog-panel.tsx`: `FogPanelView` (pura; props `{ state: "no-playthrough" | "view-as" | "off" | "on"; playthroughName: string | null; tool; brushSize; bounds; canUndo; asPlayer: boolean; busy: boolean; error: string | null; onTool; onBrushSize; onEnable; onDisable; onRevealAll; onHideAll; onUndo; onAsPlayer }`) con botones accesibles (`aria-pressed`), deslizador con `aria-label`, textos en español, y `FogPanel` (conecta con las acciones).
  - `MapScreen` suma el botón «Niebla» (junto a «Editar»; solo con `fog.editable` y en escritorio) y un modo propio: mientras está activo, `MapCanvas` desactiva el arrastre/zoom con un dedo del mapa (`map.dragging.disable()`; rueda de zoom sigue) y captura el puntero para pintar (conversión con `fromLatLng`, mismas funciones que el modo edición), refresca la capa en vivo con `requestAnimationFrame`, junta trazos y guarda con `saveFog` tras `SAVE_DELAY_MS`; «Revelar todo» / «Ocultar todo» guardan de inmediato; «Deshacer» restaura la última instantánea y guarda; «Desactivar» pide confirmación y llama a `disableFog`; «Ver como jugador» solo cambia el alfa a 255 de la capa del GM. Modo «Niebla» y modo «Editar» son excluyentes.
- Pruebas: Vitest para `fog-tools` (pincel que une puntos, rectángulo con esquinas invertidas, límites de tamaño del pincel, vista previa sin mutar la base) y `FogPanelView` con `renderToStaticMarkup` (cada estado: sin partida en curso muestra el mensaje y ningún botón de pintar; «off» muestra «Activar niebla»; «on» muestra herramientas, deshacer deshabilitado sin historial, `aria-pressed` en la herramienta activa); el comportamiento del mapa se verifica en el e2e.

- [ ] **Step 1: Tests que fallan** (los de arriba) .
- [ ] **Step 2:** `pnpm.cmd vitest run src/components/maps/fog-tools.test.ts src/components/maps/fog-panel.test.tsx` → FAIL.
- [ ] **Step 3: Implementar.** Leer `map-screen.tsx` y `map-canvas.tsx` enteros antes de editar; no tocar el comportamiento del modo «Editar» de pines.
- [ ] **Step 4:** → PASS; `pnpm.cmd vitest run src/components/maps`, `pnpm.cmd typecheck`, `pnpm.cmd exec eslint src/components/maps src/i18n`; verificación real con Playwright (captura temporal): activar, pintar, deshacer, revelar todo, «Ver como jugador», desactivar.
- [ ] **Step 5: Commit** — `feat(fog): modo Niebla del GM con pincel, formas y deshacer`.

---

### Task 7: e2e, semilla y canario

**Files:**
- Create: `e2e/fog.spec.ts`
- Modify: `supabase/seed.sql`, `e2e/helpers.ts` (si hace falta compartir piezas)

**Interfaces:**
- Consumes: todo lo anterior; `person`, `playLosLobos`, `playAsLyra`, `watchLeaks`, `solidPng` y las piezas de mapas de `e2e/helpers.ts`; modelo `e2e/maps.spec.ts` y `e2e/image-editor.spec.ts`.
- Produces: semilla con una niebla de la partida **Arena** en el mapa visible del seed (`…e93`, cuyos tamaños salen del propio seed) cuya `mask` es un base64 de la longitud exacta que **contiene** la cadena base64 de `CANARIO-niebla-de-Arena` al principio (rellenar con `A` hasta la longitud; la grilla se calcula con `gridFor` a mano y se deja anotada en un comentario del seed), con `cols/rows/cell` que correspondan al mapa del seed.

- [ ] **Step 1: Escribir el e2e que falla** (`e2e/fog.spec.ts`; cada prueba crea sus cosas con nombre único y limpia; el GM fija su partida con `playLosLobos`; Ana juega como Lyra con `playAsLyra`): (a) **Activar y revelar:** el GM crea un mapa con un pin (imagen PNG generada), abre «Niebla», «Activar niebla», pinta con el pincel sobre una zona (mouse down/move/up sobre el mapa) y comprueba que la capa de niebla existe; Ana abre el mapa (revelado a su partida) y ve la capa, y el pin que cae bajo la niebla **no está** en el DOM; (b) **Tiempo real:** con Ana mirando el mapa, el GM pulsa «Revelar todo» y Ana ve desaparecer la niebla y aparecer el pin **sin recargar** (esperar el cambio con `expect.poll`), luego «Ocultar todo» y vuelve; (c) **Desactivar:** el GM desactiva con confirmación y Ana ve el mapa entero sin recargar; (d) **Bloque Mapa:** una página con un bloque «Mapa» de ese mapa muestra la niebla para Ana; (e) **Deshacer:** el GM pinta, deshace y el estado guardado (recarga) vuelve al anterior; (f) **Partidas aisladas / canario:** Bruno (Arena) ve la niebla sembrada de Arena y Ana (Los Lobos) navega por el mapa del seed y **ninguna** respuesta de red ni HTML contiene la cadena base64 de `CANARIO-niebla-de-Arena` (usar `watchLeaks` o escuchar las respuestas); el GM sin partida en curso ve el mensaje y ninguna herramienta; (g) **Activity:** abrir el mapa, ir a otra página, volver atrás: la niebla sigue dibujada y sigue llegando el aviso en tiempo real. Si algo flaquea, esperar a estados observables (URL, elementos, `expect.poll`), no a tiempos fijos.
- [ ] **Step 2:** `pnpm.cmd e2e e2e/fog.spec.ts` → FAIL. **Si el servidor de desarrollo de `:3000` no responde o devuelve 500, NO lo reinicies ni lo mates (puede ser del usuario)**: avisa en el informe y deja la validación del e2e al CI.
- [ ] **Step 3: Completar** la semilla (aplicar solo tus INSERT al DB local con `docker exec … psql`, nunca `db reset`) y lo que falte.
- [ ] **Step 4:** con un servidor sano: `pnpm.cmd e2e e2e/fog.spec.ts e2e/canary.spec.ts e2e/maps.spec.ts` (fallos locales conocidos por suciedad acumulada: `canary.spec.ts:80` y `:343`); luego `pnpm.cmd test`, `pnpm.cmd db:test`, `pnpm.cmd typecheck`, `pnpm.cmd lint`, `pnpm.cmd exec prettier --check .` (sin `pnpm build`).
- [ ] **Step 5: Commit** — `test(fog): e2e, semilla y canario de la niebla`.

---

### Task 8: Documentación (después del merge, en `main`)

**Files:**
- Create: `docs/guias/F9b-niebla.md`
- Modify: `docs/ROADMAP.md` («Hecho 9b», y marcar la F9 completa), `docs/DATA_MODEL.md` (`map_fog` real y `map_fog_events`), `docs/PERMISSIONS.md` (§3.5/§3.6, F-12, canario), `docs/DESIGN.md` (niebla), `docs/STRUCTURE.md` (§5: aviso sin datos en vez de `broadcast`; carpetas), `docs/QUESTIONS.md` (decisiones de hoy; M-05 sobre «Ver como…»), spec y plan (`Estado: implementada (PR n.º …)`)

- [ ] **Step 1:** guía con el formato de `docs/guias/F9a-editor-imagenes.md`: qué hay (tabla de archivos), decisiones, **qué probar a mano en Vercel y móvil con el resultado esperado** (activar niebla; pintar con pincel/rectángulo/elipse; revelar y ocultar todo; deshacer; «Ver como jugador»; Ana ve la niebla y el pin tapado; revelar y que Ana lo vea sin recargar; desactivar; Bruno nunca ve la de Los Lobos; móvil: el mapa con niebla se mueve con fluidez en Android Chrome y no hay botón «Niebla»; «Ver como…» del GM), pruebas y lo que queda (revelado por movimiento de personajes, niebla a varias partidas, precisión de una celda).
- [ ] **Step 2:** actualizar el resto; commit directo en `main` tras el merge: `docs(f9b): guía, ROADMAP, DATA_MODEL, PERMISSIONS, DESIGN, STRUCTURE y QUESTIONS`.
- [ ] **Step 3:** memoria del proyecto (`project-f9b-niebla.md` + línea en `MEMORY.md`).

---

## Orden de ejecución y entrega

Tasks 1–2 (puras) → 3 (migración; `supabase migration up --include-all` local) → 4 (servidor) → 5 (capa y tiempo real) → 6 (modo del GM) → 7 (e2e) → revisión final del branch en dos partes (base de datos/servidor, y cliente/e2e) por revisores Sonnet frescos, **un** lote de arreglos verificado (rojo → verde) y una re-revisión acotada → PR → CI verde → **`supabase db push` ANTES de mergear** → merge → Task 8. `supabase/config.toml` se guarda (stash) alrededor del merge y se restaura.
