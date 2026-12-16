# F12a — Exportar el mundo completo: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que el GM baje un `.zip` con los datos (JSON por tabla), los archivos y las páginas en Markdown de un mundo, armado en su navegador.

**Architecture:** una lista blanca de tablas (`src/lib/export/tables.ts`) manda qué sale. Dos Server Actions solo-GM (con la sesión del GM, así que RLS sigue mandando) entregan filas por partes y URLs firmadas de archivos. El navegador baja todo y arma el ZIP en streaming con `fflate`; las páginas se convierten a Markdown con una función pura. Sin migración de base.

**Tech Stack:** Next 16 (leer `node_modules/next/dist/docs/` antes de tocar páginas), Supabase JS, `fflate` (nueva, MIT), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-16-f12a-exportar-mundo-design.md`

## Global Constraints

- Solo el GM exporta; la acción rechaza a cualquier otro aunque el botón no se vea.
- Fuera del ZIP: `audit_log`, `change_batches`, papelera (filas con `deleted_at` no nulo), emails y códigos de invitación. Nunca escribir en `maps` ni `map_fog` (solo leer).
- El ZIP lo arma el navegador; ninguna respuesta del servidor debe acercarse a 4,5 MB (lotes de 1 000 filas, archivos por URL firmada).
- Textos de interfaz en español rioplatense (voseo) dentro de `src/i18n/es.ts`; sin servicios pagos ni dependencias de pago.
- Nombre del archivo: `mundo-<slug>-<AAAA-MM-DD>.zip`. Archivos: solo originales (`assets.storage_path`), sin miniaturas.
- No commitear `supabase/config.toml` ni `.claude/launch.json`. Comandos de CLI con `pnpm.cmd`.

## Review Focus

- Un mundo vacío (sin páginas ni archivos) exporta igual un ZIP válido con `manifest.json`.
- Títulos de página repetidos o con `/ \ : * ? " < > |` o muy largos no pisan archivos ni rompen el ZIP.
- Un archivo que falla al bajar no frena la exportación: queda anotado en el `manifest` y en el resumen.
- Cancelar en medio no descarga nada y deja el botón listo para reintentar.
- Mención a una página en la papelera o inexistente sale como texto plano, sin romper el Markdown.
- Un JSON con muchas filas (> 1 000) se junta completo en una sola tabla sin duplicar ni perder filas.

---

## File Structure

- Create `src/lib/export/tables.ts` — lista blanca `EXPORT_TABLES`, `EXCLUDED_TABLES`, tipo `ExportTable`.
- Create `src/lib/export/tables.test.ts` — test guardián (lee las migraciones).
- Create `src/lib/export/paths.ts` (+ `.test.ts`) — nombres seguros y sin choques.
- Create `src/lib/export/markdown.ts` (+ `.test.ts`) — página → Markdown.
- Create `src/lib/export/build-zip.ts` (+ `.test.ts`) — orquesta la descarga y arma el ZIP en el navegador.
- Create `src/server/actions/export-world.ts` (+ `.test.ts`) — las tres acciones.
- Create `src/components/settings/export-world-section.tsx` — botón, progreso, resumen.
- Modify `src/app/w/[worldSlug]/ajustes/page.tsx` (sección «Respaldo»), `src/i18n/es.ts` (bloque `export`), `package.json` (`fflate`).
- Create `e2e/export-world.spec.ts`, `docs/guias/F12a-exportar-mundo.md`; modify `docs/ROADMAP.md`, `docs/QUESTIONS.md`.

---

### Task 1: Lista de tablas y test guardián

**Files:** Create `src/lib/export/tables.ts`, `src/lib/export/tables.test.ts`; Modify `package.json` (agregar `fflate` con `pnpm.cmd add fflate`).

**Interfaces:**
- Produces: `type ExportTable = { name: string; order: string[]; omit?: string[] }`; `EXPORT_TABLES: ExportTable[]`; `EXCLUDED_TABLES: string[]`; `WORLD_ROW: ExportTable` (la fila de `worlds`, filtrada por `id` y no por `world_id`) y `exportFilterColumn(t: ExportTable): "world_id" | "id"`.

