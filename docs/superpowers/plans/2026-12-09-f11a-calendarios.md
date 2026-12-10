# F11a — Calendarios: plan de construcción

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** calendarios configurables por mundo, pantalla «Calendario» con lunas y propiedad «Fecha» en fichas y tablas.

**Architecture:** la base guarda números de día y la configuración del calendario; un motor puro (`src/engines/calendar`) los convierte a texto. Las lunas van en tabla propia para que RLS esconda las secretas.

**Tech Stack:** Next 16 (Cache Components), Supabase (RLS, pgTAP), Zod 4, Vitest sin DOM (`renderToStaticMarkup`), Playwright, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-09-f11a-calendarios-design.md`

## Global Constraints

- Antes de escribir código de Next, leer la guía que corresponda en `node_modules/next/dist/docs/` (AGENTS.md).
- Textos de la interfaz en español rioplatense, siempre en `src/i18n/es.ts` (clave `calendar`).
- Migraciones nuevas: `20261201120000_*` en adelante (el PR 66 llega hasta `20261130*`). No tocar `maps` ni `map_fog`. Nada de `db push` en este plan hasta que el PR 66 esté mergeado.
- No commitear `supabase/config.toml` ni `.claude/launch.json`. La base local se comparte con otras sesiones: avisar antes de `db reset`.
- Límites: 1–40 meses de 1–200 días; 0 o 2–20 días de semana; 0–6 lunas con ciclo 2–1000; años ±1 000 000; nombre de calendario 1–60.
- Colores de luna: `plata`, `rojo`, `azul`, `verde`, `violeta`, `dorado`.
- Commits en español, estilo `feat(calendar): …`, con la línea `Co-Authored-By` de la sesión.
- Subagentes solo Haiku o Sonnet.

## Review Focus

1. Días negativos y anteriores al día de arranque: fecha, semana y luna correctas (sin `%` negativo). → Tarea 1.
2. El GM acorta un calendario con fechas guardadas: siguen mostrándose, nada se rompe. → Tarea 1.
3. Un valor «Fecha» cuyo calendario ya no existe (punto de guardado viejo): texto «Fecha (calendario borrado)», sin error. → Tarea 5.
4. Calendario guardado con configuración inválida o a medias: se descarta al leer, la pantalla no se cae. → Tarea 3.
5. Luna secreta en «Ver como…» y en la respuesta cruda a un jugador. → Tareas 2 y 7.

---

### Task 1: Motor de calendario

**Files:**
- Create: `src/engines/calendar/{types,convert,format,moons,month-grid,validate,example,index}.ts`
- Test: `src/engines/calendar/{convert,format,moons,validate}.test.ts`

**Interfaces — Produces** (todo reexportado desde `index.ts`):

```ts
type Month = { name: string; days: number };
type Era = { name: string; abbr: string; startYear: number }; // año interno
type CalendarConfig = { months: Month[]; weekdays: string[]; weekStyle: "continuous" | "monthly";
  eras: Era[]; beforeEra: { name: string; abbr: string } | null };
type Moon = { id: string; name: string; cycleDays: number; offsetDays: number; color: MoonColor; secret: boolean };
type Calendar = { id: string; name: string; epochDay: number; isDefault: boolean; config: CalendarConfig; moons: Moon[] };
type CalendarDate = { year: number; month: number /* 0.. */; day: number /* 1.. */ };
type Precision = "year" | "month" | "day";

