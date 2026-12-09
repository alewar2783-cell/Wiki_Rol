# F10b — Grafo: conexiones manuales, posiciones fijas y optimización — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Subagentes: solo Sonnet o Haiku, nunca Opus.

**Goal:** que el GM cree conexiones manuales entre páginas (etiqueta, color, dirección, visibilidad propia), fije posiciones de nodos y filtre «Manuales», y que `get_graph` sea más rápida, sin que un jugador deduzca nada oculto.

**Architecture:** las conexiones manuales son filas `kind='manual'` de `links` (sin políticas; se escriben solo con funciones `security definer` del GM); las posiciones van en la tabla nueva `graph_positions` (igual). `get_graph` se reemplaza dos veces: primero optimizada (misma salida), después con aristas manuales, `positions` y datos de gestión solo-GM. El navegador (Cytoscape) dibuja, arrastra y llama server actions.

**Tech Stack:** Next 16 (Cache Components; leer `node_modules/next/dist/docs/` antes de tocar rutas/acciones), Supabase (Postgres, RLS, pgTAP), Cytoscape 3.35.0 + fcose 2.2.0 (sin dependencias nuevas), Vitest sin librería de DOM (`renderToStaticMarkup`), Playwright, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-09-f10b-grafo-edicion-design.md` (aprobado). Contexto: `docs/guias/F10a-grafo.md`, `docs/QUESTIONS.md` (G-01…G-10).

## Global Constraints

- Español rioplatense en textos de UI y comentarios; textos en `src/i18n/es.ts` (sección `graph`); colores solo con tokens `--wiki-*`, nunca hex fijos.
- Migraciones con timestamp **posterior a `20261129120000`**: `20261130120000`, `…120100`, `…120200`, `…120300`. No tocar `maps` ni `map_fog`. No commitear `supabase/config.toml` ni `.claude/launch.json`.
- Funciones `security definer` con `set search_path = ''`, `revoke … from public, anon`, `grant execute … to authenticated`; error `42501` si no es GM del mundo, `22023` para entrada inválida.
- `links` y `graph_positions`: RLS activado, **sin políticas** y `revoke all … from anon, authenticated`.
- Color de conexión: uno de `gold, red, green, blue, purple, white, black, gray`. Etiqueta ≤ 60 caracteres (puede ir vacía). `visibility <> 'private'`, nace `'gm'`. Tope: 1 000 conexiones manuales por mundo. Posiciones: `x`,`y` en ±100 000.
- Nodos válidos para una conexión manual: `page` o `folder` del mundo, no borradas, sin diario (`journal_participation_id` nulo), nunca `item` ni `ability`; origen ≠ destino.
- Un jugador nunca recibe: una conexión manual no visible para él, sus extremos por ella, `visibility`/`visible_to`, posiciones de páginas que no ve, ni cambios en `degree`, huérfanas, tope de 1 500 o saltos del grafo local por una arista oculta.
- Editar solo en escritorio y fuera de «Ver como…»; `animate: false` en el layout (G-10).
- TDD; `pnpm check` (lint + typecheck + test) y `supabase test db` verdes antes de cada commit de tarea. Commits con prefijo `feat(graph):`/`test(graph):`/`docs(graph):` terminados en `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Setup del worktree (una vez): copiar `.env.local` y `supabase/.temp` desde `D:\Ale\Wiki_Rol` (cuidado: `cp -r` anida si la carpeta existe); Docker Desktop encendido; `pnpm install`. La base local se comparte entre checkouts.

## Review Focus

- Conexión manual **revelada** (`all`) entre una página visible y una **oculta**: el jugador no la ve, ni cuenta en `degree`, ni salva a un huérfano (pgTAP + canario).
- Conexión revelada a una partida (`custom`) y alguien **entra** después a esa partida: la ve sin que el GM haga nada (trigger de re-expansión).
- Página enviada a la **papelera** y restaurada: la conexión desaparece y vuelve intacta; borrada de verdad se borra la fila.
- **Duplicados y bucles:** varias conexiones entre el mismo par con etiquetas distintas sí; origen = destino, otro mundo, `item`/`ability`/diario no (`22023`); el 1 001.º del mundo falla.
- **Posición de una página oculta**: jamás en `positions` (jugador ni «Ver como…»); soltar algo inexistente no falla; fijar dos veces la misma página actualiza, no duplica.

