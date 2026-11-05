# Fichas modulares — Habilidades y magia: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que cada ficha lleve sus hechizos, habilidades, pasivas y competencias, y que **Usar** descuente los costos, avise a la mesa, aplique efectos y se pueda deshacer.

**Architecture:** Una habilidad es una fila de `sheet_abilities` (sin acceso directo: solo por funciones que filtran por quien mira). **Usar** es una sola función de la base que bloquea la ficha y hace todo o nada (costos, usos, temporal, aviso, rastro). Los efectos reutilizan `effect_lines` y los temporales de la parte 3; el cálculo de la ficha sigue siendo la función pura de `src/lib/sheets/effects.ts`.

**Tech Stack:** Next.js 16.4 (Cache Components), React 19, TypeScript estricto, Tailwind 4, Supabase/PostgreSQL, pgTAP, Vitest, Playwright, Zod 4.

**Spec:** `docs/superpowers/specs/2026-11-05-fichas-modulares-habilidades-design.md`

## Global Constraints

- Antes de tocar Next, leer la guía pertinente en `node_modules/next/dist/docs/`. Las lecturas de sesión van dentro de `Suspense`.
- Todo texto visible va en `src/i18n/es.ts`, sección nueva `abilities`, en español.
- Funciones SQL: `security definer` y `set search_path = ''`. Revocar de `public, anon` y dar `execute` a `authenticated` solo a lo que llama la app; lo interno, revocado de todos. Las tablas nuevas: RLS prendida y `revoke all` (sin lectura directa), con `audit_row` y un trigger de aviso (`sheet_events`) como en `20261113150000_sheet_items.sql`.
- Migraciones nuevas: nombres a partir de `20261115120000_`. Un valor nuevo de un enum va **solo** en su archivo (como `20261113120000_inventory_enums.sql`).
- **Nunca `pnpm db:reset`**: borraría la base local del usuario. Aplicar con `pnpm exec supabase migration up --local`, luego `pnpm db:types`. Lo nuevo del seed se carga a mano en la base local, como en la parte 3. `pnpm db:test` es seguro (corre y deshace). En PowerShell, `pnpm.cmd`.
- Errores que ve el usuario: `errcode = 'P0001'` con el texto en `hint`. Permisos `42501`, valor inválido `22023`.
- En pgTAP, copiar el arranque de `supabase/tests/effect_review.test.sql` (`pg_temp.act_as`, `as_ana`, `as_bruno`, `as_gm`, `as_admin`; GM, Ana con Lyra, Bruno con Tork). Quien escribe usa `sheet_item_assert_writer(ficha)`, quien mira `sheet_viewer(ficha, ver_como)`; los objetos, `sheet_item_lock` y `sheet_item_assert_live`; las posiciones, `sheet_position(n)`.
- Límites de la spec, textuales: `name` de 1 a 120; `range_text` hasta 120; `description` hasta 2.000; hasta **5 costos** por habilidad, `amount` entero de 1 a 1.000.000; `uses_max` de 1 a 9.999; `use_rounds` de 0 a 9.999; categorías: hasta 40 por molde y por ficha, de 1 a 40 letras; piso absoluto de un recurso en negativo −1.000.000; hasta 50 temporales por ficha; valores de renglón ±1.000.000.
- **Nunca** commitear `supabase/config.toml` ni datos de Lunaria. Tests y seed usan personajes y habilidades inventados.
- Reutilizar lo existente: `audit_row`, `sheet_events`, `sheet_notify`, `sheet_touch_session`, `useSheetEvents`, `SheetOutcome`, `EffectOutcome`, `set_effect_lines`, los temporales de la parte 3.
- Scripts largos: crearlos con la herramienta Write; los heredocs largos fallan en Bash.
- Sin costos: nada que requiera una tarjeta o un servicio pago.
- Al terminar cada tarea: `pnpm check`, `pnpm format:check` y, si tocó SQL, `pnpm db:test`. Un commit por tarea, que termina con `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Comunicar el avance al usuario en español simple: es principiante. Un aviso al terminar cada tramo (tareas 6, 10, 13, 17).

## Decisiones que toma este plan (la spec las dejó abiertas)

1. **Origen de los renglones:** `set_effect_lines` mantiene su firma y suma cuatro valores de `p_source_kind`: `ability_passive`, `ability_use`, `catalog_ability_passive`, `catalog_ability_use`. Los renglones `use` son la plantilla del efecto al usar: `get_sheet_effects` **no** los devuelve como activos; los editores los leen de `get_sheet_abilities`.
2. **Recuperar:** `advance_sheet_round` y `rest_sheet` pasan a devolver `jsonb` (`{expired: text[], recovered: integer}` y `{ended: integer, recovered: integer}`) para poder contar lo recuperado; se reemplazan con `drop function` + `create function`.
3. **Habilidad oculta:** solo el GM la usa. Su aviso del registro es siempre solo-GM, y su temporal se llama `use_name` o «Efecto», nunca el nombre de la habilidad. «Deshacer último uso» de un jugador **ignora** los usos de habilidades ocultas (solo el GM los deshace).
4. **Máximo de un recurso con fórmula:** `use_sheet_ability(..., p_maxes)` recibe el máximo que calculó la app; la base lo usa solo si el campo tiene fórmula, lo recorta a 0–1.000.000 y calcula el piso `least(0, greatest(1 − máximo, −1.000.000))`. Sin dato o con máximo 0, el piso es 0.
5. **Copiar una ficha** (`build_participation_sheet`) también copia habilidades, renglones, categorías propias y usos; los costos de objeto se re-apuntan a los objetos nuevos. La spec no lo nombra, pero sin esto un personaje copiado perdería sus habilidades.
6. **Acumular** recorta (9.999 rondas, ±1.000.000) en vez de fallar; **Apilar** con 50 temporales **bloquea** antes de gastar nada.

## Review Focus

1. Doble toque en **Usar** y un costo que falla en el medio: nada se descuenta a medias; con 1 uso, el segundo toque se bloquea y ningún número queda negativo. → Tareas 8 y 10.
2. Una habilidad oculta: su nombre no llega al jugador en ninguna respuesta (lista, origen de un efecto, nombre del temporal, aviso del registro, último uso). → Tareas 2, 8, 12 y 17.
3. Recurso «puede quedar en negativo» con máximo 0, desconocido, de fórmula o tocado por un efecto; y una barra sin la marca, que nunca baja de 0. → Tareas 7 y 8.
4. Acumular pasando 9.999 rondas o ±1.000.000, y Apilar con 50 temporales. → Tarea 12.
5. Deshacer después de otros cambios: recurso ya al máximo, objeto borrado o dado a otra ficha, temporal ya borrado, y dos Deshacer seguidos que retroceden de a un uso. → Tareas 8 y 12.

---

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `supabase/migrations/20261115120000_ability_enums.sql` | `page_kind` suma `ability` |
| `supabase/migrations/20261115130000_sheet_abilities.sql` | Tabla, funciones de escritura y lectura filtrada, categorías (Tarea 2) |
| `supabase/migrations/20261115140000_ability_pages.sql` | Páginas de habilidad ocultas de la wiki (Tarea 3) |
| `supabase/migrations/20261115150000_ability_use_log.sql` | Registro de usos, política del mundo, barras en negativo (Tarea 7) |
| `supabase/migrations/20261115160000_ability_use.sql` | Rastro, `use_sheet_ability`, `undo_sheet_ability_use` (Tarea 8) |
| `supabase/migrations/20261115170000_ability_effects.sql` | Renglones pasivos (Tarea 11) |
| `supabase/migrations/20261115171000_ability_use_effects.sql` | Efecto al usar con sus tres modos y su Deshacer (Tarea 12) |
| `supabase/migrations/20261115180000_ability_recovery.sql` | Recuperación en `rest_sheet` y `advance_sheet_round` (Tarea 14) |
| `supabase/migrations/20261115190000_ability_catalog.sql` | Catálogo y copia de fichas (Tarea 15) |
| `supabase/migrations/20261115200000_ability_presets.sql` | Presets D&D y Rolleandou con el módulo (Tarea 16) |
| `src/lib/sheets/abilities.ts` | Tipos, resumen de costos, agrupar por categoría (puro) |
| `src/server/queries/abilities.ts`, `src/server/actions/abilities.ts` | Lecturas y escrituras |
| `src/components/character-sheet/abilities/*` | Pestaña, fila, panel, formulario, confirmación, favoritas, borradas |

---

## Tramo 1 — Habilidades: crear, editar, borrar, categorías, página y lista

### Task 1: Esquema del molde y lógica pura

**Files:**
- Create: `src/lib/sheets/abilities.ts`, `src/lib/sheets/abilities.test.ts`
- Modify: `src/lib/sheets/definition.ts` (+ `definition.test.ts`), `src/lib/sheets/tabs.ts` (+ `tabs.test.ts`)

**Interfaces:**
- Produces en `definition.ts`: `sheetModuleGroups` suma `"habilidades"`; `ABILITIES_MODULE = "habilidades"` (módulo sin campos, grupo `habilidades`, como `OBJECTS_MODULE`); `definition.abilityOptions?: { categories: string[] }` (hasta 40, de 1 a 40 letras, sin repetir); `config.negative?: boolean` solo en campos `resource`.
- Produces en `tabs.ts`: `sheetTabKeys` suma `"habilidades"`.
- Produces en `abilities.ts`: `type AbilityCost = { kind: "resource"; key: string; amount: number } | { kind: "item"; itemId: string; amount: number }`; `type AbilitySummary = { id; name; category: string | null; level: number | null; rangeText: string | null; description: string }` (lo único que ve un compañero); `type SheetAbility = AbilitySummary & { pageId; costs: AbilityCost[]; usesMax; usesCurrent: number | null; recovery: "rest" | "round" | "manual"; isActive; starred; isHidden; notify: "all" | "gm"; useName; useKind: "rounds" | "rest" | null; useRounds: number | null; useMode: "renew" | "stack" | "accumulate"; catalogAbilityId; position; passiveLines: EffectLineInput[]; useLines: EffectLineInput[] }`; `type SheetAbilities = { abilities: AbilitySummary[] | SheetAbility[]; deleted: SheetAbility[]; categories: string[]; extraCategories: string[]; policy: "warn" | "block"; lastUse: { id: string } | null }`; `type CatalogAbility` (sin `usesCurrent`, `isActive`, `starred`, `isHidden`, `pageId` y con `isPublic`); `costText(cost, ctx: { fields: SheetField[]; items: { id: string; name: string }[] }): { text: string; broken: boolean }` (`«2 Maná»`, `«1 Poción»`; `broken` si el recurso o el objeto ya no existe); `costSummary(costs, ctx): string` (unidos por «, »); `groupAbilities<T extends AbilitySummary>(list: T[], categories: string[], query: string): { category: string | null; abilities: T[] }[]` (primero las categorías de la lista dada, luego las que aparezcan solas, al final «sin categoría»; la búsqueda ignora mayúsculas y tildes y no deja grupos vacíos); `abilityCategories(template: string[], extra: string[]): string[]` (sin repetir).

- [ ] **Step 1: Tests.** `definition.test.ts`: el módulo `habilidades` solo vale en el grupo `habilidades` y sin campos (con campos o en otro grupo se rechaza, igual que `objetos`); `abilityOptions` acepta 40 categorías y rechaza 41, una vacía, una de 41 letras o repetidas; `config.negative` vale en un `resource` y se rechaza en un `number`. `tabs.test.ts`: `readTabs` acepta `habilidades`. `abilities.test.ts`: `costText` da `2 Maná` y `1 Poción`, y `broken: true` para una clave o un objeto inexistentes; `costSummary` une varios; `groupAbilities` respeta el orden, pone «sin categoría» al final, busca `bola` en «Bóla de fuego» y no deja grupos vacíos; `abilityCategories` no repite.
- [ ] **Step 2:** `pnpm exec vitest run src/lib/sheets` → FAIL.
- [ ] **Step 3: Implementar.** Seguir `OBJECTS_MODULE` en `definition.ts` para las validaciones del módulo.
- [ ] **Step 4:** PASS. `pnpm check`.
- [ ] **Step 5: Commit** `feat(abilities): sheet schema and pure helpers`.

### Task 2: Habilidades en la base de datos

**Files:**
- Create: `supabase/migrations/20261115120000_ability_enums.sql`, `supabase/migrations/20261115130000_sheet_abilities.sql`, `supabase/tests/sheet_abilities.test.sql`

**Interfaces:**
- Consumes: `sheet_item_assert_writer`, `sheet_viewer`, `sheet_position`, `sheet_touch_session`, `sheet_notify`, `audit_row`.
- Produces: `page_kind` suma `ability`. Tabla `sheet_abilities` (columnas de la spec; `unique (id, world_id)`; `costs jsonb` lista de hasta 5; `recovery` default `manual`; `notify` default `all`; `use_mode` default `renew`; `check` de rangos), `character_sheets.extra_ability_categories text[] not null default '{}'`; `sheet_modules."group"` admite `habilidades`; `sheet_definition_is_valid` (reemplazo, copiando el cuerpo vigente de `20261114150000_effect_copies.sql`) valida `abilityOptions`, el módulo `habilidades` y `config.negative`. Funciones: `create_sheet_ability(p_sheet_id uuid, p_name text) returns uuid`; `update_sheet_ability(p_id uuid, p_patch jsonb) returns void` (claves `name, category, level, rangeText, description, costs, usesMax, usesCurrent, recovery, isActive, starred, notify, useName, useKind, useRounds, useMode`; una clave desconocida da `22023`; `costs` se valida: recurso existente en la ficha o objeto vivo de esa ficha, cantidades en rango); `delete_sheet_ability(p_id uuid)`, `restore_sheet_ability(p_id uuid)` (borrado recuperable); `set_sheet_ability_hidden(p_id uuid, p_hidden boolean)` (solo GM); `add_sheet_ability_category(p_sheet_id uuid, p_category text)` (dueño o GM, hasta 40); `get_sheet_abilities(p_sheet_id uuid, p_as_participation uuid default null) returns jsonb` con la forma de `SheetAbilities`: **GM** todo; **dueño** todo menos las ocultas, con los renglones sin los que el GM ocultó; **compañero** solo con el módulo `habilidades` público: `AbilitySummary` de las no ocultas, nada de `deleted`, costos, usos ni renglones. Las categorías del molde salen del mismo origen que `options` en `get_sheet_items`.

- [ ] **Step 1: pgTAP:** crear, editar y borrar como Ana; restaurar; `costs` con 6 costos, un recurso inexistente, un objeto de otra ficha o `amount` 0 dan `22023`; `usesMax` 0 o 10.000 dan `22023`; una clave desconocida da `22023`; Bruno no escribe en la ficha de Ana (`42501`); el GM en «Ver como…» no escribe; solo el GM oculta; **una habilidad oculta no está en la respuesta de Ana** (ni en `deleted`) y sí en la del GM; un compañero con el módulo privado no recibe nada y con el módulo público recibe solo los siete campos de `AbilitySummary`; `add_sheet_ability_category` suma una y rechaza la 41; `sheet_definition_is_valid` acepta `abilityOptions` y `config.negative` y rechaza lo que el Step 1 de la Tarea 1 rechaza.
- [ ] **Step 2:** `pnpm db:test` → FAIL.
- [ ] **Step 3: Implementar** las dos migraciones (el enum, solo, en la primera).
- [ ] **Step 4:** `pnpm exec supabase migration up --local`, `pnpm db:types`, `pnpm db:test` → PASS.
- [ ] **Step 5: Commit** `feat(abilities): sheet abilities with per-viewer filtering`.

### Task 3: La página de una habilidad

**Files:**
- Create: `supabase/migrations/20261115140000_ability_pages.sql`, `supabase/tests/ability_pages.test.sql`

**Interfaces:**
- Consumes: `ensure_item_page` y `is_my_item_page` como modelo (`20261113160000_item_pages.sql`).
- Produces: `ensure_ability_page(p_id uuid) returns uuid` (crea la página `kind = 'ability'`, visible solo a la participación de la ficha y al GM); `is_my_ability_page(p_page_id uuid) returns boolean` y una política `blocks_write_ability_page` calcada de `blocks_write_item_page`; el título de la página sigue al nombre; al borrar la habilidad definitivamente se borra la página. **Reemplazos** (`create or replace`, copiando el cuerpo vigente y cambiando `kind <> 'item'` por `kind not in ('item', 'ability')`): `get_world_tree`, `find_pages`, `search_world`, `get_page_backlinks`, `list_trash`, `get_page_preview` (de `20261113160000_item_pages.sql`) y la función de avisos de «revelado» de `20261113190000_inventory_review.sql`.

- [ ] **Step 1: pgTAP:** Ana crea la página y escribe un bloque; Bruno no la lee ni la escribe; el GM sí; la página no sale en el árbol, la búsqueda, los enlaces entrantes, la papelera ni la vista previa; mencionar la página desde otra no deja un enlace entrante visible; el GM que la hace visible no genera un aviso de «revelado»; la página de una habilidad **oculta** no la lee Ana.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `migration up --local`, `db:types`, `db:test` → PASS.
- [ ] **Step 5: Commit** `feat(abilities): ability pages hidden from the wiki`.

### Task 4: Lecturas y acciones

**Files:**
- Create: `src/server/queries/abilities.ts`, `src/server/actions/abilities.ts`, `src/server/actions/abilities.test.ts`
- Modify: `src/app/w/[worldSlug]/fichas/[sheetId]/page.tsx`

**Interfaces:**
- Produces: `getSheetAbilities(sheetId: string, asParticipation?: string): Promise<SheetAbilities | null>`; acciones `createAbility({ worldSlug, sheetId, name })`, `updateAbility({ worldSlug, id, patch })`, `deleteAbility`, `restoreAbility`, `setAbilityHidden`, `addAbilityCategory`, `ensureAbilityPage({ worldSlug, id })`, todas `Promise<AbilityOutcome>` (`{ ok: true; id?: string } | { ok: false; error: string }`), con Zod que repite los límites del plan y el error de la base mostrado con su `hint` (patrón de `src/server/actions/inventory.ts`; en «Ver como…» no se escribe). `AbilityPatch` es un `z.strictObject`.

- [ ] **Step 1: Tests** (como `inventory.test.ts`): 6 costos, un `amount` de 0, `usesMax` 10.000 y una clave desconocida devuelven `{ ok: false }` sin llamar a la base; el error `42501` se traduce a `es.sheets.errors.notYours`.
- [ ] **Step 2:** FAIL. **Step 3: Implementar** y leer `getSheetAbilities` en la página de la ficha (en «Ver como…», con `getViewAs`). **Step 4:** `pnpm check` → PASS.
- [ ] **Step 5: Commit** `feat(abilities): server reads and actions`.

### Task 5: La pestaña Habilidades

**Files:**
- Create: `src/components/character-sheet/abilities/abilities-tab.tsx`, `ability-row.tsx`, `ability-panel.tsx`, `ability-form.tsx`, `ability-page.tsx`, `deleted-abilities.tsx`, `abilities-tab.test.tsx`
- Modify: `src/components/character-sheet/sheet-screen.tsx` (pestaña), `src/components/character-sheet/sheet-tabs.tsx`, `src/i18n/es.ts`

**Interfaces:**
- Consumes: `SheetAbilities`, `groupAbilities`, acciones de la Tarea 4; el panel lateral y la página siguen a `item-panel.tsx` e `item-page.tsx`.
- Produces: `AbilitiesTab({ worldSlug, sheetId, data, canEdit, isGm, context })`: arriba, búsqueda y **Nueva habilidad**; filas agrupadas por categoría y plegables (nombre, nivel, costo resumido y usos, estos últimos vacíos hasta la Tarea 10); tocar una fila abre `AbilityPanel` (a pantalla completa en el celular) con nombre, categoría (lista del molde + las de la ficha + **Nueva categoría**), nivel, alcance, descripción, página, borrar y, solo para el GM, **Ocultar al jugador**; **Habilidades borradas** con restaurar. Un compañero ve solo `AbilitySummary`, sin panel de edición ni página. La pestaña aparece si la ficha tiene el módulo `habilidades` y quien mira lo puede ver.

- [ ] **Step 1: Tests** (`renderToStaticMarkup`): dos categorías con una habilidad cada una y una sin categoría se muestran en ese orden; la búsqueda filtra; un compañero no ve **Nueva habilidad** ni el botón de ocultar; el GM sí ve **Ocultar al jugador**; con `deleted` aparece **Habilidades borradas**.
- [ ] **Step 2:** FAIL. **Step 3: Implementar.** Los cambios del panel se guardan al salir del campo y siguen el patrón de aviso en tiempo real de `item-changes.ts` (lo escrito no se pisa). **Step 4:** `pnpm check` → PASS.
- [ ] **Step 5: Commit** `feat(abilities): abilities tab with panel, page and deleted list`.

### Task 6: Categorías y módulo en el molde

**Files:**
- Modify: `src/components/sheet-templates/template-editor.tsx`, `template-draft.ts` (+ `template-draft.test.ts`), `src/i18n/es.ts`

**Interfaces:**
- Consumes: `definition.abilityOptions`, `ABILITIES_MODULE`, `config.negative` (Tarea 1).
- Produces: en Ajustes, sección **Categorías de habilidades** (una por línea, como las **Listas de objetos**); **Agregar módulo de habilidades** (como **Agregar tabla de objetos**, solo si el molde no lo tiene); en los campos de recurso, **Puede quedar en negativo**.

- [ ] **Step 1: Tests** (`template-draft.test.ts`): cambiar las categorías, agregar el módulo y marcar un recurso como negativo cambia solo eso; el borrador con 41 categorías no se puede guardar.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `pnpm check` → PASS.
- [ ] **Step 5: Commit** `feat(abilities): categories, module and negative resources in the template editor`.
- [ ] **Step 6: Aviso al usuario:** tramo 1 listo; qué probar en el navegador (PC y celular): agregar el módulo al molde, **Aplicar a fichas**, crear una habilidad, ponerle categoría y página, borrarla y restaurarla.

---

## Tramo 2 — Usar: costos, negativos, usos, aviso y Deshacer

### Task 7: Registro de usos, política del mundo y barras en negativo

**Files:**
- Create: `supabase/migrations/20261115150000_ability_use_log.sql`, `supabase/tests/ability_use_log.test.sql`

**Interfaces:**
- Consumes: `roll_log`, `get_roll_log` (`20261031120000_game_sessions.sql`), `change_sheet_field` (`20261113140000_inventory_coins_slots.sql`).
- Produces: `roll_log` suma `kind text not null default 'roll' check (kind in ('roll', 'use'))`, `message text`, `undone_at timestamptz`; `expression` y `dice` dejan de ser `not null` y un `check` exige que un `roll` los tenga y un `use` tenga `message`. `get_roll_log` se reemplaza (`drop function` + `create function`) y suma `kind`, `message` y `undone_at`; las entradas `use` con visibilidad `private` las ven quien las hizo y el GM. `worlds.ability_use_policy text not null default 'warn' check (in ('warn','block'))` y `set_world_ability_policy(p_world_id uuid, p_policy text) returns void` (solo GM). `sheet_resource_floor(p_config jsonb, p_value jsonb, p_max_hint numeric default null) returns numeric` (interna): 0 si el campo no tiene `config.negative`; si la tiene, `least(0, greatest(1 − máximo, −1000000))` con máximo = pista, si no el `max` guardado, si no 0. `change_sheet_field` (reemplazo) usa ese piso en lugar de 0 para `current`.

- [ ] **Step 1: pgTAP:** una tirada de dados sigue funcionando y sale con `kind = 'roll'`; una entrada `use` insertada por el administrador sale con su mensaje para todos, y la `private` solo para quien la hizo y el GM; `clear_roll_log` limpia ambas; `sheet_resource_floor`: sin marca 0; con marca y máximo 100 −99; con máximo 200 −199; máximo 0 o ausente 0; máximo 5.000.000 recortado a −1.000.000; `change_sheet_field` deja a un recurso con marca en −45 y lo recorta a −99, y uno sin marca no baja de 0; Ana no cambia la política del mundo (`42501`), el GM sí.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `migration up --local`, `db:types`, `db:test` (también `roll_log.test.sql`, `game_sessions.test.sql`) → PASS.
- [ ] **Step 5: Commit** `feat(abilities): use entries in the roll log, world policy and negative resources`.

### Task 8: Usar y Deshacer (costos, usos y objetos)

**Files:**
- Create: `supabase/migrations/20261115160000_ability_use.sql`, `supabase/tests/ability_use.test.sql`

**Interfaces:**
- Consumes: `sheet_resource_floor` y el registro de usos (Tarea 7); `sheet_item_lock`.
- Produces: tabla `sheet_ability_uses` (`id`, `world_id`, `sheet_id`, `ability_id`, `deltas jsonb`, `log_id`, `undone_at`, `created_at`; sin lectura directa, con `audit_row`). `use_sheet_ability(p_id uuid, p_confirm boolean default false, p_maxes jsonb default '{}') returns jsonb`: devuelve `{status: 'used', message}` o `{status: 'confirm', message}` (con «Quedaría en −45/100.» y sin tocar nada); si no se puede, `P0001` con el `hint` («Faltan 2 de Maná.», «No quedan usos.», «Falta 1 de Poción.», «El costo apunta a algo que ya no existe.»). Bloquea la ficha y hace todo o nada. Reglas de la spec: recurso `nuevo = actual − cantidad` contra el piso de `sheet_resource_floor` (con `worlds.ability_use_policy = 'block'` también bloquea al quedar bajo 0), usos propios, objetos (`quantity` suficiente y no borrado), nunca un recurso sobre su máximo ni un objeto en negativo. Escribe la entrada `use` del registro («Lyra usó Bola de fuego») en la partida actual y con la sesión como lo hace `roll_dice` (`20261102120000_auto_sessions_audit.sql`); visibilidad `all` o `private` según `notify`; **una habilidad oculta siempre `private`** (Decisión 3). Quién usa: dueño o GM; una habilidad oculta solo el GM; nunca en «Ver como…». `undo_sheet_ability_use(p_sheet_id uuid) returns jsonb` (`{message}`): deshace el último uso sin deshacer (para un jugador, ignorando los de habilidades ocultas), **sumando lo que se restó** (recurso hasta su máximo, usos hasta `uses_max`, objeto), marca el rastro y la entrada del registro (`undone_at`); un objeto borrado o dado a otra ficha se omite y se avisa; sin nada que deshacer, `P0001`. `get_sheet_abilities` suma `lastUse` (id del último uso deshacible para quien mira).

- [ ] **Step 1: pgTAP:** con Maná 10/100 y una habilidad de costo 3: usa y deja 7, escribe una entrada visible para Bruno; costo 12 sin marca de negativo bloquea con «Faltan 2 de Maná.» y no cambia nada; con la marca devuelve `confirm` «Quedaría en −2/100.», no cambia nada, y con `p_confirm` descuenta; con política `block` bloquea; un costo pasado del piso (−99) bloquea; **atómico:** una habilidad con dos costos, el segundo imposible, no descuenta el primero; usos 1: el primer uso baja a 0 y el segundo bloquea; objeto: descuenta, bloquea sin cantidad y bloquea si está borrado; un recurso con fórmula usa `p_maxes` y sin él el piso es 0; `notify = 'gm'` deja la entrada `private`; **oculta:** Ana no la ve ni la usa (`42501`), el GM la usa y su entrada es `private` aunque `notify` sea `all`; Bruno no usa en la ficha de Ana; «Ver como…» no escribe; **deshacer:** devuelve recurso, usos y objeto, tacha la entrada, dos Deshacer retroceden de a un uso, un recurso ya al máximo no lo pasa, un objeto borrado se omite con aviso y el resto se deshace; el último uso de una oculta no lo ve ni lo deshace Ana.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `migration up --local`, `db:types`, `db:test` → PASS.
- [ ] **Step 5: Commit** `feat(abilities): use and undo with costs, uses and items`.

### Task 9: Acciones de uso y mensajes

**Files:**
- Modify: `src/server/actions/abilities.ts` (+ `abilities.test.ts`), `src/lib/dice/log.ts` (+ test si existe), `src/i18n/es.ts`
- Create: `src/lib/sheets/ability-use.ts`, `src/lib/sheets/ability-use.test.ts`

**Interfaces:**
- Produces: `resourceMaxes(fields: SheetField[], variables: ReturnType<typeof sheetVariables>): Record<string, number>` (el máximo calculado de cada recurso con fórmula o efectos, para `p_maxes`); acciones `useAbility({ worldSlug, id, confirm?, maxes })` → `{ ok: true; message: string } | { ok: false; error: string } | { ok: false; confirm: true; message: string }` y `undoAbilityUse({ worldSlug, sheetId })`; `RollRow` y `RollEntry` suman `kind: "roll" | "use"`, `message: string | null` y `undoneAt: string | null` (`toRollEntry` no calcula dados para `use`).

- [ ] **Step 1: Tests:** `resourceMaxes` toma el máximo con efectos (`vida_max` 10 con «sumar 5» → 15) y deja fuera lo que no es recurso; `useAbility` traduce `confirm` de la base a `{ ok: false, confirm: true, message }` y un `P0001` a su `hint`; `toRollEntry` de una fila `use` devuelve el mensaje y `result: null`, y conserva `undoneAt`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `pnpm check` → PASS.
- [ ] **Step 5: Commit** `feat(abilities): use actions and roll log entries`.

### Task 10: Usar en pantalla

**Files:**
- Create: `src/components/character-sheet/abilities/costs-editor.tsx`, `use-confirm-dialog.tsx`, `use-button.tsx`, `use-button.test.tsx`
- Modify: `ability-row.tsx`, `ability-panel.tsx`, `abilities-tab.tsx`, `src/components/dice/dice-panel.tsx` (entradas de uso), `src/components/character-sheet/sheet-field.tsx` (barra en negativo), `src/app/w/[worldSlug]/ajustes/page.tsx` (**Si no alcanza el costo**), `src/i18n/es.ts`

**Interfaces:**
- Consumes: `useAbility`, `undoAbilityUse`, `resourceMaxes`, `costText`.
- Produces: `UseButton({ ability, pending, onUse })` (oculto en una competencia sin costo, usos ni efectos; **desactivado mientras se guarda**, para que un doble toque no use dos veces); `UseConfirmDialog({ message, onConfirm, onCancel })` con **Usar** y **Cancelar**; `CostsEditor({ costs, fields, items, onChange })` (hasta 5 filas: recurso o objeto, cantidad; un costo roto se marca); en el panel, usos propios (`2/3`, − y +) y recuperación; **Deshacer último uso** arriba en la pestaña (activo si hay `lastUse`); las entradas del registro de tipo `use` se ven como una línea de texto, y las deshechas tachadas con «deshecho»; una barra bajo 0 se ve vacía con el número en rojo («−45/100»); **Si no alcanza el costo** (avisar o bloquear) en Ajustes, solo GM.

- [ ] **Step 1: Tests:** `UseButton` no se dibuja en una competencia sin costo ni usos, se desactiva con `pending`; el diálogo muestra el mensaje y los dos botones; una entrada `use` deshecha se dibuja tachada; un costo con recurso inexistente se marca; una barra en −45/100 muestra el número en rojo y la barra vacía.
- [ ] **Step 2:** FAIL. **Step 3: Implementar** y conectar. **Step 4:** `pnpm check` → PASS.
- [ ] **Step 5: Commit** `feat(abilities): use button, confirmation, undo and negative bars`.
- [ ] **Step 6: Aviso al usuario:** tramo 2 listo; probar: crear «Bola de fuego» con costo 3 de Maná, usarla, verla en el registro, deshacerla; marcar Maná «Puede quedar en negativo» y usarla sin alcanzar (pide confirmar).

---

## Tramo 3 — Efectos: pasivos y al usar

### Task 11: Efectos pasivos

**Files:**
- Create: `supabase/migrations/20261115170000_ability_effects.sql`, `supabase/tests/ability_effects.test.sql`

**Interfaces:**
- Consumes: `effect_lines`, `effect_assert_source`, `set_effect_lines`, `get_sheet_effects` (versiones vigentes en `20261114160000_effect_review.sql`).
- Produces: `effect_lines` suma `ability_id`, `catalog_ability_id` (la tabla del catálogo llega en la Tarea 15: esta columna se agrega allí) y `ability_part text check (in ('passive','use'))`; la restricción de un solo origen pasa a contar `ability_id`; `ability_part` es obligatorio si hay `ability_id`. `effect_assert_source` y `set_effect_lines` (reemplazos) aceptan `ability_passive` y `ability_use` (Decisión 1), con las mismas reglas de la parte 3 (dueño reemplaza solo lo visible, GM todo, 20 renglones). `get_sheet_effects` (reemplazo) devuelve los renglones `passive` de las habilidades como `sourceKind: 'ability'`, `active = is_active`, con origen anónimo (`sourceName` nulo, sin `id`) si la habilidad es oculta o el renglón es oculto; **nunca** devuelve los renglones `use`. `get_sheet_abilities` ya devuelve `passiveLines` y `useLines` para el editor (sin los ocultos, para un jugador).

- [ ] **Step 1: pgTAP:** el GM guarda un renglón pasivo «fuerza sumar 2»; con la habilidad desactivada llega con `active = false` y activada con `true`; Ana lo recibe con el nombre de la habilidad; si el GM oculta la habilidad, Ana recibe el renglón **sin `id` ni nombre** y ya no recibe la habilidad; si el GM oculta el renglón, Ana lo recibe anónimo y no lo ve en el editor; los renglones `use` no salen de `get_sheet_effects`; Ana guarda sus renglones sin borrar el oculto; un `target` inexistente o un paso inexistente dan `22023`; Bruno no escribe; un compañero recibe el renglón solo si está activo, su módulo es público y nunca con nombre.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `migration up --local`, `db:types`, `db:test` (también `effect_lines`, `effect_review`) → PASS.
- [ ] **Step 5: Commit** `feat(abilities): passive effect lines from abilities`.

### Task 12: Efecto al usar y sus tres modos

**Files:**
- Create: `supabase/migrations/20261115171000_ability_use_effects.sql`, `supabase/tests/ability_use_effects.test.sql`

**Interfaces:**
- Produces: `sheet_temp_effects` suma `ability_id uuid` (de qué habilidad salió; nulo si es manual; `on delete set null`). `use_sheet_ability` (reemplazo, copiando el cuerpo de la Tarea 8) aplica el efecto al usar si la habilidad tiene `use_kind` y renglones `use`: nombre = `use_name`, o el de la habilidad, o «Efecto» si la habilidad es oculta (Decisión 3). **Renovar:** si hay uno activo de esa habilidad, vuelve sus rondas a `use_rounds`; si no hay activo pero sí uno terminado, lo reactiva con los renglones del molde; si no hay, crea. **Apilar:** crea otro siempre. **Acumular:** si hay uno activo, suma `use_rounds` a sus rondas y suma los valores de los renglones con el mismo `target` y `step` (los nuevos se agregan); si no, como Renovar. Se recorta a 9.999 rondas y ±1.000.000 (Decisión 6); Apilar con 50 temporales bloquea con «Ya hay demasiados efectos temporales.» antes de gastar nada. El rastro guarda lo necesario para revertir (`mode`, id del temporal, estado anterior, rondas y valores sumados). `undo_sheet_ability_use` revierte: creado → lo borra; renovado o reactivado → vuelve a su estado anterior; acumulado → resta lo sumado (sin pasar de 0 rondas) y quita los renglones que quedan en 0; si el temporal ya no existe, se omite con aviso.

- [ ] **Step 1: pgTAP:** «Escudo mágico» (2 rondas, +3 CA) con cada modo: **Renovar** usado dos veces deja un solo temporal con 2 rondas, tras una ronda y otro uso vuelve a 2; **Apilar** deja dos temporales independientes, cada uno con su duración, y los dos suman en `get_sheet_effects`; **Acumular** usado dos veces deja uno con 4 rondas y +6; un temporal terminado se reactiva en vez de crear otro; **recorte:** Acumular con `use_rounds` 9.999 dos veces queda en 9.999 y +valor recortado a 1.000.000, y el uso vale; **tope:** con 50 temporales Apilar bloquea y no descuenta el costo; el temporal de una habilidad **oculta** se llama «Efecto» (o `use_name`) y su nombre real no aparece en ninguna respuesta de Ana; Deshacer de cada modo (crear, renovar, apilar, acumular) y con el temporal ya borrado.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `migration up --local`, `db:types`, `db:test` → PASS.
- [ ] **Step 5: Commit** `feat(abilities): effect on use with renew, stack and accumulate`.

### Task 13: Efectos de habilidades en la app

**Files:**
- Modify: `src/lib/sheets/effects.ts` (+ `effects.test.ts`), `src/components/character-sheet/effects/effect-lines-model.ts`, `src/components/character-sheet/sheet-module.tsx` (`linesOf`, `onSaveEffects`), `src/components/character-sheet/sheet-screen.tsx`, `abilities/ability-panel.tsx`, `src/server/actions/effects.ts` (orígenes nuevos), `src/i18n/es.ts`

**Interfaces:**
- Consumes: `EffectLinesEditor`, `liveEffectLines`, `Breakdown` (parte 3).
- Produces: `EffectLine.sourceKind` suma `"ability"`; `liveEffectLines` marca activo el renglón de una habilidad según `isActive` en vivo (optimista, como equipar); el origen de la fuente `ability` se muestra con el nombre de la habilidad o «Efecto oculto»; `setEffectLines` acepta los cuatro orígenes nuevos. En el panel de la habilidad: **Activa** (interruptor de las pasivas), **Efectos pasivos** (`EffectLinesEditor`), **Al usar**: nombre del efecto, duración (rondas o hasta descansar), `use_rounds`, modo (**Renovar** por defecto, **Apilar**, **Acumular**, con su explicación en una línea) y sus renglones. El GM puede ocultar renglones; un jugador no.

- [ ] **Step 1: Tests:** `effects.test.ts`: activar una habilidad con un renglón pasivo cambia el número y el desglose nombra la habilidad; desactivarla lo devuelve; un renglón de habilidad oculta aparece como `null` en `sources`. `effects.test.ts` de las acciones: el origen `ability_use` con 21 renglones se rechaza sin llamar a la base. Panel: el modo por defecto es Renovar y cada uno muestra su explicación.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `pnpm check` → PASS.
- [ ] **Step 5: Commit** `feat(abilities): passive and on-use effects in the sheet`.
- [ ] **Step 6: Aviso al usuario:** tramo 3 listo; probar: una pasiva «Piel de roca» (+2 CA) que se prende y apaga; «Escudo mágico» con los tres modos.

---

## Tramo 4 — Favoritas, recuperación, catálogo, presets y cierre

### Task 14: Favoritas en el HUD y recuperación

**Files:**
- Create: `supabase/migrations/20261115180000_ability_recovery.sql`, `supabase/tests/ability_recovery.test.sql`, `src/components/character-sheet/abilities/favorite-abilities.tsx`, `favorite-abilities.test.tsx`
- Modify: `src/components/character-sheet/sheet-hud.tsx`, `src/components/character-sheet/effects/active-effects.tsx` (mensajes), `src/server/actions/effects.ts` (`advanceRound`, `restSheet`), `src/i18n/es.ts`

**Interfaces:**
- Produces: `advance_sheet_round` y `rest_sheet` reemplazadas (Decisión 2): la primera además devuelve a `uses_max` los usos de las habilidades con recuperación `round`; la segunda, los de `rest` y `round`; las `manual` no cambian. `FavoriteAbilities({ abilities, canEdit, pending, onUse, onUndo, lastUse })`: zona **Habilidades favoritas** del HUD con nombre, usos y **Usar** (y **Deshacer** si hay un uso reciente); la estrella ★ de la fila y del panel marca `starred`. Los mensajes de **Pasó una ronda** y **Descansé** cuentan lo recuperado («Se recuperaron 2 usos»).

- [ ] **Step 1: pgTAP:** una ronda recupera solo `round`; Descansé recupera `rest` y `round` y apaga los «hasta descansar»; `manual` no cambia; los toques repetidos no pasan de `uses_max`; las rondas de los temporales siguen bajando una vez por toque; el compañero no puede (`42501`). Vitest: la zona lista solo las favoritas, el botón se desactiva con `pending`, y no hay botones sin `canEdit`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `migration up --local`, `db:types`, `db:test` (también `temp_effects`) y `pnpm check` → PASS.
- [ ] **Step 5: Commit** `feat(abilities): favorites in the HUD and use recovery`.

### Task 15: Catálogo de habilidades en la base

**Files:**
- Create: `supabase/migrations/20261115190000_ability_catalog.sql`, `supabase/tests/ability_catalog.test.sql`

**Interfaces:**
- Consumes: `catalog_assert_gm`, `take_catalog_item` y `save_item_to_catalog` como modelo, `build_participation_sheet` (versión de `20261114150000_effect_copies.sql`), `get_catalog_options`.
- Produces: tabla `world_abilities` (datos de la spec, `is_public` falso por defecto, `unique (id, world_id)`, sin lectura directa) y `effect_lines.catalog_ability_id`; `create_world_ability(p_world_id uuid, p_name text) returns uuid`, `update_world_ability(p_id uuid, p_patch jsonb)`, `set_world_ability_public(p_id uuid, p_public boolean)`, `delete_world_ability(p_id uuid)`, `take_world_ability(p_sheet_id uuid, p_ability_id uuid) returns uuid` (copia independiente con sus renglones, sin costos de objeto, con `catalog_ability_id`; solo públicas para un jugador), `save_sheet_ability_to_catalog(p_ability_id uuid) returns uuid` (GM; omite los costos de objeto), `get_world_abilities(p_world_id uuid) returns jsonb` (el GM todas con sus renglones; un jugador solo las públicas, sin renglones ocultos). `get_catalog_options` (reemplazo) suma las categorías del molde predeterminado. Las páginas del catálogo son privadas del GM y pasan a `all` mientras la habilidad sea pública. `set_effect_lines` acepta `catalog_ability_passive` y `catalog_ability_use`. `build_participation_sheet` (reemplazo) copia habilidades, renglones, `extra_ability_categories` y usos, con los costos de objeto re-apuntados (Decisión 5).

- [ ] **Step 1: pgTAP:** el GM crea y publica; Ana ve solo las públicas y sin renglones ocultos; Ana toma una y queda una copia independiente (cambiar o borrar la original no la toca), con sus renglones y sin costos de objeto; Ana no toma una privada ni crea en el catálogo (`42501`); guardar una habilidad de la ficha al catálogo omite los costos de objeto; la categoría y la página se copian; copiar una ficha de otra partida conserva habilidades, renglones, categorías propias y re-apunta un costo de objeto al objeto nuevo.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `migration up --local`, `db:types`, `db:test` → PASS.
- [ ] **Step 5: Commit** `feat(abilities): ability catalog and sheet copies`.

### Task 16: Catálogo en pantalla y presets

**Files:**
- Create: `supabase/migrations/20261115200000_ability_presets.sql`, `supabase/tests/ability_presets.test.sql`
- Modify: `src/server/queries/abilities.ts` (`getCatalogAbilities`), `src/server/actions/abilities.ts` (catálogo), `src/components/catalog/catalog-screen.tsx` y `catalog-list.tsx` (segunda pestaña **Habilidades**), `src/app/w/[worldSlug]/catalogo/page.tsx`, `abilities/abilities-tab.tsx` (**Del catálogo**, **Guardar en el catálogo** para el GM), `src/i18n/es.ts`

**Interfaces:**
- Produces: la migración suma el módulo `habilidades` y `abilityOptions.categories = ["Hechizos", "Técnicas", "Pasivas", "Competencias"]` a los moldes de fábrica **D&D Simplificado** y **Rolleandou** (mismo patrón que `20261113130000_inventory_presets.sql`, incluidos los de mundos existentes que sigan siendo los de fábrica); **En blanco** no cambia; «Habilidades y competencias» y «Manejos» no se tocan. `getCatalogAbilities(worldId): Promise<CatalogAbility[]>`; acciones `createCatalogAbility`, `updateCatalogAbility`, `setCatalogAbilityPublic`, `deleteCatalogAbility`, `takeCatalogAbility`, `saveAbilityToCatalog`.

- [ ] **Step 1: pgTAP** (`ability_presets.test.sql`): un mundo nuevo tiene los dos moldes con el módulo y las cuatro categorías, y «En blanco» no; el esquema del molde sigue siendo válido. Vitest: la pestaña **Habilidades** del catálogo lista y filtra; un jugador no ve **Nueva habilidad** del catálogo.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `migration up --local`, `db:types`, `db:test`, `pnpm check` → PASS.
- [ ] **Step 5: Commit** `feat(abilities): catalog screen and presets`.

### Task 17: Pruebas de punta a punta

**Files:**
- Create: `e2e/abilities.spec.ts`
- Modify: `supabase/seed.sql` (una habilidad **inventada** y oculta para Lyra con `CANARIO-…` en el nombre, y otra visible con costo de Maná), `e2e/canary.spec.ts` y `e2e/effects.spec.ts` si comparten ayudas

**Interfaces:** consume las ayudas `signIn`, `person`, `sheetOf`, `watchLeaks` de `e2e/effects.spec.ts`.

- [ ] **Step 1: Escribir los flujos** (arranque de `e2e/effects.spec.ts`; aplicar a mano el seed nuevo en la base local): Ana crea «Bola de fuego» con 3 de Maná y la usa (el Maná baja y el registro lo muestra a Bruno); Deshacer lo devuelve y tacha la entrada; con Maná «Puede quedar en negativo» y 2 de Maná pide confirmar y deja −1; con política **bloquear** el GM impide ese uso; una pasiva se prende y sube la CA; «Escudo mágico» en los tres modos; una favorita se usa desde el HUD; **Descansé** recupera usos; Ana toma una habilidad del catálogo; **canario:** el nombre de la habilidad oculta no llega nunca a Ana ni a Bruno en ninguna respuesta (se vigilan todas) y el GM sí lo recibe (control); el GM la usa y el aviso, el temporal y el origen del desglose no la nombran a Ana.
- [ ] **Step 2:** `pnpm e2e -g "Habilidades|canario"` → PASS. Después `pnpm e2e` completo (el test de sesión de dados del canario puede fallar bajo carga: correrlo solo para confirmar).
- [ ] **Step 3: Commit** `test(abilities): end-to-end flows and canary for hidden abilities`.

### Task 18: Documentación, publicación y cierre

**Files:**
- Modify: `docs/guias/FM-fichas-modulares.md` (parte 4 ✅, sección **Habilidades** y **Qué probar**), `docs/ROADMAP.md`, `docs/DATA_MODEL.md`, `docs/PERMISSIONS.md` (filas de habilidades), `docs/superpowers/specs/2026-11-05-fichas-modulares-habilidades-design.md` (estado: aprobada)

- [ ] **Step 1:** Actualizar los documentos y la memoria del proyecto.
- [ ] **Step 2:** `pnpm check`, `pnpm format:check`, `pnpm db:test`, `pnpm e2e` → todo PASS.
- [ ] **Step 3:** Revisión final de toda la rama por un revisor nuevo (Sonnet), con este plan y la spec; arreglar lo Crítico e Importante en una pasada con su prueba.
- [ ] **Step 4:** Abrir el PR (`feat/fm-habilidades`), `get_status` y vincularlo, esperar CI en verde.
- [ ] **Step 5:** Pedirle al usuario `pnpm.cmd exec supabase db push` (10 migraciones nuevas); el usuario escribe su contraseña. Con la nube al día: `git stash push -m cfg supabase/config.toml`, `gh pr merge --rebase --delete-branch`, `git checkout main`, `git pull`, `git stash pop`.
- [ ] **Step 6: Aviso al usuario:** parte 4 publicada; qué probar en Vercel; y cuál sigue (parte 5, Mini-fichas).