- [ ] **Step 1: test `tables.test.ts` (rojo).** Lee `supabase/migrations/*.sql` con `fs`, extrae con regex cada `create table public.<t> (...)` y verifica: (a) toda tabla con columna `world_id` está en `EXPORT_TABLES` o en `EXCLUDED_TABLES` (mensaje de error con el nombre faltante); (b) ninguna tabla está en ambas; (c) cada columna de `order` existe en el cuerpo del `create table` de su tabla; (d) `EXCLUDED_TABLES` contiene exactamente `audit_log`, `change_batches`, `playthrough_invites`, `notifications`, `map_fog_events`, `dungeon_events`, `roll_events`, `block_search`; (e) `world_members` y `participations` omiten nada que sea email (no existe) y `EXPORT_TABLES` no incluye `profiles`.
- [ ] **Step 2:** correr `pnpm.cmd exec vitest run src/lib/export/tables.test.ts` → falla (módulo no existe).
- [ ] **Step 3: implementar `tables.ts`.** Una entrada por cada tabla con `world_id` que no sea excluida (lista en `docs/DATA_MODEL.md` y por regex de las migraciones); `order` = su clave primaria (`["id"]` salvo las de clave compuesta, p. ej. `world_members: ["world_id","user_id"]`; leer la PK de cada migración). `omit` solo si una tabla trae columnas de secreto. Agregar `WORLD_ROW` para `worlds`.
- [ ] **Step 4:** correr el test → verde. Correr `pnpm.cmd lint` y `pnpm.cmd typecheck`.
- [ ] **Step 5:** commit `feat(export): lista blanca de tablas y test guardián`.

### Task 2: Server Actions solo-GM

**Files:** Create `src/server/actions/export-world.ts`, `src/server/actions/export-world.test.ts`.

**Interfaces:**
- Consumes: `EXPORT_TABLES`, `exportFilterColumn` (Task 1); `getWorldContext(slug)` (`myRole`); `createSupabaseServerClient`.
- Produces (todas `"use server"`, devuelven `null` ante entrada inválida, no-GM o error, sin decir por qué, igual que `loadLocalGraph`):
  - `exportWorldPlan(worldSlug: string): Promise<{ worldId: string; tables: { name: string; count: number }[]; files: { id: string; path: string; mime: string; size: number }[]; totalFileBytes: number } | null>`
  - `exportWorldChunk(worldSlug: string, table: string, offset: number): Promise<{ rows: Record<string, unknown>[]; next: number | null } | null>` — `table` debe estar en `EXPORT_TABLES`; trae 1 000 filas con `range`, ordenadas por `order`, quita columnas `omit`, descarta filas con `deleted_at` no nulo; `next` es `null` cuando no quedan.
  - `exportWorldFileUrls(worldSlug: string, assetIds: string[]): Promise<Record<string, string> | null>` — máx. 50 ids por llamada; firma `world-assets` por 10 minutos solo si el asset es del mundo.

- [ ] **Step 1: tests (rojo)**, con el estilo de `graph.test.ts` (mock de `getWorldContext` y del cliente Supabase): un `player` recibe `null` en las tres; una tabla fuera de la lista blanca (`audit_log`, `profiles`) recibe `null`; `offset` negativo o no entero recibe `null`; más de 50 ids recibe `null`; `exportWorldChunk` descarta filas con `deleted_at` y las columnas `omit`; `next` es `null` en el último lote y `offset + 1000` en los demás; `exportWorldFileUrls` no devuelve URL de un asset de otro mundo.
- [ ] **Step 2:** correr `pnpm.cmd exec vitest run src/server/actions/export-world.test.ts` → falla.
- [ ] **Step 3: implementar** las tres acciones. `exportWorldPlan` cuenta filas con `select("*", { count: "exact", head: true })` por tabla y suma `assets.size_bytes` (sin papelera).
- [ ] **Step 4:** tests verdes; lint y typecheck.
- [ ] **Step 5:** commit `feat(export): acciones solo-GM para exportar un mundo`.

### Task 3: Nombres seguros y Markdown de páginas

**Files:** Create `src/lib/export/paths.ts`, `paths.test.ts`, `markdown.ts`, `markdown.test.ts`.