---

## File Structure

| Archivo | Responsabilidad |
|---|---|
| `supabase/migrations/20261130120000_graph_manual_links.sql` | columnas, validaciones, visibilidad efectiva, re-expansión, auditoría y RPC de conexiones manuales |
| `supabase/migrations/20261130120100_graph_positions.sql` | tabla `graph_positions` + RPC `pin_graph_nodes` / `unpin_graph_nodes` |
| `supabase/migrations/20261130120200_graph_perf.sql` | `get_graph` optimizada (misma salida que la 10a) |
| `supabase/migrations/20261130120300_graph_manual_edges.sql` | `get_graph` con aristas manuales, `positions` y gestión solo-GM |
| `supabase/tests/graph_manual.test.sql`, `graph_positions.test.sql` | pgTAP de permisos, validaciones y lectura |
| `src/lib/graph/{types,data,style,elements}.ts` (+ tests) | tipos, parseo, estilo y elementos con manuales y posiciones |
| `src/server/actions/graph-edit.ts` (+ test) | acciones de escritura del GM |
| `src/components/graph/manual-link-form.tsx`, `manual-link-panel.tsx` | formulario compartido y panel lateral (nueva / editar / borrar) |
| `src/components/graph/{graph-canvas,graph-screen,graph-toolbar-view,local-graph-panel}.tsx` | arrastrar-fijar, modo Conectar, filtro Manuales, panel de página |
| `e2e/graph-edit.spec.ts`, `e2e/canary.spec.ts`, `supabase/seed.sql` | e2e y canario con una conexión manual oculta |
| `docs/guias/F10b-grafo.md`, ROADMAP, DATA_MODEL, PERMISSIONS, DESIGN, QUESTIONS | documentación |

---

### Task 1: Conexiones manuales en la base

**Files:**
- Create: `supabase/migrations/20261130120000_graph_manual_links.sql`, `supabase/tests/graph_manual.test.sql`

**Interfaces:**
- Produces (RPC, todas `security definer`, solo GM): `create_manual_link(p_world_id uuid, p_source uuid, p_target uuid, p_label text, p_color text, p_directed boolean, p_visibility public.visibility_level default 'gm', p_visible_to uuid[] default '{}') returns bigint` (id de la fila); `update_manual_link(p_link_id bigint, p_label text, p_color text, p_directed boolean, p_visibility public.visibility_level, p_visible_to uuid[], p_swap boolean default false) returns void` (`p_swap` invierte origen/destino); `delete_manual_link(p_link_id bigint) returns void`.
- Columnas nuevas en `links` (solo manual): `label text`, `color text`, `directed boolean`, `created_by uuid`, `visibility`, `visible_to uuid[]`, `eff_visibility`, `eff_visible_to uuid[]`, `eff_owner_user_id uuid`.

- [ ] **Step 1: Escribir `graph_manual.test.sql` (falla):** copiar el andamiaje de `supabase/tests/graph.test.sql` (usuarios, `act_as`/`as_anon`, mundo con partida Los Lobos). Casos mínimos: GM crea (devuelve id, `visibility='gm'`); jugador y `anon` reciben `42501` en las tres RPC; otro GM de otro mundo `42501`; origen = destino, página de otro mundo, `item`, `ability`, diario y color/etiqueta fuera de rango dan `22023`; el 1 001.º del mundo da `22023`; dos conexiones entre el mismo par con etiquetas distintas funcionan; `update` con `p_swap` invierte; `eff_visible_to` se expande con `custom` a una partida; una participación nueva en esa partida hace que `eff_visible_to` la incluya; borrar la página borra la fila; `links` no se puede leer ni escribir directo como `authenticated`; `get_page_backlinks` no devuelve filas manuales.
- [ ] **Step 2: Correr y ver que falla:** `supabase test db` → FAIL (funciones inexistentes).
- [ ] **Step 3: Implementar la migración:** ampliar `links_kind_check` a `('mention','relation','manual')` y `links_source_check` para que `manual` no lleve bloque ni valor y sí exija las columnas nuevas; disparador `before insert or update of visibility, visible_to` que calcula `eff_*` con `audiences_belong_to_world`, `expand_audiences` y `combine_visibility` (patrón de `map_children_compute_visibility` en `20261119120000_maps.sql`, con padre `('all', '{}', null)`); disparador `after insert or delete on participations` que re-expande (patrón `refresh_maps_audience_expansion`); disparador de validación y tope; `audit_row` en `links` solo para `kind='manual'`; las tres RPC con las reglas de Global Constraints.
- [ ] **Step 4: Correr:** `supabase test db` → todo PASS (incluida la suite completa).
- [ ] **Step 5: Commit** `feat(graph): conexiones manuales en la base`.

