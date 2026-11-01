# Fichas modulares — Base: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reemplazar las fichas hechas con bloques por fichas modulares definidas por mundo, con HUD, pestañas, edición en el lugar y moldes actualizables.

**Architecture:** Enfoque híbrido. Los datos exactos viven en `sheet_templates`, `character_sheets`, `sheet_modules` y `sheet_fields`, con RLS y RPC en PostgreSQL. El texto libre sigue en la página de bloques vinculada a cada ficha. La app lee con `get_sheet` y calcula fórmulas con el motor existente.

**Tech Stack:** Next.js 16.4 (Cache Components), React 19, TypeScript estricto, Tailwind 4, Supabase/PostgreSQL, pgTAP, Vitest, Playwright, Zod 4.

**Spec:** `docs/superpowers/specs/2026-11-01-fichas-modulares-base-design.md`

## Global Constraints

- Antes de tocar Next, leer la guía pertinente en `node_modules/next/dist/docs/`. Las lecturas de sesión van dentro de `Suspense`.
- Todo texto visible va en `src/i18n/es.ts`, en una sección nueva `sheets`, en español.
- Funciones SQL: `security definer` y `set search_path = ''` salvo que la función deba inlinearse. Las políticas usan `= any ((select fn())::uuid[])`.
- Migraciones nuevas: nombres a partir de `20261112120000_`. Después de cambiar el esquema: `pnpm db:reset` y `pnpm db:types`.
- En pgTAP, para ordenar en el tiempo, usar `clock_timestamp()`, nunca `now()`. Para mirar columnas sin permiso de lectura, cambiar a `postgres` con `pg_temp.as_admin()`.
- **Nunca** commitear `supabase/config.toml` (tiene un cambio local del usuario) ni datos de Lunaria.
- Reutilizar lo existente: motor de fórmulas y dados, `audit_row`, `sheet_events`, `useSheetEvents`, `touch_game_session`, `BlockEditor`, `uploadImage`.
- Scripts largos: crearlos con la herramienta Write; los heredocs largos fallan en Bash.
- Sin costos: nada que requiera una tarjeta o un servicio pago.
- Al terminar cada tarea: `pnpm check`, y `pnpm db:test` si tocó SQL. Un commit por tarea, con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Comunicar el avance al usuario en español simple: es principiante.

## Review Focus

1. Un input numérico recibe un aviso en tiempo real mientras alguien escribe: lo escrito no se pisa. → Prueba en Tarea 8.
2. Se escribe `3,5`, se vacía un número o se pega texto: acepta coma decimal, vacío es "sin valor" y texto muestra error sin guardar. → Tareas 5 y 8.
3. Una fórmula usa un campo vacío, oculto o de otro módulo no público: da mensaje claro o 🔒, nunca un número filtrado. → Tareas 4 y 5.
4. `localStorage` tiene pestañas de un módulo o grupo que ya no existe, o JSON roto: se ignoran y abre Stats. → Tarea 9.
5. Un molde se aplica dos veces, o se aplica sobre una ficha con clave repetida: no duplica y mantiene valores. → Tarea 7.

---

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `supabase/migrations/20261112120000_sheet_system.sql` | Tablas, RLS, lectura |
| `supabase/migrations/20261112130000_sheet_presets.sql` | Presets, instalación por mundo |
| `supabase/migrations/20261112140000_sheet_creation.sql` | Creación, unión a partida, copia |
| `supabase/migrations/20261112150000_sheet_writes.sql` | RPC de escritura, sesiones, informe |
| `supabase/migrations/20261112160000_sheet_template_apply.sql` | Guardar, previsualizar y aplicar moldes |
| `supabase/migrations/20261112170000_sheet_notes.sql` | Notas del jugador |
| `supabase/migrations/20261112180000_sheet_portrait.sql` | Retrato |
| `src/lib/sheets/definition.ts` | Zod de `definition` y de valores por tipo |
| `src/lib/sheets/variables.ts` | `sheetVariables`, valor visible de un campo |
| `src/lib/sheets/tabs.ts` | Lógica pura de pestañas |
| `src/server/queries/sheets.ts` | Lecturas |
| `src/server/actions/sheets.ts` | Acciones de ficha (reescritura) |
| `src/server/actions/sheet-templates.ts` | Acciones de moldes |
| `src/app/w/[worldSlug]/fichas/page.tsx` | Lista del GM |
| `src/app/w/[worldSlug]/fichas/[sheetId]/page.tsx` | Pantalla de ficha |
| `src/components/character-sheet/*` | HUD, campos, módulos, pestañas, notas, retrato, tabla |
| `src/components/sheet-templates/*` | Editor de moldes y vista previa |

`src/components/sheet/` y `src/lib/sheet/` quedan para los bloques de ficha, que siguen disponibles en cualquier página.

---

### Task 1: Esquema y lectura

**Files:**
- Create: `supabase/migrations/20261112120000_sheet_system.sql`, `supabase/tests/sheet_system.test.sql`
- Modify: `src/lib/database.types.ts` (generado)