yearLength(c: CalendarConfig): number
toDate(cal: Pick<Calendar,"epochDay"|"config">, day: number): CalendarDate
toDay(cal: Pick<Calendar,"epochDay"|"config">, date: CalendarDate): number
eraOf(c: CalendarConfig, year: number): { era: Era | { name: string; abbr: string } | null; number: number; index: number /* -1 = anterior */ }
yearFromEra(c: CalendarConfig, index: number, number: number): number
formatDate(cal, day: number, precision: Precision): string
weekdayOf(cal, day: number): number | null
moonPhase(moon: Pick<Moon,"cycleDays"|"offsetDays">, day: number): { value: number; name: PhaseName }
monthGrid(cal, year: number, month: number): { leading: number; days: { day: number; dayOfMonth: number }[] }
validateCalendar(config: CalendarConfig): string[]
exampleCalendar: { name: string; epochDay: number; config: CalendarConfig; moons: Omit<Moon,"id">[] }
```

Reglas: año interno 1 empieza en `epochDay`. `eraOf`: con `year < 1` y era anterior → número `1 - year`; sin ella pero con eras → primera era y número = `year`. Fase: `mod(day - offset, cycle) / cycle`; nombre = `floor(value*8 + 0.5) % 8`. Semana `continuous`: `mod(day - epochDay, n)`; `monthly`: `(día del mes - 1) % n`.
Ejemplo: 12 meses de 30 días (Albor, Brumal, Cosecha…), semana de 7 continua, lunas «Selene» (29, plata) e «Ira» (41, rojo, secreta), era «Era de Hierro» (E.H.) y anterior «Antes del Cataclismo» (A.C.).

- [ ] **Step 1: Pruebas que fallan** (calendario de prueba: meses `[{Albor,30},{Brumal,28}]`, `epochDay` 0, una era E.H. `startYear` 1, anterior A.C., semana `["a","b","c"]`):
  - `toDate(cal, 0)` = `{year:1, month:0, day:1}`; `toDate(cal, -1)` = `{year:0, month:1, day:28}`; `toDate(cal, 58)` = `{year:2, month:0, day:1}`.
  - ida y vuelta `toDay(toDate(d)) === d` para `d` de -5000 a 5000 con `epochDay` 0 y 123.
  - `formatDate(cal, 41, "day")` = `"12 de Brumal de 1 E.H."`; `"month"` → `"Brumal de 1 E.H."`; `"year"` → `"1 E.H."`; `formatDate(cal, -1, "year")` = `"1 A.C."`; sin eras, `-1` → `"0"`; con eras y sin anterior → `"0 E.H."`.
  - `yearFromEra` es la inversa de `eraOf` en dos eras (`startYear` 1 y 1203).
  - `weekdayOf(cal, -1)` = 2 (continua); en `monthly`, el primer día de cada mes es 0.
  - `moonPhase({cycleDays:8,offsetDays:0}, 0).name` = `"nueva"`, día 4 `"llena"`, día -4 `"llena"`.
  - `validateCalendar` devuelve un error por: 0 meses, 41 meses, mes de 0 días, 1 solo día de semana, eras desordenadas, primera era con `startYear` distinto de 1; `[]` para el ejemplo.
  - Foco 2: un día calculado con meses de 30 sigue dando una fecha válida con el calendario de meses de 28.
- [ ] **Step 2:** `pnpm vitest run src/engines/calendar` → FAIL (no existen).
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** mismo comando → PASS.
- [ ] **Step 5:** commit `feat(calendar): motor de calendario con eras, semanas y lunas`.

### Task 2: Base de datos

**Files:**
- Create: `supabase/migrations/20261201120000_date_property_enum.sql` (solo `alter type public.property_type add value 'date';`)
- Create: `supabase/migrations/20261201120100_calendars.sql`
- Create: `supabase/tests/calendars.test.sql`
- Modify: `src/lib/database.types.ts` (`pnpm db:types`)

**Interfaces — Produces:**
- Tablas `calendars (id, world_id, name, epoch_day bigint, config jsonb, is_default, created_at, updated_at)` y `calendar_moons (id, world_id, calendar_id, name, cycle_days, offset_days, color, secret, position int)`, claves compuestas con `world_id`, `on delete cascade`, un solo `is_default` por mundo (índice único parcial), `config` objeto de ≤ 20 000 caracteres, auditoría y `set_updated_at` como en `themes`.
- `get_calendars(p_world_id uuid, p_as_participation uuid default null) returns jsonb`: arreglo `[{id,name,epochDay,isDefault,config,moons:[{id,name,cycleDays,offsetDays,color,secret}]}]`; `[]` para quien no es miembro; usa `apply_view_as` como `get_page_infobox`; lunas secretas solo si `acts_as_gm`.
- `save_calendar(p_world_id uuid, p_id uuid, p_name text, p_epoch_day bigint, p_config jsonb, p_moons jsonb) returns uuid` (`security invoker`; `p_id` nulo crea; reemplaza las lunas; el primero del mundo queda predeterminado; > 6 lunas → `23514`).
- `set_default_calendar(p_id uuid) returns void` (`security invoker`).
- RLS: `calendars` select para `my_world_ids()`; `calendar_moons` select `world_id` del GM, o miembro y `not secret`; escribir solo GM; `anon` sin permisos.
- Disparador de borrado: falla `23503` si una fila de `property_definitions` (`config->>'calendar_id'`) o de `templates` (el id dentro de `infobox`) lo usa **y el mundo todavía existe**; si se borra el predeterminado, pasa a serlo el más antiguo.
- `page_property_values_check` reemplazada: para tipo `date`, `value` es `{day: entero|null, precision: "year"|"month"|"day"}` con `|day| ≤ 10^12`, si no `23514`.

- [ ] **Step 1:** `calendars.test.sql` (patrón de `themes.test.sql`, usuarios y mundo propios): GM crea y lee con 2 lunas; jugador recibe 1 luna (tabla directa y `get_calendars`) y `42501` al insertar o al llamar `save_calendar`; GM con `p_as_participation` recibe 1 luna; ajeno al mundo recibe `[]` y 0 filas; segundo calendario no es predeterminado y `set_default_calendar` cambia; borrar uno usado por propiedad o plantilla → `23503`; borrar el predeterminado promueve otro; `purge_world` con calendario en uso → `lives_ok`; valor `date` inválido → `23514`.
- [ ] **Step 2:** `pnpm db:reset && pnpm db:test` → falla solo `calendars.test.sql`.
- [ ] **Step 3:** escribir las dos migraciones.
- [ ] **Step 4:** `pnpm db:reset && pnpm db:test` → todo PASS. `pnpm db:types`.
- [ ] **Step 5:** commit `feat(calendar): tablas de calendarios, lunas secretas y permisos`.

### Task 3: Leer y guardar desde la app

**Files:**
- Create: `src/lib/calendar/parse.ts`, `src/lib/calendar/parse.test.ts`, `src/server/queries/calendars.ts`, `src/server/actions/calendars.ts`, `src/server/actions/calendars.test.ts`

**Interfaces — Consumes:** `Calendar`, `validateCalendar`, RPC de la tarea 2.
**Produces:**
- `calendarConfigSchema`, `calendarInputSchema` (nombre, `epochDay`, config, lunas); `parseCalendars(raw: unknown): Calendar[]` (descarta los que no validan).
- `getCalendars(worldId: string, viewAs?: string | null): Promise<Calendar[]>` con `cache()` de React.
- `saveCalendar({worldSlug, id: string | null, name, epochDay, config, moons})`, `deleteCalendar({worldSlug, id})`, `setDefaultCalendar({worldSlug, id})`: `Promise<{ok:true, id?:string} | {ok:false, error:string}>`, como `server/actions/theme.ts` (rechazan en «Ver como»).

- [ ] **Step 1:** pruebas: `parseCalendars` conserva uno válido y descarta uno sin meses, y devuelve `[]` con `null` (foco 4); las acciones devuelven error de «solo el GM» con `42501`, «en uso» con `23503`, «inválido» con `23514`, y no llaman a la base si Zod falla (mock como `theme.test.ts`).
- [ ] **Step 2:** `pnpm vitest run src/lib/calendar src/server/actions/calendars.test.ts` → FAIL.
- [ ] **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5:** commit `feat(calendar): lectura y guardado de calendarios`.

### Task 4: Pantalla «Calendario» y editor

**Files:**
- Create: `src/app/w/[worldSlug]/calendario/page.tsx`, `src/app/w/[worldSlug]/ajustes/calendarios/page.tsx`
- Create: `src/components/calendar/{moon-icon,month-view,calendar-screen,calendar-editor}.tsx`, `month-view.test.tsx`
- Modify: `src/app/w/[worldSlug]/layout.tsx`, `src/components/shell/{sidebar,app-shell}.tsx` (y `mobile-drawer.tsx` si repite las props), `src/app/w/[worldSlug]/ajustes/page.tsx` (enlace), `src/i18n/es.ts`

**Interfaces — Produces:** `MonthView({calendar, year, month, selectedDay, onSelect})` sin estado; `calendarHref` en `Sidebar`.

Comportamiento: «Calendario» en la barra lateral para todos (entrada nueva sobre «Cronología»). Selector de calendario (arranca en el predeterminado), anterior/siguiente mes, «Ir a fecha» (era, año, mes), detalle del día con fecha completa y fases. Grilla si la semana tiene 2–7 días; si no, lista. Sin calendarios: GM ve enlace «Crear calendario»; jugador, «Todavía no hay calendario». `MoonIcon` es SVG con `<title>` «Selene: llena». Editor: lista; «Nuevo» carga `exampleCalendar`; meses, semana y modo, eras (pide «empieza en el año ___ de la era anterior»), día de arranque, lunas con casilla «secreta»; vista previa con `MonthView`; errores de `validateCalendar`; aviso al cambiar meses de un calendario existente; borrar con confirmación.

- [ ] **Step 1:** `month-view.test.tsx` con `renderToStaticMarkup`: 28 días para Brumal; encabezados de semana; con 10 días de semana sale lista y no grilla; cada día lleva un `<title>` por luna recibida.
- [ ] **Step 2:** FAIL. **Step 3:** implementar.
- [ ] **Step 4:** `pnpm check` → PASS.
- [ ] **Step 5:** probar en el panel (`preview_start` «wiki») en PC y en `mobile`: crear el ejemplo, abrir como `ana`; arreglar lo que se vea mal.
- [ ] **Step 6:** commit `feat(calendar): pantalla Calendario y editor del GM`.

### Task 5: Propiedad «Fecha» en la ficha

**Files:**
- Create: `src/components/calendar/date-input.tsx`, `src/components/calendar/date-input.test.tsx`
- Modify: `src/lib/infobox/{schema,values}.ts` (+ tests), `src/server/queries/infobox.ts`, `src/server/actions/infobox.ts`, `src/components/infobox/{infobox-editor,infobox-view}.tsx`, `src/i18n/es.ts`

**Interfaces — Produces:**
- `propertyTypes` incluye `"date"`; `propertyConfigSchema.calendar_id?: uuid`; `propertyValueSchemas.date = {day: int|null, precision}`.
- `valueText(type, options, value, yesNo?, calendar?: Calendar | null): string | null`.
- `InfoboxProperty.calendar: Calendar | null` (resuelto en la consulta con `getCalendars`).
- `DateInput({calendar, value, onChange(value)})`: era, año, mes (opcional), día (opcional); la precisión sale de lo completado.
- `addProperty` acepta `calendarId` (obligatorio y del mundo si `type === "date"`); `setDateCalendar(propertyId, calendarId)`.

- [ ] **Step 1:** pruebas: `valueText("date", [], {day:41,precision:"day"}, undefined, cal)` = `"12 de Brumal de 1 E.H."`; `{day:null}` → `null`; con `calendar` `null` → `"Fecha (calendario borrado)"` (foco 3); `DateInput` muestra «Antes del Cataclismo» entre las eras.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. Al crear la propiedad se elige el calendario (predeterminado marcado); sin calendarios, el tipo sale deshabilitado con «Primero creá un calendario».
- [ ] **Step 4:** `pnpm check` → PASS.
- [ ] **Step 5:** commit `feat(calendar): propiedad Fecha en la infobox`.

### Task 6: Fecha en tablas, historial y solicitudes

**Files:**
- Modify: `src/lib/collections/table.ts` (+ test), `src/server/queries/collections.ts`, `src/server/actions/collections.ts`, `src/components/collections/{collection-table,table-cell}.tsx`, `src/lib/history/summary.ts` (+ test) y la consulta que lo alimenta, `src/server/queries/requests.ts`

**Interfaces — Consumes:** `DateInput`, `valueText` con calendario. **Produces:** `Column.calendar: Calendar | null`; `addColumn` acepta `calendarId`.

- [ ] **Step 1:** pruebas: `sortEntries` ordena -400, 3, 900 por número en ambos sentidos con las vacías al final; `filterEntries` con valor `"<58"` y `">=58"` sobre el día; `groupEntries` no ofrece fecha; el resumen del historial muestra «12 de Brumal de 1 E.H.» antes → después; la revisión de solicitudes devuelve el texto de la fecha y no `null`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar (el filtro de la tabla pide «antes de / desde», era y año, y arma el valor con `toDay` del primer día de ese año; reusar `numberRange`). Revisar vista galería y edición masiva.
- [ ] **Step 4:** `pnpm check` → PASS. **Step 5:** commit `feat(calendar): fechas en tablas, historial y solicitudes`.

### Task 7: Seed, e2e, guía y documentos

**Files:**
- Modify: `supabase/seed.sql` (calendario de ejemplo en Eldoria con las dos lunas), `e2e/canary.spec.ts`, `docs/{DATA_MODEL,PERMISSIONS,STRUCTURE,ROADMAP,QUESTIONS}.md`
- Create: `e2e/calendar.spec.ts`, `docs/guias/F11a-calendarios.md`

- [ ] **Step 1:** `calendar.spec.ts`: el GM abre Calendario y ve «Selene» e «Ira»; crea un calendario; agrega a una página visible una propiedad «Fecha» y la completa; `ana` ve la fecha escrita, abre Calendario y ve «Selene» y no «Ira» (revisar también las respuestas de red); en 375 px de ancho la pantalla no se desborda. Sumar «Ira» al canario como se hace con los otros secretos (foco 5).
- [ ] **Step 2:** `pnpm db:reset && pnpm e2e e2e/calendar.spec.ts e2e/canary.spec.ts` → PASS.
- [ ] **Step 3:** guía con «Qué probar» paso a paso; docs: tablas y reglas nuevas (anotar que las lunas pasaron a tabla propia), T-02 y T-03 a «Resueltas», ROADMAP F11a.
- [ ] **Step 4:** `pnpm check`, `pnpm db:test`, `pnpm build`, `pnpm prettier --check .` → PASS.
- [ ] **Step 5:** commit `docs(calendar): guía, e2e y modelo de F11a`.

## Cierre de la entrega (lo hace la sesión principal)

Revisión de la rama completa → PR → CI verde (`gh run rerun <id> --failed` si cae por fuente o runner) → **esperar a que el PR 66 esté mergeado** → `git merge origin/main` → `pnpm.cmd exec supabase db dump --linked --data-only -f D:\Ale\backups-wiki-rol\datos-publicos-<fecha>-antes-f11.sql` → `pnpm.cmd exec supabase db push --dry-run` → `db push` → merge → verificar Vercel.