### Task 2: Posiciones fijas en la base

**Files:**
- Create: `supabase/migrations/20261130120100_graph_positions.sql`, `supabase/tests/graph_positions.test.sql`

**Interfaces:**
- Produces: tabla `graph_positions(world_id, campaign_id uuid null, page_id, x double precision, y double precision, pinned boolean default true)` única por `(world_id, campaign_id, page_id)` con `nulls not distinct` (si el Postgres local no lo soporta, índice único sobre `coalesce(campaign_id, '00000000-…')`); FK `(page_id, world_id) → pages (id, world_id) on delete cascade`. RPC `pin_graph_nodes(p_world_id uuid, p_nodes jsonb) returns integer` (`[{"id","x","y"}]`, máx. 500 por llamada, upsert, devuelve cuántas guardó) y `unpin_graph_nodes(p_world_id uuid, p_page_ids uuid[] default null) returns integer` (`null` = todas las del mundo).

- [ ] **Step 1: Escribir `graph_positions.test.sql` (falla):** GM fija y vuelve a fijar la misma página (queda 1 fila, `x`/`y` nuevos); jugador, `anon` y GM ajeno `42501`; `x` fuera de ±100 000, página de otro mundo/`item`/diario y lote > 500 `22023`; `unpin` de ids inexistentes devuelve 0 sin error; `unpin(null)` borra todas; borrar la página borra su posición; la tabla no se lee ni escribe directo.
- [ ] **Step 2: Correr:** `supabase test db` → FAIL.
- [ ] **Step 3: Implementar la migración** (tabla + RLS sin políticas + `revoke all` + RPC + auditoría si `audit_row` aplica).
- [ ] **Step 4: Correr:** `supabase test db` → PASS completo.
- [ ] **Step 5: Commit** `feat(graph): posiciones fijas de nodos en la base`.

### Task 3: Optimizar `get_graph` (G-05) con la misma salida

**Files:**
- Create: `supabase/migrations/20261130120200_graph_perf.sql`
- Modify: `supabase/tests/graph.test.sql` (solo si hace falta ajustar el plan; las 76 pruebas deben seguir pasando **sin cambiar sus valores esperados**)

**Interfaces:**
- Consumes: la `get_graph` actual (`20261122120100_graph_local.sql`, misma firma de 6 parámetros).
- Produces: `get_graph` con idéntica firma y salida.

- [ ] **Step 1: Medir antes:** en la base local con el mundo demo Eldoria, correr `explain (analyze)` de `select public.get_graph(<mundo>)` como GM y como Ana (copiar la SQL de `supabase/tests/graph.test.sql` para fijar el rol), y anotar el tiempo (esperado ≈ 0,8 s). Generar además un mundo de prueba con ≈ 3 000 relaciones (script en el scratchpad, no se commitea) y medirlo.
- [ ] **Step 2: Reemplazar `get_graph`:** que `can_see` de bloques, definiciones de propiedad y valores se evalúe **solo** en filas de `links` cuyos dos extremos ya están en `vp` (CTE `materialized` de candidatos con el `join` barato, y el `can_see` después); en el grafo local, solo sobre las aristas del recorrido (`ve` restringida a candidatos que tocan nodos alcanzados). No cambiar `id`, orden ni contenido de nada.
- [ ] **Step 3: Correr `supabase test db`:** las 76 pruebas de `graph.test.sql` y la suite entera PASS (eso es la prueba de igualdad).
- [ ] **Step 4: Medir después** con las mismas consultas. Meta: menos de la mitad del tiempo en Eldoria y ≲ 1 s con 3 000 relaciones. Si no se logra, explicar con el `explain` y parar a consultar antes de seguir.
- [ ] **Step 5: Commit** `perf(graph): get_graph evalua can_see solo donde ambos extremos se ven` con los tiempos en el cuerpo.