**Interfaces:**
- Produces:
  - Enums `sheet_field_kind` (`number`, `dice`, `text`, `checkbox`, `resource`, `training`, `status`) y `sheet_field_origin` (`template`, `player`).
  - Tablas `sheet_templates`, `character_sheets`, `sheet_modules`, `sheet_fields` con las columnas de la spec. Además, `sheet_fields.page_id` (copia de `character_sheets.page_id`), para que el informe de sesión y la auditoría filtren por página.
  - `worlds.default_sheet_template_id`; `characters.portrait_asset_id` con FK compuesta a `assets (id, world_id)`, `on delete set null (portrait_asset_id)`.
  - `sheet_viewer(p_sheet_id uuid, p_as_participation uuid default null) returns text`: `gm`, `owner`, `mate` o null. `p_as_participation` solo se respeta si quien llama es GM de ese mundo; entonces evalúa como esa participación.
  - `get_sheet(p_sheet_id uuid, p_as_participation uuid default null) returns jsonb`: objeto con `id`, `worldId`, `participationId`, `playthroughId`, `pageId`, `templateId`, `appliedVersion`, `viewer`, `character { name, playerName, portraitAssetId }`, `modules[] { id, key, label, group, hud, isPublic, position }` y `fields[] { id, moduleId, key, label, kind, config, value, formula, origin, isHidden, position }`. Null si `sheet_viewer` da null.

- [ ] **Step 1: Escribir `sheet_system.test.sql`**

Con mundo, GM, Ana (Lyra), Bruno (Tork), Carla (otra partida). Ficha de Lyra con módulos `vida` (público) y `atributos` (no público), y campos `vida`, `fuerza` y `corrupcion` (oculto).

```sql
-- nombres de los tests
select is(pg_temp.field_keys_for(gm), 'corrupcion,fuerza,vida', 'el GM recibe todo');
select is(pg_temp.field_keys_for(ana), 'fuerza,vida', 'la dueña no recibe lo oculto');
select is(pg_temp.field_keys_for(bruno), 'vida', 'un compañero recibe solo módulos públicos');
select is(pg_temp.sheet_for(carla), null, 'otra partida no recibe nada');
select is(pg_temp.field_keys_as(gm, ana_participation), 'fuerza,vida', 'Ver como aplica las reglas del personaje');
select is(pg_temp.viewer_with_fake_as(ana, bruno_participation), 'owner', 'un jugador no puede usar p_as_participation');
select throws_ok($$ update public.sheet_fields set value='{}' $$, '42501', null, 'el jugador no escribe directo');
select is((select count(*)::int from public.sheet_events_for(bruno_test_page)), 1, 'un compañero recibe avisos de una ficha con módulo público');
```

Además: un campo archivado no viaja; un módulo archivado tampoco; `sheet_fields` no es legible directo para Bruno salvo módulos públicos no ocultos.

- [ ] **Step 2: Correr** `pnpm db:test` → FAIL: las tablas no existen.

- [ ] **Step 3: Escribir la migración**

  - `unique (sheet_id, key)` en módulos y campos; `key ~ '^[a-z0-9_]{1,40}$'`.
  - Grants: `select` a `authenticated` y ningún `insert/update/delete` directo.
  - Políticas `select`: GM; dueño para no ocultos; compañero de partida para no ocultos de módulos públicos no archivados. `character_sheets`: GM, dueño, o compañero si existe un módulo público.
  - `audit_row()` en las tres tablas de datos, leyendo primero cómo `audit_row` obtiene `page_id`.
  - Trigger de `sheet_fields`: inserta en `sheet_events` al cambiar `value`, `label`, `formula`, `is_hidden`, `archived_at`.
  - Política de `sheet_events`: sumar compañeros con módulo público de esa página.

- [ ] **Step 4: Correr** `pnpm db:reset`, `pnpm db:types`, `pnpm db:test` → PASS.
- [ ] **Step 5: Commit** `feat(sheets): schema and read rules for modular sheets`

---

### Task 2: Moldes de fábrica

**Files:**
- Create: `supabase/migrations/20261112130000_sheet_presets.sql`, `supabase/tests/sheet_presets.test.sql`, `src/lib/sheets/definition.ts`, `src/lib/sheets/definition.test.ts`

**Interfaces:**
- Consumes: tablas de Task 1.
- Produces:
  - `sheet_preset_definition(p_preset text) returns jsonb`; los JSON dentro de bloques `$json$…$json$`.
  - `sheet_definition_is_valid(p_definition jsonb) returns boolean`, usada como `check` en `sheet_templates.definition`.
  - `install_sheet_presets(p_world_id uuid)`, llamada por un trigger `after insert on worlds` y por un backfill.
  - TS: `sheetDefinitionSchema`, `type SheetDefinition`, `sheetFieldKinds`, `fieldValueSchema(kind)`.

**Presets**

*Comunes:* módulo `identidad` (`group: hud`, no se apaga) y `trasfondo`. `estados` (`group: hud`) con `otros_efectos` (texto).

*D&D Simplificado:*
- `identidad`: `clase`, `especie` (texto), `nivel` (número, 1).
- `recursos` (hud): `vida` (recurso barra 10/10), `spell_slots` (recurso casillas 1/1).
- `estados`: `envenenado`, `cegado`, `asustado`, `aturdido`, `inconsciente`, más `otros_efectos`.
- `combate` (stats, `hud: true`): `armadura`, `velocidad`, y `iniciativa` con fórmula `@mod_destreza`.
- `atributos` (stats, `hud: true`): `fuerza`, `destreza`, `constitucion`, `inteligencia`, `sabiduria`, `carisma` con 10; `mod_x` = `floor((@x - 10) / 2)`; casilla `comp_salv_x`; `salv_x` = `@mod_x + if(@comp_salv_x, @bono_comp, 0)`.
- `habilidades_competencia` (stats): por cada habilidad, casilla `comp_h` y número `h` = `@mod_attr + if(@comp_h, @bono_comp, 0)`. Etiquetas de la plantilla: Athletics (fuerza); Acrobatics, Sleight, Stealth (destreza); Arcane, History, Investigate, Nature, Religion (inteligencia); Animal, Insight, Medicine, Perception, Survival (sabiduría); Deception, Intimidate, Perform, Persuasion (carisma).
- `competencia` (stats): `bono_comp` = `ceil(@nivel / 4) + 1`; `percepcion_pasiva` = `10 + @perception`; `hit_dc` (número, sin fórmula).

