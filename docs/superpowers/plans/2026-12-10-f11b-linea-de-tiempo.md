# F11b — Línea de tiempo: plan de construcción

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** varias líneas de tiempo por mundo, con carriles, zoom, lista en celular, eventos ocultos por defecto y vista de línea de tiempo en las colecciones.

**Architecture:** tres tablas con la visibilidad efectiva de los mapas; los jugadores leen solo por RPC. Las cuentas de escala y apilado van en un motor puro `src/engines/timeline` sobre `src/engines/calendar`; la pantalla es un componente propio con HTML posicionado.

**Tech Stack:** Next 16 (Cache Components), Supabase (RLS, pgTAP), Zod 4, Vitest sin DOM, Playwright, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-10-f11b-linea-de-tiempo-design.md`

## Global Constraints

- Antes de escribir código de Next, leer la guía en `node_modules/next/dist/docs/` (AGENTS.md).
- Textos en español rioplatense en `src/i18n/es.ts` (clave `timeline`). Funciona a 375 px.
- Migraciones `20261202*` en adelante. No tocar `maps` ni `map_fog` (sí se pueden reemplazar funciones compartidas como `refresh_expansion`, sin cambiar lo que hacen con mapas).
- Nada de `db push` dentro de las tareas. No commitear `supabase/config.toml` ni `.claude/launch.json`. Base local compartida: se puede `db reset`.
- Límites: 20 líneas por mundo; 30 carriles y 2000 eventos por línea; nombre de línea 1–80, descripción ≤ 500; carril 1–60; título 1–120; texto corto ≤ 500.
- Colores de carril: `plata`, `rojo`, `azul`, `verde`, `violeta`, `dorado`. Precisión: `year`, `month`, `day`.
- Un jugador nunca recibe: eventos ocultos, líneas o carriles sin eventos visibles para él, ni id o título de una página que no ve.
- Commits en español (`feat(timeline): …`) con la línea `Co-Authored-By` de la sesión. Subagentes solo Haiku o Sonnet.

## Review Focus

1. Dos mil eventos con el zoom en milenios: se agrupan y la pantalla no se traba. → Tarea 1.
2. Línea sin eventos, o todos el mismo día: «ver todo» y los zooms no dividen por cero. → Tarea 1.
3. Calendario con meses cambiados después de cargar eventos: se siguen mostrando. → Tarea 1.
4. Fin anterior al inicio, o fin de otra precisión: el formulario y la base lo rechazan con un mensaje claro. → Tareas 2 y 5.
5. Página oculta o en la papelera enlazada desde un evento visible: ni RPC, ni vista previa, ni solicitudes dan su id o título. → Tareas 2 y 7.

---

### Task 1: Motor de línea de tiempo

**Files:** Create `src/engines/timeline/{types,scale,ticks,layout,index}.ts` y tests `{scale,ticks,layout}.test.ts`.

**Interfaces — Consumes:** `toDate`, `toDay`, `formatDate`, `eraOf`, `yearLength`, `Calendar`, `Precision`, `MAX_YEAR` de `@/engines/calendar`.
**Produces:**

```ts
type Scale = { fromDay: number; daysPerPixel: number };
type Span = { id: string; from: number; to: number };            // días inclusive
eventSpan(cal, e: { startDay: number; endDay: number | null; precision: Precision }): { from: number; to: number }
dayToX(s: Scale, day: number): number
xToDay(s: Scale, x: number): number
zoomAt(s: Scale, x: number, factor: number): Scale               // el día bajo x no se mueve; limita daysPerPixel a [1/80, 4000]
fitScale(spans: Span[], width: number): Scale                    // sin spans: un año desde el día 0
ticks(cal, s: Scale, width: number): { day: number; x: number; label: string; major: boolean }[]
eraBands(cal, s: Scale, width: number): { x: number; width: number; label: string }[]
type Placed = { kind: "event"; id: string; row: number; x: number; width: number }
            | { kind: "cluster"; ids: string[]; row: number; x: number; width: number; from: number; to: number };
