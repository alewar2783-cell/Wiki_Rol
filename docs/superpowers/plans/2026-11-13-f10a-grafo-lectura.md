# F10a — Grafo de conexiones (solo lectura) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Una pantalla «Grafo» y un panel «Conexiones» por página que dibujan menciones y relaciones entre las páginas que quien mira puede ver, con todo el filtrado hecho en la base.

**Architecture:** Una función SQL `get_graph` (`security definer`, mismo patrón que `get_page_backlinks`) devuelve un `jsonb` con nodos, aristas y colecciones ya filtrados con `can_see`; Next la pide en el servidor (filtros en la URL) y un componente cliente con Cytoscape (carga solo en cliente, remontado bajo `Activity`) la dibuja. Las piezas que deciden (parámetros, elementos, tamaños, colores) son funciones puras en `src/lib/graph/` con Vitest; las pantallas se separan en partes `*View`.

**Tech Stack:** Postgres/pgTAP (Supabase), Next.js 16.4.2 (`cacheComponents`), React 19, Cytoscape.js + `cytoscape-fcose`, Vitest (`renderToStaticMarkup`, sin DOM), Playwright.

**Spec:** `docs/superpowers/specs/2026-11-13-f10a-grafo-lectura-design.md`

## Global Constraints

- Tope de nodos del mundo: **1 500**. Tope del grafo local: **500**. Saltos: 1 a 3 (por defecto 1).
- Nodos: páginas `kind` `page` o `folder`, `deleted_at is null`, `can_see(...)`, sin `journal_participation_id`; nunca `item` ni `ability`. Sin «???» ni enmascarado: lo oculto no existe.
- Aristas: mismas reglas que `get_page_backlinks` (mención: página origen + bloque + destino visibles; relación: página origen + definición + valor + destino visibles); origen ≠ destino; una sola línea por (origen, destino, tipo, propiedad).
- El recorrido del grafo local usa **solo aristas visibles**. Centro oculto o inexistente ⇒ respuesta vacía idéntica.
- Función `security definer set search_path = ''`, `revoke ... from public, anon`, `grant ... to authenticated`; acepta `p_as_participation` (solo GM, como `get_page_backlinks`).
- Colores desde tokens `--wiki-*` (nada fijo); color de colección con **contraste ≥ 3:1** contra el fondo (usar `contrastRatio` de `src/lib/theme/contrast.ts`).
- Cytoscape solo en cliente (`next/dynamic`, `ssr: false`), remontado con `key` nueva desde `useLayoutEffect` (patrón de `src/components/maps/map-canvas.tsx:280-288`). Layout `fcose`; por encima de 300 nodos `animate: false` y `quality: "draft"`.
- Sin canal en vivo: se vuelve a pedir al abrir y al volver el foco (`visibilitychange` → `router.refresh()`).
- Textos en español en `src/i18n/es.ts` (claves nuevas en un bloque `graph`). Voseo en mensajes a la persona.
- Prohibido cachear datos de mundo entre usuarios (CODESTYLE): nada de `"use cache"` en la consulta del grafo.
- Comandos: `pnpm.cmd` en Windows; `pnpm.cmd db:test` (pgTAP); `supabase migration up` aplica migraciones a la base local. No tocar `supabase/config.toml`.
- Antes de escribir código de Next, consultar `node_modules/next/dist/docs/` (AGENTS.md). Modelo de pantalla con `searchParams`: `src/app/w/[worldSlug]/catalogo/page.tsx`.

## Review Focus

Entradas que el spec implica y ninguna tarea prueba por sí sola; cada una tiene su test en la tarea que se indica.

1. Mundo sin ninguna página visible (jugador nuevo, o todo oculto): la pantalla muestra el aviso «vacío», no un error ni un canvas en blanco → Tarea 6 (`GraphNoticeView`) y Tarea 8 (e2e).
2. Una página que se menciona a sí misma, o dos páginas que se mencionan en varios bloques: sin arista consigo misma y una sola línea → Tarea 1.
3. Parámetros de URL malos (`saltos=99`, `c=no-es-uuid`, `foco` repetido, `huerfanas=quizas`): se ignoran sin romper → Tarea 3.
4. Ícono que no carga (imagen borrada) o emoji compuesto: el nodo se dibuja igual como círculo de color → Tarea 3 (`nodeIconUrl`) y Tarea 5.
5. Volver a la pantalla tras navegar (Next la deja oculta bajo `Activity`) y cambio de tema: el canvas no queda vacío → Tarea 5 (`key` de remontaje) y Tarea 8.

---

## File Structure