*Rolleandou:*
- `identidad`: `raza`, `clase`, `titulo` (texto), `nivel` (número, 1).
- `recursos`: `vida` y `mana` (barra 10/10).
- `estados`: `cansancio` (número 0), `otros_efectos`.
- `principales` (stats, `hud: true`): `velocidad`, `precision`, `rango` y `rango_invocaciones` (unidad `t`), `fuerza`, `dano`, `dano_magico`, `dano_distancia`.
- `secundarias` (stats): `voluntad`, `suerte`, `karma`, `talento`, `miedo`, `inteligencia`.
- `manejos` (stats): `mano_derecha`, `mano_izquierda`, `manejo_magico`, `magia_invocacion`, `hechiceria` (número), `magia_espiritual` (texto).
- `entrenamientos` (stats): entrenamientos `ent_hp`, `ent_mana`, `ent_velocidad`, `ent_fuerza`, `ent_voluntad`, `ent_talento`, `ent_miedo`, `ent_inteligencia`, con `target` nulo.
- `trasfondo`: suma `idiomas`.

*En blanco:* solo `identidad`, sin campos.

- [ ] **Step 1: Escribir los tests**

```ts
// definition.test.ts
test("los presets de la migración cumplen el esquema", ...)  // extrae con regex cada $json$…$json$ del .sql
test("rechaza claves duplicadas entre módulos", ...)
test("rechaza un molde sin identidad o con identidad apagada", ...)
test("fieldValueSchema: training acepta target null y 0,6 como 0.6 ya convertido", ...)
test("un recurso exige display bar, pips o counter", ...)
```

```sql
-- sheet_presets.test.sql
select is((select count(*)::int from public.sheet_templates where world_id = w), 3, 'un mundo nuevo trae tres moldes');
select is(pg_temp.default_preset(w), 'dnd_simplificado', 'D&D queda predeterminado');
select ok(public.sheet_definition_is_valid(public.sheet_preset_definition('rolleandou')), 'el preset es válido');
select ok(not public.sheet_definition_is_valid('{"modules":[]}'), 'sin identidad no es válido');
select is(pg_temp.presets_of(seed_world), 3, 'los mundos existentes también los reciben');
```

- [ ] **Step 2: Correr** `pnpm db:test` y `pnpm exec vitest run src/lib/sheets/definition.test.ts` → FAIL.
- [ ] **Step 3: Implementar** migración y `definition.ts`.
- [ ] **Step 4: Correr** los dos → PASS. Revisar con `pnpm db:test` que ningún test viejo cuente filas que ahora suma el trigger.
- [ ] **Step 5: Commit** `feat(sheets): factory templates installed per world`

---

### Task 3: Crear fichas y retirar lo viejo

**Files:**
- Create: `supabase/migrations/20261112140000_sheet_creation.sql`
- Modify: `supabase/seed.sql`, `supabase/tests/player_sheets.test.sql`, `supabase/tests/auto_sheet_on_join.test.sql`, `supabase/tests/auto_sessions.test.sql`, `src/server/queries/worlds.ts`, `src/server/actions/settings.ts`, `src/server/actions/sheets.ts`, `src/app/w/[worldSlug]/ajustes/page.tsx`, `src/app/w/[worldSlug]/page.tsx`, `src/components/sheet/create-sheet-form.tsx`, `src/i18n/es.ts`

**Interfaces:**
- Consumes: `install_sheet_presets`, tablas.
- Produces:
  - `build_participation_sheet(p_participation_id uuid, p_template_id uuid default null, p_copy_from uuid default null, p_folder_position text default null, p_page_position text default null) returns uuid`, que ahora devuelve el **id de `character_sheets`**. `p_template_id` apunta a `sheet_templates`; si es nulo y no hay copia, usa el predeterminado del mundo.
  - `create_participation_sheet` con la misma firma y comprobación de GM.
  - `MyParticipation.sheetId: string | null` y `participant.sheetId` en `worlds.ts`, además de `sheetPageId`, que sigue identificando la página vinculada. Ruta: `/w/{slug}/fichas/{sheetId}`.

- [ ] **Step 1: Reescribir `auto_sheet_on_join.test.sql`**

Asertos: unirse crea ficha con molde predeterminado; `applied_version` = versión del molde; `fuerza` = `{ "number": 10 }`; la página es `custom` para esa participación; unirse dos veces no duplica; cambiar el predeterminado afecta solo a quien se une después; un molde de otro mundo da error; copiar conserva `fuerza` cambiada, los bloques y la independencia posterior; copiar de otro personaje da error. Ajustar `player_sheets` y `auto_sessions` para crear fichas con la nueva firma.

- [ ] **Step 2: Correr** `pnpm db:test` → FAIL.
- [ ] **Step 3: Implementar la migración**

  - Dropear `campaigns.sheet_template_id`.
  - Copiar al crear: módulos y campos según `definition`, omitiendo `enabled: false`; `value` desde `default` (si no hay, `{}`); `is_public` e `is_hidden` iniciales.
  - Mantener la carpeta `Fichas · <partida>` y la copia de bloques. Sacar `instantiate_template` del flujo de fichas; sigue para páginas.
  - Actualizar `join_playthrough`.
  - Revocar permisos a `build_participation_sheet` como hoy.