**Interfaces:**
- Produces: `safeName(title: string): string` (reemplaza `/ \ : * ? " < > |` y caracteres de control por `-`, recorta a 80 caracteres, vacío → `sin-titulo`); `uniquePath(used: Set<string>, dir: string, name: string, ext: string, shortId: string): string` (agrega ` (<shortId>)` si choca y registra el resultado en `used`); `pageToMarkdown(input: { page: { id; title; icon: string | null; kind: "page" | "folder"; visibility: string }; collectionTitle: string | null; properties: { label: string; value: unknown }[]; blocks: { id: string; parent_block_id: string | null; type: string; content: Record<string, unknown>; position: string }[]; pageTitleById: Map<string, string>; assetFileById: Map<string, string> }): string`.

- [ ] **Step 1: tests (rojo).** `safeName("a/b:c?")` → `"a-b-c-"`; título de 200 letras → 80; `uniquePath` repetido devuelve `"Aldric.md"` y luego `"Aldric (ab12cd34).md"`. `pageToMarkdown`: frontmatter con `title`, `collection`, `visibility` y una línea por propiedad; `heading_2` → `## `; `bulleted_item` → `- `; `numbered_item` → `1. `; `todo_item` → `- [ ]`/`- [x]`; `quote` → `> `; `code` → bloque con lenguaje; `divider` → `---`; mención a una página conocida → `[[Título]]`, a una desconocida o en papelera → el texto plano o `???`; `image` → `![pie](../archivos/<archivo>)` (ruta relativa según profundidad no se calcula: usar `archivos/<archivo>` desde la raíz y documentarlo en `LEEME.txt`); `audio` → `> [Audio: título](archivos/…)`; `map_embed` → `> [Mapa]`; cualquier otro tipo → `> [Bloque <tipo>: ver datos/blocks.json]`; hijos anidados por `parent_block_id` ordenados por `position` con sangría de 2 espacios.
- [ ] **Step 2:** correr los dos tests → fallan.
- [ ] **Step 3: implementar** las funciones puras. El texto rico (TipTap JSON) se recorre a mano: nodos `text` con marcas `bold`/`italic`/`code`/`link`, `mention` (usa `attrs.page_id` y `attrs.hidden`), `hardBreak`; `plainText` de `rich-text.ts` no alcanza porque pierde las marcas.
- [ ] **Step 4:** tests verdes; lint y typecheck.
- [ ] **Step 5:** commit `feat(export): nombres seguros y conversión de páginas a Markdown`.

### Task 4: Armado del ZIP en el navegador

**Files:** Create `src/lib/export/build-zip.ts`, `build-zip.test.ts`.

**Interfaces:**
- Consumes: acciones de Task 2, `safeName`/`uniquePath`/`pageToMarkdown` de Task 3.
- Produces: `buildWorldZip(opts: { worldSlug: string; signal: AbortSignal; onProgress: (p: { stage: "tables" | "files" | "pages" | "zip"; done: number; total: number }) => void; actions?: { plan; chunk; fileUrls }; fetchFile?: (url: string) => Promise<Uint8Array> }): Promise<{ blob: Blob; fileName: string; missing: { id: string; path: string }[] }>`. `actions` y `fetchFile` se inyectan para poder probar (por defecto: las reales y `fetch`).

- [ ] **Step 1: tests (rojo)** con acciones y `fetchFile` falsos y `fflate.unzipSync` para abrir el resultado: ZIP de un mundo vacío trae `manifest.json` y `LEEME.txt`; una tabla con 2 500 filas (3 lotes) queda completa en `datos/<tabla>.json`; un archivo cuya descarga falla dos veces queda en `missing` y en `manifest.json`, y el ZIP igual se arma; con `signal` abortado antes de empezar y a mitad de camino la promesa se rechaza con `AbortError`; `fileName` es `mundo-<slug>-<fecha>.zip`; las páginas salen en `paginas/<ruta del árbol>/<Título>.md` (carpetas = padres por `parent_id`, `kind: "folder"` no genera archivo).
- [ ] **Step 2:** correr → falla.
- [ ] **Step 3: implementar** con la clase `Zip` de `fflate` (`ZipDeflate` para JSON/MD, `ZipPassThrough` para archivos ya comprimidos), 4 descargas en paralelo, un reintento por archivo, URLs pedidas en tandas de 50. `manifest.json`: `{ formatVersion: 1, exportedAt, world: {id, slug}, tables: {name: count}, files: {count, missing} }`. `LEEME.txt` en español: qué es cada carpeta, que el ZIP **contiene secretos sin revelar** y que los ids de usuario son internos.
- [ ] **Step 4:** tests verdes; lint y typecheck.
- [ ] **Step 5:** commit `feat(export): armar el ZIP del mundo en el navegador`.

