# F9a — Editor de imágenes: plan de implementación

Estado: implementada (PR 54, 2026-11-12). Guía: `docs/guias/F9a-editor-imagenes.md`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que el GM abra la imagen de un bloque o de un mapa (base o capa) en una pantalla de edición con Konva, dibuje y aplique filtros, y que «Aplicar» cree una imagen WebP nueva que reemplace a la anterior, guardando las ediciones para seguir editando.

**Architecture:** Una tabla `image_edits` solo del GM (resultado → original + anotaciones + filtros). Las piezas puras (esquema de formas y filtros, historial, geometría, tinte, destino, tamaños) viven en `src/lib/image-edit/` y se prueban con Vitest. El escenario Konva (en pantalla y fuera de pantalla para exportar) se construye desde los mismos descriptores de formas. El archivo nuevo sube directo a Storage con el mecanismo de la 8b (generalizado con `kind`), y una acción del servidor registra la edición y cambia el apuntador (bloque, base de mapa o capa). Un disparador cierra el hueco de los bloques de imagen.

**Tech Stack:** Next.js 16.4 (Cache Components), React 19.3, `konva@10.x` + `react-konva@19.3.2`, Zustand (ya instalado), Supabase (RLS + pgTAP + Storage), Zod, Vitest (`renderToStaticMarkup`, sin DOM), Playwright, pnpm (`pnpm.cmd` en Windows).

**Spec:** `docs/superpowers/specs/2026-11-12-f9a-editor-imagenes-design.md`

**Antes de escribir código de Next:** leer `node_modules/next/dist/docs/01-app/` (`next/dynamic` con `ssr: false` dentro de un Client Component; Route/Page con `params` y `searchParams` asíncronos) — AGENTS.md. Modelos del repo a imitar: `supabase/migrations/20261119120000_maps.sql` (tablas, RLS GM, permisos por columna), `20261119120200_map_embed_gm_only.sql` (disparador de bloques), `src/server/storage/map-images.ts` + `src/components/maps/use-map-upload.ts` (subida directa), `src/server/actions/maps.ts` (`settle`, `.select("id")`), `src/components/maps/map-canvas.tsx` (widget imperativo que se remonta con `key`).

## Global Constraints