- [ ] **Step 4: Cambiar seed y app**

  - Seed: borrar la "Ficha de Lyra" con bloques y sus `property_definitions`. Crear la ficha de Lyra con `build_participation_sheet`, poner `fuerza` 16 y `vida` 9/10, marcar `recursos` como público y agregar `corrupcion` (`is_hidden`, etiqueta `Corrupción CANARIO-4b8e2f19-ficha`, 4) y `resistencia_oscuridad` (fórmula `10 - @corrupcion`). Tork sigue sin ficha.
  - Quitar selector y acción `setCampaignSheetTemplate`.
  - `CreateSheetForm`: opciones "Molde: …" y "Copiar de …"; sin "En blanco" fijo, porque En blanco ya es un molde.

- [ ] **Step 5: Correr** `pnpm db:reset`, `pnpm db:types`, `pnpm db:test`, `pnpm check` → PASS. Los e2e se adaptan en Task 12.
- [ ] **Step 6: Commit** `feat(sheets): sheets are created from world templates`

---

### Task 4: Escribir en la ficha

**Files:**
- Create: `supabase/migrations/20261112150000_sheet_writes.sql`, `supabase/tests/sheet_writes.test.sql`

**Interfaces:**
- Produces:
  - `change_sheet_field(p_field_id uuid, p_value jsonb) returns jsonb`: GM o dueño con campo visible. Valida según tipo. Limita números a ±1000000. `resource.current` ≥ 0 y, sin fórmula de máximo, ≤ `max`.
  - `add_sheet_field(p_module_id uuid, p_key text, p_label text, p_kind public.sheet_field_kind, p_config jsonb default '{}') returns uuid`: GM o dueño; siempre `origin = 'player'`.
  - `update_sheet_field(p_field_id uuid, p_label text, p_formula text default null, p_config jsonb default null) returns void`: GM, o dueño si `origin = 'player'`.
  - `delete_sheet_field(p_field_id uuid) returns void`: `player` se borra; `template` se archiva y solo el GM puede.
  - `set_sheet_module_public(p_module_id uuid, p_public boolean)` y `set_sheet_field_hidden(p_field_id uuid, p_hidden boolean)`: solo GM.
  - `get_sheet_locked_variables(p_sheet_id uuid, p_as_participation uuid default null) returns text[]`: reutiliza el extractor de variables de `get_page_locked_variables`. Solo devuelve claves ocultas que usa una fórmula visible.
  - `get_session_report.sheet_changes` y `get_audit_log` incluyen `sheet_fields`.

- [ ] **Step 1: Escribir `sheet_writes.test.sql`**

```sql
select lives_ok(change(ana, fuerza, '{"number": 17}'), 'la dueña cambia su stat');
select throws_ok(change(bruno, vida, '{"current": 1, "max": 10}'), '42501', null, 'otro jugador no');
select throws_ok(change(ana, corrupcion, '{"number": 0}'), '42501', null, 'la dueña no cambia lo oculto');
select throws_ok(change(ana, fuerza, '{"text": "x"}'), '22023', null, 'valor del tipo incorrecto');
select is(change(ana, vida, '{"current": 99, "max": 10}') ->> 'current', '10', 'no pasa del máximo fijo');
select lives_ok(change(ana, ent_x, '{"current": 0.6, "target": null}'), 'decimales y objetivo desconocido');
select lives_ok(change(ana, mod_fuerza, '{"override": 9}'), 'corrección manual');
select throws_ok(rename(ana, fuerza), '42501', null, 'la dueña no cambia campos del molde');
select lives_ok(rename(ana, campo_propio), 'sí los propios');
select throws_ok(add(ana, 'fuerza'), '23505', null, 'clave repetida');
select is(session_of(lobos), '1:Sin registrar:true:true', 'cambiar la ficha sin sesión abre una automática');
select is(audit_count('sheet_fields', 'update'), 1, 'el cambio queda en el historial');
select is(public.get_sheet_locked_variables(sheet), '{corrupcion}', '🔒: la variable oculta que usa una fórmula visible');
select is(locked_of(bruno), '{...}', 'un compañero no recibe nombres de claves que ninguna fórmula pública usa');
select ok(report_has_sheet_change, 'el informe de sesión lista el cambio');
```

- [ ] **Step 2: Correr** `pnpm db:test` → FAIL.
- [ ] **Step 3: Implementar**, siguiendo el `touch_game_session` de `use_sheet_block` y sus códigos de error.
- [ ] **Step 4: Correr** `pnpm db:reset`, `pnpm db:types`, `pnpm db:test` → PASS.
- [ ] **Step 5: Commit** `feat(sheets): server rules to change sheet values`

---

### Task 5: Variables y tiradas

**Files:**
- Create: `src/lib/sheets/variables.ts`, `src/lib/sheets/variables.test.ts`
- Modify: `src/server/actions/dice.ts`, `src/server/queries/sheets.ts` (crear)

**Interfaces:**
- Consumes: forma de `get_sheet` (Task 1), `evaluateVariables`.
- Produces:
  - `type SheetField`, `type SheetModule`, `type SheetView` (reflejan `get_sheet`).
  - `sheetVariables(fields: readonly SheetField[], locked?: readonly string[]): Record<string, VariableResult>`.
  - `fieldDisplay(field: SheetField, variables: Record<string, VariableResult>): { kind: "value"; text: string; number: number | null; fromFormula: boolean; overridden: boolean } | { kind: "locked" } | { kind: "error"; message: string }`.
  - `sheetDiceNotations(fields: readonly SheetField[]): Record<string, string>`.
  - `parseNumberInput(text: string): { ok: true; value: number | null } | { ok: false }` (coma decimal; vacío = null).
  - `applyIncomingValue(focused: boolean, draft: string, incoming: string): string`.
  - `getSheet(sheetId: string, asParticipation?: string): Promise<SheetView | null>`, `getSheetLockedVariables(sheetId, asParticipation?)`.
  - `rollDice` admite `sourceSheetId?: string`.