| Archivo | Responsabilidad |
|---|---|
| `supabase/migrations/20261122120000_graph.sql` | índice `links(world_id)` y `get_graph` (mundo entero, colecciones, huérfanas, tope, «ver como») |
| `supabase/migrations/20261122120100_graph_local.sql` | reemplaza `get_graph` sumando el recorrido por saltos desde una página central |
| `supabase/tests/graph.test.sql` | pgTAP: reglas de visibilidad, saltos, tope, permisos |
| `src/lib/graph/types.ts` | tipos y constantes (`GraphData`, topes) |
| `src/lib/graph/data.ts` | `parseGraphData(unknown)` (zod) |
| `src/lib/graph/params.ts` | leer/escribir parámetros de la URL |
| `src/lib/graph/style.ts` | `nodeSize`, `collectionColors`, `edgeStyle`, `nodeIconUrl` |
| `src/lib/graph/elements.ts` | `toElements`: `GraphData` → elementos de Cytoscape |
| `src/server/queries/graph.ts` | `getGraph(...)` llama a la RPC |
| `src/components/pages/page-preview-card-view.tsx` | tarjeta de vista previa extraída de `mention-preview.tsx` |
| `src/components/graph/graph-canvas.tsx` | Cytoscape (cliente) + remontaje |
| `src/components/graph/graph-toolbar-view.tsx`, `graph-list-view.tsx`, `graph-notice-view.tsx` | filtros, tabla accesible, avisos |
| `src/components/graph/graph-screen.tsx` | estado cliente: tipos de arista, lista/grafo, tarjeta |
| `src/components/graph/local-graph-panel.tsx` | panel «Conexiones» de cada página |
| `src/app/w/[worldSlug]/grafo/page.tsx` | pantalla |
| `e2e/graph.spec.ts` | Playwright |

---

### Task 1: `get_graph` del mundo entero (SQL + pgTAP)

**Files:**
- Create: `supabase/migrations/20261122120000_graph.sql`
- Create: `supabase/tests/graph.test.sql`

**Interfaces:**
- Produces: `public.get_graph(p_world_id uuid, p_center_page_id uuid default null, p_hops integer default 1, p_collection_ids uuid[] default null, p_include_orphans boolean default false, p_as_participation uuid default null) returns jsonb` con la forma
  `{"nodes":[{"id","title","icon","kind","collection_id","degree"}],"edges":[{"id","kind","source","target","label"}],"collections":[{"id","name","count"}],"truncated":bool,"trimmed":bool,"total_nodes":int}`. En esta tarea `p_center_page_id` y `p_hops` se aceptan pero se ignoran (la Tarea 2 los implementa). No miembro del mundo ⇒ devuelve `null`.

- [ ] **Step 1: Escribir `supabase/tests/graph.test.sql`** (modelo de fixtures: `supabase/tests/block_mentions.test.sql`: usuarios gm/ana/bruno, mundo Eldoria, campaña Norte, partida Los Lobos, participaciones de Lyra y Tork; funciones `pg_temp.act_as` / `as_admin`). Casos, cada uno con su `is`/`ok` y descripción en español:
  - **Visibilidad de nodos:** el GM recibe todas las páginas con aristas; Ana no recibe una página `visibility='gm'` ni como nodo ni como `source`/`target` de ninguna arista; tampoco una página con `deleted_at`, una `item`, una `ability`, ni una con `journal_participation_id`.
  - **Aristas de mención:** una mención en un bloque `all` entre dos páginas `all` llega a Ana; la misma mención en un bloque `gm` no llega; una mención hacia página oculta no llega. Dos bloques que mencionan a la misma página ⇒ **una** arista. Una página que se menciona a sí misma ⇒ ninguna arista.
  - **Aristas de relación:** propiedad de relación visible llega con `label` = nombre de la propiedad; con la columna (definición) oculta, con el valor oculto o con destino oculto, no llega. Dos propiedades de relación entre el mismo par ⇒ dos aristas.
  - **Expansión inactiva:** una página de una expansión no activa en la partida de Ana no aparece.
  - **Huérfanas:** una página visible sin aristas no aparece por defecto y sí con `p_include_orphans = true`.
  - **Colecciones:** `collections` solo trae las de carpeta raíz visible, con `count` de páginas visibles; un nodo de una colección cuya carpeta raíz Ana no ve sale con `collection_id` nulo; `p_collection_ids` deja solo esos nodos y las aristas entre ellos.
  - **`degree`:** cuenta solo aristas devueltas.
  - **Ver como:** el GM con `p_as_participation` = Lyra recibe exactamente lo mismo que Ana; un jugador que manda `p_as_participation` recibe lo mismo que sin mandarlo.
  - **Tope:** (como admin) insertar 1 501 páginas `all` enlazadas en cadena; Ana recibe `truncated = true`, `total_nodes = 1501` y `nodes`/`edges` vacíos; con `p_collection_ids` de una colección chica, recibe datos.
  - **Permisos:** `anon` no puede ejecutar (`throws_ok ... '42501'`); un usuario que no es miembro del mundo recibe `null`.
  Planear con `select plan(N)` al contar los casos.

- [ ] **Step 2: Correr y ver rojo.** Run: `pnpm.cmd db:test` (o `supabase test db supabase/tests/graph.test.sql`). Expected: FAIL (`function public.get_graph(...) does not exist`).

