# Fichas modulares — Inventario: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sumar a las fichas monedas con conversión, objetos con panel lateral y página propia, espacios de equipo que bloquean, un catálogo del mundo y entregas con aceptación.

**Architecture:** Monedas y espacios son campos de ficha (`number` con `config.coin_value`, y el tipo nuevo `slot`), en módulos con `group = inventario`. Objetos y catálogo tienen tablas propias, `sheet_items` y `world_items`, escritas solo por RPC. La página de un objeto es una fila de `pages` con `kind = item`, creada a demanda y excluida de las listas de la wiki.

**Tech Stack:** Next.js 16.4 (Cache Components), React 19, TypeScript estricto, Tailwind 4, Supabase/PostgreSQL, pgTAP, Vitest, Playwright, Zod 4.

**Spec:** `docs/superpowers/specs/2026-11-01-fichas-modulares-inventario-design.md`

## Global Constraints

- Antes de tocar Next, leer la guía pertinente en `node_modules/next/dist/docs/`. Las lecturas de sesión van dentro de `Suspense`.
- Todo texto visible va en `src/i18n/es.ts`, sección `sheets.inventory` o `catalog`, en español.
- Funciones SQL: `security definer` y `set search_path = ''`. Revocar de `public, anon` y dar `execute` a `authenticated` solo a lo que llama la app; lo interno, revocado de todos.
- Migraciones nuevas: nombres a partir de `20261113120000_`. Después de cambiar el esquema: `pnpm db:reset`, esperar unos 12 segundos, y `pnpm db:types`.
- Un error que ve el usuario usa `errcode = 'P0001'` y el texto en `hint`, como `sheet_exists`. Los permisos usan `42501` y lo inválido `22023`.
- En pgTAP, copiar el arranque de `supabase/tests/sheet_writes.test.sql` (`pg_temp.act_as`, `pg_temp.as_admin`, GM, Ana con Lyra, Bruno con Tork). Para ordenar en el tiempo, usar `clock_timestamp()`.
- **Nunca** commitear `supabase/config.toml` ni datos de Lunaria. Tests y seed usan personajes inventados.
- Reutilizar lo existente: `audit_row`, `sheet_events`, `sheet_notify`, `useSheetEvents`, `sheet_touch_session`, `SheetNotes`, `SheetModuleView`.
- Scripts largos: crearlos con la herramienta Write; los heredocs largos fallan en Bash.
- Sin costos: nada que requiera una tarjeta o un servicio pago.
- Al terminar cada tarea: `pnpm check`, y `pnpm db:test` si tocó SQL. Un commit por tarea, que termina con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Comunicar el avance al usuario en español simple: es principiante.

## Review Focus

1. Llega un aviso en tiempo real mientras alguien escribe la cantidad o la descripción de un objeto: lo escrito no se pisa. → Prueba en Tarea 8.
2. Se escribe `10.000`, `3,5`, un negativo o se pega texto en una moneda: `10.000` es diez mil, y lo demás muestra el error sin guardar. → Tarea 2.
3. Doble toque en equipar con un solo lugar libre: queda equipado una vez y el límite se respeta. → Tareas 3 y 12.
4. Un objeto cuyo espacio no existe en la ficha de quien lo recibe o quedó archivado: se ve, se equipa sin límite y el panel avisa. → Tareas 3 y 6.
5. Se abre un enlace viejo `?objeto=<id>` de algo borrado, entregado o ajeno, o `/p/<id>` de una página de objeto: se cierra con aviso o responde "no encontrada", sin mostrar datos. → Tareas 4 y 9.

---

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `supabase/migrations/20261113120000_inventory_enums.sql` | Valores nuevos de los enums, solos en su archivo |
| `supabase/migrations/20261113130000_inventory_presets.sql` | Validación de `definition`, presets y moldes existentes |
| `supabase/migrations/20261113140000_inventory_coins_slots.sql` | Reglas de monedas y espacios, conversión |
| `supabase/migrations/20261113150000_sheet_items.sql` | Tabla de objetos, lectura, edición y equipar |
| `supabase/migrations/20261113160000_item_pages.sql` | Páginas `item` y su exclusión de las listas |
| `supabase/migrations/20261113170000_item_catalog.sql` | Catálogo, tomar y guardar |
| `supabase/migrations/20261113180000_item_transfers.sql` | Dar y copiar objetos con la ficha |
| `src/lib/sheets/definition.ts` | Zod: grupo, `slot`, `coin_value`, `itemOptions` |
| `src/lib/sheets/inventory.ts` | Lógica pura: conversión, ocupación, filtros, tipos |
| `src/server/queries/inventory.ts` | `getSheetInventory`, `getCatalogItems` |
| `src/server/actions/inventory.ts` | Acciones de objetos, monedas, catálogo y entregas |
| `src/components/character-sheet/inventory/*` | Pestaña, economía, equipado, tabla, panel, entregas |
| `src/components/catalog/catalog-screen.tsx` | Pantalla del catálogo |
| `src/app/w/[worldSlug]/catalogo/page.tsx` | Ruta del catálogo |

---

### Task 1: Moldes con inventario

**Files:**
- Create: las migraciones `20261113120000` y `20261113130000`, `supabase/tests/sheet_inventory_presets.test.sql`
- Modify: `src/lib/sheets/definition.ts`, `src/lib/sheets/definition.test.ts`, `src/components/sheet-templates/template-draft.ts`, `template-draft.test.ts`, `src/lib/database.types.ts` (generado), `src/i18n/es.ts`

**Interfaces:**
- Produces:
  - Enums: `page_kind` suma `item`; `sheet_field_kind` suma `slot`. `sheet_modules.group` admite `inventario`.
  - `sheetFieldKinds` incluye `"slot"`; `sheetModuleGroups` incluye `"inventario"`; `OBJECTS_MODULE = "objetos"`.
  - `playerFieldKinds`: `sheetFieldKinds` sin `slot`. Lo usan `add-field-form.tsx` y `addSheetField`.
  - `SheetDefinition` gana `itemOptions?: { types: string[]; rarities: string[] }`.
  - `sheet_preset_definition(text)` devuelve los módulos de antes más los de inventario, y `itemOptions`.

- [ ] **Step 1: Escribir los tests de definición**

En `definition.test.ts`:

```ts
test("una moneda es un número con coin_value entero, sin fórmula, en un módulo de inventario");
// coin_value 0, 1.5, > 1e12 y con formula → inválido; en group "stats" → inválido
test("un espacio guarda capacity entera de 0 a 999 y vive en un módulo de inventario");
test("el módulo objetos tiene grupo inventario y ningún campo");
test("itemOptions admite hasta 40 opciones de hasta 60 caracteres");
test("los presets, unidos a sus módulos de inventario, cumplen el esquema");
// lee los $json$ de 20261112130000 y de 20261113130000 y une por preset
```

En `template-draft.test.ts`: `moveModule`, `moveField`, `addField` y `removeField` **conservan** `itemOptions`.