- [ ] **Step 1: Escribir `variables.test.ts`**

```ts
expect(vars.mod_fuerza).toEqual(ok(3));                // fuerza 16, floor((@fuerza - 10) / 2)
expect(vars.vida_max).toEqual(ok(10));                  // recurso expone @vida y @vida_max
expect(vars.comp_x).toEqual(ok(1));                     // casilla marcada
expect(vars.ent_fuerza).toEqual(ok(2));                 // entrenamiento: valor actual
expect(vars.mod_fuerza).toEqual(ok(9));                 // override manda sobre la fórmula
expect(vars.a).toMatchObject({ ok: false });            // ciclo @a → @b → @a con error claro
expect(vars.vacio).toMatchObject({ ok: false });        // número vacío: "@vacio no tiene valor."
expect(vars.resistencia.value).toBe(LOCKED);            // depende de una clave en locked
expect(parseNumberInput("3,5")).toEqual({ ok: true, value: 3.5 });
expect(parseNumberInput("")).toEqual({ ok: true, value: null });
expect(parseNumberInput("hola")).toEqual({ ok: false });
expect(fieldDisplay(rango, vars)).toMatchObject({ text: "2t" });
expect(fieldDisplay(entrenoSinObjetivo, vars)).toMatchObject({ text: "0/?" });
```

Un dado (`D34`) no entra en `sheetVariables`. `resolveVariables` de `src/lib/dice/roll-input.ts` suma un tercer parámetro opcional `dice: Record<string, string>`, que sale de `sheetDiceNotations`. Test: `1d20 + @dado_vel` con `{ dado_vel: "D34" }` da `1d20 + 1d34`.

- [ ] **Step 2: Correr** `pnpm exec vitest run src/lib/sheets/variables.test.ts` → FAIL.
- [ ] **Step 3: Implementar.** En `rollDice`, si llega `sourceSheetId`, usar `sheetVariables` y pasar `pageId` de la ficha como `p_source_page_id`. Si `sourcePageId` es la página de notas de una ficha, sumar las variables de esa ficha a las de sus bloques (SHEET-09).
- [ ] **Step 4: Correr** `pnpm check` → PASS, cobertura incluida.
- [ ] **Step 5: Commit** `feat(sheets): sheet variables power formulas and rolls`

---

### Task 6: Acciones del servidor

**Files:**
- Modify: `src/server/actions/sheets.ts`, `src/i18n/es.ts`
- Create: `src/server/actions/sheets.test.ts`

**Interfaces:**
- Consumes: RPC de Task 4, `getViewAs`, `getWorldContext`.
- Produces, todas con `Promise<SheetOutcome>` salvo que se indique:
  - `changeSheetField({ worldSlug, fieldId, value })`
  - `addSheetField({ worldSlug, moduleId, label, kind, config })`, con clave generada por `uniqueKey` de `src/lib/sheet/sheet.ts`
  - `updateSheetField({ worldSlug, fieldId, label, formula, config })`
  - `deleteSheetField({ worldSlug, fieldId })`
  - `setSheetModulePublic({ worldSlug, moduleId, isPublic })`
  - `setSheetFieldHidden({ worldSlug, fieldId, isHidden })`
  - `createSheet` sigue, con fuentes `template:<id>` y `copy:<participación>`.
  - Se conservan `changeSheetValue` y `fetchSheetValues`, usadas por los bloques.

- [ ] **Step 1: Test de esquemas de entrada**: rechaza `fieldId` no UUID; rechaza `kind` desconocido; en "Ver como…" devuelve `es.dice.errors.viewAs` sin llamar a la base (mockeando `getViewAs`).
- [ ] **Step 2: Correr** el test → FAIL.
- [ ] **Step 3: Implementar**, con el patrón de `changeSheetValue`: `42501` → `es.sheets.errors.notYours`, `22023` → `invalid`, `23505` → `duplicate`.
- [ ] **Step 4: Correr** `pnpm check` → PASS.
- [ ] **Step 5: Commit** `feat(sheets): server actions for sheet fields`

---

### Task 7: Guardar y aplicar moldes

**Files:**
- Create: `supabase/migrations/20261112160000_sheet_template_apply.sql`, `supabase/tests/sheet_template_apply.test.sql`, `src/server/actions/sheet-templates.ts`
- Modify: `src/server/queries/sheets.ts`

**Interfaces:**
- Produces:
  - `create_sheet_template(p_world_id uuid, p_name text, p_from_template uuid default null) returns uuid`
  - `save_sheet_template(p_template_id uuid, p_name text, p_definition jsonb) returns integer` (versión nueva; error `kind_conflict` si una clave existente en fichas cambia de tipo)
  - `delete_sheet_template(p_template_id uuid)` (error si es el predeterminado; `character_sheets.template_id` queda nulo)
  - `set_default_sheet_template(p_world_id uuid, p_template_id uuid)`
  - `preview_sheet_template_apply(p_template_id uuid, p_sheet_ids uuid[]) returns table (sheet_id uuid, added text[], updated text[], archived text[], restored text[], conflicts text[])`
  - `apply_sheet_template(p_template_id uuid, p_sheet_ids uuid[]) returns integer` (fichas actualizadas). Solo sobre fichas de ese molde. Todo en la misma transacción y en un mismo lote de `change_batches`, leyendo cómo lo hace `restore_save_point`.
  - Las dos usan una función interna `sheet_template_plan`.
  - Queries: `getSheetTemplates(worldId)`. Acciones: `saveSheetTemplate`, `createSheetTemplate`, `deleteSheetTemplate`, `setDefaultSheetTemplate`, `previewTemplateApply`, `applyTemplate`.