### Task 4: `get_graph` con aristas manuales, posiciones y gestión

**Files:**
- Create: `supabase/migrations/20261130120300_graph_manual_edges.sql`
- Test: `supabase/tests/graph_manual.test.sql` (se amplía)

**Interfaces:**
- Consumes: Task 1 (`links` manual), Task 2 (`graph_positions`), Task 3.
- Produces: `get_graph` (misma firma) cuyo JSON suma: en cada arista `color text|null` y `directed boolean`; aristas `kind:'manual'` con `id = 'm' || links.id`; clave `positions: [{id, x, y}]`; y, **solo si quien llama es GM del mundo y no usa «Ver como…»**, en cada arista manual `manage: {linkId, visibility, visibleTo}`.

- [ ] **Step 1: Ampliar los pgTAP (fallan):** como Ana (Lyra): no ve una manual `gm`; ve una manual `all` entre dos páginas visibles (con `label`, `color`, `directed`, sin `manage`); **no** ve una manual `all` cuyo otro extremo es oculto, y esa página oculta no sube el `degree` ni salva a un huérfano; una manual `custom` a la partida Los Lobos la ve Lyra y no un jugador de otra partida; el tope de 1 500 y `total_nodes` no cambian por manuales ocultas; el grafo local no «salta» por una manual oculta; `positions` incluye solo nodos devueltos (ninguna página oculta ni huérfana no pedida); el GM recibe `manage` y con `p_as_participation` no; un `manual` en página de papelera no sale y vuelve al restaurar.
- [ ] **Step 2: Correr:** FAIL.
- [ ] **Step 3: Implementar:** rama `manual` en el `union` de `ve` (`join vp` ambos extremos y `can_see(eff_*)` de la fila; etiqueta vacía → `null`), `positions` filtradas por los nodos finales, y `manage` condicionado a `p_world_id = any(my_gm_world_ids())` y `p_as_participation is null`.
- [ ] **Step 4: Correr** `supabase test db` → PASS completo. Regenerar tipos: `pnpm db:types` y commitear `src/lib/database.types.ts`.
- [ ] **Step 5: Commit** `feat(graph): get_graph devuelve conexiones manuales y posiciones`.

### Task 5: Tipos, parseo, estilo y elementos

**Files:**
- Modify: `src/lib/graph/types.ts`, `data.ts`, `style.ts`, `elements.ts` y sus `*.test.ts`

**Interfaces:**
- Produces: `GraphEdgeKind = "mention" | "relation" | "manual"`; `GraphEdge` suma `color: ManualColor | null`, `directed: boolean`, `manage: { linkId: number; visibility: "gm" | "all" | "custom"; visibleTo: string[] } | null`; `GraphData` suma `positions: Record<string, { x: number; y: number }>`; `export const MANUAL_COLORS = ["gold","red","green","blue","purple","white","black","gray"] as const; export type ManualColor`; `edgeStyle(kind, { color?, hidden? })`; `toElements(...)` acepta las posiciones y marca `classes: "pinned"` en nodos fijos y `"hidden-manual"` en manuales con `manage.visibility === "gm"`.

- [ ] **Step 1: Tests que fallan:** `data.test.ts` parsea una respuesta con manuales y `positions` (y descarta colores desconocidos y posiciones no numéricas); respuestas sin `positions` (de jugadores) dan `{}`; `elements.test.ts` pone `position` y `pinned`, filtra por `enabledKinds` incluyendo `manual`, y no pierde nodos que solo tienen aristas manuales; `style.test.ts` da trazo punteado a las ocultas y flecha solo si `directed`.
- [ ] **Step 2: Correr:** `pnpm vitest run src/lib/graph` → FAIL.
- [ ] **Step 3: Implementar** (mapa de `ManualColor` a tokens `--wiki-*` vía la misma función de tema que ya usa `collectionColors`; los pines de mapa tienen la misma lista de 8 nombres, reusar su mapeo si existe en `src/lib/maps`).
- [ ] **Step 4: Correr** `pnpm vitest run src/lib/graph && pnpm typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(graph): tipos y estilo de conexiones manuales y posiciones`.