- [ ] **Step 3: Escribir la migración `20261122120000_graph.sql`.** Contenido:
  - `create index links_world_idx on public.links (world_id);`
  - `get_graph` como función `plpgsql stable security definer set search_path = ''` con la firma de Interfaces. Pasos internos: (1) `return null` si `p_world_id` no está en `public.my_world_ids()`; (2) `perform public.apply_view_as(p_world_id, p_as_participation)`; (3) CTE `vp_all`: páginas visibles según las reglas de Global Constraints; (4) CTE `vp`: `vp_all` filtrada por `p_collection_ids` si no es nulo; (5) CTE `ve`: dos `select` unidos (mención y relación) copiando las condiciones de `get_page_backlinks` (migración `20261028120100_collections.sql`, líneas ~575-607) pero con `target` también en `vp` y `source <> target`, agrupados por (source, target, kind, label); `id` = `left(md5(kind||source||target||coalesce(label,'')),16)`; (6) nodos = `vp` con al menos una arista, o todos si `p_include_orphans`; `degree` = aristas incidentes devueltas; (7) `collections`: `public.collections` con página raíz visible (misma regla de nodo, pero sin excluir `folder`), `name` = título de la raíz, `count` = filas de `vp_all` con ese `collection_id`; (8) si `count(nodes) > 1500` y no hay centro ⇒ `nodes` y `edges` vacíos, `truncated = true`; siempre `total_nodes`.
  - `revoke execute on function public.get_graph(uuid, uuid, integer, uuid[], boolean, uuid) from public, anon; grant execute ... to authenticated;`
  - Comentario de cabecera en español explicando que no se enmascara con «???» (F-05, PERM-03).

- [ ] **Step 4: Aplicar y ver verde.** Run: `supabase migration up` y luego `pnpm.cmd db:test`. Expected: `graph.test.sql` PASS y el resto de pgTAP sigue verde.

- [ ] **Step 5: Commit**
```bash
git add supabase/migrations/20261122120000_graph.sql supabase/tests/graph.test.sql
git commit -m "feat(graph): función get_graph con visibilidad calculada en la base

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Grafo local (saltos) y tope local

**Files:**
- Create: `supabase/migrations/20261122120100_graph_local.sql`
- Modify: `supabase/tests/graph.test.sql` (agregar casos y subir `plan`)

**Interfaces:**
- Consumes: `get_graph` de la Tarea 1 (misma firma). Se reemplaza con `create or replace`.
- Produces: con `p_center_page_id` no nulo, `get_graph` devuelve el vecindario a `least(greatest(p_hops,1),3)` saltos sobre aristas visibles; `p_collection_ids` e `p_include_orphans` se ignoran (el centro siempre se incluye aunque no tenga aristas); tope de 500 nodos por cercanía (empate: título) y `trimmed = true` si recortó; `truncated` siempre `false` en este modo; centro oculto/inexistente/de otro mundo ⇒ `{"nodes":[],"edges":[],"collections":[],"truncated":false,"trimmed":false,"total_nodes":0}` (igual para todos los casos).

- [ ] **Step 1: Agregar casos al pgTAP** (rojo primero):
  - 1 salto desde A devuelve A y sus vecinos; 2 saltos suma los de los vecinos; `p_hops = 9` se trata como 3; `p_hops = 0` como 1.
  - **Camino por página oculta no cuenta:** A → H(oculta) → C; Ana, con 3 saltos desde A, **no** recibe C (el GM sí).
  - Centro oculto para Ana, centro borrado y centro inexistente devuelven **exactamente el mismo `jsonb`** (`is(...)`).
  - Centro sin aristas: devuelve solo el centro.
  - Tope local: cadena de 600 páginas visibles, 3 saltos ⇒ 500 nodos, `trimmed = true`, y quedan las más cercanas al centro.
  - Ver como: igual que en el mundo entero.

- [ ] **Step 2: Correr y ver rojo.** Run: `pnpm.cmd db:test`. Expected: FAIL en los casos nuevos.

- [ ] **Step 3: Escribir `20261122120100_graph_local.sql`:** `create or replace function public.get_graph(...)` con el cuerpo de la Tarea 1 más la rama de centro: consulta recursiva (`with recursive`) sobre `ve` tratando las aristas como no dirigidas, acumulando distancia mínima, cortada en `hops`; luego recorte a 500 por (distancia, título). Reaplicar `revoke`/`grant`. Si la función completa es larga, factorizar `public.graph_visible_edges(...)` no es necesario: copiar el cuerpo es aceptable (la migración anterior ya está aplicada y no se puede editar).

- [ ] **Step 4: Aplicar y ver verde.** Run: `supabase migration up` y `pnpm.cmd db:test`. Expected: todo PASS.

- [ ] **Step 5: Commit**
```bash
git add supabase/migrations/20261122120100_graph_local.sql supabase/tests/graph.test.sql
git commit -m "feat(graph): grafo local por saltos sobre aristas visibles

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Piezas puras `src/lib/graph/`