- [ ] **Step 1: Escribir `sheet_template_apply.test.sql`**

```sql
select is(version_after_save, version_before + 1, 'guardar sube la versión');
select is(sheet_field_count_after_save, same, 'guardar no toca fichas');
select is(preview.added, '{agilidad}', 'la vista previa lista lo nuevo');
select is(field_count_after_preview, same, 'la vista previa no cambia nada');
select is(applied_value(agilidad), default_value, 'campo nuevo con su valor por defecto');
select is(applied_label(fuerza), 'Fuerza nueva', 'cambia el nombre');
select is(applied_value(fuerza), '{"number":17}', 'el valor se conserva');
select is(applied_override(mod_fuerza), 9, 'la corrección se conserva');
select ok(archived(campo_quitado), 'lo quitado se oculta');
select is(archived_value(campo_quitado), previous, 'sin borrar su valor');
select is(restored_value(campo_quitado), previous, 'y vuelve al reagregarse');
select is(player_field_label, same, 'el campo propio no se toca');
select is(conflict_key, 'agilidad_propio', 'colisión: el campo propio cambia de clave');
select is(is_public_after, true, 'aplicar no cambia lo público ya decidido');
select is(applied_twice_rows, once_rows, 'aplicar dos veces no duplica');  -- Review Focus 5
select is(applied_version, template_version, 'la ficha queda al día');
select throws_ok(apply_as_player, '42501', null, 'solo el GM');
select throws_ok(save_key_kind_changed, 'P0001', 'kind_conflict', 'no cambia el tipo de una clave existente');
select throws_ok(delete_default, '22023', null, 'el predeterminado no se borra');
select is(batches_of_apply, 1, 'todo en un lote del historial');
```

- [ ] **Step 2: Correr** `pnpm db:test` → FAIL.
- [ ] **Step 3: Implementar** y correr `pnpm db:reset`, `pnpm db:types`.
- [ ] **Step 4: Correr** `pnpm db:test` y `pnpm check` → PASS.
- [ ] **Step 5: Commit** `feat(sheets): templates can be saved, previewed and applied`

---

### Task 8: Pantalla de ficha con HUD

**Files:**
- Create: `src/app/w/[worldSlug]/fichas/[sheetId]/page.tsx`, `src/components/character-sheet/sheet-screen.tsx`, `sheet-hud.tsx`, `sheet-module.tsx`, `sheet-field.tsx`, `add-field-form.tsx`, `e2e/sheets.spec.ts`
- Modify: `src/app/w/[worldSlug]/layout.tsx`, `src/components/shell/topbar.tsx` (si cambia el destino), `src/app/w/[worldSlug]/p/[pageId]/page.tsx`, `src/i18n/es.ts`

**Interfaces:**
- Consumes: `getSheet`, `getSheetLockedVariables`, `sheetVariables`, `fieldDisplay`, `parseNumberInput`, acciones de Task 6, `useSheetEvents`.
- Produces: `SheetScreen({ worldSlug, sheet, locked, canEdit, isGm })`, `SheetFieldView({ field, display, canEdit, onChange })`. Las tareas 9 y 10 suman `notes` y `portraitUrl`. Los avisos en tiempo real llaman a `router.refresh`, como `LiveSheet`.

**Comportamiento:**
- Guardado optimista por campo: si falla, vuelve al valor anterior y muestra el error.
- Mientras un campo tiene foco, un refresco en tiempo real no reemplaza lo escrito.
- Número y recurso: botones `Restar a {label}` y `Sumar a {label}`. Recurso `pips`: casillas tocables. Estado: interruptor con `role="checkbox"`.
- `dice` y stats: botón `Tirar {label}`, usando el mismo mecanismo que el botón de tirada de `block-view.tsx`; clic derecho o mantener abre los modificadores.
- Entrenamiento con `current >= target`: aviso `es.sheets.trainingReady`.
- GM: interruptor de módulo público y de campo oculto. "Ver como…" es solo lectura.
- En móvil, barra fija con recursos al hacer scroll, usando `IntersectionObserver` y `position: sticky`.
- `sheetHref` (layout) y el enlace **Abrir ficha** de la página vinculada apuntan a `/w/{slug}/fichas/{sheetId}`.
- Sin Equipo activo en esta parte.

- [ ] **Step 1: Sumar a `variables.test.ts`**, porque el repo no tiene pruebas de componentes:

```ts
expect(applyIncomingValue(true, "17", "16")).toBe("17");   // Review Focus 1
expect(applyIncomingValue(false, "17", "16")).toBe("16");
```

- [ ] **Step 2: Escribir `e2e/sheets.spec.ts`**, con usuarios del seed:

```ts
test("Ana usa su ficha y el GM lo ve al instante", ...);
// Ana sube Fuerza a 17; Mod. STR da 3; GM ve 17 sin recargar; Corrupción no aparece; Resistencia muestra 🔒
test("Ana corrige un valor calculado y quita la corrección", ...);
test("Ana tira desde su ficha", ...);  // el registro muestra "Tirar STR" y "1d20 + 3"
test("Bruno ve solo los módulos públicos de Lyra", ...);  // ve Vida y no Fuerza; no puede editar; recibe el cambio en vivo
test("Ver como es solo lectura", ...);
test("agregar un recurso propio", ...);  // Poder Demoníaco 5/5 en casillas
test("escribir 3,5 lo guarda; escribir texto muestra error y vuelve al valor", ...);  // Review Focus 2
```

