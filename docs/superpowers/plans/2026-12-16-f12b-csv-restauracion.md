# F12b CSV de colecciones + F12c guía de restauración — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** que el GM pueda exportar una colección a CSV, editarla en una planilla e importarla de vuelta (crear/actualizar entradas por nombre), y que exista una guía probada para restaurar el respaldo diario.

**Architecture:** el CSV se arma y se lee en el navegador (módulos puros, sin dependencias). El GM pide una vez el «contexto de importación» al servidor, el navegador calcula la **vista previa** con una función pura, y al aplicar manda tandas de hasta 50 filas ya interpretadas a una Server Action que revalida todo y escribe con las mismas piezas de hoy (`createEntry`-like + `set_cell_values`). Sin migración.

**Tech Stack:** Next 16 (Server Actions), TypeScript, Vitest, Playwright, Supabase. Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-12-16-f12b-csv-restauracion-design.md`

**Desvío respecto del spec (ruling):** el spec decía que el servidor «vuelve a calcular el emparejamiento». Una Server Action tiene tope de cuerpo de ~1 MB y un CSV de 2000 filas puede pasarlo, así que la **vista previa se calcula en el navegador** con datos que pide el servidor, y el servidor **revalida** cada tanda (que la entrada pertenezca a la colección, que cada valor pase `parsePropertyValue`, que sea GM). Lo que no cambia: nada se escribe sin pasar por el servidor ni sin RLS.

## Global Constraints

- Español rioplatense (voseo) en toda la interfaz; textos nuevos en `src/i18n/es.ts` bajo `es.csv` (nunca texto suelto en componentes).
- Solo el GM: botones solo con `editing === true` y fuera de colecciones incrustadas (`!embedded`); las acciones devuelven error si `myRole !== "gm"`.
- Archivo: UTF-8 con BOM, separador `;`, comillas dobles, saltos `\r\n`. Al leer: se detecta `,` `;` o tabulador; con o sin BOM; `\n` o `\r\n`.
- Topes: 2000 filas y 2 MB por archivo; tandas de 50 filas.
- Columnas que viajan: `Nombre` + text, number, checkbox, select, multi_select, date, relation. `image` y `audio` salen vacías y se ignoran al importar.
- Fecha = número de día (entero). Relación = títulos separados por ` | `. Etiquetas = nombres separados por `, `. Casilla: `sí/no/true/false/1/0` sin importar mayúsculas ni acentos.
- Celda vacía al importar **no borra** el valor existente. Entrada nueva nace oculta (como `createEntry`).
- Emparejar por nombre con `normalize` de `src/lib/links/mentions` (sin mayúsculas ni acentos). Título repetido (en el CSV o entre entradas existentes) → fila saltada con motivo.
- Una celda que empieza con `=`, `+`, `-` o `@` se exporta con `'` delante; al importar se quita ese `'` inicial si la celda empieza con `'` seguido de uno de esos cuatro.
- Errores de base: mensaje genérico en español + `console.error`; nunca `error.message` en pantalla.
- Nunca tocar `maps` ni `map_fog`. No se ejecuta Playwright ni `db reset` contra el Supabase local compartido (el e2e solo se corre en el CI).
- Subagentes solo Sonnet o Haiku. Commits terminan con `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

- Celda con comillas, `;`, saltos de línea o emoji dentro: exporta e importa idéntica (ida y vuelta).
- CSV de Excel en español (BOM + `;` + `\r\n`) y CSV de Sheets (`,` sin BOM) se leen igual.
- Dos entradas con el mismo título (existentes o en el CSV): nunca se actualiza una al azar.
- Opción de select inexistente, título de relación inexistente o repetido, número mal escrito, día no entero: la celda queda como problema, la fila sigue con las demás celdas buenas.
- Un cliente que manda a la acción una entrada de OTRA colección, un tipo inventado o más de 50 filas: se rechaza.
- Importar el mismo archivo dos veces: la segunda vez no crea nada nuevo.

---

## Parte A — F12b (rama `claude/f12b-csv-restauracion`, PR 1)

### Task 1: lector y escritor de CSV

**Files:**
- Create: `src/lib/collections/csv/csv.ts`
- Test: `src/lib/collections/csv/csv.test.ts`

**Interfaces:**
- Produces: `parseCsv(text: string): { rows: string[][]; separator: "," | ";" | "\t" }` y `toCsv(rows: string[][]): string`.

- [ ] **Step 1: Escribir los tests (fallan).** Casos, con sus aserciones:
  - `parseCsv("a;b\r\n1;2")` → `rows` `[["a","b"],["1","2"]]`, `separator` `";"`.
  - `parseCsv("﻿a,b\n1,2\n")` → quita BOM, separador `","`, sin fila final vacía.
  - tabulador detectado; el separador se decide contando en la primera línea fuera de comillas (empate → `;`).
  - `"\"x;y\";z"` → `[["x;y","z"]]`; `"\"di \"\"hola\"\"\""` → `di "hola"`; celda con salto de línea dentro de comillas se conserva.
  - `parseCsv("")` → `rows: []`.
  - `toCsv([["a","b;c"],["d\"e","f\ng"]])` empieza con `﻿`, usa `;`, `\r\n`, y entrecomilla solo lo que tiene `;`, `"`, `\r` o `\n` (duplicando `"`).
  - ida y vuelta: `parseCsv(toCsv(x)).rows` igual a `x` para una tabla con comillas, `;`, saltos, emoji y celdas vacías.
- [ ] **Step 2: Correr y ver que fallan:** `pnpm.cmd exec vitest run src/lib/collections/csv/csv.test.ts`.
- [ ] **Step 3: Implementar** las dos funciones en `csv.ts` (máquina de estados de un solo recorrido para `parseCsv`; sin librerías).
- [ ] **Step 4: Correr y ver que pasan.**
- [ ] **Step 5: Commit** `feat(csv): leer y escribir CSV`.

### Task 2: exportar una colección a CSV

**Files:**
- Create: `src/lib/collections/csv/export.ts`
- Test: `src/lib/collections/csv/export.test.ts`

**Interfaces:**
- Consumes: `Column`, `Entry` de `src/lib/collections/table.ts`; `relatedPages`, `optionIds` de `src/lib/infobox/values.ts`; `toCsv` (Task 1).
- Produces: `csvColumns(columns: Column[]): Column[]` (las que viajan, en orden por `position`; excluye `image` y `audio`) y `entriesToCsv(columns: Column[], entries: Entry[]): string`.

- [ ] **Step 1: Tests (fallan).** Cabecera `Nombre;<etiqueta de cada columna>`. Una entrada con una celda de cada tipo da: texto tal cual; número sin separador de miles (`1234.5`, punto decimal); casilla `sí`/`no`; select = etiqueta de la opción; etiquetas `a, b`; fecha = `String(day)`; relación = títulos unidos por ` | ` saltando `{hidden:true}`; celda sin valor = vacía. Un texto `=SUMA(1)` sale como `'=SUMA(1)`. Columnas `image`/`audio` no aparecen en la cabecera.
- [ ] **Step 2: Correr y ver que fallan.**
- [ ] **Step 3: Implementar** `csvColumns` y `entriesToCsv` en `export.ts` (no usar `valueText`: da texto de pantalla con separador de miles y fechas con formato; leer los campos del valor directamente: `text`, `number`, `checked`, `option_id`, `option_ids`, `day`, y `relatedPages`).
- [ ] **Step 4: Correr y ver que pasan.**
- [ ] **Step 5: Commit** `feat(csv): exportar una colección`.

