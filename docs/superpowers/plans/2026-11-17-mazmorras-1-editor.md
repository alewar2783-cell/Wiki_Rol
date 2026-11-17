# Mazmorras, etapa 1 — Editor del GM: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Editor de mazmorras para el GM: pisos con grilla, salas y pasillos rectangulares, puertas, pines, ficha de sala, generador con semilla y bloque para incrustar.

**Architecture:** Cinco tablas (`dungeons` ← `dungeon_floors` ← `dungeon_rooms` ← `dungeon_pins`, y `dungeon_doors` por piso) legibles y escribibles solo por el GM (RLS con `my_gm_world_ids()`), con la geometría validada en la base. Toda la geometría y el generador son funciones puras en `src/lib/dungeons/`. La grilla es un `<svg>` propio en un Client Component; las escrituras van por Server Actions y la pantalla se refresca con `refresh()`.

**Tech Stack:** Next.js 16.4 (Cache Components), Supabase (RLS + pgTAP), zod, lucide-react, Vitest, Playwright, pnpm (`pnpm.cmd`). Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-11-17-mazmorras-1-editor-design.md`

**Antes de escribir código de Next:** leer `node_modules/next/dist/docs/01-app/` (AGENTS.md). Modelos del repo a imitar: `supabase/migrations/20261119120000_maps.sql` (tablas, FK compuestas, auditoría, permisos), `src/server/actions/maps.ts` (acciones: zod, solo GM, `.select("id")` y fila vacía = fallo), `src/server/queries/maps.ts`, `src/app/w/[worldSlug]/mapas/` (lista + pantalla), `src/components/maps/map-screen.tsx` y `map-embed.tsx`, `supabase/migrations/20261120120100_image_blocks_gm_only.sql` (bloques solo del GM), `e2e/maps.spec.ts` y `e2e/helpers.ts`.

## Global Constraints

- Grilla por piso: `cols` y `rows` entre **1 y 60**. Límites: **20 pisos** por mazmorra, **200 salas** y **400 puertas** por piso, **40 pines** por sala.
- Textos: mazmorra 1–120, descripción ≤ 2000; piso 1–60; sala `name` ≤ 80, `length_text`/`width_text`/`height_text` ≤ 20, `read_aloud`/`description`/`gm_notes` ≤ 4000; pin `label` ≤ 80, `notes` ≤ 2000, `quantity` 1–999.
- Valores cerrados: `room_type` = `entrance | corridor | chamber | treasure | boss | rest | other`; `danger` = `safe | low | medium | high | deadly`; `light` = `dark | dim | lit`; puerta `kind` = `normal | locked | secret`, `side` = `n | w`; pin `kind` = `enemy | loot | trap | puzzle | npc | object | note | stairs`.
- Coordenadas en casillas, `x` a la derecha e `y` hacia abajo, origen arriba a la izquierda. Una sala ocupa `[x, x+w) × [y, y+h)`. Puerta `(x, y, 'n')` = borde entre `(x, y-1)` y `(x, y)`; `(x, y, 'w')` = borde entre `(x-1, y)` y `(x, y)`. Pin: `dx`, `dy` relativos a la esquina de su sala, los dos o ninguno.
- **Solo el GM** lee y escribe (RLS). Ningún dato de mazmorras llega a un jugador: 404 en pantallas, «Mazmorra no disponible» en el bloque.
- Textos en `src/i18n/es.ts` (sección `dungeons`). Tokens del tema (`bg-wiki-*`, `rounded-wiki`, `wiki-surface`); los colores de peligro salen de `--wiki-success`, `--wiki-warning`, `--wiki-danger` y `--wiki-panel-bg`, nunca hex fijos. Todo texto del GM se dibuja como texto (React o `<text>` de SVG), nunca como HTML.
- Vitest sin librería de DOM: separar vistas puras `*View` y probarlas con `renderToStaticMarkup`.
- NUNCA commitear `supabase/config.toml` ni `.claude/launch.json`; `git add` siempre por archivo. Archivos grandes con la herramienta Write. `supabase migration up` para aplicar migraciones locales.

## Review Focus

- Dos salas creadas casi a la vez en el mismo lugar: la base rechaza la segunda (restricción de exclusión), y la pantalla devuelve la sala a su lugar con un aviso (Tasks 2 y 6).
- Mover o achicar una sala con puertas y pines: las puertas que quedan sin dos salas distintas se borran y los pines que quedan afuera pasan a «sin lugar fijo»; nada queda colgado (Task 2).
- Achicar la grilla de un piso con salas afuera: falla con mensaje claro y no borra nada (Tasks 2 y 5).
- Generar en una grilla de 3×3 o pedir 30 salas en 10×10: no se cuelga, coloca las que entran y lo informa (Task 3).
- Nombre de sala o etiqueta de pin con HTML (`<img onerror=…>`): aparece como texto (Tasks 4 y 7).
- Un jugador que abre `/w/<mundo>/mazmorras/<id>` o inserta un bloque `dungeon_embed`: 404 y rechazo de la base (Tasks 2, 5 y 9).
- Borrar el piso destino de una escalera o la página enlazada de un pin: el pin queda sin destino, sin error (Task 2).
- Escalera hacia un piso de OTRA mazmorra: la base la rechaza (Task 2).

---

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `src/lib/dungeons/types.ts`, `limits.ts` | Tipos compartidos y constantes |
| `src/lib/dungeons/geometry.ts` | Superposición, límites, bordes, puertas válidas, paredes, resumen de pines |
| `src/lib/dungeons/schema.ts` | Zod de mazmorra, piso, sala, puerta y pin; bloque `dungeon_embed` |
| `src/lib/dungeons/generator.ts` | `generateFloor` con semilla |
| `src/lib/dungeons/editor.ts` | Estado puro de la herramienta activa y de un arrastre |
| `supabase/migrations/20261123120000_dungeons.sql` | Tablas, reglas, RLS, `replace_floor_content` |
| `supabase/migrations/20261123120100_dungeon_embed_gm_only.sql` | Bloque `dungeon_embed` solo del GM |
| `src/server/queries/dungeons.ts`, `src/server/actions/dungeons.ts` | Lecturas y escrituras |
| `src/app/w/[worldSlug]/mazmorras/` | Lista y pantalla |
| `src/components/dungeons/` | Grilla SVG, barra de pisos, herramientas, ficha de sala, formularios, generador, bloque |

---

### Task 1: Piezas puras de geometría, tipos y esquemas

**Files:**
- Create: `src/lib/dungeons/types.ts`, `limits.ts`, `geometry.ts`, `schema.ts`, `geometry.test.ts`, `schema.test.ts`
- Modify: `src/i18n/es.ts`

**Interfaces:**
- Produces (`types.ts`): `type Rect = { x: number; y: number; w: number; h: number }`; `type RoomType`, `Danger`, `Light`, `DoorKind`, `DoorSide`, `PinKind` (uniones de Global Constraints) y sus listas `ROOM_TYPES`, `DANGERS`, `LIGHTS`, `DOOR_KINDS`, `PIN_KINDS`; `type Room = Rect & { id: string; name: string; roomType: RoomType; danger: Danger; light: Light; lengthText: string; widthText: string; heightText: string; readAloud: string; description: string; gmNotes: string }`; `type Door = { id: string; x: number; y: number; side: DoorSide; kind: DoorKind }`; `type Pin = { id: string; roomId: string; dx: number | null; dy: number | null; kind: PinKind; label: string; quantity: number; notes: string; target: { kind: "none" } | { kind: "page"; pageId: string; title: string; icon: string | null } | { kind: "floor"; floorId: string; floorName: string } }`; `type Floor = { id: string; name: string; cols: number; rows: number; position: string }`; `type FloorContent = { rooms: Room[]; doors: Door[]; pins: Pin[] }`; `type DungeonSummary = { id: string; name: string; floors: number; rooms: number }`.
- Produces (`limits.ts`): `MAX_SIDE = 60`, `MAX_FLOORS = 20`, `MAX_ROOMS = 200`, `MAX_DOORS = 400`, `MAX_PINS_PER_ROOM = 40`.
- Produces (`geometry.ts`): `normalizeRect(a: {x:number;y:number}, b: {x:number;y:number}): Rect` (rectángulo de casillas entre dos esquinas, incluidas); `rectsOverlap(a: Rect, b: Rect): boolean`; `insideGrid(r: Rect, cols: number, rows: number): boolean`; `roomAt(rooms: Rect[], x: number, y: number): number` (índice o -1); `doorCells(door: {x:number;y:number;side:DoorSide}): [{x:number;y:number},{x:number;y:number}]`; `doorIsValid(door, rooms: Rect[]): boolean` (las dos casillas caen en salas distintas); `nearestEdge(px: number, py: number): { x: number; y: number; side: DoorSide }` (coordenadas en casillas con decimales → borde más cercano); `wallSegments(rooms: (Rect & { roomType: RoomType })[]): { x1: number; y1: number; x2: number; y2: number }[]` (bordes exteriores de cada sala, sin los bordes entre dos pasillos pegados); `summarizePins(pins: { kind: PinKind; quantity: number }[]): { kind: PinKind; total: number }[]` (en el orden de `PIN_KINDS`, sin los que suman 0).
- Produces (`schema.ts`): `dungeonInput`, `floorInput`, `roomInput`, `roomRectInput`, `doorInput`, `pinInput`, `generateInput` (`{ roomCount: 3–30, seed: entero 0–2147483647 }`).

- [ ] **Step 1: Tests rojos.** `geometry.test.ts`: `normalizeRect({x:3,y:5},{x:1,y:5})` → `{x:1,y:5,w:3,h:1}`; `rectsOverlap` true para `{0,0,2,2}` y `{1,1,2,2}`, false para `{0,0,2,2}` y `{2,0,2,2}` (pegadas no se superponen); `insideGrid({x:58,y:0,w:3,h:1},60,60)` false y con `w:2` true, `x:-1` false; `doorCells({x:2,y:3,side:"n"})` → `[{x:2,y:2},{x:2,y:3}]` y con `"w"` → `[{x:1,y:3},{x:2,y:3}]`; `doorIsValid` true entre dos salas pegadas, false si las dos casillas son de la misma sala o una está vacía; `nearestEdge(2.5, 3.05)` → `{x:2,y:3,side:"n"}` y `nearestEdge(2.02, 3.5)` → `{x:2,y:3,side:"w"}`; `wallSegments` de una sala 2×1 da 6 segmentos unitarios; de dos pasillos pegados no incluye el borde compartido; de un pasillo pegado a una cámara sí lo incluye una sola vez; `summarizePins` suma cantidades por tipo y respeta el orden. `schema.test.ts`: `roomRectInput` rechaza `w: 0`, `x: -1`, `x: 1.5`, `w: 61`; `pinInput` rechaza `dx` sin `dy`, `quantity: 0` y `1000`, etiqueta de 81 letras, `kind` desconocido, `target_floor_id` con `kind` distinto de `stairs`; `doorInput` rechaza `side: "s"`; `generateInput` rechaza `roomCount: 2` y `31`; `floorInput` rechaza `cols: 61`.
- [ ] **Step 2: Correr** `pnpm.cmd exec vitest run src/lib/dungeons` → FALLA.
- [ ] **Step 3: Implementar** los cuatro módulos y la sección `dungeons` de `es.ts` con las etiquetas de todos los valores cerrados (`roomTypes`, `dangers`, `lights`, `doorKinds`, `pinKinds`), `title: "Mazmorras"`, `unavailable: "Mazmorra no disponible"`, `defaultRoomName: "Sala"`.
- [ ] **Step 4: Correr** los tests y `pnpm.cmd typecheck` → PASAN.
- [ ] **Step 5: Commit** — `feat(dungeons): geometría, tipos y esquemas`.

### Task 2: Tablas, reglas de geometría y permisos (pgTAP)

**Files:**
- Create: `supabase/migrations/20261123120000_dungeons.sql`, `supabase/tests/dungeons.test.sql`
- Modify: `src/lib/database.types.ts` (`pnpm.cmd db:types`)

**Interfaces:**
- Consumes: `my_gm_world_ids()`, `audit_row()`, el disparador de `updated_at` que usan las tablas de mapas.
- Produces: tablas `dungeons`, `dungeon_floors`, `dungeon_rooms`, `dungeon_doors`, `dungeon_pins` con las columnas del spec; función `replace_floor_content(p_floor_id uuid, p_rooms jsonb, p_doors jsonb) returns void` (`security invoker`; `p_rooms` = arreglo de `{x,y,w,h,name,room_type}`, `p_doors` = arreglo de `{x,y,side,kind}`).

- [ ] **Step 1: Test pgTAP rojo** (modelo: `supabase/tests/maps.test.sql`; mundo con GM, Ana jugadora y Bruno de afuera). Casos: (1) el GM crea mazmorra, piso, sala, puerta y pin y los lee; (2) Ana y Bruno leen 0 filas en las cinco tablas y sus insert/update/delete fallan (`42501`) o no afectan filas; (3) sala fuera de la grilla (`x + w > cols`, `x < 0`) falla (`23514`); (4) dos salas superpuestas fallan (`23P01`) y dos pegadas pasan; la misma posición en otro piso pasa; (5) puerta entre dos salas pegadas pasa; con una casilla vacía a un lado o las dos casillas en la misma sala falla (`23514`); puerta repetida en el mismo borde falla (`23505`); (6) mover una sala para que ya no toque a su vecina borra esa puerta y deja las otras; borrar una sala borra sus puertas; (7) pin con `dx >= w` falla; `dx` sin `dy` falla; achicar la sala deja el pin con `dx` y `dy` nulos; (8) `target_floor_id` con `kind <> 'stairs'` falla; escalera hacia un piso de otra mazmorra falla; borrar el piso destino deja `target_floor_id` nulo; borrar la página destino deja `target_page_id` nulo; (9) el piso 21, la sala 201, la puerta 401 y el pin 41 fallan (`23514`); (10) achicar `cols` dejando una sala afuera falla y no borra nada; (11) `replace_floor_content` como GM reemplaza salas, puertas y pines del piso y deja intactos los otros pisos; con una sala inválida dentro del lote no cambia nada (atómico); como Ana falla; (12) borrar la mazmorra borra todo en cascada; (13) `page_id` de otro mundo falla.
- [ ] **Step 2: Correr** `pnpm.cmd exec supabase test db supabase/tests/dungeons.test.sql` → FALLA.
- [ ] **Step 3: Migración.** `create extension if not exists btree_gist with schema extensions;`. Tablas con FK compuestas `(…, world_id)`, `check`s de rangos y de valores cerrados, `unique (id, world_id)` y, en `dungeon_floors`, `unique (id, dungeon_id)`. Superposición: `exclude using gist (floor_id with =, int4range(x, x + w) with &&, int4range(y, y + h) with &&)`. Disparadores (`set search_path = ''`): sala dentro de la grilla (lee `dungeon_floors`); piso que cambia `cols`/`rows` comprueba sus salas; puerta válida (dos casillas en salas distintas del mismo piso); `after insert or update or delete on dungeon_rooms` borra las puertas del piso que ya no son válidas; `after update of w, h on dungeon_rooms` pone `dx = null, dy = null` a los pines fuera de rango; pin dentro de su sala; escalera del mismo `dungeon_id`; límites por conteo (bloqueando la fila padre con `for update`). `updated_at` y `audit_row` en las cinco. RLS: una política `for all to authenticated` por tabla con `using` y `with check` = `world_id = any ((select public.my_gm_world_ids())::uuid[])`; `revoke all … from anon`. `replace_floor_content`: comprueba que el piso es de un mundo del GM (`42501` si no), `delete from dungeon_rooms where floor_id = p_floor_id` (cascada a pines; las puertas se borran explícitamente), inserta salas y después puertas; `revoke execute … from public, anon`, `grant … to authenticated`.
- [ ] **Step 4: Correr** `pnpm.cmd exec supabase migration up`, la suite pgTAP completa, `pnpm.cmd db:types` y `pnpm.cmd typecheck` → PASAN.
- [ ] **Step 5: Commit** — `feat(dungeons): tablas, reglas de geometría y permisos solo del GM`.

### Task 3: Generador con semilla

**Files:**
- Create: `src/lib/dungeons/generator.ts`, `generator.test.ts`

**Interfaces:**
- Consumes: `Rect`, `RoomType`, `DoorSide`, `rectsOverlap`, `insideGrid`, `doorIsValid` de Task 1.
- Produces: `generateFloor(input: { cols: number; rows: number; roomCount: number; seed: number }): { rooms: (Rect & { name: string; roomType: RoomType })[]; doors: { x: number; y: number; side: DoorSide; kind: "normal" }[]; placed: number }` (`placed` = salas que no son pasillo).

- [ ] **Step 1: Tests rojos.** Misma entrada → mismo resultado (igualdad profunda); semillas distintas → resultados distintos; para las semillas 1–200 con `cols: 30, rows: 20, roomCount: 8`: ninguna sala se superpone, todas dentro de la grilla, toda puerta cumple `doorIsValid`, `placed` entre 1 y 8, hay exactamente una sala `entrance` y, si `placed ≥ 2`, una `boss`; toda sala que no es pasillo es alcanzable desde `entrance` caminando por casillas ocupadas y cruzando de una sala a otra solo por una puerta o entre dos pasillos pegados; `cols: 3, rows: 3, roomCount: 30` termina y devuelve `placed ≥ 1`; `cols: 1, rows: 1` devuelve una sala 1×1 `entrance` sin puertas; respeta `MAX_ROOMS` y `MAX_DOORS`.
- [ ] **Step 2: Correr** → FALLA.
- [ ] **Step 3: Implementar.** Generador de números propio (mulberry32) sembrado con `seed`; nunca `Math.random`. Algoritmo del spec: colocar salas (hasta 40 intentos por sala, tamaño acotado a la grilla, margen de 1 casilla); ordenar por `x` del centro; para cada par consecutivo, recorrer una «L» de centro a centro marcando como pasillo las casillas libres; agrupar las casillas de pasillo en rectángulos (corridas horizontales, uniendo las de igual `x` y `w` en filas seguidas); recorrer cada camino y poner puerta en cada paso que cruza entre dos salas distintas salvo pasillo–pasillo, sin repetir bordes; nombres `Sala 1…n`.
- [ ] **Step 4: Correr** → PASA; `pnpm.cmd typecheck`.
- [ ] **Step 5: Commit** — `feat(dungeons): generador de pisos con semilla`.

### Task 4: Consultas y acciones del servidor

**Files:**
- Create: `src/server/queries/dungeons.ts`, `src/server/actions/dungeons.ts`, `src/server/actions/dungeons.test.ts`

**Interfaces:**
- Consumes: esquemas de Task 1, `generateFloor` de Task 3, tablas y `replace_floor_content` de Task 2, `getWorldContext` y `getViewAs` (como en `src/server/actions/maps.ts`).
- Produces (`queries`): `listDungeons(worldId): Promise<DungeonSummary[]>`; `getDungeon(worldId, dungeonId): Promise<{ id: string; name: string; description: string; page: { id: string; title: string } | null; floors: Floor[] } | null>`; `getFloorContent(worldId, floorId): Promise<FloorContent>` (resuelve título e ícono de las páginas destino y el nombre de los pisos destino).
- Produces (`actions`, todas `(input) => Promise<{ ok: true; id?: string } | { ok: false; error: string }>`): `createDungeon`, `updateDungeon`, `deleteDungeon`, `createFloor`, `updateFloor`, `moveFloor`, `deleteFloor`, `createRoom`, `updateRoomRect`, `updateRoom`, `deleteRoom`, `setDoor` (crea o cambia el tipo), `deleteDoor`, `savePin` (crea o edita), `deletePin`, `generateFloorContent`.

- [ ] **Step 1: Tests rojos** (mocks como en `src/server/actions/map-fog.test.ts`): cada acción rechaza a un jugador (`es.dungeons.errors.onlyGm`) y al GM en «Ver como…» (`es.dice.errors.viewAs`) sin tocar la base; `createRoom` con rectángulo inválido no llama a la base; un error `23P01` de la base se traduce a `es.dungeons.errors.overlap`, `23514` a `es.dungeons.errors.invalid`; un update que devuelve 0 filas es `{ ok: false }`; `generateFloorContent` llama a `replace_floor_content` con las salas y puertas de `generateFloor` para esa semilla y devuelve `placed`; `deleteDungeon` exige que `confirmName` coincida con el nombre.
- [ ] **Step 2: Correr** → FALLA.
- [ ] **Step 3: Implementar** siguiendo `src/server/actions/maps.ts`: validar con zod, comprobar GM y «Ver como…», escribir encadenando `.select("id")`, traducir códigos de error, `refresh()` al final. `createDungeon` crea también el primer piso («Piso 1», tamaño pedido, 20×15 por defecto). Las consultas filtran por `world_id` y dejan que RLS decida (un jugador recibe `null` o listas vacías).
- [ ] **Step 4: Correr** los tests y `pnpm.cmd typecheck` → PASAN.
- [ ] **Step 5: Commit** — `feat(dungeons): consultas y acciones del servidor`.

### Task 5: Lista, pantalla de solo lectura y menú

**Files:**
- Create: `src/app/w/[worldSlug]/mazmorras/page.tsx`, `mazmorras/[dungeonId]/page.tsx`, `src/components/dungeons/dungeon-card.tsx`, `new-dungeon-form.tsx`, `dungeon-grid.tsx`, `dungeon-grid.test.tsx`, `floor-tabs.tsx`, `room-sheet.tsx`, `room-sheet.test.tsx`, `pin-icons.tsx`
- Modify: `src/components/shell/sidebar.tsx`, `src/i18n/es.ts`

**Interfaces:**
- Consumes: consultas de Task 4; `wallSegments`, `summarizePins` de Task 1.
- Produces: `DungeonGridView({ floor, content, cell, selectedRoomId, onRoomClick? })` (SVG puro: fondo de casillas, salas con `data-room-id`, paredes, puertas con `data-door`, pines con `data-pin-id`, resumen por sala); `RoomSheetView({ room, pins, worldSlug })`; `PIN_KIND_ICONS: Record<PinKind, LucideIcon>` (`enemy`→Skull, `loot`→Gem, `trap`→TriangleAlert, `puzzle`→Puzzle, `npc`→User, `object`→Box, `note`→StickyNote, `stairs`→ArrowUpDown) y `ROOM_TYPE_ICONS`.

- [ ] **Step 1: Tests rojos.** `dungeon-grid.test.tsx`: el SVG tiene un `<rect data-room-id>` por sala con el ancho `w * cell`; una sala `deadly` lleva `fill` con `var(--wiki-danger)` y una `safe` con `var(--wiki-panel-bg)`; el nombre `<img src=x onerror=alert(1)>` aparece escapado; una puerta `secret` lleva `stroke-dasharray`; un pin con posición se dibuja en `(room.x + dx + 0.5) * cell`; un pin sin posición no se dibuja en la grilla pero cuenta en el resumen. `room-sheet.test.tsx`: muestra los campos fijos con sus etiquetas, el texto para leer en voz alta, la lista de pines agrupada por tipo con el total, y el enlace `a[data-mention-id]` de un pin con página.
- [ ] **Step 2: Correr** → FALLA.
- [ ] **Step 3: Implementar.** Páginas de servidor: si `myRole !== "gm"` o la mazmorra no existe → `notFound()`. `?piso=<id>` elige el piso (por defecto el primero). `floor-tabs` como enlaces. El contenedor de la grilla tiene desplazamiento y botones − / + que cambian `cell` entre 16 y 48 (por defecto 28). Tocar una sala la selecciona y abre `RoomSheet` en un panel lateral (abajo en pantallas chicas). Una escalera con destino es un enlace a `?piso=<destino>`. La entrada «Mazmorras» del menú solo aparece para el GM.
- [ ] **Step 4: Correr** los tests, `pnpm.cmd typecheck` y `pnpm.cmd lint` → PASAN. Comprobar en el navegador con una mazmorra creada desde el formulario.
- [ ] **Step 5: Commit** — `feat(dungeons): lista, pantalla y ficha de sala`.

### Task 6: Modo edición — salas y pisos

**Files:**
- Create: `src/lib/dungeons/editor.ts`, `editor.test.ts`, `src/components/dungeons/dungeon-screen.tsx`, `tool-bar.tsx`, `room-form.tsx`, `floor-settings.tsx`, `dungeon-settings.tsx`
- Modify: `src/components/dungeons/dungeon-grid.tsx`, `floor-tabs.tsx`, `mazmorras/[dungeonId]/page.tsx`

**Interfaces:**
- Consumes: acciones de Task 4; `normalizeRect`, `rectsOverlap`, `insideGrid` de Task 1.
- Produces (`editor.ts`): `type Tool = "select" | "room" | "corridor" | "door" | "pin" | "erase"`; `cellFromPoint(px: number, py: number, cell: number): { x: number; y: number }`; `dragToRect(start, current, cols, rows): Rect` (recortado a la grilla); `moveRect(room: Rect, delta: { x: number; y: number }, cols: number, rows: number): Rect` (sin salirse); `resizeRect(room: Rect, corner: { x: number; y: number }): Rect` (mínimo 1×1); `canPlace(candidate: Rect, others: Rect[], cols: number, rows: number): boolean`.

- [ ] **Step 1: Tests rojos** de `editor.ts`: `cellFromPoint(57, 29, 28)` → `{x:2,y:1}`; `dragToRect` con el arrastre saliendo de la grilla queda recortado; `moveRect` no pasa de los bordes; `resizeRect` nunca da `w` o `h` menores que 1; `canPlace` false al superponerse o salirse y true al quedar pegada.
- [ ] **Step 2: Correr** → FALLA.
- [ ] **Step 3: Implementar.** `DungeonScreen` (cliente) guarda herramienta, selección y arrastre en curso; botón «Editar»/«Listo» visible solo en ≥ `md` (`useMediaQuery` de mapas). Eventos de puntero sobre el SVG (`setPointerCapture`): con *Sala*/*Pasillo* se dibuja un rectángulo fantasma (rojo si `canPlace` es false) y al soltar se llama `createRoom`; con *Seleccionar*, arrastrar una sala la mueve y la manija de la esquina inferior derecha la redimensiona (`updateRoomRect`); con *Borrar*, tocar una sala la borra (confirmación si tiene pines). Mientras la acción responde se muestra la posición nueva (estado optimista); si falla, vuelve atrás y muestra el error. `room-form` edita los campos fijos (guardado al salir de cada campo). `floor-settings`: agregar, renombrar, tamaño, subir/bajar, borrar piso. `dungeon-settings`: nombre, descripción, página asociada (reutilizar `page-search` de mapas) y borrar escribiendo el nombre.
- [ ] **Step 4: Correr** tests, typecheck y lint; probar los gestos en el navegador.
- [ ] **Step 5: Commit** — `feat(dungeons): edición de salas, pasillos y pisos`.

### Task 7: Modo edición — puertas y pines

**Files:**
- Create: `src/components/dungeons/pin-form.tsx`, `pin-form.test.tsx`, `door-menu.tsx`
- Modify: `src/components/dungeons/dungeon-screen.tsx`, `dungeon-grid.tsx`, `room-sheet.tsx`

**Interfaces:**
- Consumes: `nearestEdge`, `doorIsValid`, `roomAt` de Task 1; `setDoor`, `deleteDoor`, `savePin`, `deletePin` de Task 4.
- Produces: `PinFormView({ pin, floors, onSubmit, onDelete })`.

- [ ] **Step 1: Tests rojos** `pin-form.test.tsx`: el formulario muestra los 8 tipos; el campo «Piso destino» solo aparece con `stairs`; la cantidad tiene `min=1` y `max=999`; un pin existente trae sus valores.
- [ ] **Step 2: Correr** → FALLA.
- [ ] **Step 3: Implementar.** Herramienta *Puerta*: al mover el puntero se resalta el borde más cercano si `doorIsValid`; tocar lo crea como `normal`; tocar una puerta existente abre `door-menu` (normal, con llave, secreta, borrar). Herramienta *Pin*: tocar una casilla dentro de una sala abre `pin-form` con `dx`, `dy` de esa casilla; en la ficha, «Agregar sin lugar fijo». Tocar un pin en modo edición lo abre para editar; con *Borrar* lo borra. El destino de página usa el buscador de páginas del mundo.
- [ ] **Step 4: Correr** tests, typecheck y lint; probar en el navegador.
- [ ] **Step 5: Commit** — `feat(dungeons): puertas y pines`.

### Task 8: Generar piso

**Files:**
- Create: `src/components/dungeons/generate-dialog.tsx`, `generate-dialog.test.tsx`
- Modify: `src/components/dungeons/dungeon-screen.tsx`

**Interfaces:**
- Consumes: `generateFloorContent` de Task 4.

- [ ] **Step 1: Test rojo:** la vista del diálogo muestra cantidad de salas (3–30), semilla, botón «al azar» y el aviso de que reemplaza el contenido del piso; si el piso está vacío, el aviso no aparece.
- [ ] **Step 2: Correr** → FALLA.
- [ ] **Step 3: Implementar** el diálogo (solo en modo edición); tras generar muestra «Se colocaron N salas» y recuerda la semilla usada.
- [ ] **Step 4: Correr** tests y typecheck; probar en el navegador con dos semillas.
- [ ] **Step 5: Commit** — `feat(dungeons): generar piso con semilla`.

### Task 9: Bloque «Mazmorra»

**Files:**
- Create: `supabase/migrations/20261123120100_dungeon_embed_gm_only.sql`, `supabase/tests/dungeon_embed_blocks.test.sql`, `src/components/dungeons/dungeon-embed.tsx`, `dungeon-embed.test.tsx`
- Modify: `src/lib/blocks/schema.ts`, `schema.test.ts`, `catalog.ts`, `src/components/editor/block-view.tsx`, `block-editor.tsx`, `src/server/actions/dungeons.ts`, `src/lib/database.types.ts`

**Interfaces:**
- Consumes: la función vigente del disparador de bloques solo del GM (`20261120120100_image_blocks_gm_only.sql`; copiar su cuerpo entero y sumar el tipo).
- Produces: bloque `dungeon_embed` con contenido `{ dungeon_id?: uuid }`; acción `loadDungeonEmbed(worldSlug, dungeonId): Promise<{ name: string; floor: Floor; content: FloorContent } | null>`.

- [ ] **Step 1: Tests rojos.** pgTAP (modelo `supabase/tests/map_embed_blocks.test.sql`): el GM inserta un bloque `dungeon_embed`; Ana no puede insertarlo ni cambiarle el `dungeon_id` en una página suya; sí puede un update que no cambia `dungeon_id`; el restore idéntico pasa. Vitest: el esquema acepta `{dungeon_id: uuid}` y `{}` y rechaza `{dungeon_id: "x"}`; la vista del bloque sin datos muestra «Mazmorra no disponible» y con datos el SVG y el enlace «Abrir mazmorra».
- [ ] **Step 2: Correr** → FALLAN.
- [ ] **Step 3: Implementar** migración, esquema, catálogo (`keywords: ["mazmorra","dungeon","salas"]`, oculto para jugadores como «Mapa»), vista (carga por acción como `map-embed.tsx`, alto fijo 360 px, primer piso, solo lectura) y selector de mazmorra en el editor.
- [ ] **Step 4: Correr** `supabase migration up`, pgTAP completa, `db:types`, Vitest y typecheck → PASAN.
- [ ] **Step 5: Commit** — `feat(dungeons): bloque Mazmorra`.

### Task 10: Seed, e2e, canario y documentación

**Files:**
- Create: `e2e/dungeons.spec.ts`, `docs/guias/mazmorras-1-editor.md`
- Modify: `supabase/seed.sql`, `e2e/canary.spec.ts`, `docs/ROADMAP.md`, `docs/DATA_MODEL.md`, `docs/PERMISSIONS.md`, `docs/DESIGN.md`, `docs/STRUCTURE.md`, `docs/QUESTIONS.md`

- [ ] **Step 1: Seed.** Una mazmorra «Cripta de prueba» con dos pisos, cuatro salas, un pasillo, dos puertas y pines; y una mazmorra canario con ids fijos (`e1d00000-0000-4000-8000-000000000d90…`) cuyo nombre, nombre de sala, `gm_notes` y etiqueta de pin contienen `CANARIO-mazmorra`.
- [ ] **Step 2: e2e rojo** (`e2e/dungeons.spec.ts`, helpers de `e2e/maps.spec.ts`): (a) el GM crea una mazmorra, activa «Editar», arrastra dos salas pegadas, pone una puerta en el borde común, agrega un pin de enemigo con cantidad 3 enlazado a una página, toca la sala y ve en la ficha «Enemigo» con total 3; (b) agrega un piso y una escalera que lleva a él; al tocarla cambia de piso; (c) genera con semilla 42 y 6 salas: aparecen salas y el aviso con la cantidad; repetir con la misma semilla deja la misma cantidad de `[data-room-id]`; (d) arrastrar una sala sobre otra la devuelve a su lugar con el aviso de superposición; (e) Ana no tiene «Mazmorras» en el menú y `/w/eldoria/mazmorras` y la dirección de la mazmorra dan 404; (f) el bloque «Mazmorra» en una página del GM muestra la grilla, y Ana en esa página (revelada) lee «Mazmorra no disponible».
- [ ] **Step 3: Canario.** El recorrido de Ana y Bruno incluye `/w/eldoria/mazmorras` y la dirección de la mazmorra canario; ninguna respuesta contiene `CANARIO-mazmorra`.
- [ ] **Step 4: Correr** `pnpm.cmd exec playwright test e2e/dungeons.spec.ts e2e/canary.spec.ts` → PASAN (el CI sobre base limpia es la referencia).
- [ ] **Step 5: Documentación:** guía con «Qué hay», «Decisiones», «Qué probar a mano (escritorio y móvil, con cómo debería funcionar)», «Pruebas» y «Lo que queda para más adelante»; ROADMAP (sección «Mazmorras», etapa 1 hecha, etapas 2 y 3 pendientes); DATA_MODEL, PERMISSIONS, DESIGN, STRUCTURE y QUESTIONS.
- [ ] **Step 6: Commit** — `test(dungeons): e2e y canario` y `docs(dungeons): guía y documentación de la etapa 1`.

## Cierre

Revisión final de toda la rama por un revisor fresco (Sonnet), arreglos con prueba que falle antes, PR, CI verde, `supabase db push` antes del merge, merge, y memoria del proyecto.