- [ ] **Step 3: Correr** `pnpm exec vitest run` y `pnpm e2e e2e/sheets.spec.ts` → FAIL.
- [ ] **Step 4: Implementar.** La página envuelve la lectura en `Suspense`, y `notFound()` si no hay ficha.
- [ ] **Step 5: Correr** los dos → PASS. Comprobar en el navegador a 375 px y a escritorio, en claro y oscuro.
- [ ] **Step 6: Commit** `feat(sheets): sheet screen with HUD and inline editing`

---

### Task 9: Subpáginas, pestañas y notas

**Files:**
- Create: `src/lib/sheets/tabs.ts`, `src/lib/sheets/tabs.test.ts`, `src/components/character-sheet/sheet-tabs.tsx`, `sheet-notes.tsx`, `supabase/migrations/20261112170000_sheet_notes.sql`, `supabase/tests/sheet_notes.test.sql`
- Modify: `src/components/character-sheet/sheet-screen.tsx`, `src/app/w/[worldSlug]/fichas/[sheetId]/page.tsx`, `e2e/sheets.spec.ts`

**Interfaces:**
- Produces:
  - `type SheetTabKey = "trasfondo" | "stats" | "notas"`.
  - `type SheetTabsState = { open: SheetTabKey[]; panes: [SheetTabKey] | [SheetTabKey, SheetTabKey] }`.
  - `openTab`, `closeTab`, `splitTab`, `unsplit` (funciones puras sobre el estado), `readTabs(raw: string | null): SheetTabsState`, `tabsStorageKey(sheetId: string): string`.
  - Valor por defecto: `{ open: ["stats"], panes: ["stats"] }`.
  - Política `blocks_write_sheet_notes` y función `is_my_sheet_page(p_page_id uuid)`, como `blocks_write_journal`.

- [ ] **Step 1: Escribir `tabs.test.ts`**

```ts
expect(readTabs("{roto")).toEqual(DEFAULT_TABS);                           // Review Focus 4
expect(readTabs('{"open":["inventario"],"panes":["inventario"]}')).toEqual(DEFAULT_TABS);
expect(openTab(DEFAULT_TABS, "notas").open).toEqual(["stats", "notas"]);
expect(openTab(openTab(DEFAULT_TABS, "notas"), "notas").open).toHaveLength(2);
expect(closeTab(state2, "stats").panes).toEqual(["notas"]);
expect(closeTab({ open: ["stats"], panes: ["stats"] }, "stats").open).toEqual(["stats"]);
expect(splitTab(state2, "notas").panes).toEqual(["stats", "notas"]);
```

- [ ] **Step 2: Escribir `sheet_notes.test.sql`**: la dueña escribe bloques en su página; Bruno no; no puede poner visibilidad `gm`; no puede escribir en una ficha ajena; lee solo lo que le corresponde.
- [ ] **Step 3: Sumar a `e2e/sheets.spec.ts`:** abrir Notas y Trasfondo, recargar y seguir viéndolas; dividir en escritorio; a 375 px se ve un panel por vez; escribir una nota y que el GM la lea.
- [ ] **Step 4: Correr** → FAIL.
- [ ] **Step 5: Implementar.** `localStorage` en `try/catch`, leído en un efecto, nunca en el render del servidor. Notas usa `BlockEditor` con `playerMode` para la dueña, editor completo para el GM y vista de lectura para "Ver como…". El Diario es un enlace a `/w/{slug}/diario`.
- [ ] **Step 6: Correr** `pnpm db:reset`, `pnpm db:test`, `pnpm check`, `pnpm e2e e2e/sheets.spec.ts` → PASS.
- [ ] **Step 7: Commit** `feat(sheets): subpages open as tabs, with free notes`

---

### Task 10: Retrato

**Files:**
- Modify: `src/server/actions/sheets.ts`, `src/components/character-sheet/sheet-hud.tsx`, `src/i18n/es.ts`
- Create: `supabase/migrations/20261112180000_sheet_portrait.sql`, `src/components/character-sheet/portrait.tsx`, `supabase/tests/sheet_portrait.test.sql`

**Interfaces:**
- Produces:
  - `uploadSheetPortrait(formData: FormData): Promise<UploadImageResult>`, con la compresión a WebP de la subida existente.
  - `set_character_portrait(p_character_id uuid, p_asset_id uuid)`: GM o jugador dueño.
  - Política de `assets` para insertar con ruta `{world_id}/portraits/{auth.uid}/…`, y política de Storage equivalente.
  - `can_read_asset`: GM, jugador dueño, compañeros de partida si la ficha tiene `identidad` pública.

- [ ] **Step 1: Escribir `sheet_portrait.test.sql`**: la dueña sube a su carpeta; no a la de otro; Bruno no lee el retrato hasta que `identidad` sea pública; el GM siempre.
- [ ] **Step 2: Correr** → FAIL.
- [ ] **Step 3: Implementar**, y sumar a `e2e/sheets.spec.ts` "Ana sube su retrato y lo ve en el HUD".
- [ ] **Step 4: Correr** `pnpm db:reset`, `pnpm db:test`, `pnpm e2e e2e/sheets.spec.ts` → PASS.
- [ ] **Step 5: Commit** `feat(sheets): characters can have a portrait`

---

### Task 11: Lista del GM y editor de moldes

**Files:**
- Create: `src/app/w/[worldSlug]/fichas/page.tsx`, `src/components/character-sheet/sheets-table.tsx`, `src/components/sheet-templates/template-list.tsx`, `template-editor.tsx`, `apply-template-dialog.tsx`, `src/components/sheet-templates/template-draft.ts`, `template-draft.test.ts`
- Modify: `src/app/w/[worldSlug]/ajustes/page.tsx`, `src/app/w/[worldSlug]/layout.tsx`, `src/server/queries/sheets.ts`, `src/i18n/es.ts`, `e2e/sheets.spec.ts`