- [ ] **Step 2: Escribir `sheet_inventory_presets.test.sql`**

```sql
select is(pg_temp.field_config('rolleandou', 'plata') ->> 'coin_value', '100', 'la plata vale 100 en Rolleandou');
select is(pg_temp.field_config('rolleandou', 'platino') ->> 'coin_value', '1000000', 'el platino vale 1.000.000');
select is(pg_temp.field_default('rolleandou', 'esp_anillos') ->> 'capacity', '20', 'Anillos 20');
select is(pg_temp.field_default('rolleandou', 'esp_hombreras') ->> 'capacity', '2', 'Hombreras 2');
select is(pg_temp.field_config('dnd_simplificado', 'plata') ->> 'coin_value', '10', 'la plata vale 10 en D&D');
select ok(not pg_temp.has_module('blank', 'objetos'), 'En blanco no trae inventario');
select ok(public.sheet_definition_is_valid(public.sheet_preset_definition('rolleandou')), 'el preset es válido');
select ok(not public.sheet_definition_is_valid(pg_temp.with_slot_in_stats()), 'un espacio fuera de inventario no vale');
select is(pg_temp.template_version_after_migration(), 2, 'la migración sube la versión de un molde existente');
select ok(pg_temp.custom_key_survives(), 'un módulo con la misma clave que ya tenía el molde no se pisa');
select is(pg_temp.sheet_field_count_unchanged(), true, 'la migración de moldes no toca fichas');
```

- [ ] **Step 3: Correrlos y ver que fallan**

Run: `pnpm vitest run src/lib/sheets src/components/sheet-templates` y `pnpm db:test`
Expected: FAIL por el grupo, el tipo y los presets que faltan.

- [ ] **Step 4: Implementar**

- `20261113120000_inventory_enums.sql`: solo los dos `alter type … add value`. No pueden usarse en la misma transacción.
- `20261113130000_inventory_presets.sql`:
  - Cambiar el `check` de `sheet_modules.group`.
  - `create or replace` de `sheet_definition_is_valid` con las reglas de los tests.
  - `alter function public.sheet_preset_definition(text) rename to sheet_preset_base_definition`.
  - `sheet_inventory_definition(p_preset text)`, con los valores de la spec en bloques `$json$`, por preset: `{ "modules": [...], "itemOptions": {...} }`.
  - Una `sheet_preset_definition(p_preset text)` nueva, que une las dos.
  - Un `update` de `sheet_templates` con `preset` no nulo: agrega los módulos cuya clave no esté, agrega `itemOptions` si falta, y suma 1 a `version`.
- **Claves:** todo espacio lleva prefijo `esp_` (`esp_anillos`, `esp_armadura`), porque D&D ya usa `armadura`. Módulos: `economia`, `objetos`; en Rolleandou `reliquias`, `armaduras`, `accesorios`; en D&D `equipo`.
- `definition.ts`: las mismas reglas, y `valueSchemas.slot = z.strictObject({ capacity: z.number().int().min(0).max(999).optional() })`.
- `template-draft.ts`: cada función devuelve `{ ...draft, modules }`.
- `es.ts`: `kinds.slot`, `groups.inventario`.
- Los `switch` que TypeScript marque como incompletos por `slot` devuelven "no se muestra": `sheetVariables` no agrega variable, `fieldDisplay` da `text` vacío, `fieldValueText` en `src/lib/sessions/report.ts` da la capacidad.

- [ ] **Step 5: Regenerar tipos, correr y comprobar**

Run: `pnpm db:reset`, `pnpm db:types`, `pnpm db:test`, `pnpm check`
Expected: todo pasa, incluidos `sheet_presets` y `sheet_template_apply`.

- [ ] **Step 6: Commit**: `feat(sheets): inventory modules in sheet templates`

---

### Task 2: Monedas y espacios en la ficha

**Files:**
- Create: `20261113140000_inventory_coins_slots.sql`, `supabase/tests/sheet_coins_slots.test.sql`, `src/lib/sheets/inventory.ts`, `src/lib/sheets/inventory.test.ts`
- Modify: el archivo donde vive `parseNumberInput` (el que importa `sheet-field.tsx`) y su test

**Interfaces:**
- Consumes: `slot`, `coin_value` (Tarea 1).
- Produces:
  - `convert_sheet_currency(p_sheet_id uuid, p_from text, p_to text, p_amount numeric) returns jsonb` → `{ "used": n, "received": n }`.
  - `coinConversion(amount: number, fromValue: number, toValue: number): { used: number; received: number }`.

- [ ] **Step 1: Escribir los tests**

`inventory.test.ts`:

```ts
expect(coinConversion(15, 1, 10)).toEqual({ used: 10, received: 1 });
expect(coinConversion(1, 100, 1)).toEqual({ used: 1, received: 100 });
expect(coinConversion(5, 1, 10)).toEqual({ used: 0, received: 0 });
expect(coinConversion(2, 3, 2)).toEqual({ used: 2, received: 3 }); // valores que no son múltiplos
```

Junto a `parseNumberInput`: `"10.000"` → 10000; `"1.000.000"` → 1000000; `"3,5"` → 3.5; `"1.5"` → 1.5; `"abc"` → inválido.

`sheet_coins_slots.test.sql`, con Lyra en un molde Rolleandou:

```sql
select lives_ok($$ select public.change_sheet_field(pg_temp.field('cobre'), '{"number": 15}') $$, 'la dueña cambia su moneda');
select throws_ok($$ select public.change_sheet_field(pg_temp.field('cobre'), '{"number": -1}') $$, '22023', null, 'sin negativos');
select throws_ok($$ select public.change_sheet_field(pg_temp.field('cobre'), '{"number": 1.5}') $$, '22023', null, 'sin decimales');
select throws_ok($$ select public.change_sheet_field(pg_temp.field('cobre'), '{"number": 2000000000000}') $$, '22023', null, 'con tope');
select lives_ok($$ select public.change_sheet_field(pg_temp.field('platino'), '{"number": 5000000}') $$, 'una moneda admite más que un número común');
select throws_ok($$ select public.change_sheet_field(pg_temp.field('esp_anillos'), '{"capacity": 99}') $$, '42501', null, 'la dueña no cambia un límite');
-- como GM
select lives_ok($$ select public.change_sheet_field(pg_temp.field('esp_anillos'), '{"capacity": 25}') $$, 'el GM cambia el límite');
select is(pg_temp.value('esp_anillos') ->> 'capacity', '25', 'queda 25');
select pg_temp.apply_template(); select is(pg_temp.value('esp_anillos') ->> 'capacity', '25', 'aplicar el molde lo conserva');
-- como dueña
select throws_ok($$ select public.add_sheet_field(pg_temp.module('economia'), 'gema', 'Gema', 'slot') $$, '42501', null, 'la dueña no agrega espacios');
select throws_ok($$ select public.add_sheet_field(pg_temp.module('economia'), 'gema', 'Gema', 'number', '{"coin_value": 5}') $$, '42501', null, 'ni monedas');
select throws_ok($$ select public.add_sheet_field(pg_temp.module('objetos'), 'x', 'X', 'number') $$, '22023', null, 'el módulo objetos no admite campos');
-- convertir
select is(public.convert_sheet_currency(pg_temp.sheet(), 'cobre', 'plata', 150) ->> 'received', '1', 'recibe 1');
select is(pg_temp.value('cobre') ->> 'number', '50', 'quedan 50 sobre 200');
select throws_ok($$ select public.convert_sheet_currency(pg_temp.sheet(), 'cobre', 'plata', 5000) $$, 'P0001', null, 'sin saldo avisa');
select throws_ok($$ select public.convert_sheet_currency(pg_temp.sheet(), 'cobre', 'plata', 10) $$, 'P0001', null, 'si recibiría 0, avisa');
select throws_ok($$ select public.convert_sheet_currency(pg_temp.sheet(), 'vida', 'plata', 1) $$, '22023', null, 'solo monedas');
-- como Bruno
select throws_ok($$ select public.convert_sheet_currency(pg_temp.sheet(), 'cobre', 'plata', 100) $$, '42501', null, 'un compañero no convierte');
select is(pg_temp.batches_of_last_conversion(), 1, 'los dos cambios quedan en un lote');
```