**Files:**
- Create: `src/lib/graph/types.ts`, `data.ts`, `params.ts`, `style.ts`, `elements.ts` y un `*.test.ts` por cada uno (salvo `types.ts`).

**Interfaces:**
- Produces (`types.ts`):
  `type GraphEdgeKind = "mention" | "relation"`; `type GraphNode = { id: string; title: string; icon: string | null; kind: "page" | "folder"; collectionId: string | null; degree: number }`; `type GraphEdge = { id: string; kind: GraphEdgeKind; source: string; target: string; label: string | null }`; `type GraphCollection = { id: string; name: string; count: number }`; `type GraphData = { nodes: GraphNode[]; edges: GraphEdge[]; collections: GraphCollection[]; truncated: boolean; trimmed: boolean; totalNodes: number }`; `const GRAPH_NODE_CAP = 1500`, `GRAPH_LOCAL_CAP = 500`, `GRAPH_MAX_HOPS = 3`.
- Produces (`data.ts`): `parseGraphData(raw: unknown): GraphData | null` (zod; `null` si no es un objeto con la forma de la RPC; convierte snake_case a camelCase).
- Produces (`params.ts`): `type GraphParams = { collectionIds: string[]; focus: string | null; hops: 1 | 2 | 3; orphans: boolean }`; `parseGraphParams(query: Record<string, string | string[] | undefined>): GraphParams` (claves `c` — ids separados por coma, solo uuid válidos, máx. 10 —, `foco` — uuid —, `saltos` — entero 1..3, default 1 —, `huerfanas` — `"1"`); `graphHref(worldSlug: string, params: Partial<GraphParams>): string` (omite lo que está en su valor por defecto; ruta `/w/<slug>/grafo`).
- Produces (`style.ts`): `nodeSize(degree: number, maxDegree: number): number` (24–56 px, raíz cuadrada; `maxDegree <= 0` ⇒ 24); `collectionColors(collections: GraphCollection[], theme: { bg: string; accent: string; text: string }): Map<string, string>` (cada color con `contrastRatio(color, theme.bg) >= 3`, deterministas, distintos entre sí mientras se pueda; sin colección = `theme.text`); `edgeStyle(kind: GraphEdgeKind): { width: number; lineStyle: "solid"; opacityKey: "muted" | "normal"; arrow: boolean }` (mención fina y gris, sin flecha; relación sólida con flecha); `nodeIconUrl(icon: string | null, worldSlug: string): string | null` (emoji ⇒ `data:image/svg+xml,...` con el emoji; `asset:<uuid>` ⇒ `/w/<slug>/imagen/<uuid>`; nulo o inválido ⇒ `null`; usar `parsePageIcon` de `src/lib/theme/page-icon.ts`).
- Produces (`elements.ts`): `toElements(data: GraphData, options: { enabledKinds: ReadonlySet<GraphEdgeKind>; worldSlug: string; colors: Map<string, string>; fallbackColor: string }): { nodes: ElementDefinition[]; edges: ElementDefinition[] }` (`ElementDefinition` de `cytoscape`; no deja aristas cuyo extremo falte; el nodo lleva `data: { id, label, color, size, icon }`).

- [ ] **Step 1: Tests que fallan**, uno por pieza:
  - `data.test.ts`: acepta la forma de la RPC y mapea `collection_id`→`collectionId`, `total_nodes`→`totalNodes`; devuelve `null` para `null`, `"x"` y un objeto sin `nodes`.
  - `params.test.ts`: `{}` ⇒ `{ collectionIds: [], focus: null, hops: 1, orphans: false }`; `saltos=99`, `saltos=0` y `saltos=abc` ⇒ 1 (99 ⇒ 3); `c=no-uuid,<uuid válido>` ⇒ solo el válido; `foco` repetido (array) toma el primero válido; `huerfanas=quizas` ⇒ `false`; `graphHref("eldoria", {})` ⇒ `/w/eldoria/grafo`; `graphHref("eldoria", { focus: ID, hops: 2 })` ⇒ `/w/eldoria/grafo?foco=<ID>&saltos=2`.
  - `style.test.ts`: `nodeSize(0, 0) === 24`, `nodeSize(100, 100) === 56`, monótona; `collectionColors` con 12 colecciones y fondos claro y oscuro: todos con contraste ≥ 3 y sin repetidos entre las primeras 8; `nodeIconUrl("🗡️", "eldoria")` empieza con `data:image/svg+xml`; `nodeIconUrl("asset:<uuid>", "eldoria")` ⇒ `/w/eldoria/imagen/<uuid>`; `nodeIconUrl("asset:roto", "eldoria")` y `null` ⇒ `null`.
  - `elements.test.ts`: con `enabledKinds` sin `"relation"` no salen aristas de relación; una arista cuyo extremo no está en `nodes` se descarta; el tamaño del nodo sale de `nodeSize`.