### Task 3: plan de importación (vista previa pura)

**Files:**
- Create: `src/lib/collections/csv/plan.ts`
- Test: `src/lib/collections/csv/plan.test.ts`

**Interfaces:**
- Consumes: `Column` (table.ts), `normalize` (`src/lib/links/mentions`), `parsePropertyValue` y `MAX_RELATED_PAGES` (`src/lib/infobox/schema.ts`).
- Produces (tipos exportados):
  - `ImportContext = { columns: Column[]; entries: { id: string; title: string }[]; pages: { id: string; title: string }[] }` (`pages` = páginas del mundo para resolver relaciones).
  - `PlannedRow = { line: number; title: string; entryId: string | null; cells: { columnId: string; type: PropertyType; value: Record<string, unknown> }[]; problems: string[] }`.
  - `ImportPlan = { create: PlannedRow[]; update: PlannedRow[]; skipped: { line: number; reason: string }[]; ignoredColumns: string[] }`.
  - `planImport(context: ImportContext, rows: string[][]): ImportPlan` — `rows[0]` es la cabecera; `line` cuenta desde 2 (la cabecera es la 1).

- [ ] **Step 1: Tests (fallan), un `test` por regla:**
  - la cabecera se empareja con las etiquetas de columna sin mayúsculas ni acentos; una columna desconocida va a `ignoredColumns`; sin columna `Nombre` → lanza `Error("sin-nombre")`.
  - título existente → `update` con `entryId`; nuevo → `create` con `entryId: null`; título vacío → `skipped`.
  - título repetido dos veces en el CSV → ambas filas `skipped`; título que coincide con 2 entradas existentes → `skipped`.
  - cada tipo bien escrito produce el valor exacto: `{text}`, `{number}` (acepta `1234.5` y `1234,5`; `1.234,5` es un problema de esa celda), `{checked}`, `{option_id}`, `{option_ids}`, `{day, precision:"day"}`, `{page_ids}`.
  - celda vacía → no entra en `cells`.
  - problemas por celda (la fila sigue con las otras celdas): número inválido, día no entero, opción inexistente (`problems` nombra la columna y el valor), título de relación inexistente, título de relación repetido en `pages`, más de `MAX_RELATED_PAGES` títulos.
  - quita el `'` inicial de `'=SUMA(1)`.
  - importar el mismo contenido que ya existe da `create: []`.