- [ ] **Step 2: Correrlos y ver que fallan**

Run: `pnpm vitest run src/lib/sheets/inventory.test.ts` y `pnpm db:test`
Expected: FAIL: `coinConversion` y `convert_sheet_currency` no existen.

- [ ] **Step 3: Implementar**

- `sheet_value_is_valid` suma `slot`. `change_sheet_field` se reemplaza: bloquea la fila con `for update`, rechaza `slot` para quien no sea GM, y si `config ? 'coin_value'` valida un entero de 0 a `1000000000000` en lugar del tope común.
- `add_sheet_field`: `slot` o `coin_value` en la configuración → `42501`; módulo `objetos` → `22023`. `update_sheet_field`: `coin_value` en `p_config` → `42501`.
- `convert_sheet_currency`: bloquea las dos filas en orden de clave. Calcula así, con `numeric`, y escribe con el mismo `update` que `change_sheet_field`:

```text
recibe = piso(amount × valor_origen / valor_destino)
usa    = techo(recibe × valor_destino / valor_origen)
```

- `parseNumberInput`: `^\d{1,3}(\.\d{3})+$` son miles.

- [ ] **Step 4: Correrlos y ver que pasan**

Run: `pnpm db:reset`, `pnpm db:test`, `pnpm check`
Expected: todo pasa.

- [ ] **Step 5: Commit**: `feat(sheets): coins and equipment slot fields`

---

### Task 3: Objetos de la ficha

**Files:**
- Create: `20261113150000_sheet_items.sql`, `supabase/tests/sheet_items.test.sql`
- Modify: `src/lib/sheets/inventory.ts`, `inventory.test.ts`, `src/lib/database.types.ts`

**Interfaces:**
- Consumes: `sheet_viewer`, `sheet_notify`, `sheet_touch_session`.
- Produces:
  - Tabla `sheet_items` con las columnas de la spec y sus `check`. `pending_to_sheet_id` usa FK compuesta `(pending_to_sheet_id, world_id)` con `on delete set null (pending_to_sheet_id)`. `audit_row` y un trigger de aviso a `sheet_id` y `pending_to_sheet_id`.
  - `create_sheet_item(p_sheet_id uuid, p_name text) returns uuid`
  - `update_sheet_item(p_item_id uuid, p_patch jsonb) returns void`; claves: `name`, `quantity`, `uses`, `types`, `rarity`, `slot_key`, `slot_cost`, `description`, `position`.
  - `set_sheet_item_equipped(p_item_id uuid, p_equipped boolean) returns void`
  - `delete_sheet_item(p_item_id uuid) returns void`, `restore_sheet_item(p_item_id uuid) returns void`
  - `get_sheet_items(p_sheet_id uuid, p_as_participation uuid default null) returns jsonb` → `{ items, deleted, outgoing, incoming, options: { types, rarities }, mates: [{ sheetId, characterName }] }`
  - TS en `inventory.ts`:

```ts
export type SheetItem = {
  id: string; sheetId: string; name: string; equipped: boolean; quantity: number;
  uses: number | null; types: string[]; rarity: string | null; slotKey: string | null;
  slotCost: number; description: string; pageId: string | null; position: string;
};
export type IncomingItem = Pick<SheetItem, "id" | "name" | "quantity" | "types" | "rarity"> & { fromCharacter: string };
export type OutgoingItem = Pick<SheetItem, "id" | "name" | "quantity"> & { toCharacter: string };
export type SheetInventory = {
  items: SheetItem[]; deleted: SheetItem[]; incoming: IncomingItem[]; outgoing: OutgoingItem[];
  options: { types: string[]; rarities: string[] };
  mates: { sheetId: string; characterName: string }[];
};
export type SlotUsage = { fieldId: string; moduleId: string; key: string; label: string; used: number; capacity: number; over: boolean; items: SheetItem[] };
export function slotUsage(fields: readonly SheetField[], items: readonly SheetItem[]): SlotUsage[];
export function unslottedEquipped(fields: readonly SheetField[], items: readonly SheetItem[]): SheetItem[];
export type CatalogItem = Omit<SheetItem, "sheetId" | "equipped"> & { isPublic: boolean };
export type ItemFilter = { search: string; type: string | null; rarity: string | null };
export type ItemSort = { column: "name" | "quantity" | "uses" | "rarity" | "equipped"; direction: "asc" | "desc" };
export function visibleItems<T extends SheetItem | CatalogItem>(items: readonly T[], filter: ItemFilter, sort: ItemSort): T[];
```

- [ ] **Step 1: Escribir los tests**

`inventory.test.ts`: `slotUsage` suma `slotCost` y marca `over` con `5/4`; un objeto no equipado no cuenta; `unslottedEquipped` incluye `slotKey` nulo y clave inexistente; `visibleItems` ignora mayúsculas y acentos ("pocion" encuentra "Poción"), filtra por tipo y rareza, y ordena.

`sheet_items.test.sql`:

```sql
-- permisos
select lives_ok(pg_temp.ana_creates('Anillo'), 'la dueña crea');
select throws_ok(pg_temp.bruno_updates(anillo), '42501', null, 'un compañero no edita');
select throws_ok($$ insert into public.sheet_items (world_id, sheet_id, name) values (w, s, 'x') $$, '42501', null, 'nadie escribe directo');
select is(pg_temp.items_for(bruno), null, 'con objetos privado, un compañero no recibe la lista');
select is(pg_temp.items_for_public(bruno), 'Anillo', 'con objetos público, la recibe');
select is(pg_temp.mate_page_id(), null, 'un compañero nunca recibe la página');
select throws_ok(pg_temp.view_as_write(), '42501', null, 'Ver como no escribe');
-- límites
select throws_ok(pg_temp.update_quantity(-1), '22023', null, 'cantidad no negativa');
select throws_ok(pg_temp.update_patch('{"desconocido": 1}'), '22023', null, 'clave desconocida');
-- espacios, con esp_lentes capacidad 1 y esp_guantes 2
select lives_ok(pg_temp.equip(lentes_a), 'entra en el último lugar');
select throws_ok(pg_temp.equip(lentes_b), 'P0001', 'slot_full', 'el siguiente bloquea');
select like(pg_temp.last_hint(), '%Lentes%1/1%', 'dice qué espacio y cuánto ocupa');
select throws_ok(pg_temp.gm_equip(lentes_b), 'P0001', 'slot_full', 'también para el GM');
select lives_ok(pg_temp.equip(lentes_a), 'volver a equipar lo equipado no suma');
select lives_ok(pg_temp.equip(sin_espacio), 'sin espacio no tiene límite');
select lives_ok(pg_temp.equip(espacio_inexistente), 'un espacio que no existe tampoco');
select throws_ok(pg_temp.update_patch_equipped('{"slot_cost": 3}'), 'P0001', 'slot_full', 'cambiar lo que ocupa sigue la regla');
select lives_ok(pg_temp.gm_lowers_limit(), 'el GM puede bajar el límite');
select ok(pg_temp.still_equipped(), 'nada se desequipa');
select throws_ok(pg_temp.equip(otro), 'P0001', 'slot_full', 'y no entra nada más');
select lives_ok(pg_temp.archive_slot_and_equip(), 'un espacio archivado deja equipar');
-- borrar
select lives_ok(pg_temp.delete_item(lentes_a), 'borra');
select is(pg_temp.deleted_names(), 'Lentes A', 'aparece entre los borrados');
select is(pg_temp.mate_deleted_count(), 0, 'un compañero no ve borrados');
select lives_ok(pg_temp.restore_item(lentes_a), 'restaura');
select ok(not pg_temp.equipped(lentes_a), 'vuelve desequipado');
```

- [ ] **Step 2: Correrlos y ver que fallan**

Run: `pnpm vitest run src/lib/sheets/inventory.test.ts` y `pnpm db:test`
Expected: FAIL: la tabla y las funciones no existen.

- [ ] **Step 3: Implementar**

- Las RPC de escritura bloquean la fila de `character_sheets` con `for update`, llaman a `sheet_touch_session` y rechazan objetos en camino o borrados: `P0001` con el hint "Ese objeto va en camino." o "Ese objeto ya no está.".
- RLS: `select` para GM, dueño, y compañero si el módulo `objetos` es público, siempre sin borrados ni en camino. `revoke` de escritura.
- `get_sheet_items` respeta `p_as_participation` como `get_sheet`. Un compañero recibe solo `items` con `pageId` nulo, y listas vacías en lo demás. `options` sale de `character_sheets.template_id`; si no hay molde, listas vacías. `mates` son las otras fichas de la misma partida.
- `slot_full`: mensaje `slot_full`, hint `"<etiqueta> está lleno (<usado>/<límite>)."`.

- [ ] **Step 4: Correrlos y ver que pasan**

Run: `pnpm db:reset`, `pnpm db:types`, `pnpm db:test`, `pnpm check`
Expected: todo pasa.

- [ ] **Step 5: Commit**: `feat(sheets): sheet items with slot limits`

---

### Task 4: La página de un objeto

**Files:**
- Create: `20261113160000_item_pages.sql`, `supabase/tests/item_pages.test.sql`
- Modify: `src/app/w/[worldSlug]/p/[pageId]/page.tsx`

**Interfaces:**
- Consumes: `sheet_items`.
- Produces:
  - `ensure_item_page(p_item_id uuid) returns uuid`: crea la página si falta y devuelve su id.
  - `copy_item_page(p_source_page uuid, p_world_id uuid, p_playthrough_id uuid, p_title text, p_visibility public.visibility_level, p_visible_to uuid[]) returns uuid`: interna; crea otra página `item` y copia sus bloques, padres antes que hijos, como `build_participation_sheet`.
  - `is_my_item_page(p_page_id uuid) returns boolean`, y la política `blocks_write_item_page`, igual que `blocks_write_sheet_notes`.

- [ ] **Step 1: Escribir `item_pages.test.sql`**

```sql
select is(pg_temp.page_of(anillo), null, 'un objeto nace sin página');
select ok(public.ensure_item_page(anillo) is not null, 'la dueña la crea');
select is(public.ensure_item_page(anillo), pg_temp.page_of(anillo), 'una sola vez');
select throws_ok(pg_temp.bruno_ensures(anillo), '42501', null, 'un compañero no');
select lives_ok(pg_temp.ana_writes_block(), 'la dueña escribe bloques');
select throws_ok(pg_temp.bruno_writes_block(), '42501', null, 'un compañero no');
select is(pg_temp.bruno_reads_blocks(), 0, 'y tampoco los lee, aunque objetos sea público');
select is(pg_temp.ana_reads_gm_only_block(), 0, 'un bloque que el GM ocultó no le llega a la dueña');
select is(pg_temp.title_after_rename(), 'Anillo de fuego', 'el título sigue al nombre');
-- ninguna lista de la wiki la muestra, ni al GM
select is(pg_temp.tree_count_with_kind_item(), 0, 'no está en el árbol');
select is(pg_temp.find_pages_count('Anillo de fuego'), 0, 'ni en find_pages');
select is(pg_temp.search_world_count('Anillo de fuego'), 0, 'ni en search_world, por título');
select is(pg_temp.search_world_count('texto del bloque del objeto'), 0, 'ni por su contenido');
select is(pg_temp.backlinks_count(), 0, 'ni como origen de una mención');
select is(pg_temp.trash_count(), 0, 'ni en la papelera');
select lives_ok(pg_temp.hard_delete_item(), 'al borrar de verdad la fila, su página se va con ella');
```

- [ ] **Step 2: Correrlo y ver que falla**

Run: `pnpm db:test`
Expected: FAIL: `ensure_item_page` no existe.

- [ ] **Step 3: Implementar**

- `ensure_item_page`: `pages.kind = 'item'`, `parent_id` nulo, `playthrough_id` de la ficha, `visibility = 'custom'`, `visible_to = array[participación]`.
- Trigger: al renombrar un objeto se actualiza el título de su página. Trigger `after delete`: borra su página.
- `create or replace` de la última definición de `get_world_tree` (`20261028120100`), `find_pages` (`20261027160000`), `search_world` (`20261028120100`), `get_page_backlinks` (`20261028120100`), `list_trash` (`20261109120000`) y `get_page_preview` (`20261027140000`), agregando solo `p.kind <> 'item'` donde filtran páginas. `get_page_preview` devuelve null para `item`.
- `p/[pageId]/page.tsx`: si la página es `kind === "item"`, `notFound()`. Test en Tarea 12.