- [ ] **Step 2: Run** `pnpm.cmd vitest run src/lib/graph`. Expected: FAIL (módulos inexistentes).

- [ ] **Step 3: Implementar** las firmas de Interfaces en los cinco archivos (`pnpm.cmd add cytoscape` y `pnpm.cmd add -D @types/cytoscape` solo si el tipo `ElementDefinition` no viene con el paquete; versión fija sin `^`, como `leaflet`/`konva`). `collectionColors`: rotar el matiz del acento del tema con paso áureo y ajustar la luminosidad hasta cumplir el contraste.

- [ ] **Step 4: Run** `pnpm.cmd vitest run src/lib/graph`. Expected: PASS.

- [ ] **Step 5: Commit**
```bash
git add src/lib/graph package.json pnpm-lock.yaml
git commit -m "feat(graph): piezas puras del grafo (datos, parámetros, estilo y elementos)

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Consulta del servidor y tipos de la base

**Files:**
- Create: `src/server/queries/graph.ts`, `src/server/queries/graph.test.ts`
- Modify: `src/lib/database.types.ts` (regenerado)

**Interfaces:**
- Consumes: `parseGraphData`, `GraphParams` (Tarea 3); `createSupabaseServerClient` (`src/server/supabase`).
- Produces: `getGraph(worldId: string, params: GraphParams, viewAs?: string | null): Promise<GraphData | null>` — llama `rpc("get_graph", { p_world_id, p_center_page_id: params.focus ?? undefined, p_hops: params.hops, p_collection_ids: params.collectionIds.length ? params.collectionIds : undefined, p_include_orphans: params.orphans, ...(viewAs ? { p_as_participation: viewAs } : {}) })` y devuelve `parseGraphData(data)` (`null` ante error o forma inválida). Sin `"use cache"`.

- [ ] **Step 1: Regenerar tipos.** Run: `pnpm.cmd db:types`. Expected: `database.types.ts` incluye `get_graph`. Verificar que `git diff --stat` solo muestra ese archivo con el cambio esperado.

- [ ] **Step 2: Test que falla** `graph.test.ts` (modelo: `src/server/queries/maps.test.ts`, con el cliente de Supabase simulado): con `focus` y `hops: 2` la RPC recibe `p_center_page_id` y `p_hops: 2`; sin `viewAs` no manda `p_as_participation`; con `viewAs` lo manda; una respuesta inválida ⇒ `null`.

- [ ] **Step 3: Run** `pnpm.cmd vitest run src/server/queries/graph.test.ts`. Expected: FAIL.

- [ ] **Step 4: Implementar** `getGraph` en `src/server/queries/graph.ts` (con `import "server-only"`, como `links.ts`).

- [ ] **Step 5: Run** `pnpm.cmd vitest run src/server/queries/graph.test.ts` y `pnpm.cmd typecheck`. Expected: PASS.

- [ ] **Step 6: Commit**
```bash
git add src/server/queries/graph.ts src/server/queries/graph.test.ts src/lib/database.types.ts
git commit -m "feat(graph): consulta getGraph y tipos de la base

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Tarjeta de vista previa compartida y lienzo Cytoscape

**Files:**
- Create: `src/components/pages/page-preview-card-view.tsx`, `src/components/pages/page-preview-card-view.test.tsx`
- Modify: `src/components/links/mention-preview.tsx` (usar la tarjeta extraída; sin cambiar su comportamiento)
- Create: `src/components/graph/graph-canvas.tsx`, `src/types/cytoscape-fcose.d.ts`
- Modify: `package.json` (`cytoscape-fcose`)

**Interfaces:**
- Produces: `PagePreviewCardView({ preview, worldSlug }: { preview: PagePreview | null | "loading"; worldSlug: string })` — el contenido de la tarjeta de `mention-preview.tsx` (líneas ~206-258: cargando, no disponible, imagen, título con ícono, ruta, aviso «no sabe», resumen, propiedades, enlace «Abrir»), sin el contenedor posicionado.
- Produces: `GraphCanvas(props: { data: GraphData; enabledKinds: ReadonlySet<GraphEdgeKind>; worldSlug: string; focusId?: string | null; onHover(node: { id: string; x: number; y: number } | null): void; onSelect(node: { id: string; x: number; y: number; touch: boolean }): void })` exportado ya envuelto con el remontaje por `Activity`; el contenedor lleva `role="img"`, `aria-label` con la cantidad de nodos, `data-graph-nodes`, `data-graph-edges`, `data-graph-ready` (`"true"` al terminar el layout) y, solo con ≤ 200 nodos, `data-node-positions` (JSON `{ [id]: [x, y] }` en píxeles de pantalla, actualizado tras layout, pan y zoom; sirve a Playwright).