- [ ] **Step 2: Correr y ver que fallan.**
- [ ] **Step 3: Implementar** `planImport` y los tipos en `plan.ts`. Cada valor se valida con `parsePropertyValue(type, value)`; si no pasa, es un problema de esa celda.
- [ ] **Step 4: Correr y ver que pasan.**
- [ ] **Step 5: Commit** `feat(csv): plan de importación`.

### Task 4: acciones de servidor

**Files:**
- Create: `src/server/actions/collection-csv.ts`
- Test: `src/server/actions/collection-csv.test.ts`

**Interfaces:**
- Consumes: `getCollection` (`src/server/queries/collections.ts`), `getWorldTree` (`src/server/queries/pages.ts`), `getWorldContext`, `createSupabaseServerClient`, `parsePropertyValue`, `getDefaultTemplateId`, y `PlannedRow` (Task 3).
- Produces:
  - `getCsvImportContext(worldSlug: string, collectionId: string): Promise<ImportContext | null>` — `null` si no es GM, el uuid es inválido o la colección no es de ese mundo. `entries` sale de `getCollection(...).entries`; `pages` de aplanar `getWorldTree(world.id)`.
  - `applyCsvBatch(worldSlug: string, collectionId: string, rows: PlannedRow[]): Promise<{ created: number; updated: number; failed: { line: number; reason: string }[] } | null>` — `null` si no es GM o la entrada es inválida (más de 50 filas, uuid inválido). Revalida: cada `entryId` debe estar entre las entradas de la colección; cada celda debe ser de una columna de la colección, con el `type` de esa columna y pasar `parsePropertyValue`; `image`/`audio` se rechazan. Crear = lo mismo que `createEntry` (plantilla por defecto si hay, si no `insert` en `pages` con `position` por `generateKeyBetween`; reutilizá la lógica extrayéndola a una función compartida `insertEntry` si no se puede llamar a `createEntry` sin su `refresh()`). Escribir celdas con `supabase.rpc("set_cell_values", {p_property_id, p_page_ids:[id], p_value})`. Una fila que falla no frena las demás. `refresh()` una sola vez al final.