- [ ] **Step 4: Correrlo y ver que pasa**

Run: `pnpm db:reset`, `pnpm db:test`, `pnpm check`
Expected: todo pasa, también `links`, `pages_move_trash` y los tests de búsqueda.

- [ ] **Step 5: Commit**: `feat(sheets): block pages for items, outside the wiki lists`

---

### Task 5: Catálogo

**Files:**
- Create: `20261113170000_item_catalog.sql`, `supabase/tests/item_catalog.test.sql`

**Interfaces:**
- Consumes: `copy_item_page` (Tarea 4), `sheet_items`.
- Produces:
  - Tabla `world_items` de la spec, con `audit_row`.
  - `create_catalog_item(p_world_id uuid, p_name text) returns uuid`, `update_catalog_item(p_id uuid, p_patch jsonb) returns void`, `set_catalog_item_public(p_id uuid, p_public boolean) returns void`, `delete_catalog_item(p_id uuid) returns void`, `ensure_catalog_page(p_id uuid) returns uuid`.
  - `take_catalog_item(p_sheet_id uuid, p_item_id uuid, p_quantity int) returns uuid`.
  - `save_item_to_catalog(p_item_id uuid) returns uuid`.
  - `get_catalog_options(p_world_id uuid) returns jsonb` → `{ types, rarities }`, del molde predeterminado, para cualquier miembro.

- [ ] **Step 1: Escribir `item_catalog.test.sql`**

```sql
select is(pg_temp.catalog_names(ana), 'Poción', 'un jugador ve solo lo público');
select is(pg_temp.catalog_names(gm), 'Espada secreta,Poción', 'el GM ve todo');
select is(pg_temp.catalog_names(extraño), '', 'alguien de afuera no ve nada');
select throws_ok(pg_temp.ana_creates_catalog(), '42501', null, 'un jugador no administra');
select throws_ok(pg_temp.ana_takes(espada_secreta), '42501', null, 'lo oculto no se toma');
select is(pg_temp.message_for_hidden(), pg_temp.message_for_missing(), 'y la respuesta es la misma que si no existiera');
select lives_ok(pg_temp.ana_takes(pocion, 3), 'toma lo público');
select is(pg_temp.item_quantity(), 3, 'con esa cantidad');
select ok(not pg_temp.item_equipped(), 'desequipado');
select is(pg_temp.taken_twice_rows(), 2, 'tomar dos veces crea dos filas');
select throws_ok(pg_temp.ana_takes_for_bruno(pocion), '42501', null, 'no toma para otra ficha');
select lives_ok(pg_temp.gm_gives(espada_secreta, tork), 'el GM entrega lo oculto a cualquier ficha');
select is(pg_temp.copied_blocks(), 2, 'copia los bloques');
select is(pg_temp.copy_after_catalog_edit(), 'Poción', 'cambiar el catálogo no toca la copia');
select is(pg_temp.copy_after_catalog_delete(), 'Poción', 'borrarlo tampoco');
select is(pg_temp.origin_after_delete(), null, 'y solo queda sin referencia');
select is(pg_temp.player_blocks_of_hidden(), 0, 'un jugador no lee la página de un objeto oculto');
select is(pg_temp.player_blocks_of_public(), 1, 'sí la de uno público');
select throws_ok(pg_temp.ana_saves_to_catalog(), '42501', null, 'guardar en el catálogo es del GM');
select is(pg_temp.saved_is_public(), false, 'lo guardado queda oculto');
```

- [ ] **Step 2: Correrlo y ver que falla**

Run: `pnpm db:test`
Expected: FAIL: `world_items` no existe.

- [ ] **Step 3: Implementar**

- RLS de `world_items`: `select` para el GM, y para miembros del mundo solo si `is_public`. `revoke` de escritura.
- Página del catálogo: `kind = 'item'`, `visibility = 'gm'`. `set_catalog_item_public` la cambia a `all` o `gm`. `is_public` no se copia.
- Borrar del catálogo es definitivo: un `delete` que también borra su página, con el trigger de la Tarea 4 adaptado a `world_items`.
- `take_catalog_item`: el GM toma cualquiera; el dueño de la ficha, solo públicos. Oculto o inexistente: `42501` con el mismo mensaje. La ficha tiene que tener el módulo `objetos`.

- [ ] **Step 4: Correrlo y ver que pasa**

Run: `pnpm db:reset`, `pnpm db:types`, `pnpm db:test`, `pnpm check`
Expected: todo pasa.

- [ ] **Step 5: Commit**: `feat(sheets): world item catalog`

---

### Task 6: Dar objetos y copiar fichas

**Files:**
- Create: `20261113180000_item_transfers.sql`, `supabase/tests/item_transfers.test.sql`

**Interfaces:**
- Consumes: `sheet_items`, `copy_item_page`, `get_sheet_items`.
- Produces:
  - `send_sheet_item(p_item_id uuid, p_to_sheet_id uuid, p_quantity int) returns uuid`: el id de la fila en camino.
  - `accept_sheet_item(p_item_id uuid) returns void`, `reject_sheet_item(p_item_id uuid) returns void`, `cancel_sheet_item(p_item_id uuid) returns void`.
  - `build_participation_sheet` copia objetos cuando hay `p_copy_from`.

- [ ] **Step 1: Escribir `item_transfers.test.sql`**