- [ ] **Step 1: Test que falla** `page-preview-card-view.test.tsx` (`renderToStaticMarkup`): `"loading"` muestra el texto de carga; `null` el de no disponible; una vista previa con `knownByActive: false` muestra el aviso; con propiedades las lista; el enlace «Abrir» apunta a `pageHref(worldSlug, id, title)`.

- [ ] **Step 2: Run** `pnpm.cmd vitest run src/components/pages/page-preview-card-view.test.tsx`. Expected: FAIL.

- [ ] **Step 3: Extraer** la tarjeta a `page-preview-card-view.tsx` y hacer que `mention-preview.tsx` la use. **Run** `pnpm.cmd vitest run src/components` y la suite e2e de menciones no se corre aquí; verificar a mano que `mention-preview.tsx` solo cambió el cuerpo de la tarjeta. Expected: PASS.

- [ ] **Step 4: Implementar `graph-canvas.tsx`.** `"use client"`. Un componente interno crea la instancia de Cytoscape en `useEffect` (import dinámico de `cytoscape` y `cytoscape-fcose`; registrar `fcose` una sola vez), la destruye al desmontar, y recrea los elementos cuando cambian `data` o `enabledKinds`. Colores: leer `--wiki-bg`, `--wiki-accent`, `--wiki-text`, `--wiki-text-muted`, `--wiki-panel-border` con `getComputedStyle(document.documentElement)` al montar y al cambiar el atributo `style`/`class` de `<html>` (un `MutationObserver`); el estilo del nodo toma `data.color`, `data.size` e imagen de fondo = `data.icon` (si falla la carga, queda el círculo). Layout `fcose` según Global Constraints; nodo `focusId` con borde más grueso. Eventos: `mouseover`/`mouseout` de nodo ⇒ `onHover` (solo ratón); `tap` en nodo ⇒ `onSelect` con `touch` según `matchMedia("(pointer: coarse)")`. El envoltorio exportado repite el patrón de `map-canvas.tsx:280-288` (`useLayoutEffect` que incrementa una `generation` en su limpieza y la usa de `key`).

- [ ] **Step 5: Typecheck y lint.** Run: `pnpm.cmd typecheck` y `pnpm.cmd lint`. Expected: sin errores. (Cytoscape no se prueba con Vitest —no hay DOM—; lo cubre Playwright en la Tarea 8.)

- [ ] **Step 6: Commit**
```bash
git add src/components/pages src/components/links/mention-preview.tsx src/components/graph/graph-canvas.tsx src/types package.json pnpm-lock.yaml
git commit -m "feat(graph): lienzo Cytoscape y tarjeta de vista previa compartida

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Partes `*View`: filtros, lista, avisos

**Files:**
- Create: `src/components/graph/graph-toolbar-view.tsx`, `graph-list-view.tsx`, `graph-notice-view.tsx` y un `.test.tsx` por cada uno
- Modify: `src/i18n/es.ts` (bloque `graph`)

**Interfaces:**
- Produces: `GraphToolbarView({ worldSlug, params, collections, enabledKinds, mode, onToggleKind(kind): void, onModeChange(mode: "graph" | "list"): void })` — selector de colección y de saltos (enlaces/formulario `GET` que usan `graphHref`), casillas «Menciones» y «Relaciones», «Mostrar páginas sin conexiones», interruptor «Ver como lista». `GraphListView({ data, worldSlug })` — tabla con columnas Origen, Conexión (tipo + etiqueta) y Destino; cada título es un `Link` a la página (`pageHref`) con `data-mention-id` para reutilizar la vista previa. `GraphNoticeView({ kind: "empty" | "truncated" | "trimmed" | "notFound", totalNodes?: number, collections?: GraphCollection[], worldSlug: string })` — `truncated` lista las colecciones con su cantidad como enlaces `graphHref(...{ collectionIds: [id] })` y explica cómo abrir el grafo local; `trimmed` avisa que se muestran las páginas más cercanas.

- [ ] **Step 1: Tests que fallan** (`renderToStaticMarkup`): la barra marca como seleccionadas la colección y los saltos de `params`; con `enabledKinds` sin `relation` la casilla de relaciones no está marcada; la lista muestra una fila por arista y vincula origen y destino; `GraphNoticeView` `empty` dice que no hay nada que mostrar, `truncated` incluye un enlace por colección con `?c=<id>` y el total, `notFound` no menciona ningún título.

- [ ] **Step 2: Run** `pnpm.cmd vitest run src/components/graph`. Expected: FAIL.

- [ ] **Step 3: Implementar** las tres partes y las claves `es.graph.*` (título «Grafo», etiquetas de filtros, avisos, «Ver como lista», «Abrir página»…). Usar `rounded-wiki`, `.wiki-surface` y tokens `text-wiki-*`.

- [ ] **Step 4: Run** `pnpm.cmd vitest run src/components/graph`. Expected: PASS.

- [ ] **Step 5: Commit**
```bash
git add src/components/graph src/i18n/es.ts
git commit -m "feat(graph): barra de filtros, lista accesible y avisos

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Pantalla «Grafo», entrada de la barra lateral y panel «Conexiones»