- Tope de edición: **`MAX_EDIT_SIDE = 4096`** px de lado (ancho y alto). Más grande → «demasiado grande para el editor», no se abre.
- Formas: máximo **`MAX_SHAPES = 400`** por imagen; `pencil.points` ≤ **2 000** números (pares x,y); `line`/`arrow.points` = 4 números; `text` ≤ **200** caracteres, `fontSize` 8–200; `strokeWidth` 1–**40**; `color` = `#rrggbb` (minúsculas). Coordenadas finitas, recortadas a `[0,width]×[0,height]` al guardar.
- Filtros (rangos): `brightness` −1…1, `contrast` −100…100, `saturation` −1…1, `hue` −180…180, `sepia` boolean, `grayscale` boolean, `pixelate` 0 (apagado) o 2…40, `posterize` 0 (apagado) o 2…32, `tint` `null` o `{ color: '#rrggbb', amount: 0…1 }`. Orden de aplicación: brillo, contraste, saturación+tono, sepia, blanco y negro, pixelado, posterizado, tinte.
- `image_edits.annotations` ≤ 400 elementos y < 262 144 bytes; `filters` objeto < 4 096 bytes.
- Exportación: WebP, **mismo ancho y alto** que la imagen de origen, calidad inicial 0,9 bajando de a 0,1 hasta ≤ 10 MB (reutiliza `nextQuality`/`sizeVerdict` de `src/lib/maps/upload.ts`; rechaza > 30 MB); miniatura de 480 px (`THUMB_SIDE`) calidad 0,8. Un asset nuevo = id nuevo, nunca se pisa uno.
- Historial deshacer/rehacer: máximo **50** pasos.
- Solo el GM del mundo edita (ruta del editor: `notFound()` para el resto). Solo escritorio: debajo de `md` se muestra «El editor es para escritorio».
- `volver` solo acepta rutas relativas del mismo mundo (`/w/<slug>/…`, sin `//`, sin `\`, sin esquema).
- Textos en `src/i18n/es.ts` (sección `imageEditor`). Tokens del tema (`bg-wiki-*`, `rounded-wiki`, `wiki-surface`, `wiki-shadow`); todo texto del GM que se dibuje se trata como texto (Konva `Text`), nunca como HTML.
- NUNCA commitear `supabase/config.toml`; `git add` siempre por archivo. Salidas largas a archivo y leer la cola. Archivos grandes: herramienta Write (el heredoc de Bash falla con ciertos contenidos). Comandos: `pnpm.cmd`; pgTAP: `pnpm.cmd db:test`; migraciones nuevas a la base local: `supabase migration up`; SQL local: `docker exec -i supabase_db_wiki-rol psql -U postgres`.

## Review Focus

- Imagen más grande que el tope (o sin `width`/`height` conocidos): el botón avisa y la ruta del editor no la abre (Tasks 4, 8, 10).
- Forma mal formada del cliente (coordenadas `NaN`/infinitas, más de 400 formas, pincel con 10 000 puntos, color no hex, texto de 5 000 letras): el servidor la rechaza con mensaje claro, sin guardar nada (Tasks 1, 8).
- «Aplicar» dos veces seguidas o con la imagen del bloque ya cambiada por otra edición: no pisa en silencio (el destino debe seguir apuntando a la imagen abierta) (Task 8).
- Un jugador (o cualquiera que no sea GM) llamando a las acciones, abriendo la ruta o insertando/cambiando un bloque `image` por SQL: la base y el servidor lo rechazan (Tasks 5, 6, 8, 11).
- Imagen con transparencia (capa de mapa): el archivo exportado conserva el canal alfa y las mismas dimensiones; los pines no se mueven (Tasks 9, 12).
- Salir del editor con cambios sin aplicar, o volver al editor tras navegar (Activity oculta pantallas): aviso de salida, y el escenario Konva se remonta sin quedar vacío (Task 10).
- Texto con `<img onerror=…>` en una etiqueta: se dibuja como texto, no como HTML (Task 9).
- Anotación con texto oculto del GM: nunca llega a un jugador (`image_edits` solo GM; canario) (Tasks 5, 12).

---

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `src/lib/image-edit/schema.ts` | Zod y tipos de formas, filtros y documento; topes; `parseDoc` (recorta coordenadas) |
| `src/lib/image-edit/shapes.ts` | Descriptores Konva de cada forma (`shapeNode`), `simplifyPoints`, `shapeHit` (borrador), `toImagePoint` |
| `src/lib/image-edit/history.ts` | Historial deshacer/rehacer puro (tope 50) |
| `src/lib/image-edit/filters.ts` | `filterPlan`, `tintPixels` (pura), `posterizeLevels` |
| `src/lib/image-edit/export.ts` | `canEdit`, `exportSize`, `encodeWithinBudget`, `fitScale` |
| `src/lib/image-edit/targets.ts` | `EditTarget`, `parseTarget`, `formatTarget`, `safeReturnPath`, `editorHref` |
| `src/lib/image-edit/pending.ts` | Mensaje en memoria «este bloque ya tiene imagen nueva» (Zustand) |
| `supabase/migrations/20261120120000_image_edits.sql` | Tabla `image_edits`, RLS GM, topes, disparadores |
| `supabase/migrations/20261120120100_image_blocks_gm_only.sql` | `blocks_audio_gm_only` suma el tipo `image` |
| `src/server/storage/map-images.ts`, `src/server/actions/map-images.ts` | Se generalizan con `kind: 'image' \| 'map'` |
| `src/server/queries/image-edit.ts` | `loadImageEditor` (permiso GM, destino, original, ediciones) |
| `src/server/actions/image-edit.ts` | `applyImageEdit`, `revertImageEdit` |
| `src/server/actions/maps.ts` | `updateLayer` admite `assetId` |
| `src/components/image-editor/` | `editor-screen.tsx`, `editor-stage.tsx`, `toolbar.tsx`, `filter-panel.tsx`, `use-image-apply.ts`, `export-stage.ts` |
| `src/app/w/[worldSlug]/imagen/[assetId]/editar/page.tsx` | Pantalla del editor |
| `src/components/editor/image-block.tsx`, `block-editor.tsx`, `src/components/maps/map-settings.tsx`, `layer-editor.tsx` | Botones «Editar imagen» / «Volver a la original» |

---

### Task 1: Esquema de formas y filtros

**Files:**
- Create: `src/lib/image-edit/schema.ts`
- Test: `src/lib/image-edit/schema.test.ts`

**Interfaces:**
- Produces (todo exportado desde `schema.ts`):
  - constantes `MAX_EDIT_SIDE = 4096`, `MAX_SHAPES = 400`, `MAX_PENCIL_NUMBERS = 2000`, `MAX_TEXT = 200`, `MAX_STROKE = 40`;
  - tipos `Shape` (unión discriminada por `type`: `pencil | line | arrow | rect | ellipse | text`; todas con `id: string` (uuid) y `color`; las de trazo con `strokeWidth`), `Filters`, `EditorDoc = { annotations: Shape[]; filters: Filters }`;
  - `DEFAULT_FILTERS: Filters` (todo apagado/0, `tint: null`);
  - `parseDoc(input: unknown, size: { width: number; height: number }): { ok: true; doc: EditorDoc } | { ok: false }` — valida con Zod y **recorta** cada coordenada a la imagen.

- [ ] **Step 1: Escribir el test que falla** (`schema.test.ts`): casos — (a) un documento válido con una forma de cada tipo pasa; (b) 401 formas → `ok:false`; (c) `pencil` con 2 002 números → `ok:false`; (d) `line` con 6 números → `ok:false`; (e) `color: "red"` y `"#FFF"` → `ok:false`; (f) texto de 201 letras → `ok:false`; (g) `x: NaN` / `Infinity` → `ok:false`; (h) `strokeWidth: 41` → `ok:false`; (i) filtros fuera de rango (`brightness: 2`, `pixelate: 1`, `posterize: 33`, `tint.amount: 1.1`) → `ok:false`; (j) coordenadas `x: -50`, `x: 99999` en una imagen 800×600 salen recortadas a 0 y 800; (k) `parseDoc(undefined, …)` → `ok:false`; (l) `DEFAULT_FILTERS` pasa su propio esquema.
- [ ] **Step 2:** `pnpm.cmd vitest run src/lib/image-edit/schema.test.ts` → FAIL (módulo no existe).
- [ ] **Step 3: Implementar** `schema.ts` con Zod (el repo ya usa `z.uuid()`, ver `src/lib/blocks/schema.ts`). Los recortes se hacen después de validar, mapeando cada forma por tipo.
- [ ] **Step 4:** el mismo comando → PASS.
- [ ] **Step 5: Commit** — `git add src/lib/image-edit/schema.ts src/lib/image-edit/schema.test.ts && git commit -m "feat(image-edit): esquema de formas y filtros"`.

---

### Task 2: Historial deshacer/rehacer

**Files:**
- Create: `src/lib/image-edit/history.ts`
- Test: `src/lib/image-edit/history.test.ts`

**Interfaces:**
- Consumes: `EditorDoc` (Task 1).
- Produces: `type History = { past: EditorDoc[]; present: EditorDoc; future: EditorDoc[] }`; `HISTORY_LIMIT = 50`; funciones puras `createHistory(doc: EditorDoc): History`, `commit(history: History, next: EditorDoc): History` (empuja `present` a `past`, vacía `future`, recorta `past` a 50), `undo(history): History`, `redo(history): History`, `canUndo(history): boolean`, `canRedo(history): boolean`.

- [ ] **Step 1: Test que falla:** `commit` guarda el pasado; `undo` luego `redo` vuelve al mismo `present`; `commit` tras `undo` vacía `future`; con 60 `commit` seguidos `past.length === 50` y se pierden los más viejos; `undo` en historial vacío devuelve el mismo objeto; `commit` con un documento idéntico por referencia no crece `past`.
- [ ] **Step 2:** `pnpm.cmd vitest run src/lib/image-edit/history.test.ts` → FAIL.
- [ ] **Step 3: Implementar** `history.ts` (sin Zustand: lo envuelve el componente).
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** — `feat(image-edit): historial deshacer y rehacer`.

---

### Task 3: Filtros (plan, tinte puro y posterizado)

**Files:**
- Create: `src/lib/image-edit/filters.ts`
- Test: `src/lib/image-edit/filters.test.ts`

**Interfaces:**
- Consumes: `Filters`, `DEFAULT_FILTERS` (Task 1).
- Produces: `type FilterStep = { name: 'brighten' | 'contrast' | 'hsl' | 'sepia' | 'grayscale' | 'pixelate' | 'posterize' | 'tint'; params: Record<string, number | string> }`; `filterPlan(filters: Filters): FilterStep[]` (solo los activos, en el **orden fijo** de las Global Constraints; `hsl` junta `saturation` y `hue`); `isIdentity(filters: Filters): boolean`; `tintPixels(data: Uint8ClampedArray, color: string, amount: number): void` (mezcla en sitio cada píxel RGB hacia `color` con `amount` 0…1, **conserva el alfa**); `posterizeLevels(steps: number): number` (convierte «2…32 pasos» en el valor 0…1 que espera `Konva.Filters.Posterize`; **leer** `node_modules/konva/lib/filters/Posterize.js` para confirmar la fórmula antes de fijarla en el test).

- [ ] **Step 1: Test que falla:** `filterPlan(DEFAULT_FILTERS)` = `[]` e `isIdentity` true; con brillo 0,3 y sepia sale `[brighten, sepia]` en ese orden; saturación y tono juntos dan un único `hsl`; `pixelate: 0` y `posterize: 0` no generan paso; el orden con *todos* activos es el de la constraint; `tintPixels` sobre `[255,0,0,200]` con `#0000ff` y amount 1 → `[0,0,255,200]`, con amount 0 no cambia nada, con 0,5 da `[128,0,128,200]`; `posterizeLevels` es monótono creciente y `posterizeLevels(2)` < `posterizeLevels(32)`.
- [ ] **Step 2:** `pnpm.cmd vitest run src/lib/image-edit/filters.test.ts` → FAIL.
- [ ] **Step 3: Implementar** `filters.ts` (sin importar Konva: son datos y una función sobre un arreglo).
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** — `feat(image-edit): plan de filtros y tinte`.

---

### Task 4: Geometría, exportación, destinos y mensaje pendiente

**Files:**
- Create: `src/lib/image-edit/shapes.ts`, `export.ts`, `targets.ts`, `pending.ts`
- Test: `shapes.test.ts`, `export.test.ts`, `targets.test.ts`, `pending.test.ts` (misma carpeta)

**Interfaces:**
- Consumes: `Shape`, `MAX_EDIT_SIDE`, `MAX_PENCIL_NUMBERS` (Task 1); `nextQuality`, `sizeVerdict` de `@/lib/maps/upload`; `THUMB_SIDE` de `@/lib/maps/limits`.
- Produces:
  - `shapes.ts`: `shapeNode(shape: Shape): { component: 'Line' | 'Arrow' | 'Rect' | 'Ellipse' | 'Text'; props: Record<string, unknown> }` (descriptor puro que usan el escenario en pantalla y el de exportación; `pencil` = `Line` con `tension: 0.4`, `lineCap/lineJoin: 'round'`; los grosores están en píxeles de la imagen, así que el trazo escala con el zoom y el archivo exportado coincide con lo que se ve); `simplifyPoints(points: number[], tolerance: number): number[]` (Ramer–Douglas–Peucker); `fitPencil(points: number[]): number[]` (sube la tolerancia hasta que entran ≤ `MAX_PENCIL_NUMBERS`); `shapeHit(shape: Shape, x: number, y: number, radius: number): boolean` (¿el borrador en (x,y) con ese radio toca la forma? segmentos para línea/flecha/pincel, borde o interior de rect/elipse, caja para texto); `toImagePoint(pointer: {x:number;y:number}, scale: number, offset: {x:number;y:number}): {x:number;y:number}`.
  - `export.ts`: `canEdit(width: number | null, height: number | null): boolean` (ambos enteros > 0 y ≤ 4096); `exportSize(source: {width:number;height:number}): {width:number;height:number}` (idéntico al origen); `thumbSize(source): {width;height}` (lado mayor 480, sin agrandar); `encodeWithinBudget(encode: (quality: number) => Promise<Blob>): Promise<{ ok: true; blob: Blob; warn: boolean } | { ok: false }>`; `fitScale(container: {width:number;height:number}, image: {width:number;height:number}): number` (nunca > 1).
  - `targets.ts`: `type EditTarget = { kind: 'bloque'; id: string; pageId: string } | { kind: 'mapa'; id: string } | { kind: 'capa'; id: string }`; `parseTarget(para: string | undefined, pagina: string | undefined): EditTarget | null` (UUIDs válidos); `targetQuery(target: EditTarget): string` (`para=bloque:<id>&pagina=<pageId>` / `para=mapa:<id>`); `safeReturnPath(raw: string | undefined, worldSlug: string): string` (por defecto `/w/<slug>`); `editorHref(worldSlug: string, assetId: string, target: EditTarget, returnTo: string): string`.
  - `pending.ts`: store Zustand `useAppliedImages` con `applied: Record<string /*blockId*/, { assetId: string; url: string; thumbUrl: string; width: number; height: number }>`, `publish(blockId, info)`, `take(blockIds: string[]): Record<string, …>` (devuelve y borra las coincidencias).

- [ ] **Step 1: Tests que fallan:** `shapes` — `shapeNode` de cada tipo trae la componente y las props esperadas (color, ancho, puntos); `simplifyPoints` de una recta con 100 puntos intermedios deja 4 números; `fitPencil` de 5 000 puntos aleatorios devuelve ≤ 2 000 números y conserva el primero y el último punto; `shapeHit`: un punto sobre una línea con radio 4 → true, a 30 px → false; dentro del borde de un rect → true, lejos → false; `toImagePoint` con escala 0,5 y offset (10,20) invierte bien. `export` — `canEdit(4096,4096)` true, `canEdit(4097,100)` false, `canEdit(null,100)` false, `canEdit(0,5)` false; `exportSize` igual al origen; `thumbSize({4000,2000})` = `{480,240}` y `thumbSize({300,200})` sin agrandar; `encodeWithinBudget` con un `encode` falso que devuelve 12 MB a 0,9 y 8 MB a 0,8 pide esas dos calidades y devuelve `ok`; si nunca baja de 30 MB → `ok:false`; entre 10 y 30 MB al llegar a la calidad mínima → `ok` con `warn`; `fitScale` no pasa de 1. `targets` — `parseTarget("bloque:<uuid>", "<uuid>")` ok, sin `pagina` → null, `"mapa:no-uuid"` → null, `"otra:…"` → null; `safeReturnPath("//evil.com", "eldoria")`, `"https://x"`, `"/w/otro/…"`, `"/w/eldoria/../x"` y `"\\x"` → `/w/eldoria`; `"/w/eldoria/p/<uuid>"` se acepta tal cual; `editorHref` produce `/w/eldoria/imagen/<id>/editar?para=…&volver=<encoded>`. `pending` — `publish` luego `take(["a"])` devuelve y borra, un segundo `take` devuelve `{}`.
- [ ] **Step 2:** `pnpm.cmd vitest run src/lib/image-edit` → FAIL.
- [ ] **Step 3: Implementar** los cuatro archivos.
- [ ] **Step 4:** → PASS (toda la carpeta).
- [ ] **Step 5: Commit** — `feat(image-edit): geometría, exportación, destinos y mensaje pendiente`.

---

### Task 5: Migración `image_edits` + pgTAP

**Files:**
- Create: `supabase/migrations/20261120120000_image_edits.sql`, `supabase/tests/image_edits.test.sql`
- Modify: `src/lib/database.types.ts` (regenerar con `pnpm.cmd db:types`)

**Interfaces:**
- Produces: tabla `public.image_edits` — `asset_id uuid pk`, `world_id uuid not null`, `source_asset_id uuid not null`, `annotations jsonb not null default '[]'`, `filters jsonb not null default '{}'`, `width int not null`, `height int not null`, `created_by uuid default auth.uid()`, `created_at timestamptz default now()`; claves foráneas compuestas `(asset_id, world_id)` y `(source_asset_id, world_id)` a `assets (id, world_id)` (la primera `on delete cascade`); checks: `source_asset_id <> asset_id`, `annotations` es arreglo de ≤ 400 con `octet_length(annotations::text) < 262144`, `filters` es objeto con `octet_length < 4096`, `width/height between 1 and 4096`. Disparador `before insert`: la `source` **no** puede ser ella misma una fila de `image_edits` (siempre la raíz) y `width/height` coinciden con los de `assets` del `asset_id`. RLS: select/insert/update/delete **solo** si `world_id = any ((select public.my_gm_world_ids())::uuid[])`; `revoke all … from anon, authenticated` y `grant select/insert/delete` (sin update); auditoría igual que `maps`.

- [ ] **Step 1: Test pgTAP que falla** (`image_edits.test.sql`, mismo estilo de `map_embed_blocks.test.sql`: `as_gm()`, `as_ana()`): el GM inserta una fila y la lee; un jugador no lee (0 filas) ni inserta (`42501`); no se puede apuntar a un asset de otro mundo (error de FK); `source = asset` falla; `source` que ya es resultado de otra edición falla; anotaciones con 401 elementos, `annotations` que no es arreglo y `filters` que no es objeto fallan; `width` distinto al del asset falla; borrar el asset borra la fila; un jugador no puede borrarla. Un plan de ≈ 12 pruebas.
- [ ] **Step 2:** `supabase migration up` sin el archivo no aplica nada; correr `pnpm.cmd db:test` → FAIL (tabla inexistente).
- [ ] **Step 3: Escribir la migración** con las tablas, checks, disparador, RLS y permisos descritos.
- [ ] **Step 4:** `supabase migration up`, `pnpm.cmd db:test` → todo PASS; `pnpm.cmd db:types` y revisar que `database.types.ts` solo cambia por `image_edits`.
- [ ] **Step 5: Commit** — `git add supabase/migrations/20261120120000_image_edits.sql supabase/tests/image_edits.test.sql src/lib/database.types.ts && git commit -m "feat(image-edit): tabla image_edits solo del GM"`.

---

### Task 6: Bloques de imagen solo del GM (hueco de F8)

**Files:**
- Create: `supabase/migrations/20261120120100_image_blocks_gm_only.sql`, `supabase/tests/image_blocks_gm_only.test.sql`

**Interfaces:**
- Consumes: `public.blocks_audio_gm_only()` (ya puesta como disparador en `public.blocks`; ver `20261119120200_map_embed_gm_only.sql`).
- Produces: la misma función con el tipo `image` en la lista `('audio', 'map_embed', 'image')` y el mensaje «solo el GM puede poner audios, mapas e imágenes» (errcode `42501`, `auth.uid()` nulo = servidor permitido).

- [ ] **Step 1: Test pgTAP que falla** (copiar la estructura de `map_embed_blocks.test.sql`): Ana no inserta un bloque `image`; no convierte un `paragraph` en `image`; no cambia el `content` de un `image` existente; el GM sí inserta y cambia; el servidor (sin `auth.uid()`) sí. ≈ 6 pruebas.
- [ ] **Step 2:** `pnpm.cmd db:test` → FAIL (Ana puede insertar).
- [ ] **Step 3: Escribir la migración** (`create or replace function`).
- [ ] **Step 4:** `supabase migration up`; `pnpm.cmd db:test` → PASS (incluye los tests de audio y de `map_embed`, que no deben romperse).
- [ ] **Step 5: Verificar compatibilidad:** `grep -rn "type: \"image\"\|'image'" src/server supabase/seed.sql` y confirmar que ningún flujo de jugadores crea bloques `image` (los diarios y notas no los ofrecen: `PLAYER_HIDDEN_TYPES` en `block-editor.tsx`). Anotar en el commit si hubo algo.
- [ ] **Step 6: Commit** — `fix(blocks): solo el GM pone bloques de imagen`.

---

### Task 7: Generalizar la subida de imágenes con `kind`

**Files:**
- Modify: `src/server/storage/map-images.ts`, `src/server/actions/map-images.ts`, `src/components/maps/use-map-upload.ts` (solo si hace falta pasar `kind`)
- Test: `src/server/storage/map-images.test.ts` (ampliar)

**Interfaces:**
- Consumes: lo existente (`createMapImageUpload`, `finalizeMapImage`, `requestMapImageUpload`, `confirmMapImage`).
- Produces: `finalizeMapImage` y `confirmMapImage` aceptan `kind?: 'image' | 'map'` (por defecto `'map'`, así las llamadas actuales no cambian) y registran el asset con ese `kind`. `validSide` pasa a usar un tope de lado que cubre ambos casos (el de mapas, 8 000). Sin otros cambios de comportamiento.

- [ ] **Step 1: Test que falla:** con el mock de Supabase del test existente, `finalizeMapImage({ …, kind: 'image' })` inserta en `assets` con `kind: 'image'`; sin `kind` sigue insertando `'map'`; un `kind` raro (`'audio'`) → `{ error }` sin insertar.
- [ ] **Step 2:** `pnpm.cmd vitest run src/server/storage/map-images.test.ts` → FAIL.
- [ ] **Step 3: Implementar** el parámetro (validado contra la lista `['image','map']`) y pasarlo desde la acción.
- [ ] **Step 4:** → PASS junto con el resto de `src/server` y `src/components/maps` (`pnpm.cmd vitest run src/server src/components/maps`).
- [ ] **Step 5: Commit** — `refactor(storage): la subida directa de imágenes admite kind`.

---

### Task 8: Servidor — cargar el editor, aplicar y volver a la original

**Files:**
- Create: `src/server/queries/image-edit.ts`, `src/server/actions/image-edit.ts`
- Modify: `src/server/actions/maps.ts` (`updateLayer` admite `assetId`), `src/i18n/es.ts` (sección `imageEditor.errors`)
- Test: `src/server/queries/image-edit.test.ts`, `src/server/actions/image-edit.test.ts`, `src/server/actions/maps.test.ts` (ampliar)

**Interfaces:**
- Consumes: `EditTarget`/`parseTarget` (Task 4), `parseDoc`/`EditorDoc`/`MAX_EDIT_SIDE` (Task 1), `getImageUrls` de `@/server/queries/assets`, `getWorldContext` de `@/server/queries/worlds` (devuelve el mundo y el rol; **leer su forma** antes de usarlo), `confirmMapImage` (Task 7).
- Produces:
  - `loadImageEditor(worldSlug: string, assetId: string, target: EditTarget): Promise<{ status: 'not_found' } | { status: 'too_big' } | { status: 'ok'; data: EditorData }>`, con `EditorData = { worldId: string; currentAssetId: string; sourceAssetId: string; sourceUrl: string; width: number; height: number; doc: EditorDoc; edited: boolean; kind: 'image' | 'map' }`. `not_found` si no es GM del mundo, si el destino no existe o **no apunta** a `assetId`, o si el archivo no se puede leer; `too_big` si `!canEdit(width,height)`. Si hay fila en `image_edits` para `assetId`: `sourceAssetId`/`doc` salen de ella, `edited: true` y `kind` = el del asset; si no, `source = assetId`, `doc = { annotations: [], filters: DEFAULT_FILTERS }`. Para el destino bloque se lee con la RPC `get_page_blocks(pageId)` (los bloques **no** se leen ni escriben directo: `revoke all`; ver `src/server/queries/blocks.ts` para la forma).
  - `applyImageEdit(input: { worldId: string; target: EditTarget; currentAssetId: string; newAssetId: string; sourceAssetId: string; width: number; height: number; annotations: unknown; filters: unknown }): Promise<{ ok: true } | { ok: false; error: string }>`: valida UUIDs y `parseDoc`; comprueba que el destino sigue apuntando a `currentAssetId` (si no → `es.imageEditor.errors.changed`); comprueba que `newAssetId` existe en `assets` con las mismas medidas; inserta la fila de `image_edits`; cambia el apuntador; si el apuntador falla borra la fila nueva; cada update usa `.select("id")` y trata 0 filas como fallo (patrón `settle` de `maps.ts`). Cambio del apuntador: **bloque** → RPC `apply_block_ops` con un `update` que reescribe `content` conservando `caption` y poniendo `asset_id`; **mapa** → `maps.base_asset_id` (mismo `width`/`height`); **capa** → `map_layers.asset_id`. Termina con `refresh()` y `revalidatePath` de la página, de `/w/[worldSlug]/mapas` y de `/w/[worldSlug]/mapas/[mapId]`.
  - `revertImageEdit(input: { worldId: string; target: EditTarget; currentAssetId: string }): Promise<{ ok: true } | { ok: false; error: string }>`: lee `source_asset_id` de `image_edits(currentAssetId)` y reapunta el destino a la original con el mismo mecanismo; error si no hay fila.
  - `updateLayer(layerId, { …, assetId?: string })`.
- Todas las acciones empiezan comprobando que quien llama es GM del mundo (si no, `es.imageEditor.errors.notAllowed`) antes de tocar nada.

- [ ] **Step 1: Tests que fallan** (mocks de Supabase como en `src/server/actions/maps.test.ts`): `loadImageEditor` — no GM → `not_found`; destino que apunta a otro asset → `not_found`; 5000×3000 → `too_big`; asset sin fila de edición → doc vacío y `edited:false`; con fila → fuente y doc de la fila. `applyImageEdit` — entrada con `annotations` de 401 formas → error sin tocar la base; destino cambiado → `changed` sin insertar; camino feliz para bloque (ve la llamada `apply_block_ops` con el `caption` conservado), mapa y capa; update de 0 filas → borra la fila de `image_edits` y devuelve error; no GM → `notAllowed`. `revertImageEdit` — sin fila → error; con fila reapunta a la original. `updateLayer` con `assetId` actualiza `asset_id`.
- [ ] **Step 2:** `pnpm.cmd vitest run src/server/queries/image-edit.test.ts src/server/actions/image-edit.test.ts src/server/actions/maps.test.ts` → FAIL.
- [ ] **Step 3: Implementar** consultas y acciones (`import "server-only"` en la consulta; `"use server"` en las acciones).
- [ ] **Step 4:** → PASS; `pnpm.cmd typecheck` limpio.
- [ ] **Step 5: Commit** — `feat(image-edit): consulta y acciones del servidor`.

---

### Task 9: Escenario Konva, barra de herramientas y panel de filtros

**Files:**
- Modify: `package.json`, `pnpm-lock.yaml` (instalar)
- Create: `src/components/image-editor/export-stage.ts`, `editor-stage.tsx`, `toolbar.tsx`, `filter-panel.tsx`, `use-editor-state.ts`
- Modify: `src/i18n/es.ts` (`imageEditor.tools`, `imageEditor.filters`, `imageEditor.palette`)
- Test: `src/components/image-editor/toolbar.test.tsx`, `filter-panel.test.tsx`, `src/components/image-editor/use-editor-state.test.ts`

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces:
  - `pnpm.cmd add konva@10.9.1 react-konva@19.3.2` (confirmar que no avisa de peers; versiones exactas, sin `^`).
  - `use-editor-state.ts`: hook `useEditorState(initial: EditorDoc)` → `{ doc, tool, setTool, color, setColor, strokeWidth, setStrokeWidth, draft, begin(p), extend(p), finish(), erase(p, radius), setFilters(f), undo, redo, canUndo, canRedo, dirty, reset }`. Usa `history.ts`; `finish()` hace `commit`, pone un `id` (`crypto.randomUUID()`), aplica `fitPencil` al pincel y descarta trazos de menos de 2 puntos; no admite más de `MAX_SHAPES` (devuelve `false`); `dirty` = el documento difiere del inicial; `erase` quita las formas que `shapeHit` toca (un solo `commit` por gesto).
  - `toolbar.tsx`: `ToolbarView` (pura, props `{ tool, color, strokeWidth, palette, canUndo, canRedo, onTool, onColor, onWidth, onUndo, onRedo }`) y botones accesibles con `aria-pressed` (herramientas: pincel, línea, flecha, rectángulo, elipse, texto, borrador); paleta = 8 colores fijos + los tokens del tema leídos con `getComputedStyle` (clave `--wiki-accent`, etc.; ver `src/lib/theme/` para los nombres reales).
  - `filter-panel.tsx`: `FilterPanelView` (pura, `{ filters, tintColors, onChange, onReset }`): deslizadores con `aria-label` de cada filtro, interruptores de sepia y blanco y negro, selector de color de tinte con deslizador de intensidad, botón «Restablecer».
  - `editor-stage.tsx`: `"use client"`, `EditorStage` con `react-konva`: `Stage` escalado por `fitScale`, capa de la foto (`Konva.Image` con `cache()` y `filters` según `filterPlan`, más el tinte como filtro propio vía `tintPixels`), capa de anotaciones (`shapeNode` → componente de `react-konva`), la forma en curso (`draft`), eventos de puntero que convierten con `toImagePoint`. Props: `{ bitmap: ImageBitmap; width: number; height: number; state: ReturnType<typeof useEditorState> }`. Herramienta `text`: al hacer clic pide el texto con un `window.prompt`-like propio (un pequeño `<input>` flotante, no `prompt`).
  - `export-stage.ts`: `renderToBlobs(args: { bitmap: ImageBitmap; doc: EditorDoc; width: number; height: number }): Promise<{ main: (quality: number) => Promise<Blob>; thumb: () => Promise<Blob>; dispose: () => void }>` — crea un `Konva.Stage` fuera de pantalla a tamaño real (escala 1) con **los mismos** descriptores y filtros, produce WebP con `stage.toBlob({ mimeType: 'image/webp', quality })` y miniatura reescalada; `dispose()` destruye el escenario. Sin fondo (conserva alfa).
- Konva toca `window` al importarse: estos archivos solo se importan desde componentes cargados con `next/dynamic({ ssr: false })` (Task 10).

- [ ] **Step 1:** instalar las dependencias y confirmar con `pnpm.cmd ls konva react-konva`.
- [ ] **Step 2: Tests que fallan:** `toolbar.test.tsx` — `renderToStaticMarkup(<ToolbarView …/>)` contiene un botón por herramienta, el activo con `aria-pressed="true"`, deshacer con `disabled` cuando `canUndo` es falso, y 8+ colores; `filter-panel.test.tsx` — un deslizador por filtro con su `aria-label` y valores, el botón «Restablecer», y que sepia activo se refleja en `aria-checked`/`checked`; `use-editor-state.test.ts` — como el hook usa React, se prueba su **lógica pura** extraída a funciones (`beginShape`, `extendShape`, `finishShape` en `use-editor-state.ts`, exportadas): un trazo de pincel con 3 puntos se confirma como `pencil`; un clic sin movimiento de línea se descarta; la forma 401 se rechaza; `erase` quita solo lo tocado y deja un único paso de historial.
- [ ] **Step 3:** `pnpm.cmd vitest run src/components/image-editor` → FAIL.
- [ ] **Step 4: Implementar** los archivos. Texto de etiquetas con Konva `Text` (nunca HTML). Probar a mano `renderToBlobs` en la Task 10 (no se prueba en Vitest: no hay canvas).
- [ ] **Step 5:** → PASS; `pnpm.cmd typecheck` y `pnpm.cmd lint` limpios.
- [ ] **Step 6: Commit** — `feat(image-editor): escenario Konva, herramientas y filtros`.

---

### Task 10: Pantalla del editor, ruta y flujo «Aplicar»

**Files:**
- Create: `src/app/w/[worldSlug]/imagen/[assetId]/editar/page.tsx`, `src/components/image-editor/editor-screen.tsx`, `use-image-apply.ts`
- Modify: `src/i18n/es.ts` (`imageEditor.screen`, `imageEditor.errors`)
- Test: `src/components/image-editor/editor-screen.test.tsx` (vistas puras), `use-image-apply.test.ts` (pasos puros)

**Interfaces:**
- Consumes: `loadImageEditor` (Task 8), `parseTarget`/`safeReturnPath` (Task 4), `EditorStage`/`FilterPanelView`/`ToolbarView`/`renderToBlobs`/`useEditorState` (Task 9), `requestMapImageUpload`/`confirmMapImage` (Task 7), `applyImageEdit`/`revertImageEdit` (Task 8), `encodeWithinBudget` (Task 4), `publish` de `pending.ts` (Task 4).
- Produces:
  - `page.tsx` (Server Component): lee `params` y `searchParams` (asíncronos), `parseTarget` → si es `null`, `notFound()`; `loadImageEditor`; `not_found` → `notFound()`; `too_big` → un aviso `es.imageEditor.tooBig` con enlace de vuelta; `ok` → `<EditorScreen data={…} backHref={safeReturnPath(…)} worldSlug … />`.
  - `editor-screen.tsx`: `"use client"`; carga `EditorStage` con `next/dynamic({ ssr: false })`; muestra `es.imageEditor.desktopOnly` debajo de `md`; descarga la original con `fetch(sourceUrl)` → `blob` → `createImageBitmap`; remonta el escenario con `key` nuevo desde un `useLayoutEffect` (patrón de `MapCanvas`, por `Activity`); `beforeunload` si `dirty`; botones «Aplicar», «Descargar», «Cancelar», «Restablecer filtros» y, si `edited`, «Volver a la original».
  - `use-image-apply.ts`: `useImageApply(args)` → `{ apply(): Promise<void>; download(): Promise<void>; busy; error }`. `apply`: exporta con `renderToBlobs` → `encodeWithinBudget` → `requestMapImageUpload({ worldId, size, thumbSize })` → `uploadToSignedUrl` para imagen y miniatura (igual que `use-map-upload.ts`: `contentType: 'image/webp'`, `cacheControl: '31536000'`) → `confirmMapImage({ …, kind })` → `applyImageEdit` → si el destino es bloque, `publish(blockId, { assetId, url, thumbUrl, width, height })` (URLs pedidas con la acción/consulta existente de imágenes; ver `getImageUrls`) → `router.push(backHref)`. Cualquier fallo deja el escenario y los cambios intactos y muestra el error. `download` baja el WebP al disco con un enlace temporal (`<a download>`).
  - Función pura `buildApplyInput(data, doc, newAssetId, size)` (arma el cuerpo de `applyImageEdit`, con `kind` según el destino: `bloque → 'image'`, `mapa|capa → 'map'`) para probar sin red.

- [ ] **Step 1: Tests que fallan:** vistas puras — `EditorScreenView` (props de estado, sin Konva) muestra «El editor es para escritorio» cuando se pide, los botones «Aplicar»/«Cancelar»/«Descargar», «Volver a la original» solo con `edited`, y el aviso de error; `buildApplyInput` pone `kind` correcto por destino, copia `sourceAssetId`/`currentAssetId`/medidas y no incluye formas inválidas; el orden de los pasos de `apply` (con funciones inyectadas falsas) es exportar → pedir permiso → subir → confirmar → aplicar → publicar → navegar, y si `confirm` falla no se llama a `applyImageEdit`.
- [ ] **Step 2:** `pnpm.cmd vitest run src/components/image-editor` → FAIL.
- [ ] **Step 3: Implementar** página, pantalla y hook.
- [ ] **Step 4:** → PASS. Verificación manual en el navegador integrado de Claude **no sirve para imágenes**: dejar la verificación visual a Playwright en la Task 12.
- [ ] **Step 5: Comprobar CORS:** con un GM en local, abrir el editor de una imagen real y confirmar en la consola que `fetch(sourceUrl)` funciona desde `localhost:3000` (Supabase local) y registrar el resultado en el mensaje del commit; si el navegador lo bloquea, cambiar la lectura a una ruta del servidor `…/editar/original` que devuelva el binario (nota en el commit).
- [ ] **Step 6:** `pnpm.cmd typecheck`, `pnpm.cmd lint`.
- [ ] **Step 7: Commit** — `feat(image-editor): pantalla del editor y flujo Aplicar`.

---

### Task 11: Puntos de entrada — bloque de imagen y mapas

**Files:**
- Modify: `src/components/editor/image-block.tsx`, `src/components/editor/block-editor.tsx`, `src/components/maps/map-settings.tsx`, `src/components/maps/layer-editor.tsx`, `src/i18n/es.ts`
- Test: `src/components/editor/image-block.test.tsx` (nuevo), ampliar `src/components/maps/layer-panel.test.tsx` solo si hace falta

**Interfaces:**
- Consumes: `canEdit`, `editorHref`, `EditTarget` (Task 4), `useAppliedImages.take` (Task 4), `revertImageEdit` (Task 8).
- Produces:
  - `ImageBlock` recibe `canEditImage: boolean`, `editHref: string | null` y `onRevert?: () => void`; con imagen cargada y `canEditImage`, muestra un enlace «Editar imagen» (`next/link`, clic por el router) a `editHref`; si `width`/`height` no cumplen `canEdit`, el botón queda deshabilitado con `es.imageEditor.tooBig`. `canEditImage` es verdadero solo para el GM y solo con la imagen ya guardada (no mientras sube).
  - `BlockEditor`: calcula `editHref` por bloque con `editorHref(worldSlug, assetId, { kind: 'bloque', id: block.id, pageId }, currentPath)`; al montar y cuando vuelve a mostrarse (`useEffect` con `useAppliedImages`), toma `take(blockIds)` y aplica **solo en el estado local** (sin encolar guardado: la acción ya cambió el bloque en la base) `content.asset_id` y `setImages` con la imagen nueva; no toca el historial de deshacer del editor ni `status`.
  - `map-settings.tsx`: junto a «reemplazar imagen base», enlace «Editar imagen base» (`kind: 'mapa'`), deshabilitado con el aviso si `!canEdit(data.width, data.height)`; si la imagen base fue editada, «Volver a la original» (usa `revertImageEdit`). **Saber si fue editada:** `loadMapEditorFlags`-equivalente: añadir al dato del mapa del GM un `baseEdited: boolean` y a cada capa `edited: boolean` consultando `image_edits` (solo GM; los jugadores reciben siempre `false`, nunca la fila). Ubicar el lugar exacto en `src/server/queries/maps.ts`.
  - `layer-editor.tsx`: igual por capa (`kind: 'capa'`).

- [ ] **Step 1: Tests que fallan:** `image-block.test.tsx` — con `canEditImage` y una imagen 1200×800 hay un enlace «Editar imagen» con el `href` dado; sin `canEditImage` (jugador) no hay enlace; con 5000×3000 el botón está deshabilitado y muestra el aviso; con `onRevert` aparece «Volver a la original». Test de `src/server/queries/maps.test.ts`: `baseEdited` y `edited` salen `true` solo si hay fila de `image_edits` y quien pide es GM; para un jugador (mock de RLS: 0 filas) `false`.
- [ ] **Step 2:** `pnpm.cmd vitest run src/components/editor src/components/maps src/server/queries/maps.test.ts` → FAIL.
- [ ] **Step 3: Implementar.** Antes de tocar `block-editor.tsx` leerlo entero alrededor de `updateBlock`, `setImages`, `persisted` y `revisions` (el estado se inicializa **una sola vez** desde `initialBlocks`; por eso el cambio del servidor no se vería sin el mensaje `pending`).
- [ ] **Step 4:** → PASS; `pnpm.cmd typecheck`, `pnpm.cmd lint`.
- [ ] **Step 5: Commit** — `feat(image-editor): botones Editar imagen en bloques y mapas`.

---

### Task 12: e2e, semilla y canario

**Files:**
- Create: `e2e/image-editor.spec.ts`
- Modify: `supabase/seed.sql`, `e2e/canary.spec.ts` (solo si el recorrido necesita nombrar algo), `e2e/helpers.ts` (si se comparte `solidPng`; de lo contrario copiar el generador de PNG de `e2e/maps.spec.ts`)

**Interfaces:**
- Consumes: todo lo anterior.
- Produces: semilla con `assets` falsos `…f95` (original) y `…f96` (resultado) en `world e1d00000-…-001`, `image_edits(asset_id …f96, source …f95)` con una anotación de texto `CANARIO-anotacion-oculta`, y un bloque `image` oculto del GM que apunta a `…f96` (patrón del mapa oculto del seed: leer cómo lo hace el bloque de `…b90`/mapas `…e90` en `supabase/seed.sql`).

- [ ] **Step 1: Escribir el e2e que falla** (`e2e/image-editor.spec.ts`; usar `person`, `signIn`, `shown`, `playLosLobos`; cada prueba crea su página con nombre único y la borra): (a) **Bloque:** el GM crea una página, inserta un bloque de imagen subiendo un PNG generado (1200×800), pulsa «Editar imagen», elige el pincel, arrastra sobre el lienzo, activa sepia y pulsa «Aplicar»; vuelve a la página y el `<img>` del bloque tiene otra URL de archivo y las mismas medidas naturales (1200×800); reabre el editor y los filtros siguen activos y hay una forma; pulsa «Volver a la original» y la URL vuelve a la primera. (b) **Mapa:** el GM crea un mapa con un pin, edita la imagen base (aplica blanco y negro) y el pin sigue en las mismas coordenadas (misma posición en pantalla) y `maps.width/height` no cambian. (c) **Descargar:** el botón dispara una descarga `.webp`. (d) **Ana:** ve la imagen nueva en la página revelada, no ve «Editar imagen», y `GET /w/eldoria/imagen/<id>/editar?para=…` le da 404; tampoco puede abrirlo Bruno. (e) **Canario:** al navegar como Ana y Bruno ninguna respuesta de red ni HTML contiene `CANARIO-anotacion-oculta` (el test canario existente ya lo hace con `watchLeaks`; basta con que el seed lo incluya y se ejecute `canary.spec.ts`).
- [ ] **Step 2:** `pnpm.cmd e2e e2e/image-editor.spec.ts` → FAIL (falta semilla o ruta).
- [ ] **Step 3: Completar** la semilla; `pnpm.cmd db:reset` si el clasificador de permisos lo permite, si no `docker exec -i supabase_db_wiki-rol psql -U postgres < seed parcial` (no ejecutar el seed completo sobre una base sucia). El e2e local acumula estado: el CI sobre base limpia es la verdad.
- [ ] **Step 4:** `pnpm.cmd e2e e2e/image-editor.spec.ts e2e/canary.spec.ts e2e/maps.spec.ts` → PASS. Para ver el lienzo, un spec temporal de Playwright con captura (borrarlo después): el navegador integrado de Claude no carga imágenes servidas por el service worker.
- [ ] **Step 5:** suite completa: `pnpm.cmd test`, `pnpm.cmd db:test`, `pnpm.cmd typecheck`, `pnpm.cmd lint`, `pnpm.cmd build` (salida a archivo; leer la cola).
- [ ] **Step 6: Commit** — `git add e2e/image-editor.spec.ts supabase/seed.sql e2e/helpers.ts && git commit -m "test(image-editor): e2e, semilla y canario"`.

---

### Task 13: Documentación (después del merge, en `main`)

**Files:**
- Create: `docs/guias/F9a-editor-imagenes.md`
- Modify: `docs/ROADMAP.md` («Hecho 9a»), `docs/DATA_MODEL.md` (tabla `image_edits`), `docs/PERMISSIONS.md` (§3, §6 y el canario §9.2), `docs/DESIGN.md` (editor), `docs/STRUCTURE.md` (rutas, carpetas, Konva ya instalado), `docs/QUESTIONS.md`, la spec (`Estado: implementada (PR n.º …)`)

- [ ] **Step 1:** escribir la guía con el formato de `docs/guias/F8b-mapas.md` (qué hay, decisiones, **qué probar a mano en Vercel y móvil con el resultado esperado**, pruebas, lo que queda para más adelante: capas de anotaciones vivas, retratos/galerías, huérfanos y panel de almacenamiento).
- [ ] **Step 2:** actualizar los demás documentos; commit directo en `main` tras el merge: `docs(f9a): guía, ROADMAP, DATA_MODEL, PERMISSIONS, DESIGN, STRUCTURE y QUESTIONS`.
- [ ] **Step 3:** guardar la memoria del proyecto (`project-f9a-editor.md` + línea en `MEMORY.md`).

---

## Orden de ejecución y entrega

Tasks 1–4 (puras, sin dependencias de base) → 5–6 (migraciones; `supabase migration up` local) → 7–8 (servidor) → 9–11 (interfaz) → 12 (e2e) → revisión final del branch por un revisor Sonnet fresco con arreglos verificados (rojo→verde) → PR → CI verde → **`supabase db push` ANTES de mergear** → merge → Task 13. `supabase/config.toml` se guarda (stash) alrededor del merge y se restaura.