```sql
-- entero
select lives_ok(pg_temp.send(espada, tork, 1), 'da entero');
select ok(not pg_temp.equipped(espada), 'se desequipa');
select is(pg_temp.table_names(lyra), '', 'sale de su tabla');
select is(pg_temp.outgoing_names(lyra), 'Espada', 'y queda en Enviados');
select is(pg_temp.incoming_names(tork), 'Espada', 'el otro lo ve pendiente');
select is(pg_temp.incoming_has_page(), false, 'sin la página');
select throws_ok(pg_temp.ana_edits(espada), 'P0001', null, 'en camino no se edita');
select lives_ok(pg_temp.bruno_accepts(espada), 'acepta');
select is(pg_temp.table_names(tork), 'Espada', 'pasa a su ficha');
select is(pg_temp.page_visible_to(), array[tork_participation], 'su página cambia de dueño');
select throws_ok(pg_temp.bruno_accepts(espada), 'P0001', 'transfer_gone', 'no se acepta dos veces');
-- en parte
select lives_ok(pg_temp.send(pocion, tork, 3), 'da 3 de 7');
select is(pg_temp.quantity(pocion), 4, 'quedan 4');
select ok(pg_temp.equipped(anillo_con_cantidad), 'la original sigue equipada');
select is(pg_temp.split_blocks(), 2, 'la parte lleva copia de los bloques');
select lives_ok(pg_temp.bruno_rejects_split(), 'rechaza');
select is(pg_temp.quantity(pocion), 7, 'se suma a la original');
select is(pg_temp.rows_named('Poción'), 1, 'sin filas de más');
select lives_ok(pg_temp.send_and_cancel(pocion, 2), 'quien envió cancela');
select is(pg_temp.quantity(pocion), 7, 'vuelve');
select lives_ok(pg_temp.send_delete_original_reject(), 'rechazar con la original borrada');
select is(pg_temp.returned_as_own_row(), 2, 'vuelve como fila propia');
-- rechazos
select throws_ok(pg_temp.send(pocion, otra_partida, 1), '22023', null, 'solo a la misma partida');
select throws_ok(pg_temp.send(pocion, lyra, 1), '22023', null, 'no a sí misma');
select throws_ok(pg_temp.send(pocion, lyra_sin_objetos, 1), '22023', null, 'ni a una ficha sin tabla de objetos');
select throws_ok(pg_temp.send(pocion, tork, 99), 'P0001', null, 'no más de lo que tiene');
select throws_ok(pg_temp.send(pocion, tork, 0), '22023', null, 'al menos 1');
select throws_ok(pg_temp.bruno_sends_ana_item(), '42501', null, 'solo el dueño o el GM');
select throws_ok(pg_temp.carla_accepts(), '42501', null, 'solo quien recibe o el GM acepta');
select throws_ok(pg_temp.bruno_cancels_received(), '42501', null, 'solo quien envió o el GM cancela');
-- destino que desaparece, espacio que falta
select is(pg_temp.pending_after_sheet_deleted(), null, 'si la ficha destino se va, vuelve');
select lives_ok(pg_temp.equip_received_without_slot(), 'recibido con un espacio que su ficha no tiene: se equipa sin límite');
-- copia de ficha
select is(pg_temp.copied_sheet_items(), 'Espada,Poción', 'copia lo no borrado y no en camino');
select ok(pg_temp.copied_keeps_equipped(), 'con su estado de equipado');
select ok(pg_temp.copied_page_is_new(), 'y con su propia página');
```

- [ ] **Step 2: Correrlo y ver que falla**

Run: `pnpm db:test`
Expected: FAIL: `send_sheet_item` no existe.

- [ ] **Step 3: Implementar**

Según la tabla **Dar** de la spec. Una función interna `return_sheet_item(p_item public.sheet_items)` hace lo mismo para rechazar y cancelar. Lo ya resuelto responde `transfer_gone` con el hint "Esa entrega ya no está disponible.". `build_participation_sheet` se reemplaza entero, copiando la última definición (`20261112140000`) y agregando los objetos y `copy_item_page`.

- [ ] **Step 4: Correrlo y ver que pasa**

Run: `pnpm db:reset`, `pnpm db:types`, `pnpm db:test`, `pnpm check`
Expected: todo pasa, también `sheet_legacy` y `sheet_template_apply`.

- [ ] **Step 5: Commit**: `feat(sheets): give items with acceptance`

---

### Task 7: Lecturas y acciones

**Files:**
- Create: `src/server/queries/inventory.ts`, `src/server/actions/inventory.ts`, `src/server/actions/inventory.test.ts`
- Modify: `src/server/actions/sheets.ts` (`z.enum(playerFieldKinds)`), `src/i18n/es.ts`

**Interfaces:**
- Consumes: todas las RPC anteriores; `SheetOutcome`, `getViewAs`, `getWorldContext`.
- Produces:
  - `getSheetInventory(sheetId: string, asParticipation?: string): Promise<SheetInventory | null>`
  - `getCatalogItems(worldId: string): Promise<CatalogItem[]>`: lee `world_items`, y RLS deja solo lo que quien mira puede ver.
  - `getCatalogOptions(worldId: string)`
  - Acciones, cada una con `{ worldSlug, ... }` y `Promise<SheetOutcome>`, salvo las que crean, que suman `id: string` cuando salen bien: `convertSheetCurrency`, `createSheetItem`, `updateSheetItem`, `setSheetItemEquipped`, `deleteSheetItem`, `restoreSheetItem`, `ensureItemPage`, `sendSheetItem`, `acceptSheetItem`, `rejectSheetItem`, `cancelSheetItem`, `createCatalogItem`, `updateCatalogItem`, `setCatalogItemPublic`, `deleteCatalogItem`, `ensureCatalogPage`, `takeCatalogItem`, `saveItemToCatalog`.

- [ ] **Step 1: Escribir `inventory.test.ts`, en el estilo de `sheets.test.ts`**

```ts
test("rechaza una entrada inválida sin llamar a la base");
test("en Ver como responde el error de solo lectura");
test("muestra el hint de un error P0001: slot_full dice qué espacio está lleno");
test("42501 se muestra como notYours; 22023 como invalid");
test("una mala respuesta sin hint da el error general");
```

- [ ] **Step 2: Correrlo y ver que falla**

Run: `pnpm vitest run src/server/actions/inventory.test.ts`
Expected: FAIL: el módulo no existe.

- [ ] **Step 3: Implementar**

Zod con los límites de la spec. Un `itemPatch` compartido por objetos y catálogo. Sin `revalidatePath`: la pantalla refresca sola, como en `sheets.ts`.

- [ ] **Step 4: Correrlo y ver que pasa**

Run: `pnpm check`
Expected: todo pasa.

- [ ] **Step 5: Commit**: `feat(sheets): inventory queries and actions`

---

### Task 8: Pestaña Inventario

**Files:**
- Create en `src/components/character-sheet/inventory/`: `inventory-tab.tsx`, `equipped-slots.tsx`, `items-table.tsx`, `convert-form.tsx`, `deleted-items.tsx`, `item-changes.ts`, `item-changes.test.ts`
- Modify: `src/lib/sheets/tabs.ts`, `tabs.test.ts`, `src/components/character-sheet/sheet-tabs.tsx`, `sheet-screen.tsx`, `sheet-hud.tsx`, `sheet-module.tsx`, `src/app/w/[worldSlug]/fichas/[sheetId]/page.tsx`, `src/i18n/es.ts`

**Interfaces:**
- Consumes: `SheetInventory`, `slotUsage`, `unslottedEquipped`, `visibleItems`, acciones de Tarea 7.
- Produces:
  - `sheetTabKeys` incluye `"inventario"`.
  - `SheetScreen` recibe `inventory: SheetInventory | null` e `itemPanel: ReactNode`.
  - En `item-changes.ts`, lógica pura de lo optimista de `sheet-screen.tsx` (el proyecto no tiene librería para probar hooks): `type ItemChanges = { pending: Record<string, Partial<SheetItem>>; inFlight: Record<string, number>; settled: string[] }`, `changeStarted(state, id, patch)`, `changeFinished(state, id, ok)`, `itemsArrived(state)` y `withPending(items, state)`. Cada una devuelve el estado o la lista nueva.
  - `useItemChanges(items, worldSlug)`, en el mismo archivo, las usa y devuelve `{ items, change(id, patch), errors }`.
  - `openItemHref(itemId: string): string`: `?objeto=<id>`.