**Files:**
- Create: `src/components/graph/graph-screen.tsx`, `src/components/graph/local-graph-panel.tsx`, `src/app/w/[worldSlug]/grafo/page.tsx`
- Modify: `src/components/shell/sidebar.tsx`, `src/components/shell/app-shell.tsx`, `src/app/w/[worldSlug]/layout.tsx`, `src/app/w/[worldSlug]/p/[pageId]/page.tsx`

**Interfaces:**
- Consumes: `getGraph`, `parseGraphParams`, `graphHref`, `GraphCanvas`, vistas de la Tarea 6, `PagePreviewCardView`, `getPagePreview` (`src/server/actions/links.ts`), `getViewAs`, `getWorldContext`.
- Produces: `GraphScreen({ data, params, worldSlug }: { data: GraphData; params: GraphParams; worldSlug: string })` (cliente): guarda `enabledKinds` y `mode`; hover (ratón) ⇒ tarjeta posicionada con retraso de 350 ms; `tap` táctil ⇒ tarjeta fija abajo con botón «Abrir página»; clic de ratón ⇒ `router.push(pageHref(...))`; al volver el foco (`visibilitychange` a visible) ⇒ `router.refresh()`. Muestra `GraphNoticeView` cuando `data.nodes` está vacío, `truncated` o `trimmed`. `LocalGraphPanel({ pageId, worldSlug, initial }: ...)` (cliente): sección plegable «Conexiones» (cerrada por defecto en pantallas < 768 px), carga con `getGraph` mediante una server action solo al desplegar, selector de saltos 1–3, enlace «Ver en el grafo» a `graphHref(worldSlug, { focus: pageId, hops })`.

- [ ] **Step 1: Sidebar.** Agregar `graphHref?: string` a `SidebarProps`, a `sections` (`graph: true` en el ítem `es.nav.graph`) y a `AppShell` y al layout (`graphHref={`/w/${world.slug}/grafo`}`), igual que `mapsHref` (`sidebar.tsx:34-52,149-166`, `app-shell.tsx`, `layout.tsx:91`). Actualizar el test de sidebar si existe.

- [ ] **Step 2: Pantalla.** `grafo/page.tsx` sigue el modelo de `catalogo/page.tsx` (`Suspense` + componente async que espera `params` y `searchParams`): `getWorldContext` (404 si no hay), `getViewAs`, `parseGraphParams`, `getGraph(world.id, params, viewAs?.id)`; `null` ⇒ `notFound()`; renderiza título, `GraphScreen`. Metadatos: `title: `${es.graph.title} — ${es.app.name}``.

- [ ] **Step 3: Server action para el panel.** En `src/server/actions/graph.ts`: `loadLocalGraph(worldSlug: string, pageId: string, hops: number): Promise<GraphData | null>` (valida uuid con zod, resuelve el mundo y «ver como», llama `getGraph`).

- [ ] **Step 4: Panel en la página.** Insertar `<LocalGraphPanel ... />` justo después de `<Backlinks ... />` en `p/[pageId]/page.tsx:527`, solo para páginas de tipo `page` o `folder` con permiso de lectura (las mismas condiciones que ya muestran `Backlinks`).

- [ ] **Step 5: Verificación.** Run: `pnpm.cmd typecheck`, `pnpm.cmd lint`, `pnpm.cmd vitest run`. Expected: sin errores. Arrancar `preview_start` del servidor de desarrollo y abrir `/w/eldoria/grafo` como GM: el grafo se dibuja, el hover muestra la tarjeta y el clic abre la página (el navegador integrado no carga imágenes servidas por el service worker: no es un fallo).