layoutLane(spans: Span[], s: Scale, width: number): Placed[]     // máx. 3 filas; lo que no entra se agrupa
```

Reglas: precisión `year`/`month` ocupa todo el año o mes. Un evento mide como mínimo 12 px y reserva 120 px para el título al apilar. Solo se devuelve lo que toca `[-width, 2*width]`. Marcas: la unidad más fina de día, mes, año, 10, 100, 1000, 10 000 años que deje ≥ 70 px entre marcas.

- [ ] **Step 1: pruebas que fallan**, con el calendario de prueba de F11a (`Albor` 30, `Brumal` 28): `eventSpan` de precisión `year` en el día 0 = `{from:0,to:57}`; `month` en 41 = `{from:30,to:57}`; `xToDay(s, dayToX(s, d)) === d`; `zoomAt` deja fijo el día bajo el cursor y respeta los límites; `fitScale([], 800)` y `fitScale` de un solo día dan `daysPerPixel` finito y > 0; `ticks` a 1 día/20 px muestra días y a 4000 muestra miles de años, nunca más de `width/70 + 3`; `layoutLane` con 2 eventos pisados usa filas 0 y 1; con 2000 eventos y `daysPerPixel` 4000 devuelve menos de 50 elementos y la suma de `ids` más eventos sueltos es 2000; con meses de 28 un día calculado con 30 sigue dando marcas y tramos válidos; días negativos.
- [ ] **Step 2:** `pnpm vitest run src/engines/timeline` → FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5:** commit `feat(timeline): motor de escala, marcas y apilado`.

### Task 2: Base de datos

**Files:** Create `supabase/migrations/20261202120000_timelines.sql`, `supabase/tests/timelines.test.sql`; Modify `src/lib/database.types.ts`.

**Interfaces — Produces:**
- Tablas `timelines (id, world_id, calendar_id, name, description, position text, visibility default 'all', visible_to, eff_*, created_at, updated_at)`, `timeline_lanes (id, world_id, timeline_id, name, color, position text)`, `timeline_events (id, world_id, timeline_id, lane_id, title, summary, page_id, start_day bigint, end_day bigint, precision, expansion_id, visibility default 'gm', visible_to, eff_*, created_at, updated_at)`; claves compuestas con `world_id`; el carril debe ser de la misma línea; `end_day >= start_day`; `|días| ≤ 10^12`; borrar carril → `lane_id` null; borrar página → `page_id` null; borrar línea → cascada; auditoría y `set_updated_at`; límites por disparador (`23514`).
- Visibilidad: línea como `maps_compute_visibility` (sin expansión); evento = `combine_visibility(línea, evento)` y después `limit_to_expansion`; cascada línea → eventos; refresco al cambiar participaciones; `refresh_expansion` actualiza también eventos.
- RLS: solo el GM lee y escribe las tablas; jugadores y `anon`, nada.
- `calendars_check_delete` reemplazada: además bloquea (`23503`) si una línea usa el calendario y el mundo existe. FK de `calendar_id` con `on delete no action`.
- `list_timelines(p_world_id uuid, p_as_participation uuid default null) returns jsonb`: `[{id,name,description,calendarId,position,visibility,visibleTo}]` (los dos últimos solo GM). A un jugador, solo líneas visibles con algún evento visible.
- `get_timeline(p_timeline_id uuid, p_as_participation uuid default null) returns jsonb`: `{timeline:{…como arriba}, lanes:[{id,name,color,position}], events:[{id,laneId,title,summary,startDay,endDay,precision,page,visibility,visibleTo,expansionId}]}` o `null`. `page` = `{id,title,icon}`, `{hidden:true}` (existe y no la ve) o `null` (sin página o en la papelera). `visibility`, `visibleTo`, `expansionId` solo si `acts_as_gm`. Carriles: GM todos; jugador solo los que tienen eventos visibles. `security definer`, `search_path=''`, usan `apply_view_as` como `get_calendars`.

- [ ] **Step 1:** `timelines.test.sql` (patrón de `calendars.test.sql`): evento nace oculto; jugador recibe `[]` hasta que hay uno visible; con uno visible recibe línea, solo su carril y solo ese evento; página oculta llega `{"hidden":true}` y ni su id ni su título aparecen en el JSON; página en papelera → `null`; `custom` a una partida; línea oculta oculta todo; «ver como»; expansión inactiva oculta y al activarla aparece; jugador no lee tablas ni escribe; otro mundo nada; carril de otra línea `23514` o `23503`; fin < inicio `23514`; límites; calendario usado no se borra; `purge_world` sigue funcionando.
- [ ] **Step 2:** `pnpm db:reset && pnpm db:test` → falla el nuevo. **Step 3:** migración. **Step 4:** todo PASS; `pnpm db:types`.
- [ ] **Step 5:** commit `feat(timeline): tablas, visibilidad y lectura de líneas de tiempo`.

### Task 3: Leer y guardar desde la app

**Files:** Create `src/lib/timeline/{types,parse}.ts` (+ test), `src/server/queries/timelines.ts`, `src/server/actions/timelines.ts` (+ test).

**Interfaces — Produces:**
- Tipos `TimelineInfo`, `Lane`, `TimelineEvent` (campos de `get_timeline`, `page: {id,title,icon} | {hidden:true} | null`), `Timeline = {timeline, lanes, events}`.
- `parseTimelines(raw): TimelineInfo[]`, `parseTimeline(raw): Timeline | null` (descartan lo inválido).
- `listTimelines(worldId, viewAs?): Promise<TimelineInfo[] | null>`, `getTimeline(id, viewAs?): Promise<Timeline | null>`.
- Acciones (resultado `{ok:true,id?} | {ok:false,error}`, rechazan en «Ver como», comprueban que cada id sea del mundo, como `actions/calendars.ts`): `saveTimeline`, `deleteTimeline`, `saveLane`, `moveLane`, `deleteLane`, `saveEvent`, `deleteEvent`, `setEventsVisibility({worldSlug, ids, visibility, visibleTo})`.

- [ ] **Step 1:** pruebas de parse (válido, página oculta, basura → fuera) y de acciones (errores `42501`, `23503`, `23514`; Zod rechaza fin < inicio sin llamar a la base; id de otro mundo → no encontrado).
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `pnpm check` PASS. **Step 5:** commit `feat(timeline): lectura y guardado`.

### Task 4: Pantalla (lectura)

**Files:** Create `src/app/w/[worldSlug]/linea/page.tsx`, `src/components/timeline/{timeline-screen,timeline-list,timeline-canvas,event-detail}.tsx` (+ `timeline-list.test.tsx`, `timeline-canvas.test.tsx`); Modify `layout.tsx`, `sidebar.tsx`, `app-shell.tsx` (y `mobile-drawer.tsx` si repite props), `es.ts`.

**Interfaces — Consumes:** tareas 1 y 3, `getCalendars`. **Produces:** `TimelineList({calendar, lanes, events, onSelect, selected?, onToggle?})`; `TimelineCanvas({calendar, lanes, events, scale, width, onSelect, onZoomCluster})` sin estado.

Comportamiento: según el boceto del spec. «Cronología» de la barra pasa a «Línea de tiempo» con enlace. Selector de línea (`?linea=<id>`), conmutador Lista | Línea (arranca en Lista bajo 768 px), `− +`, «Ver todo», «Ir a fecha» (campos de la fecha de F11a, `DateInput` o `dateValue`), rueda y pellizco con `zoomAt`, arrastrar para desplazar. Eras como franjas. Detalle con fecha formateada según precisión, texto, enlace con la vista previa de menciones existente (`data-mention-id`) o «???». Lista: ordenada por fecha, separadores por era, filtro por carril. Estados vacíos del spec.

- [ ] **Step 1:** pruebas con `renderToStaticMarkup`: la lista ordena y separa por era (incluye antes de la era 1); «???» sin id; el canvas dibuja un carril por fila, «General» para los sin carril y «3 eventos» en un grupo.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `pnpm check` y `pnpm build` PASS.
- [ ] **Step 5:** commit `feat(timeline): pantalla de línea de tiempo`.

### Task 5: Edición del GM

**Files:** Create `src/components/timeline/{timeline-settings,event-form,bulk-visibility}.tsx`, `src/lib/timeline/form.ts` (+ test); Modify `timeline-screen.tsx`, `event-detail.tsx`, `es.ts`.

**Interfaces — Produces:** `EventForm({worldSlug, timelines, calendars, lanes, initial, onDone})` con `initial: Partial<{timelineId, title, pageId, pageTitle, …TimelineEvent}>`; `eventFromDraft(calendar, draft) : {ok:true, value} | {ok:false, error}`.

Crear, renombrar, ordenar y borrar líneas y carriles (borrar con confirmación); «quién la ve» con `visibility-picker`; evento con `DateInput` para inicio y fin (el fin usa la precisión del inicio), carril, texto, página (reusar `components/maps/page-search.tsx`), expansión (como en mapas) y quién lo ve (nace «Solo el GM»); aviso si se revela un evento en una línea oculta; en Lista, marcar varios y cambiar quién los ve. Sin calendarios: «Primero creá un calendario». Enter en un campo no envía el formulario.

- [ ] **Step 1:** `form.test.ts`: fin anterior → error en español; precisión sale del inicio; título vacío; antes de la era 1.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `pnpm check` PASS. **Step 5:** commit `feat(timeline): edición de líneas, carriles y eventos`.

### Task 6: «Agregar a la línea de tiempo» desde una página

**Files:** Create `src/components/timeline/add-from-page.tsx` (+ test); Modify `src/app/w/[worldSlug]/p/[pageId]/page.tsx`, `es.ts`.

Solo GM sin «Ver como», no en entradas de diario. Abre `EventForm` con título y página ya puestos; sin líneas, ofrece ir a crear una.

- [ ] **Step 1:** prueba: botón y estado «sin líneas». **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `pnpm check` y `pnpm build` PASS. **Step 5:** commit `feat(timeline): agregar un evento desde la página`.

### Task 7: Pedir información desde un «???» de un evento

**Files:** Create `supabase/migrations/20261202120100_requests_from_events.sql`, `supabase/tests/requests_from_events.test.sql`; Modify `src/server/queries/requests.ts`, `src/server/actions/requests.ts`, `src/components/requests/request-info.tsx`, `src/components/timeline/event-detail.tsx`, `src/app/w/[worldSlug]/solicitudes/**`, `es.ts`, `database.types.ts`.

**Interfaces — Produces:**
- `knowledge_requests.source_event_id` (FK `on delete set null`).
- `request_from_event(p_event_id uuid, p_message text, p_evidence_page_ids uuid[] default '{}') returns uuid`: mismas validaciones, errores y tope que `request_from_mention` (definición vigente en `20261107120000_block_mentions.sql`); el evento tiene que ser visible para quien pide y tener una página viva que no ve; si no, `P0002`.
- `my_knowledge_requests` (drop y create) agrega `source_event text` (título, solo si hoy ve el evento); el título de la página sigue la regla actual. `knowledge_request_source` devuelve además `{event_title}` para pedidos desde un evento.
- Bandeja y «Mis solicitudes»: «Desde la línea de tiempo: <título>».

- [ ] **Step 1:** pgTAP: pide desde evento visible con página oculta; no puede con evento oculto, sin página o ya visible; tope de 5; «Mis solicitudes» no da el título de la página; el GM ve el origen. Vitest de la acción.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `pnpm db:reset && pnpm db:test && pnpm check` PASS. **Step 5:** commit `feat(timeline): pedir información desde un evento`.

### Task 8: Vista «Línea de tiempo» en colecciones (DB-09)

**Files:** Create `supabase/migrations/20261202120200_timeline_view.sql`, `src/components/collections/collection-timeline.tsx` (+ test); Modify `src/lib/collections/views.ts` (+ test), `src/server/queries/collections.ts`, `collection-view.tsx`, `collection-embed.tsx` si hace falta, `supabase/tests/collection_views.test.sql`, `es.ts`.

**Interfaces — Produces:** `viewKinds` incluye `"timeline"`; `ViewConfig.dateColumn?: string`; el `check` de `kind` lo admite; `view_config_for` conserva `dateColumn` solo si está en las columnas visibles.

Cada entrada con fecha es un evento (título, enlace) de un solo carril, sobre el calendario de la columna, con `TimelineCanvas` y `TimelineList`; las sin fecha se listan aparte; sin columnas «Fecha», aviso; respeta el filtro y la búsqueda de la colección.

- [ ] **Step 1:** pruebas: pgTAP de `dateColumn` recortada al jugador; componente con una entrada sin fecha; `parseViewConfig` conserva `dateColumn`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `pnpm db:test && pnpm check && pnpm build` PASS. **Step 5:** commit `feat(timeline): vista de línea de tiempo en colecciones`.

### Task 9: Seed, e2e, guía y documentos

**Files:** Modify `supabase/seed.sql` (una línea en Eldoria con 2 carriles y 5 eventos, uno oculto con título canario), `e2e/canary.spec.ts`, docs; Create `e2e/timeline.spec.ts`, `docs/guias/F11b-linea-de-tiempo.md`.

- [ ] **Step 1:** `timeline.spec.ts`: GM crea línea, carril y evento desde la línea y otro desde una página; revela uno; `ana` lo ve en Línea y Lista, no ve el oculto ni en las respuestas de red; pide información desde un «???»; a 375 px sale la lista sin desborde. Canario con el título oculto.
- [ ] **Step 2:** `pnpm db:reset && CI=1 pnpm e2e e2e/timeline.spec.ts e2e/canary.spec.ts e2e/calendar.spec.ts` PASS.
- [ ] **Step 3:** guía «Qué probar» para principiante; DATA_MODEL, PERMISSIONS, STRUCTURE, ROADMAP.
- [ ] **Step 4:** `pnpm db:test && pnpm check && pnpm build` PASS. **Step 5:** commit `docs(timeline): guía, e2e y modelo de F11b`.

## Cierre (sesión principal)

Revisión de la rama → PR → CI verde → `git merge origin/main` si hace falta → respaldo (`datos-publicos-<fecha>-antes-f11b.sql`) → `db push --dry-run` (solo `20261202*`) → `db push` → merge → verificar Vercel.