- [ ] **Step 1: Escribir los tests**

`tabs.test.ts`: `inventario` es válida; lo guardado sin ella sigue valiendo; si la ficha no ofrece `inventario`, se ignora.

`item-changes.test.ts`:

```ts
test("withPending muestra el cambio apenas empieza");
test("changeFinished con ok false quita lo pendiente: vuelve el valor anterior");
test("itemsArrived con un guardado en camino conserva lo escrito");
test("itemsArrived después de changeFinished con ok true quita lo pendiente");
test("con dos guardados en camino, lo pendiente sigue hasta que termina el último");
```

- [ ] **Step 2: Correrlos y ver que fallan**

Run: `pnpm vitest run src/lib/sheets/tabs.test.ts src/components/character-sheet/inventory`
Expected: FAIL.

- [ ] **Step 3: Implementar**

Con el orden y los datos del dibujo de la spec:

- **Economía:** `SheetModuleView` del módulo `economia`. `sheet-module.tsx` suma la prop `allowAdd`, falsa en módulos de espacios y en `objetos`. **Convertir** abre `convert-form.tsx`, que muestra `coinConversion` antes de confirmar.
- **Equipado:** por módulo de espacios, `<usado>/<límite>`, en rojo si `over`, con lo que tiene adentro. Grupo **Sin espacio** al final. El GM edita el límite ahí.
- **Tabla:** búsqueda, filtros por tipo y rareza, orden por columna. Sin el módulo `objetos`, no se dibuja. Cantidad 0 atenuada. En el celular (`md:hidden`), filas con nombre, cantidad con − y +, y casilla.
- Input de cantidad: mientras tiene el foco no se reemplaza por lo que llega, como `sheet-field.tsx`.
- **Objetos borrados:** plegado, con Restaurar; solo si hay.
- **Pestaña:** se ofrece si la ficha tiene algún módulo `inventario`.
- **HUD:** **Equipo activo** si hay equipados, hasta 8 y "+N", que abre la pestaña. Cada uno enlaza a `openItemHref`.
- `page.tsx`: lee `getSheetInventory(sheetId, viewAs?.id)`.

- [ ] **Step 4: Correrlos y ver que pasan**

Run: `pnpm check`
Expected: todo pasa.

- [ ] **Step 5: Comprobar en el navegador**

Con `preview_start` `wiki`, entrar como `ana@wiki.local`: crear, sumar cantidad, equipar hasta el límite y convertir. Ver PC y móvil con `resize_window`, y sin errores en consola.

- [ ] **Step 6: Commit**: `feat(sheets): inventory tab and active equipment`

---

### Task 9: Panel lateral

**Files:**
- Create: `src/components/character-sheet/inventory/item-panel.tsx`, `item-form.tsx`, `item-page.tsx`
- Modify: `src/app/w/[worldSlug]/fichas/[sheetId]/page.tsx`, `src/components/character-sheet/sheet-screen.tsx`, `src/i18n/es.ts`

**Interfaces:**
- Consumes: `SheetNotes`, `ensureItemPage`, `updateSheetItem`, `deleteSheetItem`.
- Produces:
  - `panelState<T extends { id: string }>(param: string | undefined, items: readonly T[]): { kind: "closed" } | { kind: "open"; item: T } | { kind: "gone" }`, en `inventory.ts`.
  - `ItemPanel({ title, closeHref, data, page, actions })`: el armazón, que también usa el catálogo.
  - `ItemForm({ item, options, slots, canEdit, onChange, errors })`: `item` cumple `Pick<SheetItem, "name" | "quantity" | "uses" | "types" | "rarity" | "slotKey" | "slotCost" | "description">`.
  - `ItemPage({ pageId, ensure, children })`: sin página, un área "Escribí acá…"; al tocarla llama a `ensure`, refresca y aparece el editor.

- [ ] **Step 1: Escribir el test de la decisión del servidor**

En `src/lib/sheets/inventory.test.ts`:

```ts
expect(panelState(undefined, items)).toEqual({ kind: "closed" });
expect(panelState("no-es-uuid", items)).toEqual({ kind: "closed" });
expect(panelState(anillo.id, items)).toEqual({ kind: "open", item: anillo });
expect(panelState(borradoOEntregado, items)).toEqual({ kind: "gone" });
```

- [ ] **Step 2: Correrlo y ver que falla**

Run: `pnpm vitest run src/lib/sheets/inventory.test.ts`
Expected: FAIL: `panelState` no existe.

- [ ] **Step 3: Implementar**

- `page.tsx` lee `searchParams.objeto` dentro del `Suspense` y usa `panelState`. Si está abierto y tiene página y quien mira no es compañero, carga bloques, imágenes y audiencias, y dibuja `SheetNotes` con el mismo `mode`.
- `gone`: aviso **"Ese objeto ya no está en esta ficha."** con un enlace a la ficha sin el parámetro.
- PC: panel fijo a la derecha, de `max-w-xl`. Celular: pantalla completa. Cerrar con botón y con `Escape`.
- Abrir y cerrar usa `Link` con `scroll={false}`.
- Un espacio inexistente o archivado muestra el aviso "Este espacio no existe en esta ficha: se equipa sin límite.".
- **Borrar** pide confirmación. Un compañero ve solo datos, sin botones.

- [ ] **Step 4: Correrlo y ver que pasa**

Run: `pnpm check`
Expected: todo pasa.

- [ ] **Step 5: Comprobar en el navegador**

Abrir un objeto, escribir un bloque, recargar y ver que sigue. Abrir `?objeto=` de uno borrado y ver el aviso. PC y móvil.

- [ ] **Step 6: Commit**: `feat(sheets): item side panel with its own page`

---

### Task 10: Pantalla del catálogo

**Files:**
- Create: `src/app/w/[worldSlug]/catalogo/page.tsx`, `src/components/catalog/catalog-screen.tsx`, `src/components/character-sheet/inventory/catalog-dialog.tsx`
- Modify: `src/components/shell/sidebar.tsx`, `app-shell.tsx`, `src/app/w/[worldSlug]/layout.tsx`, `inventory-tab.tsx`, `item-panel.tsx`, `src/i18n/es.ts`

**Interfaces:**
- Consumes: `getCatalogItems`, `getCatalogOptions`, `getWorldSheetList`, `ItemPanel`, `ItemForm`, `ItemPage`, `panelState`, `visibleItems`.
- Produces: `catalogHref` en `AppShell` y `Sidebar`, igual que `sheetsHref`, para todos los miembros.

- [ ] **Step 1: Escribir el test de la lista**

`inventory.test.ts`: `visibleItems` acepta también `CatalogItem`; `catalogTakeTarget(role, activeSheetId)` devuelve `"choose"` para el GM, `activeSheetId` para un jugador con ficha activa, y `null` sin ella.

- [ ] **Step 2: Correrlo y ver que falla**