### Task 6: Server actions de escritura

**Files:**
- Create: `src/server/actions/graph-edit.ts`, `src/server/actions/graph-edit.test.ts`
- Modify: `src/i18n/es.ts` (`graph.errors`)

**Interfaces:**
- Produces (todas `"use server"`, devuelven `{ ok: true; id?: number } | { ok: false; error: string }`, como `map-fog.ts`): `createManualLink(worldSlug: string, input: { source: string; target: string; label: string; color: ManualColor; directed: boolean; visibility: "gm" | "all" | "custom"; visibleTo: string[] })`; `updateManualLink(worldSlug, linkId: number, input: Omit<…, "source" | "target"> & { swap?: boolean })`; `deleteManualLink(worldSlug, linkId)`; `pinGraphNodes(worldSlug, nodes: { id: string; x: number; y: number }[])`; `unpinGraphNodes(worldSlug, pageIds: string[] | null)`. Todas validan con zod, comprueban GM con `getWorldContext` (jugador → `notAllowed` sin llamar a la base) y traducen `42501`/`22023`. Llaman a `revalidatePath` del grafo y de la página.

- [ ] **Step 1: Tests que fallan** (patrón de `graph.test.ts`/`map-fog.test.ts` con mocks): jugador no llega a `supabase.rpc`; entrada inválida (color raro, etiqueta de 61, `x` NaN o > 100 000, lote > 500) no llega a la base; éxito devuelve `ok`; `42501` y `22023` se traducen.
- [ ] **Step 2: Correr:** `pnpm vitest run src/server/actions/graph-edit.test.ts` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Correr** el test + `pnpm typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(graph): acciones para crear, editar y borrar conexiones y fijar posiciones`.

### Task 7: Formulario y panel lateral de conexión

**Files:**
- Create: `src/components/graph/manual-link-form.tsx`, `manual-link-panel.tsx`, `manual-link-form.test.tsx`
- Modify: `src/i18n/es.ts` (`graph.manual`)

**Interfaces:**
- Consumes: Task 5 (tipos), Task 6 (acciones), `VisibilityPicker` (`src/components/visibility/visibility-picker.tsx`) y `getAudienceOptions` (`src/server/queries/pages.ts`) para las audiencias.
- Produces: `ManualLinkFormView({ value, groups, onChange, onSubmit, onDelete?, onSwap?, pending, error })` (puro, probable con `renderToStaticMarkup`) y `ManualLinkPanel({ worldSlug, mode: { kind: "new"; source: PickedPage; target: PickedPage } | { kind: "edit"; edge: GraphEdge; sourceTitle: string; targetTitle: string }, groups: AudienceGroups, onClose, onSaved })`.

- [ ] **Step 1: Tests que fallan:** el formulario muestra etiqueta (máx. 60), 8 colores, interruptor de flecha, selector de visibilidad con «oculta» preseleccionada en `new`, y «Invertir» y «Borrar» solo en `edit`; «Borrar» exige confirmar (dos pasos) y el aviso dice que no se puede deshacer.
- [ ] **Step 2: Correr** → FAIL. **Step 3: Implementar** (los colores se muestran con los tokens del tema). **Step 4: Correr** → PASS. **Step 5: Commit** `feat(graph): formulario y panel de conexion manual`.

### Task 8: Lienzo — fijar, Conectar y clic en líneas

**Files:**
- Modify: `src/components/graph/graph-canvas.tsx`, `graph-screen.tsx`, `graph-toolbar-view.tsx` (+ tests existentes), `src/i18n/es.ts`, `src/app/w/[worldSlug]/grafo/page.tsx` (pasar `canEdit` y `groups`)

**Interfaces:**
- Consumes: Tasks 5–7. `canEdit` = GM, escritorio y sin «Ver como…» (la página lo calcula con `getWorldContext` y `getViewAs`; el cliente además exige puntero fino).
- Produces: `GraphToolbarView` suma el interruptor «Manuales» (siempre, como los otros) y, con `canEdit`, «Conectar» (modo) y «Soltar todos»; `GraphCanvas` suma props `positions`, `canEdit`, `connectMode`, `onPin(nodes)`, `onConnect(sourceId, targetId)`, `onEdgeTap(edgeId)`, `onUnpin(pageId)`.

