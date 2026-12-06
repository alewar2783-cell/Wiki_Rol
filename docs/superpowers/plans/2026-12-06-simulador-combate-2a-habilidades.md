# Simulador de combate 2a (Batido y Disparo certero) — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que el simulador use habilidades de ataque y de mejora, con concentración y efectos, cargadas desde un formulario «En combate».

**Architecture:** Los datos de combate viven en una columna `combat jsonb` y viajan como `CombatAbility[]` dentro de cada `Combatant`. El motor puro suma ajustes de stats, efectos con duración, uso de habilidades y concentración; la inteligencia las puntúa junto a los ataques básicos. La interfaz solo carga datos y muestra eventos.

**Tech Stack:** Next.js 16 (leer `node_modules/next/dist/docs/` antes de tocar `src/app`), TypeScript, zod, Supabase (RLS, pgTAP), Vitest (`renderToStaticMarkup`, sin DOM), Playwright, `pnpm.cmd`.

**Spec:** `docs/superpowers/specs/2026-12-05-simulador-combate-2-habilidades-design.md`, que completa `docs/superpowers/specs/2026-11-19-simulador-combate-design.md` (autoridad de las reglas).

## Global Constraints

- El simulador **nunca escribe** en fichas, recursos, usos ni registro de tiradas.
- Motor puro en `src/engines/combat/` (sin React ni Supabase), cobertura ≥ 95 %; la misma semilla da la misma pelea.
- Una pelea **sin habilidades** con una semilla fija produce los mismos eventos que antes de este plan.
- Todos los textos en `src/i18n/es.ts`.
- Los motores nunca se mutan dentro de un updater de `setState` (StrictMode).
- Rama `simulador-combate-2`. Nunca commitear `supabase/config.toml` ni `.claude/launch.json`.
- La nube tiene datos reales: antes de `supabase db push`, `supabase db dump --linked --data-only -f D:\Ale\backups-wiki-rol\datos-publicos-<fecha>-antes-combate-2a.sql`; no tocar `maps` ni `map_fog`. Migraciones posteriores a `20261128120000`.
- Los datos de Lunaria no entran al repositorio. Nada de servicios pagos.
- Commits terminados en `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

- `combat` guardado inválido o de una versión futura: la habilidad se ignora con aviso al cargar el combatiente; la pelea corre.
- Fórmula que usa una variable que la ficha no tiene: vale 0 y se avisa; nunca `NaN` en HP, maná o daño.
- Habilidad sin objetivo válido, sin maná o sin usos: no aparece como opción; el combatiente hace un ataque básico.
- Un combatiente cae por sangrado al empezar su turno y era el último de su bando: la pelea termina ahí.
- Dos combatientes copiados del mismo modelo: sus efectos, maná y usos son independientes.

---

### Task 1: Ajustes de stats

**Files:** Create `src/engines/combat/stats.ts`, `stats.test.ts`, `golden.test.ts`. Modify `types.ts`, `odds.ts`, `rolleandou/{ai,attack,fight}.ts`.

**Interfaces — Produces:**
```ts
export type StatAdjust = { rollFlat: number; rollPct: number; maxFlat: number; maxPct: number; bothFlat: number; bothPct: number };
// en Combatant:  mods?: Partial<Record<StatKey, StatAdjust>>
export function rollOf(c: Combatant, stat: StatKey, rng: Rng): StatRoll;
export function maxOf(c: Combatant, stat: StatKey): number;   // el que define la Reacción: ignora roll*
export function distOf(c: Combatant, stat: StatKey, rng: Rng): Dist;
```
Reglas: `total = max(0, round(base × (1 + (rollPct+bothPct)/100) + rollFlat + bothFlat))`, donde `base` sale de la notación con el ajuste `max*` ya aplicado (cada dado pasa a `max(1, round(caras × (1 + maxPct/100)))`; `maxFlat` se suma a las caras del primer dado). `maxOf = max(0, round(diceMax(notación ajustada) × (1 + bothPct/100) + bothFlat))`. Sin `mods`, resultado y consumo de azar idénticos a `rollStat` / `diceMax` / `distributionOf`. Stat vacía → 0 aunque haya ajustes.

- [ ] **Step 1:** `golden.test.ts`: pelea de `test-fixtures.ts` con dos aliados contra un enemigo, semillas 1, 7 y 99; `expect(result.events).toMatchSnapshot()`. Correr y commitear el snapshot **antes** de tocar el motor.
- [ ] **Step 2:** `stats.test.ts`: Batido (`rollPct: 25`, V `1d20`, tirada 10 → 13; `maxOf` 20); debuff `bothFlat: -4` (`maxOf` 16, tirada 2 → 0); `maxPct: 25` (`maxOf` 25); `distOf` coincide con la media de 10 000 tiradas ±0,3; stat vacía → 0. Correr: falla.
- [ ] **Step 3:** Implementar y reemplazar en el motor toda lectura directa de `c.stats[x]` para tirar, máximo o distribución.
- [ ] **Step 4:** `pnpm.cmd test src/engines/combat` verde, snapshot sin cambios. Commit.

### Task 2: Datos de combate y ejemplos

**Files:** Create `src/engines/combat/ability.ts`, `src/lib/combat/ability-schema.ts` (+test), `src/lib/combat/examples.ts` (+test). Modify `types.ts`, `test-fixtures.ts`, `from-sheet.ts`, `setup-state.ts`, `quick-enemy-form.tsx` (`abilities: []`).

**Interfaces — Produces:**
```ts
export type CombatStatMod = { stat: StatKey; op: "flat" | "percent"; value: string; appliesTo: "roll" | "max" | "both"; turns: number | null };
export type EffectBody = { modifiers: CombatStatMod[]; damagePerTurn: string | null };
export type EffectOption = EffectBody & { label: string; then: EffectRoll[] };
export type EffectRoll = { chance: number; pick: "random" | "attacker"; options: EffectOption[] };   // chance 1..100
export type AbilityCombat =
  | { type: "attack"; target: "enemy"; attack: BasicAttackKind; damageMult: string; critBonus: number; concentration: { chance: number } | null; onHit: EffectRoll[] }
  | { type: "buff"; target: "self" | "ally"; concentration: { chance: number } | null; modifiers: CombatStatMod[] };   // "ally" incluye a uno mismo