Run: `pnpm vitest run src/lib/sheets/inventory.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

- Ruta con `Suspense`, `?objeto=` y panel como en la ficha. Una página `item` de catálogo se lee con `SheetNotes`: `mode` `gm` para el GM y `read` para un jugador.
- GM: interruptor **Visible para jugadores**, crear, borrar con el aviso de que es definitivo, y **Entregar**, con selector de fichas y cantidad.
- Jugador: **Tomar**, con cantidad; sin ficha activa no aparece.
- **Del catálogo** en la pestaña Inventario abre `catalog-dialog.tsx`, con la lista cargada en `page.tsx`. Si la ficha no tiene `objetos`, no se ofrece.
- **Guardar en el catálogo** en el panel, solo para el GM.

- [ ] **Step 4: Correrlo y ver que pasa**

Run: `pnpm check`
Expected: todo pasa.

- [ ] **Step 5: Comprobar en el navegador**

Como GM crear uno oculto y uno visible. Como jugador ver y tomar solo el visible.

- [ ] **Step 6: Commit**: `feat(sheets): catalog screen`

---

### Task 11: Dar en pantalla y editor de moldes

**Files:**
- Create: `src/components/character-sheet/inventory/give-form.tsx`, `transfers.tsx`
- Modify: `item-panel.tsx`, `inventory-tab.tsx`, `src/components/sheet-templates/template-editor.tsx`, `template-draft.ts`, `template-draft.test.ts`, `src/i18n/es.ts`

**Interfaces:**
- Consumes: `SheetInventory.incoming`, `outgoing`, `mates`; `sendSheetItem`, `acceptSheetItem`, `rejectSheetItem`, `cancelSheetItem`.
- Produces en `template-draft.ts`:
  - `addField` admite `kind: SheetFieldKind | "coin"`; `"coin"` guarda `number` con `config: { coin_value: 1 }` y `default: { number: 0 }`.
  - `setItemOptions(draft, options: { types: string[]; rarities: string[] }): SheetDefinition`
  - `addObjectsModule(draft): SheetDefinition`: no hace nada si ya existe.

- [ ] **Step 1: Escribir los tests de `template-draft`**

```ts
test('addField con "coin" crea un número con coin_value 1');
test("setItemOptions conserva módulos y quita vacíos y repetidos");
test("addObjectsModule agrega objetos con grupo inventario, una sola vez");
test("los campos de moneda y de espacio cumplen el esquema al validar el borrador");
```

- [ ] **Step 2: Correrlos y ver que fallan**

Run: `pnpm vitest run src/components/sheet-templates`
Expected: FAIL.

- [ ] **Step 3: Implementar**

- `give-form.tsx`: personaje y cantidad, entre 1 y lo que tiene. Sin compañeros, **Dar** no aparece.
- `transfers.tsx`, arriba de la pestaña: **Aceptar** y **Rechazar** para lo que llega; **Cancelar** para lo enviado. `transfer_gone` muestra su mensaje y refresca.
- Editor: el selector de tipo suma **Moneda**, que pide el valor, y **Espacio**, que pide la cantidad. Sección **Listas de objetos** para tipos y rarezas, una opción por línea. Botón **Agregar tabla de objetos**. El módulo `objetos` no muestra campos.

- [ ] **Step 4: Correrlos y ver que pasan**

Run: `pnpm check`
Expected: todo pasa.

- [ ] **Step 5: Commit**: `feat(sheets): give items on screen and edit inventory in templates`

---

### Task 12: Recorrido completo

**Files:**
- Create: `e2e/inventory.spec.ts`
- Modify: `supabase/seed.sql` si hace falta

**Interfaces:**
- Consumes: todo lo anterior. Marcadores `data-live-sheet` y `data-sheet-saving`.

- [ ] **Step 1: Escribir `e2e/inventory.spec.ts`, una prueba por punto de la lista "Lista el Inventario cuando" (1 a 10)**

Además:

```ts
test("doble toque en equipar con un solo lugar libre deja uno equipado");
test("escribir en la cantidad no se pisa con un aviso en tiempo real del GM");
test("/p/<id> de una página de objeto responde no encontrada");
test("en móvil: panel a pantalla completa, y sumar cantidad en la fila");
```

Las fichas de prueba usan el molde D&D del seed. Hidratar antes de interactuar con `waitForLoadState("networkidle")`, y `getByRole` con `exact: true`, como `e2e/sheets.spec.ts`.

- [ ] **Step 2: Correrlo**

Run: `pnpm e2e e2e/inventory.spec.ts`
Expected: lo que falle se investiga con `superpowers:systematic-debugging`; se corrige el código, y una prueba solo si está mal escrita.

- [ ] **Step 3: Correr todo**

Run: `pnpm check`, `pnpm db:test`, `pnpm e2e`
Expected: todo pasa. Revisar el log de esta corrida, no uno viejo.

- [ ] **Step 4: Commit**: `test(sheets): inventory end-to-end checks`

---

### Task 13: Documentación y cierre

**Files:**
- Modify: `docs/SPECS.md`, `DATA_MODEL.md`, `PERMISSIONS.md`, `ROADMAP.md`, `STRUCTURE.md`, `docs/guias/FM-fichas-modulares.md`, la memoria `project-fichas-modulares.md`

- [ ] **Step 1: Actualizar los documentos** según la última sección de la spec. La guía explica en español simple monedas, espacios, catálogo y Dar. Marcar la spec como aprobada.

- [ ] **Step 2: Commit**: `docs(sheets): inventory`

- [ ] **Step 3: Revisión final y PR**

Aplicar `superpowers:finishing-a-development-branch`. Abrir el PR, sin `supabase/config.toml`.

- [ ] **Step 4: Publicar, con el visto bueno del usuario**

**Parar y preguntar.** Con su sí, y en este orden: `pnpm exec supabase db push` para la base de la nube, y después merge del PR. Al revés, la ficha publicada fallaría por falta de tablas. En este orden, hasta que Vercel termine, solo puede fallar Ajustes → Fichas del sitio publicado, porque el código viejo no entiende los moldes nuevos. Avisarle al usuario antes.

- [ ] **Step 5: Lunaria en la nube, con el visto bueno del usuario**

**Parar y preguntar.** El GM aplica el molde a la ficha desde Ajustes, con la vista previa. Los objetos se cargan con un script en el scratchpad, nunca en el repositorio, leyendo el inventario de Notion en el navegador integrado. Punto 11 de la lista. Comprobar leyendo la base.

---

## Notas para quien ejecuta

- Las `pg_temp.*` de los tests son abreviaturas: cada una es un helper que cada archivo define y que hace exactamente lo que dice su nombre, actuando como esa persona.
- Los cambios de objetos quedan en el historial, pero no en el informe de sesión: la spec no lo pide y lo sumará el botón Usar de la parte 4.
- Quedan fuera los pendientes menores de la Base, salvo dos que esta parte necesita y resuelve: el bloqueo de fila en `change_sheet_field` y `1.000` leído como 1.