- [ ] **Step 1: Tests que fallan:** la barra pinta «Manuales» y solo con `canEdit` «Conectar» y «Soltar todos» (`renderToStaticMarkup`); `ALL_KINDS` incluye `manual`; la lista accesible (`graph-list-view`) muestra las manuales con su etiqueta.
- [ ] **Step 2: Correr** `pnpm vitest run src/components/graph` → FAIL.
- [ ] **Step 3: Implementar** — (a) layout fcose con `fixedNodeConstraint` desde `positions` y `animate: false`; (b) con `canEdit` y modo normal, el arrastre de un nodo lo fija al soltar: acumula y llama `pinGraphNodes` con retardo de ~400 ms, agrupando; un clic sin mover sigue abriendo la página; (c) en modo Conectar arrastrar de nodo a nodo dibuja una línea fantasma y abre el panel `new`; soltar en el vacío cancela; (d) clic en una línea manual abre el panel `edit` (solo `canEdit`); (e) con un nodo seleccionado, botón «Soltar» (`unpinGraphNodes([id])`); (f) atributos `data-graph-pinned` con los ids fijos para Playwright. Tras guardar, `router.refresh()`.
- [ ] **Step 4: Verificar:** `pnpm vitest run src/components/graph && pnpm typecheck && pnpm lint` → PASS; arrancar la app (`preview_start`, entrada «wiki», volver a arrancar si `next dev` sale por el aviso de `next upgrade`) y probar como GM (`gm@wiki.local`): fijar, soltar, conectar, editar, borrar; como Ana, nada de herramientas.
- [ ] **Step 5: Commit** `feat(graph): fijar nodos, conectar arrastrando y editar lineas manuales`.

### Task 9: Panel «Conexiones» de la página (crear desde la página)

**Files:**
- Modify: `src/components/graph/local-graph-panel.tsx` (+ test), `src/app/w/[worldSlug]/p/[pageId]/page.tsx`, `src/server/actions/graph.ts` (`loadLocalGraph` devuelve también `manage` para el GM), `src/i18n/es.ts`

**Interfaces:**
- Consumes: Tasks 5–7, `PageSearch` (`src/components/maps/page-search.tsx`).
- Produces: dentro del panel, para el GM (también en celular, no en «Ver como…»): lista «Conexiones manuales» de la página (en cualquier dirección) con «Editar» (abre `ManualLinkPanel`) y botón «Agregar conexión» (buscador → formulario `new` con esta página como origen).

- [ ] **Step 1: Tests que fallan:** `LocalGraphPanelView` con `canEdit` muestra «Agregar conexión» y la lista; sin `canEdit` (jugador, «Ver como…») no muestra nada de gestión y ningún `manage`.
- [ ] **Step 2–4:** correr (FAIL), implementar, correr (PASS) y probar a mano en la app como GM, incluso con ancho de celular (`resize_window`).
- [ ] **Step 5: Commit** `feat(graph): agregar y editar conexiones desde la pagina`.

### Task 10: Seed, e2e y canario

**Files:**
- Modify: `supabase/seed.sql` (final), `e2e/canary.spec.ts`, `e2e/graph.spec.ts` (solo si algún conteo cambia)
- Create: `e2e/graph-edit.spec.ts`

**Interfaces:**
- Consumes: todo lo anterior; usuarios del seed `gm@wiki.local`, `ana@wiki.local`, `bruno@wiki.local` (clave `wiki-local-1234`).
- Produces: en el seed, una conexión manual **oculta** («CANARIO-…» en la etiqueta) entre dos páginas visibles para Ana, otra oculta hacia una página que **solo ella** conecta, y una manual revelada a «todos»; posiciones del GM en dos nodos.