export type CombatAbility = { id: string; name: string; manaCost: number; usesLeft: number | null; enabled: boolean; combat: AbilityCombat };
// Combatant.abilities: CombatAbility[]   (copiar en profundidad en addCombatants)
export function parseAbilityCombat(raw: unknown): AbilityCombat | null;   // abilityCombatSchema (zod, estricto)
export const EXAMPLE_ABILITIES: { name: string; description: string; manaCost: number; combat: AbilityCombat }[];
```
Límites del esquema: hasta 6 modificadores por cuerpo, 5 tiradas por lista, 8 opciones, `then` con un solo nivel, `label` 1..40, fórmulas hasta 200 caracteres válidas con `parseFormula` (dados solo en `damagePerTurn`), `critBonus` 0..100, JSON hasta 8 000 caracteres.

Ejemplos exactos: «Batido de velocidad»: buff, ally, maná 15, V percent `25` roll 2 turnos. «Disparo certero»: attack ranged, `damageMult "1.5"`, `critBonus 15`, concentración 55, maná 0, `onHit` = [chance 50, pick attacker, opciones Pierna (V flat `-4` both, turns null), Brazo (DMG flat `-4` both), Torso (damagePerTurn `3`)], cada una con `then` = [chance 10, pick random, una opción «Quebrado»: Pierna V percent `-25` both; Brazo DMG percent `-25` both; Torso damagePerTurn `6`].

- [ ] **Step 1:** Tests: los dos ejemplos pasan `parseAbilityCombat`; `then` dentro de `then`, `chance: 0`, fórmula `1d` y clave de más → `null`; dos copias de `addCombatants` no comparten `abilities`.
- [ ] **Step 2:** Fallan → implementar → pasan, snapshot intacto. Commit.

### Task 3: Efectos con duración

**Files:** Create `rolleandou/effects.ts` (+test). Modify `events.ts`, `attack.ts` (`AttackContext`), `fight.ts`.

**Interfaces — Produces:**
```ts
export type ActiveEffect = { key: string; name: string; modifiers: { stat: StatKey; op: "flat" | "percent"; value: number; appliesTo: "roll" | "max" | "both" }[]; damagePerTurn: string | null; turnsLeft: number | null };
// AttackContext.effects: Record<string, ActiveEffect[]>;  FightResult.effects: igual
export function applyEffect(ctx: AttackContext, targetId: string, source: Combatant, key: string, name: string, body: EffectBody, turns?: number | null): void;
export function startTurnEffects(ctx: AttackContext, who: Combatant): void;
// eventos: "effect-start" {target,name,turns,modifiers,damagePerTurn,renewed}, "effect-end" {target,name}; DamageCause suma "bleed" (evento damage con from = target)
```
`key` = `abilityId/ruta` (ej. `a1/0.0` pierna, `a1/0.0/0.0` su quebrado). Misma `key` renueva. Los valores se evalúan con las variables de quien usa la habilidad, al aplicar. `applyEffect` y el fin recalculan `Combatant.mods`. `turns` de cada modificador: un efecto con modificadores de distinta duración se guarda como efectos separados.

`startTurnEffects`, en este orden: (1) descuenta: si `turnsLeft === 0`, termina el efecto; si no es null, resta 1; (2) aplica el sangrado de los que quedan. Así «2 turnos» acompaña dos turnos propios y se va al empezar el tercero.

- [ ] **Step 1:** Tests: duración 2 → activo en dos turnos, `effect-end` en el tercero; renovar no apila; Pierna + Quebrado suman (V `1d20`: `maxOf` = 11); sangrados 3 + 6 = 9; sangrado que deja en 0 → `down`, no actúa y, si era el último, evento `end`.
- [ ] **Step 2:** Fallan → implementar; en `fight.next()` llamar `startTurnEffects` tras el evento `turn` y saltar la acción si cayó. Snapshot intacto. Commit.

### Task 4: Usar habilidades

**Files:** Create `rolleandou/abilities.ts` (+test). Modify `events.ts`, `attack.ts`, `defenses.ts`, `ai.ts` (solo el tipo `TurnAction`), `fight.ts`.

**Interfaces — Produces:**
```ts
// TurnAction suma: { kind: "ability"; abilityId: string; target: string }
export function usableAbilities(ctx: AttackContext, who: Combatant): CombatAbility[];   // enabled, maná, usos, stats del ataque; ignora la concentración
export function castAbility(ctx: AttackContext, who: Combatant, ability: CombatAbility, targetId: string, choosePart: ChoosePart): void;
export type ChoosePart = (roll: EffectRoll, attacker: Combatant, target: Combatant) => number;
// eventos: "ability" {who,abilityId,name,target,manaCost,manaBefore,manaAfter,usesLeft}; "effect-roll" {target,name,chance,success,picked: string|null,byAttacker}; el evento "attack" suma ability?: string
```
Reglas: descuenta maná y usos de la copia. Mejora: `applyEffect` al objetivo. Ataque: `power = tirada × damageMult × (2 si crítico)`, probabilidad de crítico `CRIT_BASE + critBonus/100`; atraviesa Reacción, interposición y defensas como un básico. El redondeo se hace **una sola vez** en `applyDamage` (agregar variantes sin redondear en `defenses.ts`). Los efectos se aplican a quien se lleva el golpe en: sin defensa, Esquivar perdido y empatado (las dos respuestas), Bloquear (siempre, aun sin daño), Desviar expuesto, parcial contra el defensor y forcejeo (una vez), y Contraatacar. No en Esquivar ganado, Desviar evitado ni parcial contra el atacante. Ataques extra, improvisados y contraataques son básicos. La tirada de `onHit`: probabilidad → opción (al azar o `choosePart`) → sus `modifiers`/`damagePerTurn` → `then`.

- [ ] **Step 1:** Tests con dados fijos (rng de prueba): maná 20 → 5; sin maná o `usesLeft: 0` no es usable; daño 10 × 1,5 = 15; efectos con bloqueo total y no con esquiva; interpuesto recibe los efectos; opción elegida por el atacante usa `choosePart`; quebrado solo si hubo debuff; fórmula con variable ausente → 0, sin `NaN`.
- [ ] **Step 2:** Fallan → implementar → pasan; snapshot intacto. Commit.

### Task 5: Concentración

**Files:** Create `rolleandou/concentration.ts` (+test). Modify `events.ts`, `attack.ts`, `abilities.ts`.

**Interfaces — Produces:**
```ts
// AttackContext.concentrating: Record<string, true>;  AttackSource suma "interrupt"
export function concentrate(ctx: AttackContext, who: Combatant, ability: CombatAbility, chooseInterrupter: (ctx: AttackContext, who: Combatant) => string | null): boolean;
export const CONCENTRATION_DAMAGE = 1.2, LOSE_ON_HIT = 0.8, LOSE_ON_MISS = 0.4;
// eventos: "concentrate" {who,ability,chance,success}; "concentration-check" {who,hit,chance,lost}
```
Reglas: gratis; si sale, queda concentrado y el elegido hace su mejor ataque básico (`source: "interrupt"`, cuatro defensas). Concentrado: daño recibido de un ataque ×1,2 (antes del único redondeo; no el sangrado) y un chequeo por ataque recibido (80 % si le pega, aunque el daño sea 0 por bloqueo; 40 % si no). Termina al usar una habilidad que la pide. Una habilidad con `concentration` solo es usable concentrado. Sin concentrados no se consume azar nuevo.

- [ ] **Step 1:** Tests: fallo no interrumpe; éxito interrumpe; 8,5 × 1,2 = 10 (no 11); pérdida al 80 / 40; se limpia al disparar; snapshot intacto.
- [ ] **Step 2:** Fallan → implementar → pasan. Commit.

### Task 6: Inteligencia

**Files:** Create `rolleandou/ai-abilities.ts` (+test). Modify `ai.ts`, `fight.ts`, `odds.ts`.

**Interfaces — Produces:**
```ts
export function abilityOptions(ctx: AttackContext, self: Combatant): Scored<TurnAction>["options"];
export const choosePart: ChoosePart;
export function chooseInterrupter(ctx: AttackContext, who: Combatant): string | null;
export function chooseConcentration(ctx: AttackContext, self: Combatant): { ability: CombatAbility; scored: Scored<boolean> } | null;
// Thought suma { topic: "concentrate"; scored: Scored<boolean> } y { topic: "part"; scored: Scored<number>; labels: string[] }
```
Reglas: las opciones de habilidad se suman a las de `chooseTurn` en la misma escala (reusar `attackValue` con multiplicador y crítico; mejora = ganancia esperada durante sus turnos, 0 si ya está activa; restar un costo proporcional al maná gastado sobre el máximo). Parte: comparar cuánto baja el daño que el objetivo hace, su probabilidad de defender y el sangrado esperado. Concentrarse solo si `P(éxito) × (mejor puntaje con la habilidad − mejor sin ella) > riesgo de la interrupción`. Estimaciones marcadas «≈». Flujo del turno en `fight.ts`: efectos → concentración → elegir y actuar.

- [ ] **Step 1:** Tests: V del objetivo `1d40`, DMG `1d4` → Pierna; V `1d6`, DMG `1d30` → Brazo; no ofrece lo impagable; no repite una mejora activa; con una amenaza que lo mata no se concentra; el caso Ogro y Lyra de `ai.test.ts` sigue igual; 100 semillas con ejemplos terminan sin excepción y sin `NaN`.
- [ ] **Step 2:** Fallan → implementar y ajustar pesos → pasan; `pnpm.cmd test:coverage` ≥ 95 % en el motor. Commit.

### Task 7: Registro

**Files:** Modify `src/lib/combat/log-text.ts` (+test), `src/i18n/es.ts`, `src/components/combat/{log-view,run-view}.tsx` si filtran por tipo.

- [ ] **Step 1:** Tests: una línea para cada evento nuevo, p. ej. «Lyra usa Disparo certero contra Ogro (−0 Maná, queda 20)», «50 % de debuff: sale. Lyra apunta a: Pierna», «Ogro: Pierna (V −4) hasta que lo curen», «Ogro sangra: 3 (HP 20 → 17)»; `fightSummary` agrega «con: Pierna, Torso» a quien termina con efectos.
- [ ] **Step 2:** Fallan → implementar (los `Record` tipados obligan a cubrir causas y fuentes nuevas) → pasan. Commit.

### Task 8: Base de datos

**Files:** Create `supabase/migrations/20261129120000_combat_abilities.sql`, `supabase/tests/combat_abilities.test.sql`. Regenerar `src/lib/database.types.ts`.

**Interfaces — Produces:** columnas `sheet_abilities.combat`, `world_abilities.combat` con check `combat_ability_is_valid(jsonb)` (nulo, u objeto con `type` en `attack`/`buff`, texto ≤ 8000); `set_sheet_ability_combat(p_id uuid, p_combat jsonb)` con los mismos permisos que `update_sheet_ability` (`sheet_ability_lock`, `sheet_ability_assert_live`); `set_world_ability_combat(p_id uuid, p_combat jsonb)` solo GM (`catalog_assert_gm`). `sheet_ability_json` (no para compañeros) y `get_world_abilities` suman `'combat'`.

Redefinir, **desde su última definición**, agregando `combat`: `take_world_ability`, `save_sheet_ability_to_catalog`, `build_participation_sheet` y la función de copia de ficha de `20261116140000_mini_sheet_functions.sql` (la que usan copiar e invocar). Verificar con `grep` que ningún otro `insert into public.sheet_abilities` o `world_abilities` copie habilidades.

- [ ] **Step 1:** pgTAP: GM y dueño guardan; compañero y ajeno `42501`; jugador no toca el catálogo; forma inválida `23514` o `22023`; compañero no recibe `combat`; las cuatro copias lo conservan; borrar (`null`) funciona.
- [ ] **Step 2:** `pnpm.cmd db:reset; pnpm.cmd db:test` falla → escribir la migración → pasa todo. Commit.

### Task 9: Servidor y foto del combatiente

**Files:** Modify `src/lib/sheets/abilities.ts` (`combat: unknown` en `SheetAbility`), `src/lib/combat/from-sheet.ts` (+test), `src/server/actions/{combat,abilities}.ts` (+test), `src/server/queries/combat.ts` (+test).

**Interfaces — Produces:**
```ts
export function combatAbilities(list: { id; name; combat: unknown; costs: AbilityCost[]; usesCurrent?: number | null }[], manaKey: string): { abilities: CombatAbility[]; warnings: string[] };
// loadCombatant devuelve además warnings: string[]
export async function getCatalogCombatAbilities(worldId: string): Promise<{ abilities: CombatAbility[]; warnings: string[] }>;
export async function setAbilityCombat(raw: { worldSlug; source: "sheet" | "catalog"; id; combat: AbilityCombat | null }): Promise<AbilityOutcome>;
export async function addExampleAbilities(raw: { worldSlug }): Promise<{ ok: true; added: number } | { ok: false; error: string }>;
```
`manaCost` = costos de recurso con la clave del mapa; otros costos y `combat` inválido generan aviso. `addExampleAbilities`: GM, mundo Rolleandou, sin «Ver como…»; crea privadas con `create_world_ability`, el costo con `update_world_ability`, y `set_world_ability_combat`; salta nombres existentes.

- [ ] **Step 1:** Tests con mocks: costos e ignorados, usos, jugador, «Ver como…», sin sistema, segunda llamada agrega 0.
- [ ] **Step 2:** Fallan → implementar → pasan. Commit.

### Task 10: Formulario «En combate»

**Files:** Create `src/components/character-sheet/abilities/combat-form.tsx` (+test), `combat-form-state.ts` (+test). Modify `ability-panel.tsx`, `sheet-screen.tsx`, `catalog/catalog-abilities.tsx`, `catalog-screen.tsx`, las dos `page.tsx`, `es.ts`.

**Interfaces — Produces:** `<CombatForm value={unknown} canEdit onSave={(c: AbilityCombat | null) => Promise<AbilityOutcome>} />`; estado y conversiones puras en `combat-form-state.ts` (`toDraft`, `fromDraft(draft): { ok: true; combat } | { ok: false; errors: string[] }`).

Aparece solo con sistema Rolleandou, en ficha, mini-ficha y catálogo, plegado; sigue el boceto de la spec. Se guarda con un botón propio (no a cada tecla). Un `combat` inválido muestra aviso y permite rehacerlo.

- [ ] **Step 1:** Tests: ida y vuelta `toDraft`/`fromDraft` de los dos ejemplos; errores en español por fórmula mala o probabilidad fuera de rango; render sin permiso no tiene controles editables.
- [ ] **Step 2:** Fallan → implementar → pasan; revisar a mano en el panel del navegador, escritorio y móvil, con captura. Commit.

### Task 11: Armado y botón de ejemplos

**Files:** Modify `setup-state.ts`, `combatant-editor.tsx`, `simulator.tsx`, `setup-view.tsx`, `simulador/page.tsx`, `catalog-abilities.tsx` (+tests), `es.ts`.

**Interfaces — Produces:** `toggleAbility(c, abilityId): Combatant`; `addAbility(c, ability: CombatAbility): Combatant` (sin duplicar por id); `removeAbility(c, abilityId): Combatant`.

El editor lista las habilidades con casilla, maná y usos editables, y «Sumar del catálogo» (también para enemigos rápidos). Los avisos de carga se muestran en el armado. En el catálogo, botón «Agregar habilidades de ejemplo» (solo GM y Rolleandou) con resultado «Se agregaron N».

- [ ] **Step 1:** Tests de las funciones puras y del render (botón ausente para jugador o sin sistema).
- [ ] **Step 2:** Fallan → implementar → pasan. Commit.

### Task 12: Punta a punta y documentación

**Files:** Modify `e2e/combat.spec.ts`, `docs/guias/SC-simulador-combate.md` (sección parte 2a con «Qué probar»), `docs/ROADMAP.md`, `docs/DATA_MODEL.md`, `docs/PERMISSIONS.md`, `docs/QUESTIONS.md` (Z-32 confirmada; llamadas de este plan como Z nuevas).

- [ ] **Step 1:** e2e: GM activa Rolleandou, agrega los ejemplos, arma Lyra (suma las dos desde el catálogo, con maná 30) contra un enemigo rápido, corre la pelea y el registro contiene «Batido de velocidad» o «Disparo certero» o «concentra»; vida, maná y Registro de tiradas de Lyra sin cambios; Ana no ve el botón de ejemplos. Las aserciones no dependen del azar.
- [ ] **Step 2:** `pnpm.cmd format:check; pnpm.cmd lint; pnpm.cmd typecheck; pnpm.cmd test; pnpm.cmd db:test; pnpm.cmd build; pnpm.cmd e2e e2e/combat.spec.ts` (usar los scripts de `package.json`). Todo verde.
- [ ] **Step 3:** Revisión final de la rama. PR, CI verde (el e2e tarda ~35 min), respaldo, `supabase db push --dry-run`, `supabase db push`, mergear, verificar el despliegue de Vercel.