- [ ] **Step 6: Commit**
```bash
git add src/components src/app src/server/actions/graph.ts
git commit -m "feat(graph): pantalla Grafo, entrada de la barra lateral y panel Conexiones

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Seed, e2e y canario

**Files:**
- Modify: `supabase/seed.sql` (solo lo que falte para cubrir los casos de abajo; ya hay páginas ocultas con `CANARIO-`, la papelera, un bloque oculto que menciona a la Capitana Vesna y una relación a una página de Arena)
- Create: `e2e/graph.spec.ts`
- Modify: `e2e/canary.spec.ts` (recorrer `/w/eldoria/grafo` con y sin lista, y el panel de la página de NPC, dentro del test canario principal)

**Interfaces:**
- Consumes: helpers de `e2e/helpers.ts` (`person`, `signIn`, `watchLeaks`, `playAs`, `playLosLobos`, `shown`).

- [ ] **Step 1: Completar el seed** (solo si falta): una arista de mención y otra de relación hacia una página oculta con `CANARIO-` en el título, y una mención en un bloque `gm` de una página visible hacia otra visible (la arista no debe llegar a Ana aunque ambos extremos se vean). Anotar en el seed qué `CANARIO-` corresponde a cada caso.

- [ ] **Step 2: Escribir `e2e/graph.spec.ts`** (rojo hasta que la pantalla exista; ya existe, así que debe poder pasar):
  - GM y Ana abren `/w/eldoria/grafo`: el contenedor tiene `data-graph-ready="true"`; Ana tiene menos nodos y aristas que el GM (`data-graph-nodes`, `data-graph-edges`); con «Ver como lista» las filas de Ana no contienen `CANARIO-` y el GM ve la fila de la arista oculta.
  - Filtro por colección (`?c=<id del Bestiario>`) deja solo esas páginas; abrir el mundo entero con el Bestiario (308 páginas) sigue por debajo del tope y dibuja.
  - Grafo local desde «Capitana Vesna»: panel «Conexiones» desplegable con 1 salto; selector a 2; «Ver en el grafo» abre `?foco=…&saltos=…`.
  - Hover sobre un nodo (usando `data-node-positions` del grafo local) muestra el `dialog` con el título; clic navega a la página.
  - Móvil (`viewport 375×812`, `hasTouch`): `tap` en un nodo abre la tarjeta con «Abrir página» y NO navega; el botón navega.
  - Volver con «Atrás» tras abrir una página: el canvas vuelve a tener `data-graph-ready="true"` (remontaje bajo `Activity`).
  - «Ver como…» (GM mirando como Lyra): las cifras igualan a las de Ana.
  - Mundo sin páginas visibles: usar un jugador sin acceso (si el seed no lo permite, probar con `?c=<uuid inexistente>` y comprobar el aviso «vacío»).
  - `watchLeaks(page, ["CANARIO-"])` activo para Ana y Bruno durante todo el spec; `expect(await leaks()).toEqual([])`.
  Fijar la partida con `playAs(...)`/`playLosLobos(gm)` al principio (la base de CI parte limpia).

- [ ] **Step 3: Ampliar `canary.spec.ts`:** dentro del test «el secreto nunca viaja», después de los mapas: abrir `/w/eldoria/grafo`, activar «Ver como lista», volver a la página de NPC (`NPC_PAGE`) y desplegar «Conexiones». `leaksSoFar()` ya revisa todas las respuestas, y `/w/eldoria/grafo?foco=<id de una página oculta>` debe mostrar el aviso de «no encontrada» sin ningún título.

- [ ] **Step 4: Correr.** Run: `pnpm.cmd e2e e2e/graph.spec.ts` (el e2e local acumula estado sucio y el servidor :3000 puede estar caído; el CI sobre base limpia es la verdad). Expected: PASS o fallos solo por infraestructura local, que se confirman en CI.

- [ ] **Step 5: Commit**
```bash
git add supabase/seed.sql e2e/graph.spec.ts e2e/canary.spec.ts
git commit -m "test(graph): e2e del grafo y canario de fugas

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Verificación completa, revisión, PR y cierre

**Files:** ninguno nuevo; docs después del merge.

- [ ] **Step 1: Chequeo local.** Run: `pnpm.cmd check` y `pnpm.cmd db:test`. Expected: todo verde.
- [ ] **Step 2: Revisión final del branch** por un revisor fresco (Sonnet, nunca Opus) con foco en seguridad (fugas por la función, `degree` o conteos), rendimiento (1 500 nodos) y el remontaje. Cada hallazgo se arregla con un test que pasa de rojo a verde y se commitea aparte.
- [ ] **Step 3: PR y CI.** `git push -u origin f10a-grafo`, `gh pr create` (descripción en español, termina con la línea de atribución), esperar CI verde (`gh run rerun <id> --failed` si falla por infraestructura de GitHub). Vincular el PR con `mcp__ccd_pr__get_status` / `bind_pr`.
- [ ] **Step 4: Aplicar migraciones al proyecto remoto ANTES de mergear.** Con `supabase/config.toml` guardado aparte (stash) y restaurado después: `supabase db push`. Luego mergear el PR.
- [ ] **Step 5: Docs y memoria (después del merge):** `docs/ROADMAP.md` («Hecho 10a…»), `docs/DATA_MODEL.md` §3.5 (qué es real hoy: `get_graph`, sin `manual` ni `graph_positions` todavía), `docs/PERMISSIONS.md` (F-05 y nota de «Ver como»), `docs/DESIGN.md` (pantalla y panel), `docs/STRUCTURE.md` (Cytoscape + fcose, carpetas nuevas), `docs/QUESTIONS.md` (decisiones G-xx y diario/papelera), guía `docs/guias/F10a-grafo.md`, y la memoria `project-f10a-grafo.md` + línea en `MEMORY.md`. Commit y PR de docs aparte, como en la F9b.
- [ ] **Step 6: Mensaje final** en español: «Decisiones que tomé», «Menores diferidos» y qué probar a mano en Vercel y en el celular, con el comportamiento esperado de cada cosa.
