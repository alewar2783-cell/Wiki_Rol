# Fichas modulares — Efectos: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que objetos equipados, estados y efectos temporales cambien los números de la ficha con desglose, según una receta de pasos que el GM edita por mundo y el jugador por ficha.

**Architecture:** Un efecto es un **renglón** (`target`, `step`, `value`) guardado en `effect_lines`, o en `config.effects` de un campo `status` del molde. La receta (`worlds.effect_recipe`, `character_sheets.effect_recipe`) es una lista de pasos con fórmula. El resultado **no se guarda**: una función pura (`src/lib/sheets/effects.ts`) arma, para cada número afectado, una cadena de variables que resuelve el motor de fórmulas que ya existe. La base decide quién ve qué (`get_sheet_effects`).

**Tech Stack:** Next.js 16.4 (Cache Components), React 19, TypeScript estricto, Tailwind 4, Supabase/PostgreSQL, pgTAP, Vitest, Playwright, Zod 4.

**Spec:** `docs/superpowers/specs/2026-11-04-fichas-modulares-efectos-design.md`

## Global Constraints

- Antes de tocar Next, leer la guía pertinente en `node_modules/next/dist/docs/`. Las lecturas de sesión van dentro de `Suspense`.
- Todo texto visible va en `src/i18n/es.ts`, sección nueva `effects`, en español.
- Funciones SQL: `security definer` y `set search_path = ''`. Revocar de `public, anon` y dar `execute` a `authenticated` solo a lo que llama la app; lo interno, revocado de todos.
- Migraciones nuevas: nombres a partir de `20261114120000_`. Docker Desktop prendido. Después de cambiar el esquema: `pnpm db:reset`, esperar unos 12 segundos, y `pnpm db:types`.
- Errores que ve el usuario: `errcode = 'P0001'` con el texto en `hint`. Permisos `42501`, valor inválido `22023`.
- En pgTAP, copiar el arranque de `supabase/tests/sheet_writes.test.sql` (`pg_temp.act_as`, `pg_temp.as_admin`, GM, Ana con Lyra, Bruno con Tork). Quien llama a una función de ficha usa `sheet_viewer(ficha, ver_como)`, `view_as_participation(mundo)` y `sheet_item_assert_writer(ficha)` como en `20261113150000_sheet_items.sql`.
- Límites de la spec, textuales: receta de 1 a 12 pasos; `key` del paso `[a-z0-9_]{1,30}` y única; `label` de 1 a 40; `join` ∈ `sum|product|max|min`; `formula` de hasta 200 caracteres que solo usa `@v`, `@base` y `@x`. Renglón: `target` de 1 a 60, `step` de 1 a 30, `value` finito entre −1.000.000 y 1.000.000. Temporal: `name` de 1 a 80, `rounds_left` de 0 a 9.999. `config.effects` de un estado: hasta 20 renglones.
- **Nunca** commitear `supabase/config.toml` ni datos de Lunaria. Tests y seed usan personajes y objetos inventados.
- Reutilizar lo existente: `audit_row`, `sheet_events`, `sheet_notify`, `sheet_touch_session`, `useSheetEvents`, `evaluateVariables`, `SheetOutcome`.
- Scripts largos: crearlos con la herramienta Write; los heredocs largos fallan en Bash.
- Sin costos: nada que requiera una tarjeta o un servicio pago.
- Al terminar cada tarea: `pnpm check`, `pnpm format:check` y, si tocó SQL, `pnpm db:test`. Un commit por tarea, que termina con `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Comunicar el avance al usuario en español simple: es principiante. Un aviso al terminar cada tramo (tareas 6, 9, 11, 12).

## Review Focus

1. Un renglón cuyo objetivo se borró o cambió de clave, o cuyo paso ya no existe en la receta: no cambia el número, y el desglose lo marca «sin destino» o «paso inexistente». → Tareas 2 y 8.
2. Una fórmula de paso con división por 0 o que no se puede leer: ese paso se marca y se salta, los demás siguen y la ficha no se rompe. → Tareas 2 y 12.
3. Doble toque en **Pasó una ronda** o en equipar: cada toque descuenta o cambia una vez, las rondas nunca bajan de 0 y al llegar a 0 el efecto se apaga. → Tareas 5 y 11.
4. Llega un aviso en tiempo real mientras alguien escribe el valor de un renglón: lo escrito no se pisa. → Tarea 9.
5. Un jugador guarda los renglones de su objeto sin los ocultos (que nunca le llegaron), o con un `id` ajeno: los ocultos se conservan y no se pueden leer, cambiar ni borrar. → Tarea 4.

---

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `supabase/migrations/20261114120000_effect_recipes.sql` | Receta del mundo y de la ficha, y su validación |
| `supabase/migrations/20261114130000_effect_lines.sql` | Renglones, lectura filtrada y escritura |
| `supabase/migrations/20261114140000_temp_effects.sql` | Efectos temporales, rondas y descanso (Tarea 5) |
| `supabase/migrations/20261114150000_effect_copies.sql` | Copias (tomar, dividir, copiar ficha) y estados del molde (Tarea 6) |
| `src/lib/sheets/effects-recipe.ts` | Zod de la receta, receta de fábrica, probador de un paso |
| `src/lib/sheets/effects.ts` | Cálculo puro: renglones activos, cadena de variables, desglose |
| `src/lib/sheets/variables.ts` | `sheetVariables` y `sheetDiceNotations` aceptan efectos |
| `src/server/queries/effects.ts`, `src/server/actions/effects.ts` | Lecturas y escrituras de efectos y recetas |
| `src/components/character-sheet/effects/*` | Marca, desglose, editor de renglones, efectos activos, receta |
| `src/app/w/[worldSlug]/ajustes/page.tsx` | Sección **Efectos** (receta del mundo) |

---

## Tramo 1 — Receta, base de datos y cálculo

### Task 1: La receta (Zod y receta de fábrica)

**Files:**
- Create: `src/lib/sheets/effects-recipe.ts`, `src/lib/sheets/effects-recipe.test.ts`

**Interfaces:**
- Produces: `type EffectJoin = "sum" | "product" | "max" | "min"`; `type EffectStep = { key: string; label: string; join: EffectJoin; formula: string }`; `type EffectRecipe = { steps: EffectStep[] }`; `effectRecipeSchema` (Zod); `defaultEffectRecipe(): EffectRecipe` (la tabla de fábrica de la spec); `stepFormulaProblem(formula: string): string | null` (texto del problema o `null`); `probeStep(step: EffectStep, input: { v: number; base: number; x: number }): { ok: true; value: number } | { ok: false; message: string }`.

- [ ] **Step 1: Tests** (`effects-recipe.test.ts`): `defaultEffectRecipe` pasa el esquema y tiene los pasos `fijar, multiplicar, sumar, piso, techo` en ese orden; el esquema rechaza 0 y 13 pasos, claves repetidas o con mayúsculas, un `join` desconocido y una fórmula de 201 caracteres; `stepFormulaProblem("@v + @fuerza")` devuelve un texto que dice que solo se usan `@v`, `@base` y `@x`, y `stepFormulaProblem("@v +")` otro; `probeStep` da `15` para `@v * (1 + @x / 100)` con `v: 12, base: 12, x: 25` y `{ ok: false }` para `@v / @x` con `x: 0`.
- [ ] **Step 2:** `pnpm exec vitest run src/lib/sheets/effects-recipe.test.ts` → FAIL (módulo inexistente).
- [ ] **Step 3: Implementar** con `parseFormula` y `evaluate` de `src/engines/formula/`; las variables permitidas se comprueban con `variablesOf`. La división por 0 ya la rechaza `evaluate`: se muestra su mensaje.
- [ ] **Step 4:** el mismo comando → PASS. `pnpm check`.
- [ ] **Step 5: Commit** `feat(effects): recipe schema and factory recipe`.

### Task 2: El cálculo puro

**Files:**
- Create: `src/lib/sheets/effects.ts`, `src/lib/sheets/effects.test.ts`
- Modify: `src/lib/sheets/variables.ts` (`sheetVariables`, `sheetDiceNotations`)

**Interfaces:**
- Consumes: `SheetField`, `VariableDefinition`, `evaluateVariables`, `EffectRecipe`.
- Produces:
  - `type EffectLine = { id: string | null; sourceKind: "item" | "status" | "temp" | null; sourceId: string | null; sourceName: string | null; target: string; step: string; value: number; hidden: boolean; active: boolean }` (`sourceName: null` es «Efecto oculto»).
  - `type TempEffect = { id: string; name: string; durationKind: "rounds" | "rest"; roundsLeft: number | null; isActive: boolean }`; `type SheetEffects = { recipe: EffectRecipe; ownRecipe: boolean; lines: EffectLine[]; temps: TempEffect[] }`.
  - `type Breakdown = { key: string; label: string; base: number; steps: { key: string; label: string; x: number; before: number; after: number; sources: (string | null)[]; error: string | null }[]; result: number; ignored: { line: EffectLine; reason: "no-target" | "no-step" }[] }`.
  - `liveEffectLines(effects: SheetEffects, state: { fields: readonly SheetField[]; items: readonly { id: string; equipped: boolean }[] }): EffectLine[]`: las del servidor con `active` recalculado en vivo (objeto: `equipped`; estado: `value.on`; temporal: `isActive`), más las de `config.effects` de cada campo `status` (fuente `status`, `id: null`).
  - `effectTargets(fields: readonly SheetField[]): { key: string; label: string; kind: "number" | "resource_max" | "dice" }[]` (excluye monedas).
  - `sheetVariables(fields, locked?, effects?: { lines: readonly EffectLine[]; recipe: EffectRecipe }): Record<string, VariableResult>` (sin `effects` queda como hoy).
  - `sheetBreakdowns(fields, locked, effects): { breakdowns: Record<string, Breakdown>; diceBonus: Record<string, number> }`.
  - `sheetDiceNotations(fields, diceBonus?: Record<string, number>)`: `D34` pasa a `D34 + 2` o `D34 - 1`.

- [ ] **Step 1: Tests** (`effects.test.ts`, con `defaultEffectRecipe()`): (a) FUE base 12 con `fijar 19`, `sumar 2` y `techo 20` da `20`, y el desglose tiene los pasos `fijar, sumar, techo` con `after` `19, 21, 20`; (b) un paso sin renglones no aparece; (c) los cuatro `join` con dos renglones del mismo paso (`sum` 2+3→5, `product` 2×3→6, `max`→3, `min`→2); (d) `@mod_fuerza = floor((@fuerza - 10) / 2)` toma la FUE ya cambiada (14 → 2); (e) `vida_max` 10 con `sumar 5` da `@vida_max` 15 y `@vida` no cambia; (f) un dado `dano` con `sumar 2` da `diceBonus.dano = 2`, y `sheetDiceNotations` devuelve `D34 + 2` (y `D34 - 1` con −1); (g) recetas propias: `@v * (1 + @x / 100)` con base 50 y x 10 da 55; `@v / @x` con base 20 y x 4 da 5; `@v + @base * @x / 100` ignora lo acumulado antes; (h) un paso con `@v / @x` y x 0 se marca con `error`, `after === before` y el siguiente paso sigue; (i) un renglón con paso inexistente o sin campo queda en `ignored` y no cambia el número; (j) un renglón con `sourceName: null` aparece en `sources` como `null`; (k) un objetivo en `locked` sigue bloqueado y sus renglones no cambian nada; (l) la corrección a mano (`override`) es la base; (m) `liveEffectLines`: equipar un objeto activa su renglón, un estado `on` activa los de su `config.effects`, un temporal inactivo no cuenta; (n) un campo cuya clave choca con el nombre interno `fuerza__e1` no se pisa.
- [ ] **Step 2:** `pnpm exec vitest run src/lib/sheets` → FAIL.
- [ ] **Step 3: Implementar.** Para cada objetivo con renglones activos: variable `<clave>__e0` con la definición original, `__e1…` una por paso aplicado (fórmula del paso con `@v` → la anterior, `@base` → `e0` y `@x` → literal), y la clave del campo apunta a la última. Si el nombre interno choca con una clave existente, se alarga. Un paso cuya fórmula falla al probarlo se reemplaza por pasar `@v`. Los nombres internos no salen en el resultado. Para un dado, la base es 0.
- [ ] **Step 4:** PASS. `pnpm check`.
- [ ] **Step 5: Commit** `feat(effects): pure effect calculation with breakdown`.

### Task 3: Recetas en la base de datos

**Files:**
- Create: `supabase/migrations/20261114120000_effect_recipes.sql`, `supabase/tests/effect_recipes.test.sql`

**Interfaces:**
- Produces: `default_effect_recipe() returns jsonb` (inmutable; **la única fuente** de la receta de fábrica, igual a `defaultEffectRecipe()`); `effect_recipe_is_valid(p_recipe jsonb) returns boolean`; `worlds.effect_recipe jsonb not null default public.default_effect_recipe()` y `character_sheets.effect_recipe jsonb` (nula = sigue la del mundo), ambas con `check`; `set_world_effect_recipe(p_world_id uuid, p_recipe jsonb) returns void` (solo GM); `set_sheet_effect_recipe(p_sheet_id uuid, p_recipe jsonb) returns void` (dueño o GM; `null` vuelve a la del mundo; nunca en «Ver como…»); `get_world_effect_recipe(p_world_id uuid) returns jsonb` (cualquier miembro). Las dos escrituras hacen `sheet_notify` de las fichas afectadas (la del mundo solo notifica por ficha propia: el cambio llega al recargar).

- [ ] **Step 1: pgTAP** (`plan` al final): `default_effect_recipe()` es válida; `effect_recipe_is_valid` rechaza 0 y 13 pasos, claves repetidas, `join` malo, fórmula de 201 caracteres, un paso sin `label`; un mundo existente y uno nuevo tienen la receta de fábrica; el GM cambia la del mundo y Ana no (`42501`); Ana cambia la de su ficha y Bruno no; `null` en la ficha vuelve a la del mundo; el GM en «Ver como…» no escribe; `get_world_effect_recipe` lo lee Ana y no lo lee un ajeno al mundo.
- [ ] **Step 2:** `pnpm db:test` → FAIL.
- [ ] **Step 3: Implementar la migración.** La fórmula **no** se evalúa en SQL (solo forma, largos y claves).
- [ ] **Step 4:** `pnpm db:reset`, esperar, `pnpm db:types`, `pnpm db:test` → PASS.
- [ ] **Step 5: Commit** `feat(effects): effect recipes per world and sheet`.

### Task 4: Renglones de efecto

**Files:**
- Create: `supabase/migrations/20261114130000_effect_lines.sql`, `supabase/tests/effect_lines.test.sql`

**Interfaces:**
- Consumes: `effect_recipe_is_valid` (Tarea 3).
- Produces: tabla `effect_lines` (`id`, `world_id`, y **exactamente una** de `item_id`, `catalog_item_id`, `field_id`, `temp_id`; `target`, `step`, `value`, `is_hidden`, `position`, `updated_by`, marcas de tiempo), con claves compuestas `(…, world_id)`, `on delete cascade`, `audit_row` y un trigger de aviso (`sheet_events`) para las fichas afectadas; **sin permisos de lectura directa** (solo por función). `get_sheet_effects(p_sheet_id uuid, p_as_participation uuid default null) returns jsonb` con la forma `{ recipe, ownRecipe, lines: [{id, sourceKind, sourceId, sourceName, target, step, value, hidden, active}], temps: [...] }` filtrada como dice la spec (GM todo; dueño sus renglones y los ocultos **sin `id` ni origen**; compañero solo renglones **activos** de módulos públicos y no ocultos, anónimos, sin temporales; renglones cuyo objetivo es un campo oculto no llegan al dueño ni al compañero); `get_catalog_effect_lines(p_world_id uuid) returns jsonb` (`{[catalogItemId]: [{id, target, step, value, hidden}]}`: el GM todos; un jugador solo los no ocultos de objetos públicos); `set_effect_lines(p_source_kind text, p_source_id uuid, p_lines jsonb) returns void` (`p_source_kind` ∈ `item, status, temp, catalog`; `p_lines` = `[{target, step, value, hidden?}]`); `set_effect_line_hidden(p_line_id uuid, p_hidden boolean) returns void` (solo GM).
- Reglas de `set_effect_lines`: dueño o GM (como `sheet_item_assert_writer`), nunca en «Ver como…»; el dueño **reemplaza solo sus renglones visibles** y conserva los ocultos, y `hidden` en lo que envía se ignora; el GM reemplaza todos y `hidden` vale. Una ficha: `target` debe ser un campo `number` (no moneda), `<clave>_max` de un `resource`, o un `dice` de esa ficha; `step` debe existir en la receta efectiva de la ficha. Catálogo: solo el GM, solo se comprueba la forma del `target`. Máximo 20 renglones por origen. Un objeto borrado o en camino a otra ficha no se edita (`sheet_item_assert_live`).

- [ ] **Step 1: pgTAP:** un objeto equipado de Lyra con un renglón visible y otro oculto: el GM recibe ambos con origen; Ana recibe el visible con su origen y el oculto sin `id` ni `sourceName`; Bruno (compañero) no recibe nada si ningún módulo es público, y con «Atributos» público solo recibe renglones activos sobre campos de ese módulo, anónimos; un renglón sobre un campo oculto no le llega a Ana; `set_effect_lines` de Ana con un objeto cuya lista no incluye el oculto **conserva** el oculto; Ana no puede cambiar ni borrar el oculto, ni crear uno oculto (`hidden: true` se ignora); Bruno no escribe en la ficha de Ana (`42501`); el GM en «Ver como…» no escribe; un `target` inexistente o de una moneda y un `step` inexistente dan `22023`; un valor de 1.000.001 da `22023`; 21 renglones dan `22023`; `get_catalog_effect_lines`: Ana no ve los ocultos de un objeto público ni nada de uno privado; `set_effect_line_hidden` solo el GM.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `pnpm db:reset`, `pnpm db:types`, `pnpm db:test` → PASS.
- [ ] **Step 5: Commit** `feat(effects): effect lines with per-viewer filtering`.

### Task 5: Efectos temporales y rondas

**Files:**
- Create: `supabase/migrations/20261114140000_temp_effects.sql`, `supabase/tests/temp_effects.test.sql`

**Interfaces:**
- Produces: tabla `sheet_temp_effects` (`id`, `world_id`, `sheet_id`, `name`, `duration_kind` `rounds|rest`, `rounds_left`, `is_active`, `position`, `updated_by`, marcas; `check`: `rounds` lleva `rounds_left` entre 0 y 9.999 y `rest` lo lleva nulo), con `audit_row` y aviso en tiempo real, y sin lectura directa; `add_temp_effect(p_sheet_id uuid, p_name text, p_duration_kind text, p_rounds integer, p_lines jsonb) returns uuid`; `update_temp_effect(p_id uuid, p_patch jsonb) returns void` (claves `name`, `roundsLeft`, `isActive`); `remove_temp_effect(p_id uuid) returns void`; `advance_sheet_round(p_sheet_id uuid) returns text[]` (descuenta 1 a los activos de rondas; los que llegan a 0 pasan a `is_active = false`; devuelve sus nombres); `rest_sheet(p_sheet_id uuid) returns integer` (apaga los activos «hasta descansar»; devuelve cuántos). Quien escribe: dueño o GM, como en la Tarea 4; cada escritura llama a `sheet_touch_session`. `get_sheet_effects` ya devuelve `temps`.

- [ ] **Step 1: pgTAP:** crear un temporal con renglones; `advance_sheet_round` con tres toques seguidos sobre un efecto de 2 rondas lo deja en 0 y apagado, el nombre sale una vez y nunca hay un número negativo; un efecto «hasta descansar» no cambia con las rondas y `rest_sheet` lo apaga; `update_temp_effect` reactiva uno con rondas nuevas; Bruno no escribe en la ficha de Ana (`42501`); el compañero no recibe temporales; borrar un temporal borra sus renglones.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `pnpm db:reset`, `pnpm db:types`, `pnpm db:test` → PASS.
- [ ] **Step 5: Commit** `feat(effects): temporary effects with rounds and rest`.

### Task 6: Copias y estados del molde

**Files:**
- Create: `supabase/migrations/20261114150000_effect_copies.sql`, `supabase/tests/effect_copies.test.sql`

**Interfaces:**
- Consumes: `effect_lines` (Tarea 4) y `sheet_temp_effects` (Tarea 5).
- Produces: se **reemplazan** (`create or replace`, copiando el cuerpo vigente en `20261113170000_item_catalog.sql` y `20261113180000_item_transfers.sql`) `take_catalog_item`, `save_item_to_catalog`, `send_sheet_item` y `build_participation_sheet`: tomar del catálogo copia los renglones (también los ocultos); guardar al catálogo copia los de la ficha; dividir una cantidad al dar copia los del objeto original; copiar una ficha copia los renglones de sus objetos y de sus estados (se unen por la clave del campo), sus temporales (con sus renglones) y su `effect_recipe`. `sheet_definition_is_valid` (reemplazo de `20261113130000_inventory_presets.sql`) comprueba `config.effects` de un campo `status`: lista de hasta 20 objetos con `target` (1 a 60), `step` (1 a 30) y `value` numérico en rango; en otro tipo de campo, `effects` no se admite.

- [ ] **Step 1: pgTAP:** tomar un objeto del catálogo con un renglón visible y uno oculto deja ambos en la copia de Ana; Dar la cantidad completa conserva los renglones (no hay `sheet_id` que mover); Dar una parte copia los renglones al objeto nuevo; copiar una ficha de otra partida del mismo personaje copia renglones de objetos y de estados y la receta propia; un molde con `config.effects` válido se guarda y con 21 renglones, o en un campo `number`, se rechaza; **Aplicar a fichas** un molde con efectos de estado actualiza `config` y la ficha lo recibe.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `pnpm db:reset`, `pnpm db:types`, `pnpm db:test` → PASS.
- [ ] **Step 5: Commit** `feat(effects): copy effect lines and validate status effects in templates`.
- [ ] **Step 6: Aviso al usuario:** tramo 1 listo (la base calcula quién ve qué; todavía no hay pantalla).

---

## Tramo 2 — Desglose y efectos de objetos

### Task 7: Lecturas, acciones y cálculo en la ficha

**Files:**
- Create: `src/server/queries/effects.ts`, `src/server/actions/effects.ts`, `src/server/actions/effects.test.ts`
- Modify: `src/app/w/[worldSlug]/fichas/[sheetId]/page.tsx`, `src/components/character-sheet/sheet-screen.tsx`, `src/components/character-sheet/sheet-module.tsx` (`ModuleContext`), `src/server/actions/dice.ts`, `src/server/queries/inventory.ts` (`getCatalogItems` suma sus renglones), `src/lib/sheets/inventory.ts` (`CatalogItem.effects`)

**Interfaces:**
- Produces: `getSheetEffects(sheetId: string, asParticipation?: string): Promise<SheetEffects | null>`; `getWorldEffectRecipe(worldId: string): Promise<EffectRecipe>`; acciones `setEffectLines({ worldSlug, sourceKind, sourceId, lines })`, `setEffectLineHidden`, `addTempEffect`, `updateTempEffect`, `removeTempEffect`, `advanceRound`, `restSheet`, `setWorldRecipe`, `setSheetRecipe`, todas `Promise<EffectOutcome>` donde `EffectOutcome = { ok: true } | { ok: false; error: string }`, con Zod que repite los límites y el error de la base mostrado con su `hint`. `ModuleContext` suma `effects: SheetEffects | null`, `breakdowns: Record<string, Breakdown>` y `liveLines: EffectLine[]`.

- [ ] **Step 1: Tests** (`effects.test.ts` de acciones, como `sheets.test.ts`): una entrada inválida (valor 1.000.001, `sourceKind` desconocido, receta de 13 pasos) devuelve `{ ok: false }` sin llamar a la base; el error `42501` se traduce al texto de `es.effects.errors.notYours`.
- [ ] **Step 2:** FAIL. **Step 3: Implementar** las lecturas y acciones y **conectar el cálculo**: en la página y en `SheetScreen`, `variables = sheetVariables(fields, locked, { lines: liveEffectLines(...), recipe })` y `breakdowns = sheetBreakdowns(...).breakdowns` (se recalculan al equipar sin esperar al servidor); `dice.ts` usa lo mismo para `@variables` y suma `diceBonus` a `sheetDiceNotations`, de modo que una tirada afectada lleva su bono. En «Ver como…» se pide con `getViewAs`.
- [ ] **Step 4:** `pnpm check` → PASS; con la ficha de prueba, equipar un objeto con un renglón cambia el número (comprobación manual rápida).
- [ ] **Step 5: Commit** `feat(effects): server reads and actions, effects flow into sheet values and rolls`.

### Task 8: Marca y desglose

**Files:**
- Create: `src/components/character-sheet/effects/effect-mark.tsx`, `src/components/character-sheet/effects/breakdown-dialog.tsx`, `src/components/character-sheet/effects/breakdown-dialog.test.tsx`
- Modify: `src/components/character-sheet/sheet-field.tsx` (campos `number`, máximo de un recurso y dados), `src/i18n/es.ts` (`effects.breakdown`)

**Interfaces:**
- Consumes: `Breakdown` (Tarea 2), `ModuleContext.breakdowns`.
- Produces: `EffectMark({ breakdown, onOpen })` (▲ si `result > base`, ▼ si `<`, nada si no hay renglones); `BreakdownDialog({ breakdown, onClose })` con `role="dialog"`, **hoja desde abajo en el celular**: base, un renglón por paso (nombre, `x`, antes → después, orígenes; `null` es «Efecto oculto»; un paso con `error` marcado), los `ignored` con «sin destino» o «paso inexistente», y el resultado.

- [ ] **Step 1: Tests** (`breakdown-dialog.test.tsx`): con el desglose de FUE (12 → fijar 19 → sumar 2 → techo 20) se ven los tres pasos y el resultado `20`; un origen `null` se muestra «Efecto oculto» y no aparece ningún nombre; un paso con `error` lo muestra; un renglón `ignored` muestra su motivo; sin pasos no hay marca.
- [ ] **Step 2:** FAIL. **Step 3: Implementar** y tocar el número abre el desglose (se puede abrir con teclado). **Step 4:** `pnpm check` → PASS.
- [ ] **Step 5: Commit** `feat(effects): effect mark and breakdown dialog`.

### Task 9: Efectos de un objeto

**Files:**
- Create: `src/components/character-sheet/effects/effect-lines-editor.tsx`, `src/components/character-sheet/effects/effect-lines-editor.test.tsx`
- Modify: `src/components/character-sheet/inventory/item-panel.tsx` (sección **Efectos**), `src/components/character-sheet/inventory/items-table.tsx` (marca ✨, apagada si no está equipado), `src/components/character-sheet/inventory/catalog-dialog.tsx` y `src/components/catalog/catalog-screen.tsx` (renglones de un objeto del catálogo), `src/i18n/es.ts`

**Interfaces:**
- Consumes: `effectTargets`, `EffectRecipe`, `setEffectLines`, `setEffectLineHidden`.
- Produces: `EffectLinesEditor({ sourceKind, sourceId, lines, targets, recipe, canHide, readOnly, onSave })`: lista de renglones con objetivo (lista de `effectTargets`), tipo (los pasos de la receta) y valor (se acepta coma decimal con `parseNumberInput`), agregar y quitar, y **Oculto** solo si `canHide` (el GM). Los renglones sin `id` (ocultos que el dueño recibe anónimos) **no se muestran** en el editor. Guarda al salir del campo.

- [ ] **Step 1: Tests:** agregar un renglón «FUE · Sumar · 2» llama a `onSave` con ese renglón; `canHide: false` no muestra **Oculto**; un renglón con `target` que ya no existe se muestra con aviso y se puede quitar; un valor `abc` o `1000001` muestra el error y no guarda; **un aviso en tiempo real (nuevas `lines`) mientras el campo de valor está en foco no cambia lo escrito** (Review Focus 4, como `applyIncomingValue`).
- [ ] **Step 2:** FAIL. **Step 3: Implementar** y conectar en el panel del objeto y en el catálogo. **Step 4:** `pnpm check` → PASS.
- [ ] **Step 5: Commit** `feat(effects): edit the effects of an item and of a catalog item`.
- [ ] **Step 6: Aviso al usuario:** tramo 2 listo; probar en el navegador (PC y celular): crear un anillo con «FUE sumar 2», equiparlo, ver subir la FUE y su modificador, tocar el número y ver el desglose, desequiparlo.

---

## Tramo 3 — Estados y efectos temporales

### Task 10: Efectos de un estado

**Files:**
- Modify: `src/lib/sheets/definition.ts` (`config.effects` para `status`, y `definition.test.ts`), `src/components/sheet-templates/template-editor.tsx` y `template-draft.ts` (+ `template-draft.test.ts`), `src/components/character-sheet/sheet-field.tsx` (menú de un estado: **Efectos** con `EffectLinesEditor` para los renglones de la ficha), `src/i18n/es.ts`

**Interfaces:**
- Consumes: `EffectLinesEditor` (Tarea 9), `liveEffectLines` (Tarea 2).
- Produces: el campo `status` del molde acepta `config.effects: { target: string; step: string; value: number }[]` (hasta 20); en la ficha se ven de solo lectura sobre el estado, y el dueño y el GM suman renglones propios (el GM puede ocultarlos).

- [ ] **Step 1: Tests:** `definition.test.ts` acepta efectos en un `status` y rechaza 21, un `value` fuera de rango y `effects` en un campo `number`; `template-draft.test.ts` agrega, cambia y quita un efecto de un estado sin tocar otros campos.
- [ ] **Step 2:** FAIL. **Step 3: Implementar** el esquema, el editor del molde (lista de renglones en el campo `status`) y el menú de la ficha. **Step 4:** `pnpm check` → PASS.
- [ ] **Step 5: Commit** `feat(effects): effects of statuses, from the template and per sheet`.

### Task 11: Efectos temporales y HUD

**Files:**
- Create: `src/components/character-sheet/effects/active-effects.tsx`, `src/components/character-sheet/effects/temp-effect-form.tsx`, `src/components/character-sheet/effects/active-effects.test.tsx`
- Modify: `src/components/character-sheet/sheet-hud.tsx` (zona **Efectos activos** junto a **Equipo activo**), `src/i18n/es.ts`

**Interfaces:**
- Consumes: `TempEffect`, `advanceRound`, `restSheet`, `addTempEffect`, `updateTempEffect`, `removeTempEffect`.
- Produces: `ActiveEffects({ temps, canEdit, onAdvance, onRest, onUpdate, onRemove, onAdd })`: cada temporal con su nombre y sus rondas o «hasta descansar»; botones **Pasó una ronda** y **Descansé**; editar las rondas a mano, apagar o quitar; los terminados en una lista «Terminados»; **Agregar efecto** abre `TempEffectForm` (nombre, duración y renglones con `EffectLinesEditor`). Un compañero no ve estos controles.

- [ ] **Step 1: Tests:** con dos temporales (3 rondas y «hasta descansar») se ven ambos; **Pasó una ronda** llama a `onAdvance` una vez por toque; al devolver la base un efecto en 0 va a «Terminados»; sin `canEdit` no hay botones; el formulario valida el nombre vacío y rondas fuera de 0 a 9.999.
- [ ] **Step 2:** FAIL. **Step 3: Implementar** y mostrar al terminar un efecto el nombre en un aviso breve. **Step 4:** `pnpm check` → PASS.
- [ ] **Step 5: Commit** `feat(effects): temporary effects in the HUD with rounds and rest`.
- [ ] **Step 6: Aviso al usuario:** tramo 3 listo; probar «Envenenada» en el molde, un temporal de 2 rondas y el botón **Pasó una ronda**.

---

## Tramo 4 — El editor de la receta

### Task 12: Receta del mundo y de la ficha

**Files:**
- Create: `src/components/effects/recipe-editor.tsx`, `src/components/effects/recipe-editor.test.tsx`
- Modify: `src/app/w/[worldSlug]/ajustes/page.tsx` (sección **Efectos**, solo GM), `src/components/character-sheet/sheet-screen.tsx` (**Receta de esta ficha** para el dueño y el GM, con **Volver a la del mundo**), `src/i18n/es.ts`

**Interfaces:**
- Consumes: `effectRecipeSchema`, `defaultEffectRecipe`, `stepFormulaProblem`, `probeStep`, `setWorldRecipe`, `setSheetRecipe`.
- Produces: `RecipeEditor({ recipe, scope, onSave, onReset })` (`scope`: `world` o `sheet`): lista de pasos con nombre, `join`, fórmula, subir y bajar (y arrastrar, con el mismo mecanismo que el editor de moldes si ya lo usa), agregar y quitar, un **probador** por paso (base, `@v` y `@x` de ejemplo → resultado o error), **Restaurar la de fábrica** y, en la ficha, **Volver a la del mundo**. Avisa de una fórmula que no se puede leer antes de guardar. Una ficha con receta propia lo muestra.

- [ ] **Step 1: Tests:** el probador da `15` para `@v * (1 + @x / 100)` con 12 y 25, y muestra el error con `@v / @x` y `x = 0`; guardar con una fórmula que usa `@fuerza` muestra el aviso y no llama a `onSave`; subir un paso cambia el orden enviado; **Restaurar la de fábrica** vuelve a `defaultEffectRecipe()`; en `scope: "sheet"` aparece **Volver a la del mundo** solo si la ficha tiene receta propia.
- [ ] **Step 2:** FAIL. **Step 3: Implementar** y conectar. **Step 4:** `pnpm check` → PASS.
- [ ] **Step 5: Commit** `feat(effects): recipe editor for worlds and sheets`.
- [ ] **Step 6: Aviso al usuario:** tramo 4 listo; probar un paso de porcentaje y una receta propia en una ficha.

---

## Cierre

### Task 13: Pruebas de punta a punta

**Files:**
- Create: `e2e/effects.spec.ts`
- Modify: `supabase/seed.sql` (un objeto **inventado** equipado de Lyra con un renglón oculto, y un estado de su molde con un efecto; el nombre del objeto del renglón oculto lleva un `CANARIO-…`), `e2e/canary.spec.ts` y `e2e/sheets.spec.ts` si comparten ayudas.

- [ ] **Step 1: Escribir los flujos** (arranque y ayudas de `e2e/inventory.spec.ts`): Ana crea un anillo con «FUE sumar 2», lo equipa y la FUE y su modificador suben; el desglose muestra el anillo; lo desequipa y vuelve; un temporal de 2 rondas se apaga con dos toques de **Pasó una ronda**; el GM cambia un paso de la receta y el número cambia; **canario:** el nombre del objeto del renglón oculto y los renglones de un campo oculto **nunca** llegan a Ana ni a Bruno en ninguna respuesta (se vigilan todas, como el resto de los canarios), y el GM sí los recibe (control).
- [ ] **Step 2:** `pnpm e2e -g "Efectos|canario"` → PASS. Después `pnpm e2e` completo.
- [ ] **Step 3: Commit** `test(effects): end-to-end flows and canary for hidden effects`.

### Task 14: Documentación, publicación y cierre

**Files:**
- Modify: `docs/guias/FM-fichas-modulares.md` (parte 3 ✅, sección **Efectos** y **Qué probar**), `docs/ROADMAP.md` (parte 3 ✅), `docs/DATA_MODEL.md`, `docs/PERMISSIONS.md` (filas de efectos), `docs/superpowers/specs/2026-11-04-fichas-modulares-efectos-design.md` (estado: aprobada)

- [ ] **Step 1:** Actualizar los documentos. La lista del GM (`/fichas`) sigue mostrando valores **sin** efectos: dejarlo escrito.
- [ ] **Step 2:** `pnpm check`, `pnpm format:check`, `pnpm db:test`, `pnpm e2e` → todo PASS.
- [ ] **Step 3:** Abrir el PR (`feat/fm-efectos`), esperar CI en verde.
- [ ] **Step 4:** Pedirle al usuario `pnpm.cmd exec supabase db push` (4 migraciones nuevas); el usuario escribe su contraseña. Con la base en la nube al día, mezclar con `gh pr merge --rebase --delete-branch`.
- [ ] **Step 5: Aviso al usuario:** parte 3 publicada; qué probar en Vercel; y cuál sigue (parte 4, Habilidades y magia).