- [ ] **Step 1: Tests (fallan)** con el mismo estilo de mock que `src/server/actions/graph.test.ts` y `export-world.test.ts`: no-GM → `null` (en las dos acciones); uuid inválido → `null` sin tocar la base; 51 filas → `null`; `entryId` de otra colección → esa fila va a `failed`, las demás se aplican; tipo de celda que no coincide con la columna → `failed`; imagen → `failed`; error de la rpc en una celda → esa fila en `failed` con texto genérico; fila nueva llama a la inserción y luego a `set_cell_values` por cada celda; el conteo `created`/`updated` es el esperado.
- [ ] **Step 2: Correr y ver que fallan.**
- [ ] **Step 3: Implementar** las dos acciones en `collection-csv.ts` (`"use server"`).
- [ ] **Step 4: Correr y ver que pasan.**
- [ ] **Step 5: Commit** `feat(csv): acciones de importación`.

### Task 5: botones y pantalla de importación

**Files:**
- Create: `src/components/collections/csv-import.tsx`
- Modify: `src/components/collections/collection-view.tsx` (botones en la barra, solo `editing && !embedded`)
- Modify: `src/i18n/es.ts` (bloque `es.csv`)
- Test: `src/components/collections/csv-import.test.tsx` solo si el proyecto ya prueba componentes así (no hay React Testing Library: **no agregar**; en ese caso la cobertura es el e2e de la Task 6 y los tests de las Tasks 1–4).

**Interfaces:**
- Consumes: `entriesToCsv`, `csvColumns` (Task 2), `parseCsv` (Task 1), `planImport`/`ImportPlan` (Task 3), `getCsvImportContext`/`applyCsvBatch` (Task 4).
- Produces: `<CsvImport worldSlug collectionId collectionTitle columns entries />` y la función de descarga `downloadCsv(name: string, csv: string)` (Blob + `<a download>`), dentro del mismo archivo.

- [ ] **Step 1: Textos** en `es.csv`: botones «Exportar CSV» / «Importar CSV»; ayuda (fechas = número de día; relaciones = títulos separados por ` | `; celdas vacías no borran; las entradas nuevas nacen ocultas); vista previa «Crea N, actualiza M, M saltadas»; lista de problemas por línea; «Aplicar»; progreso «Tanda X de Y»; resumen final; errores (archivo vacío, sin columna Nombre, más de 2000 filas, más de 2 MB, error genérico).
- [ ] **Step 2: Implementar** `CsvImport`: Exportar descarga `<título>-<AAAA-MM-DD>.csv` con `entriesToCsv(csvColumns(columns), entries)`. Importar: elige archivo → valida tope de tamaño/filas → `parseCsv` → `getCsvImportContext` → `planImport` → muestra vista previa (nada se escribe) → «Aplicar» llama a `applyCsvBatch` en bucle (50 filas por vez, crear y actualizar juntas) con barra de progreso, botón Cancelar que corta entre tandas, y un resumen con las filas `failed`. Accesibilidad: `role="progressbar"` con `aria-valuenow`, mensajes en `aria-live="polite"` solo al terminar cada etapa (no por cada tanda).
- [ ] **Step 3: Insertar** `<CsvImport …/>` en la barra de `collection-view.tsx` junto a los botones de vistas, solo si `editing && !embedded`.
- [ ] **Step 4: Verificar:** `pnpm.cmd exec tsc --noEmit`, `pnpm.cmd exec eslint src/components/collections src/server/actions/collection-csv.ts`, `pnpm.cmd exec prettier --check .`, `pnpm.cmd exec vitest run`.
- [ ] **Step 5: Commit** `feat(csv): botones de exportar e importar`.

### Task 6: e2e, guía y cierre de F12b