**Interfaces:**
- Consumes: acciones y queries de Task 7, `sheetDefinitionSchema`.
- Produces:
  - `getWorldSheets(worldId): Promise<{ playthroughId; playthroughName; rows: { sheetId; characterName; playerName; level: string | null; resources: { label; current; max }[]; outdated: boolean }[] }[]>`, solo GM.
  - Funciones puras en `template-draft.ts`: `moveModule`, `moveField`, `addField`, `removeField`, `issuesOf(draft): { path: string; message: string }[]`.

**Comportamiento:**
- Enlace **Fichas** en el panel lateral, solo para el GM.
- Tabla con encabezados, una sección por partida, aviso "desactualizada" y fila que abre la ficha.
- Editor en Ajustes: módulos con interruptor, nombre, subpágina, HUD y público inicial; campos con nombre, clave, tipo, valor por defecto, fórmula y oculto inicial. `key` y `kind` quedan bloqueados una vez guardados. Reordenar con arrastre nativo, como `PageTree`.
- **Aplicar a fichas existentes:** lista las fichas de ese molde, llama a `previewTemplateApply`, muestra agregados, cambios, ocultados y conflictos, y confirma.
- Definición inválida: no guarda y marca el campo.

- [ ] **Step 1: Escribir `template-draft.test.ts`**: clave repetida da un problema en esa ruta; quitar identidad da un problema; mover mantiene todos los elementos.
- [ ] **Step 2: Sumar a `e2e/sheets.spec.ts`:** "El GM agrega Agilidad al molde, revisa la vista previa y la aplica": Lyra conserva Fuerza; aparece Agilidad; la lista marca desactualizada antes y no después. Usar un título de molde único por ejecución.
- [ ] **Step 3: Correr** → FAIL.
- [ ] **Step 4: Implementar.**
- [ ] **Step 5: Correr** `pnpm check` y `pnpm e2e e2e/sheets.spec.ts` → PASS. Comprobar en navegador.
- [ ] **Step 6: Commit** `feat(sheets): GM sheet list and template editor`

---

### Task 12: Adaptar los tests existentes y comprobar lo pedido

**Files:**
- Modify: `e2e/canary.spec.ts`, `src/lib/page-path.test.ts` (solo si hace falta), `supabase/seed.sql`
- Modify: `e2e/sheets.spec.ts`

- [ ] **Step 1: Adaptar `canary.spec.ts`**

  - Sección F5.2 de "el secreto nunca viaja": ir a la ficha de Lyra por **Mi ficha**. Mantener: `CANARIO-4b8e2f19-ficha` no viaja y Resistencia muestra 🔒. Reemplazar los locators por los de la pantalla nueva.
  - El botón de tirada del texto se prueba en una página que tenga bloque de ficha propio o se reemplaza por **Tirar** en la ficha, manteniendo los asertos de registro y sesión.
  - "Ana usa su ficha y Bruno lo ve en directo; el GM crea la ficha de Tork": mismo recorrido, con módulo público y `CreateSheetForm`.
  - "DoD F5" y "DoD v1.0": tirar desde la ficha nueva en móvil.
  - No bajar lo que comprueban. El test de control del GM sigue encontrando el canario.

- [ ] **Step 2: Sumar el test** `"DoD Base: del unirse a la partida al molde aplicado"` con el recorrido de "Lista la Base cuando", puntos 1 a 8 de la spec. Usar un usuario nuevo registrado en el test con un mundo D&D del seed y un título único.
- [ ] **Step 3: Correr** `pnpm db:reset`, `pnpm db:test`, `pnpm check`, `pnpm e2e` → todo PASS.
- [ ] **Step 4: Commit** `test(sheets): existing journeys use the new sheets`

---

### Task 13: Lunaria en local, documentación y cierre

**Files:**
- Modify: `docs/SPECS.md`, `docs/QUESTIONS.md`, `docs/DATA_MODEL.md`, `docs/PERMISSIONS.md`, `docs/ROADMAP.md`, `docs/STRUCTURE.md`
- Create: `docs/guias/FM-fichas-modulares.md`

- [ ] **Step 1: Prueba real.** En la base local y por la interfaz, crear un mundo Rolleandou y armar Lunaria con su molde: identidad, recursos (Vida 65/65, Maná 370/370, Poder Demoníaco 5/5 como propio), estados, principales con `2t` y `3t`, secundarias, manejos con `hasta nivel 7`, entrenamientos con `0,6/1` y `0/?`. Anotar lo que el molde no pudo representar y corregirlo, o agregarlo a la parte que corresponda. Confirmar con `git status` que no quedó ningún dato de Lunaria en el repo.
- [ ] **Step 2: Actualizar documentos**

  - `SPECS.md`: SHEET-01, HIER-05, ROLE-06, ROLE-09 y SHEET-09.
  - `QUESTIONS.md`: mover R-05 y E-02 a "Resueltas".
  - `ROADMAP.md`: la Base hecha y las cuatro partes pendientes, reemplazando "Pendiente de referencias".
  - Guía FM con partes, decisiones y qué probar, en el estilo de `F5-fichas-dados.md`.

- [ ] **Step 3: Verificación final.** `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm format:check`, `pnpm db:test`, `pnpm e2e` → todo PASS. Comprobar en el navegador los nueve puntos de "Lista la Base cuando" y sacar captura de HUD en PC y móvil.
- [ ] **Step 4: Commit** `docs(sheets): modular sheets base guide and decisions`
- [ ] **Step 5: Integrar** con superpowers:finishing-a-development-branch: PR, CI verde y merge, sin incluir `supabase/config.toml`.