### Task 5: Pantalla en los ajustes

**Files:** Create `src/components/settings/export-world-section.tsx`; Modify `src/app/w/[worldSlug]/ajustes/page.tsx`, `src/i18n/es.ts`.

**Interfaces:**
- Consumes: `buildWorldZip`, `exportWorldPlan`.
- Produces: `<ExportWorldSection worldSlug={string} />` (client component) y textos en `es.export`.

- [ ] **Step 1:** agregar `es.export` (título «Respaldo», explicación, «Exportar mundo», «Cancelar», etapas «Tablas», «Archivos», «Páginas», resumen con cantidades, «No se pudieron bajar N archivos», errores).
- [ ] **Step 2:** componente: al hacer clic pide `exportWorldPlan`, muestra «Este mundo pesa ≈ X MB» (aviso si > 1,5 GB) y un botón «Empezar»; durante la descarga una barra `role="progressbar"` con la etapa y «Cancelar»; al terminar dispara la descarga con un `<a download>` de `URL.createObjectURL` y muestra el resumen; al cancelar o fallar vuelve al estado inicial.
- [ ] **Step 3:** insertar `<Section title={es.export.title}>` con el componente en `ajustes/page.tsx` (la página ya hace `notFound()` si no es GM). Leer `node_modules/next/dist/docs/` si se toca algo de rutas.
- [ ] **Step 4:** `pnpm.cmd lint`, `pnpm.cmd typecheck`, `pnpm.cmd exec vitest run`; abrir `/w/eldoria/ajustes` con `preview_start` y comprobar a mano el botón, la barra y la descarga.
- [ ] **Step 5:** commit `feat(export): sección Respaldo en los ajustes del mundo`.

### Task 6: e2e, guía y documentos

**Files:** Create `e2e/export-world.spec.ts`, `docs/guias/F12a-exportar-mundo.md`; Modify `docs/ROADMAP.md` (F12: «hecho 12a»), `docs/QUESTIONS.md` (H-02 a «Resueltas» parcial: exportación hecha, restauración pendiente).

- [ ] **Step 1: e2e.** El GM de Eldoria abre ajustes, exporta, espera la descarga (`page.waitForEvent("download")`), abre el ZIP (`fflate` en Node) y comprueba `manifest.json`, `datos/pages.json`, un archivo en `archivos/` y un `.md` en `paginas/`; que `datos/` no tenga `audit_log.json`; un jugador (`person(browser, …)`) no ve la sección «Respaldo» en ajustes (404). Usar `signIn`/`person` de `e2e/helpers.ts`. No correr el e2e completo en CI de forma local larga: correr solo este archivo con `pnpm.cmd exec playwright test e2e/export-world.spec.ts`.
- [ ] **Step 2: guía** con «Qué probar» (exportar con archivos reales, abrir las páginas en Obsidian, cancelar a la mitad, abrir el ZIP y revisar `LEEME.txt`) y lo que queda fuera (restaurar, CSV, guía BAK-03).
- [ ] **Step 3:** actualizar ROADMAP y QUESTIONS.
- [ ] **Step 4:** suite completa: `pnpm.cmd lint`, `pnpm.cmd typecheck`, `pnpm.cmd test`, `pnpm.cmd build`. No hay migración, así que no hace falta `db push` ni backup.
- [ ] **Step 5:** commit `docs(export): guía, e2e y roadmap de F12a`; abrir el PR y esperar a que la usuaria avise que el CI e2e terminó (no sondear).

---

## Auto-revisión

- Cobertura de la spec: botón solo-GM (T2, T5), ZIP con JSON + archivos + Markdown (T1, T3, T4), progreso y cancelación (T4, T5), exclusiones (T1), manifest y LEEME (T4), test guardián (T1), permisos (T2, T6), e2e y guía (T6). Sin migración (consistente con la spec).
- Un ajuste respecto de la spec: los ids de usuario internos (`user_id`, `created_by`…) quedan en los JSON porque restaurar las necesita; solo no se exporta `profiles` ni emails. Se avisa en `LEEME.txt`.
- Nombres consistentes entre tareas: `EXPORT_TABLES`, `exportWorldPlan`, `exportWorldChunk`, `exportWorldFileUrls`, `buildWorldZip`, `pageToMarkdown`, `safeName`, `uniquePath`.