**Files:**
- Create: `e2e/collection-csv.spec.ts`, `docs/guias/F12b-csv-colecciones.md`
- Modify: `docs/ROADMAP.md` («Hecho 12b»), `docs/SPECS.md` solo si hay que marcar DB-12 como hecho (seguir el estilo de F12a).

- [ ] **Step 1: e2e** (solo se corre en el CI; verificar con `playwright test --list`): el GM abre el Bestiario, descarga el CSV (comprueba cabecera y que trae una criatura del seed), el test arma en Node un CSV con una celda cambiada y una fila nueva, lo sube con `setInputFiles`, ve la vista previa «Crea 1, actualiza 1», aplica y ve el cambio y la entrada nueva en la tabla; una segunda importación del mismo archivo dice «Crea 0»; **limpia lo que crea** en un `afterEach` (el canario del Bestiario cambia si no); un jugador (Ana) no ve los botones.
- [ ] **Step 2: Guía** `F12b-csv-colecciones.md` en el estilo de `F12a-exportar-mundo.md`: qué hace, formato del archivo, qué tipos viajan y cómo se escribe cada uno, reglas (nombre, celdas vacías, ocultas), «Qué probar» a mano con Excel y con Sheets.
- [ ] **Step 3: ROADMAP** «Hecho 12b …» (sin migración: no hace falta `db push`).
- [ ] **Step 4: Verificar todo** (tsc, eslint, prettier, vitest completo), commit `docs(csv): guía, e2e y roadmap de F12b`, `git push -u origin claude/f12b-csv-restauracion`, abrir el PR.

---

## Parte B — F12c (rama nueva desde `main` ya con F12b mergeado, PR 2)

### Task 7: probar la restauración de verdad

**Files:**
- Create: `docs/guias/F12c-restaurar.md` (se escribe con lo que se aprenda aquí).
- Nada de código de la app.

- [ ] **Step 1: Volcado de prueba (solo lectura):** `pnpm.cmd exec supabase db dump --linked` de roles, esquema y datos (`--use-copy --data-only`), como en `.github/workflows/respaldo.yml`, a una carpeta temporal fuera del repo. Verificar que `age` está instalado o instalarlo con el gestor de paquetes del sistema; si no se puede, anotarlo y seguir sin el candado (probar `age` aparte).
- [ ] **Step 2: Candado y llave de prueba:** crear un par de llaves `age` **solo de prueba**, cerrar el volcado como `tar.gz.age` igual que el workflow y abrirlo de vuelta; anotar los comandos exactos.
- [ ] **Step 3: Base descartable:** levantar un contenedor Postgres/Supabase **nuevo en un puerto libre y con otro nombre** (jamás `supabase_db_wiki-rol`, puerto 54322), cargar `roles.sql`, `esquema.sql`, `datos.sql` y anotar errores y arreglos (extensiones, roles, orden).
- [ ] **Step 4: Comprobar:** conteos de filas de `worlds`, `pages`, `blocks`, `assets`, `world_members` contra la nube; apuntar la app (`.env.local` de prueba, NO el real) y abrir el mundo si es viable; si no, decirlo.
- [ ] **Step 5: Borrar** el contenedor y los volcados de la carpeta temporal (contienen datos reales) y la llave de prueba.
- [ ] **Step 6: Escribir la guía** `F12c-restaurar.md`: el caso grave paso a paso con los comandos que de verdad funcionaron; qué NO cubre (archivos del Storage: no están en el respaldo diario, se recuperan con la copia mensual BAK-02 o el ZIP de F12a); qué hacer si el respaldo diario falló (mirar la acción «Respaldo diario», `workflow_dispatch`); y el paso «Probalo una vez con tu llave privada real» marcado como pendiente del usuario.
- [ ] **Step 7: ROADMAP/QUESTIONS:** marcar BAK-03 (guía + prueba) como hecho y dejar abierto «restaurar un mundo desde el ZIP». Verificar prettier, commit `docs(restaurar): guía y prueba real de F12c`, push y PR.