- [ ] **Step 1: Escribir los e2e (fallan):** `graph-edit.spec.ts`: el GM crea desde la página, crea arrastrando (modo Conectar; se publica por `data-node-positions` dónde soltar), la edita, la revela a Ana, la borra; fija y suelta un nodo (`data-graph-pinned`); en «Ver como…» no aparecen herramientas; Ana ve la revelada y su etiqueta en la lista, y **no** ve la oculta (ni la página que solo ella conectaba); Bruno ve lo revelado a «todos». Canario: ni en el DOM, ni en la lista, ni en la respuesta de `get_graph` aparece el `CANARIO-` de las manuales ocultas para Ana ni Bruno.
- [ ] **Step 2: Correr:** `pnpm e2e e2e/graph-edit.spec.ts e2e/graph.spec.ts` → FAIL; **Step 3:** completar el seed y ajustar selectores; **Step 4:** `pnpm e2e e2e/graph-edit.spec.ts e2e/graph.spec.ts` PASS (el canario completo se verifica en CI; en local puede no correr entero).
- [ ] **Step 5: Commit** `test(graph): seed, e2e y canario de conexiones manuales`.

### Task 11: Documentación

**Files:**
- Create: `docs/guias/F10b-grafo.md`
- Modify: `docs/ROADMAP.md`, `docs/DATA_MODEL.md` (§3.5 `links` manual y `graph_positions` ya existe), `docs/PERMISSIONS.md`, `docs/DESIGN.md`, `docs/QUESTIONS.md` (G-05 y G-08 resueltas; decisiones nuevas G-11…: filas manuales en `links`, modo Conectar, tope de 1 000, «Soltar» borra la fila, optimización con sus tiempos reales)

- [ ] **Step 1:** escribir la guía con el formato de `F10a-grafo.md`: qué es, qué hay (tabla de archivos), cómo funciona, cómo se usa, límites y **«Qué probar» paso a paso** (GM: crear arrastrando y desde la página, editar, revelar a Ana y no a Bruno, fijar/soltar/soltar todos, filtro «Manuales», «Ver como…» sin herramientas, papelera y restaurar; Ana y Bruno: ven solo lo revelado; móvil: sin edición en el grafo, sí en el panel).
- [ ] **Step 2:** actualizar los otros cinco documentos y el enlace de la guía desde el ROADMAP. **Step 3:** `pnpm lint` (prettier de docs si corresponde; en Windows puede marcar CRLF que el CI no). **Step 4: Commit** `docs(graph): guia de la F10b y actualizacion de ROADMAP, DATA_MODEL, PERMISSIONS, DESIGN y QUESTIONS`.

### Task 12: Publicar (lo hace quien coordina, no un subagente)

- [ ] **Step 1:** `pnpm check`, `supabase test db`, e2e del grafo en local, todo verde.
- [ ] **Step 2:** `git fetch`; rebase sobre `origin/main`; si el PR 65 ya está mergeado, comprobar que `20261129120000_combat_abilities.sql` precede a las migraciones propias.
- [ ] **Step 3:** abrir PR (`gh pr create`), esperar CI verde (el job e2e tarda ~35 min; si «App» falla por la fuente de Google: `gh run rerun <id> --failed`).
- [ ] **Step 4:** con el PR 65 mergeado (`gh pr view 65`): respaldo `supabase db dump --linked --data-only -f D:\Ale\backups-wiki-rol\datos-publicos-<fecha>-antes-f10b.sql`, luego `supabase db push --dry-run` y revisar que solo suba lo de la F10b, luego `supabase db push`.
- [ ] **Step 5:** mergear, verificar el despliegue de Vercel y que la pantalla Grafo abra en producción; actualizar la memoria del proyecto.

---

## Autorrevisión

- **Cobertura del spec:** datos (T1–T2), `get_graph` + G-05 (T3–T4), pantalla/barra/filtro (T5, T8), panel de página (T9), seguridad y canario (T1, T2, T4, T10), documentación (T11), publicación y coordinación con el PR 65 (T12). No hay edición móvil ni `campaign_id` operativo (no objetivos).
- **Consistencia de nombres:** `create_manual_link` / `update_manual_link` / `delete_manual_link`, `pin_graph_nodes` / `unpin_graph_nodes`, `GraphEdge.manage`, `GraphData.positions`, `ManualColor` y las acciones `createManualLink`… se usan igual en todas las tareas.
- **Riesgos a vigilar:** T3 es la más incierta (el planificador de Postgres puede reordenar el `can_see`); si no se cumple la meta de tiempo se consulta antes de seguir. T8 reacomodar tras fijar puede ser brusco: si lo es, se deja el resto donde está (el spec lo permite).
