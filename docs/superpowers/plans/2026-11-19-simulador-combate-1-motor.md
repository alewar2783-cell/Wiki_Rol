# Simulador de combates 1 — Motor y pelea única: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un simulador de combates de Rolleandou solo para el GM: arma bandos con fichas, mini-fichas, modelos y enemigos
rápidos, y resuelve una pelea (de una vez o paso a paso) con una inteligencia por puntajes y un registro completo en texto.
Sin habilidades (parte 2), sin muchas peleas (parte 3) y sin guardar (parte 4).

**Architecture:** Un motor puro en `src/engines/combat/` (como los de dados y fórmulas: sin React ni Supabase, azar
inyectado) que recibe combatientes ya armados y devuelve **eventos**. Las reglas de Rolleandou viven en
`src/engines/combat/rolleandou/` detrás de una interfaz `CombatSystem`. El texto del registro sale de los eventos en
`src/lib/combat/`. La ficha se convierte en combatiente en el servidor (con sus efectos ya aplicados) y la pelea corre en el
navegador. El mundo guarda su sistema de combate y qué campo es cada stat en dos columnas nuevas de `worlds`.

**Tech Stack:** Next.js 16 (Cache Components, server actions), Supabase (migración + pgTAP), Zod, Vitest (cobertura ≥ 95 % en
`src/engines/**`), Testing Library, Playwright, pnpm (`pnpm.cmd` en Windows).

**Spec:** `docs/superpowers/specs/2026-11-19-simulador-combate-design.md` (leer entero antes de empezar: las reglas de combate
están ahí con todos sus casos).

**Antes de escribir código de Next:** leer en `node_modules/next/dist/docs/01-app/` lo de páginas dinámicas y server actions
(AGENTS.md). Seguir el patrón de `src/app/w/[worldSlug]/fichas/page.tsx` (Suspense + contenido async, `notFound()` si no es GM).

## Global Constraints

- **Redondeo al más cercano, el 0,5 sube** (`roundHalfUp`), y **una sola vez**, al final de cada daño. El daño nunca baja de 0.
- **Crítico:** 1 % base en todo ataque (también improvisados, contraataques y ataques extra); daño ×2 **antes** de la defensa.
- **Reacción** = 2 × el máximo posible de la notación de V del defensor; «supera» es estrictamente mayor.
- Bloquear: gana → 0; pierde → `0,85 × (DE − DJ)`; empate → `0,15 × DE`. Bloqueo débil: DJ a la mitad (sin redondear antes).
- Desviar parcial: `|diferencia| / tirada mayor de esa stat × daño del que golpea`, tope el daño entero.
- Contraatacar primero si `V_contraataque ≥ 1,7 × V_ataque`.
- Límites: **6 bandos**, **24 combatientes**, **200 rondas** (fin «tope de rondas»), **20 vueltas** de loop en Desviar, **3**
  niveles de reacciones encadenadas (`MAX_REACTION_DEPTH`; al llegar, el ataque entra sin defensa).
- Una acción por turno (atacar, huir o rendirse). Interponerse, improvisados, contraataques y ataques extra no gastan turno.
- **El simulador nunca escribe en la base**: ni fichas, ni recursos, ni `roll_log`.
- Solo el GM: la pantalla, el menú y las acciones devuelven 404 / error a un jugador. Con `combat_system = 'none'` el
  simulador no aparece.
- Textos en `src/i18n/es.ts` (bloque `combat`), en el español de la app. Zod valida todo lo que entra a una acción.
- Nunca commitear `supabase/config.toml` ni `.claude/launch.json`. `git add` siempre por archivo.
- Antes de cada commit: `pnpm.cmd format:check` además de `pnpm.cmd check`.

## Review Focus

Casos que la spec implica y que nadie probaría si no se piden (cada uno tiene su prueba en la tarea indicada):

1. **Combatiente con stats vacías** (una mini-ficha sin DMG.D, una ficha D&D sin V): no rompe; una stat vacía tira 0, los
   ataques básicos sin su dado no se ofrecen, y el armado avisa. → Tareas 5 y 8.
2. **Notación con variables** (`1d20 + @mod_destreza` en un campo dado): se tira con las variables de la ficha copiadas al
   combatiente. → Tareas 1 y 8.
3. **Combatiente que empieza con 0 HP o menos:** entra ya «fuera de combate» y no actúa. → Tarea 5.
4. **Nadie puede atacar** (todos sin ataques básicos): la pelea termina por tope de rondas, no se cuelga. → Tarea 5.
5. **Dados enormes** (`100d1000`) en las probabilidades: la inteligencia no se congela (estima con muestras). → Tarea 3.

---

### Task 1: Dados, azar con semilla y redondeo del motor

**Files:**

- Create: `src/engines/combat/dice.ts`, `src/engines/combat/rng.ts`
- Test: `src/engines/combat/dice.test.ts`, `src/engines/combat/rng.test.ts`

**Interfaces:**

- Consumes: `rollFormula`, `describeTerms` de `src/engines/dice/roll.ts`; `Rng` de `src/engines/dice/roll-die.ts`;
  `parseFormula`, `diceTermsOf` de `src/engines/formula/parse.ts`.
- Produces:
  - `createRng(seed: number): Rng` (mulberry32 o similar, determinista).
  - `roundHalfUp(value: number): number`.
  - `type StatRoll = { notation: string; total: number; detail: string }` (`detail` = `describeTerms`).
  - `rollStat(notation: string, vars: Record<string, number>, rng: Rng): StatRoll` — notación vacía o inválida → total 0,
    detail `"—"`.
  - `diceMax(notation: string, vars: Record<string, number>): number` — el resultado más alto posible (vacía → 0).
  - `chance(probability: number, rng: Rng): boolean`.

- [ ] **Step 1: Write the failing tests**

```ts
expect(roundHalfUp(8.5)).toBe(9); expect(roundHalfUp(3.33)).toBe(3); expect(roundHalfUp(2.25)).toBe(2);
expect(diceMax("1d20", {})).toBe(20); expect(diceMax("1d20 + 3", {})).toBe(23);
expect(diceMax("4d6kh3", {})).toBe(18); expect(diceMax("2d20kl1", {})).toBe(20);
expect(diceMax("1d20 + @mod", { mod: 2 })).toBe(22); expect(diceMax("", {})).toBe(0);
// misma semilla, mismas tiradas; distinta semilla, distinta secuencia
expect(rollStat("3d6", {}, createRng(7))).toEqual(rollStat("3d6", {}, createRng(7)));
expect(rollStat("", {}, createRng(1))).toEqual({ notation: "", total: 0, detail: "—" });
expect(rollStat("1d6 + @mod", { mod: 4 }, createRng(1)).total).toBeGreaterThanOrEqual(5);
```

- [ ] **Step 2: Run** `pnpm.cmd vitest run src/engines/combat` → FAIL (módulos inexistentes).
- [ ] **Step 3: Implement** — `diceMax` evalúa la fórmula con `evaluate` reemplazando cada término de dados por su máximo
  (`(keep?.count ?? count) × sides`).
- [ ] **Step 4: Run** `pnpm.cmd vitest run src/engines/combat` → PASS.
- [ ] **Step 5: Commit** `feat(combat): dados, azar con semilla y redondeo del motor`

### Task 2: Reglas de una defensa (Rolleandou), como funciones puras

**Files:**

- Create: `src/engines/combat/types.ts`, `src/engines/combat/rolleandou/defenses.ts`
- Test: `src/engines/combat/rolleandou/defenses.test.ts`

**Interfaces:**

- Produces en `types.ts`:
  - `type StatKey = "v" | "precision" | "f" | "dmg" | "dmgD" | "dmgM"`
  - `type BasicAttackKind = "melee" | "unarmed" | "ranged" | "magic"`
  - `type Personality = "cautious" | "balanced" | "reckless" | "berserker"`
  - `type Defense = "dodge" | "block" | "deflect" | "counter"` y `ALL_DEFENSES: Defense[]` (las cuatro, en ese orden)
  - `type Combatant = { id: string; name: string; side: number; stats: Record<StatKey, string>; vars: Record<string, number>; hp: number; hpMax: number; mana: number; manaMax: number; attacks: BasicAttackKind[]; personality: Personality; farOrReady: boolean; canSurrender: boolean }`
  - `ATTACK_STATS: Record<BasicAttackKind, { speed: StatKey; damage: StatKey }>` = melee {v, dmg}, unarmed {v, f}, ranged
    {precision, dmgD}, magic {v, dmgM}.
  - `defenseDamageStat(c: Combatant): StatKey` → `"dmg"` si `attacks` incluye `"melee"`, si no `"f"`.
- Produces en `defenses.ts` (todo con números ya tirados; el crítico ya aplicado a `dAtk`):
  - `exceedsReaction(attackSpeed: number, defenderVMax: number): boolean`
  - `dodge(vDef: number, vAtk: number): "avoided" | "hit" | "tie"`
  - `blockDamage(dDef: number, dAtk: number): number` (ya redondeado)
  - `type DeflectResult = { kind: "exposed" } | { kind: "avoided" } | { kind: "loop" } | { kind: "partial"; to: "defender" | "attacker"; damage: number; stat: "v" | "d" }`
  - `deflect(r: { vDef: number; dDef: number; vAtk: number; dAtk: number }): DeflectResult`
  - `counterGoesFirst(vCounter: number, vAtk: number): boolean`
  - `CRIT_BASE = 0.01`, `BLOCK_SHARE = 0.85`, `BLOCK_TIE_SHARE = 0.15`, `COUNTER_FIRST_FACTOR = 1.7`.

- [ ] **Step 1: Write the failing tests** (valores de la spec)

```ts
expect(exceedsReaction(41, 40)).toBe(true); expect(exceedsReaction(40, 40)).toBe(false);
expect(dodge(20, 15)).toBe("avoided"); expect(dodge(15, 20)).toBe("hit"); expect(dodge(18, 18)).toBe("tie");
expect(blockDamage(20, 10)).toBe(0);
expect(blockDamage(10, 20)).toBe(9);   // 0,85 × 10 = 8,5 → 9
expect(blockDamage(15, 15)).toBe(2);   // 0,15 × 15 = 2,25 → 2
expect(blockDamage(10 / 2, 20)).toBe(13); // bloqueo débil: 0,85 × 15 = 12,75 → 13
expect(deflect({ vDef: 10, dDef: 5, vAtk: 20, dAtk: 30 })).toEqual({ kind: "exposed" });
expect(deflect({ vDef: 30, dDef: 40, vAtk: 20, dAtk: 30 })).toEqual({ kind: "avoided" });
expect(deflect({ vDef: 20, dDef: 10, vAtk: 20, dAtk: 10 })).toEqual({ kind: "loop" });
expect(deflect({ vDef: 20, dDef: 10, vAtk: 30, dAtk: 10 })).toEqual({ kind: "partial", to: "defender", damage: 3, stat: "v" });
expect(deflect({ vDef: 20, dDef: 10, vAtk: 20, dAtk: 30 })).toEqual({ kind: "partial", to: "defender", damage: 20, stat: "d" });
expect(deflect({ vDef: 30, dDef: 10, vAtk: 20, dAtk: 10 })).toEqual({ kind: "partial", to: "attacker", damage: 3, stat: "v" });
// gana V y pierde daño: cuenta la que perdió (daño): 20 / 30 × 30
expect(deflect({ vDef: 30, dDef: 10, vAtk: 20, dAtk: 30 })).toEqual({ kind: "partial", to: "defender", damage: 20, stat: "d" });
expect(counterGoesFirst(17, 10)).toBe(true); expect(counterGoesFirst(16, 10)).toBe(false);
```

- [ ] **Step 2: Run** `pnpm.cmd vitest run src/engines/combat/rolleandou` → FAIL.
- [ ] **Step 3: Implement.** Regla de `deflect` para el parcial: con un empate, cuenta la stat que no empató; si el defensor la
  perdió, el daño es para él sobre `dAtk`; si la ganó, es para el atacante sobre `dDef`. Con una ganada y una perdida, cuenta
  la perdida (para el defensor). Divisor: la tirada mayor de esa stat; si las dos son 0, el parcial es 0.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(combat): reglas de las cuatro defensas de Rolleandou`

### Task 3: Probabilidades para la inteligencia

**Files:**

- Create: `src/engines/combat/odds.ts`
- Test: `src/engines/combat/odds.test.ts`

**Interfaces:**

- Consumes: Tasks 1 y 2.
- Produces:
  - `type Dist = { values: number[]; probs: number[]; exact: boolean }`
  - `distributionOf(notation: string, vars: Record<string, number>, rng: Rng): Dist` — exacta (convolución término a término;
    kh/kl por enumeración si el término tiene hasta 6 dados) mientras el soporte no pase de `MAX_EXACT_SUPPORT = 400`; si
    pasa, estimada con `SAMPLE_SIZE = 2000` tiradas (`exact: false`).
  - `compare(a: Dist, b: Dist): { win: number; tie: number; lose: number }` (a contra b).
  - `expected(dist: Dist, f: (value: number) => number): number`.
  - `type DefenseOutlook = { defense: Defense; expectedTaken: number; worstLikelyTaken: number; expectedDealt: number; exact: boolean }`
  - `defenseOutlook(attacker: Combatant, kind: BasicAttackKind, defender: Combatant, rng: Rng): DefenseOutlook[]` — una por
    defensa permitida; `worstLikelyTaken` = daño del percentil 90. Usa las funciones de la Task 2 sobre pares de valores.

- [ ] **Step 1: Write the failing tests**

```ts
const d6 = distributionOf("1d6", {}, createRng(1));
expect(d6.exact).toBe(true); expect(d6.probs.reduce((a, b) => a + b)).toBeCloseTo(1);
expect(compare(distributionOf("1d20", {}, rng), distributionOf("1d20", {}, rng)).tie).toBeCloseTo(0.05);
expect(compare(distributionOf("1d2", {}, rng), distributionOf("1", {}, rng)).win).toBeCloseTo(0.5); // solo el 2 le gana a 1
expect(distributionOf("2d6", {}, rng).values).toEqual([2,3,4,5,6,7,8,9,10,11,12]);
// Review Focus 5: dados enormes → estimada y rápida
const t0 = performance.now(); const big = distributionOf("100d1000", {}, createRng(3));
expect(big.exact).toBe(false); expect(performance.now() - t0).toBeLessThan(500);
// Lyra rápida contra un Ogro lento: esquivar casi siempre evita
const outlook = defenseOutlook(ogro, "melee", lyra, createRng(5));
expect(outlook.find((o) => o.defense === "dodge")!.expectedTaken)
  .toBeLessThan(outlook.find((o) => o.defense === "block")!.expectedTaken);
```

(`lyra`: V `1d30`, DMG `1d8`, F `1d4`, HP 20/20, ataques `["melee", "ranged"]`, Precisión `1d20`, DMG.D `1d10`;
`ogro`: V `1d10`, DMG `3d10`, F `2d8`, HP 40/40, ataques `["melee"]`. Definir los dos en
`src/engines/combat/test-fixtures.ts` para reusarlos en las Tasks 4 y 5.)

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(combat): probabilidades exactas (o estimadas) para la inteligencia`

### Task 4: La inteligencia por puntajes

**Files:**

- Create: `src/engines/combat/rolleandou/ai.ts`
- Test: `src/engines/combat/rolleandou/ai.test.ts`

**Interfaces:**

- Consumes: Tasks 1–3, `test-fixtures.ts`.
- Produces (cada decisión devuelve también sus opciones puntuadas, para el registro):
  - `type Scored<T> = { choice: T; options: { option: T; score: number; note: string }[] }`
  - `type FightView = { combatants: Combatant[]; round: number }` (lo que la inteligencia puede mirar: todo, spec).
  - `type TurnAction = { kind: "attack"; target: string; attack: BasicAttackKind } | { kind: "flee" } | { kind: "surrender" } | { kind: "wait" }`
  - `chooseTurn(self: Combatant, view: FightView, rng: Rng): Scored<TurnAction>`
  - `chooseDefense(defender: Combatant, attacker: Combatant, attack: BasicAttackKind, allowed: Defense[], rng: Rng): Scored<Defense>`
  - `chooseTieResponse(defender: Combatant, attacker: Combatant, rng: Rng): Scored<"improvised" | "weakBlock">`
  - `chooseInterposer(target: Combatant, attacker: Combatant, attack: BasicAttackKind, view: FightView, rng: Rng): Scored<string | null>`
  - `wantsToPursue(self: Combatant, fleeing: Combatant, view: FightView): boolean`
  - `wantsToContinueLoop(self: Combatant, other: Combatant): boolean`
  - `PERSONALITY: Record<Personality, { riskAversion: number; fleeBelow: number | null; surrenderBelow: number | null }>`
    (berserker: `fleeBelow` y `surrenderBelow` nulos). Pesos a criterio de quien construye (spec), ajustados con las pruebas.
- Puntaje de una defensa: `expectedTaken × (1 + riskAversion × (1 − hp/hpMax))` + castigo si `worstLikelyTaken ≥ hp`, menos
  `expectedDealt`; gana el menor costo. Puntaje de un ataque: chance de dejar al objetivo fuera de combate (pesa mucho),
  daño esperado, y el riesgo que un aliado corre en manos de ese objetivo.

- [ ] **Step 1: Write the failing tests** (el caso validado con la persona usuaria)

```ts
expect(chooseDefense(lyra, ogro, "melee", ALL_DEFENSES, rng).choice).toBe("dodge");
expect(chooseDefense({ ...lyra, hp: 6 }, ogro, "melee", ALL_DEFENSES, rng).choice).toBe("dodge");
// desprotegida: sin esquivar ni desviar, elige bloquear o contraatacar, nunca otra
expect(["block", "counter"]).toContain(chooseDefense(lyra, ogro, "melee", ["block", "counter"], rng).choice);
// El Ogro casi muerto: Lyra lo ataca para terminar
const view = { round: 3, combatants: [lyra, { ...ogro, hp: 4 }, { ...lobo, hp: 2 }] };
expect(chooseTurn(lyra, view, rng).choice).toMatchObject({ kind: "attack", target: ogro.id });
// Lyra con poca vida no se interpone contra el Ogro; un aliado tanque con la vida llena sí
expect(chooseInterposer({ ...lobo, hp: 2 }, ogro, "melee", { round: 3, combatants: [{ ...lyra, hp: 4 }, ogro, { ...lobo, hp: 2 }] }, rng).choice).toBeNull();
expect(chooseInterposer({ ...lobo, hp: 2 }, ogro, "melee", { round: 3, combatants: [tanque, ogro, { ...lobo, hp: 2 }] }, rng).choice).toBe(tanque.id);
// personalidad
expect(chooseTurn({ ...lyra, hp: 1, personality: "berserker" }, view2, rng).choice.kind).toBe("attack");
expect(chooseTurn({ ...lyra, hp: 1, personality: "cautious", canSurrender: false }, view2, rng).choice.kind).not.toBe("surrender");
// cada opción trae su puntaje para el registro
expect(chooseDefense(lyra, ogro, "melee", ALL_DEFENSES, rng).options).toHaveLength(4);
```

(Sumar a `test-fixtures.ts`: `lobo`: V `1d12`, DMG `1d6`, HP 12/12, ataques `["melee"]`, mismo bando que Lyra; `tanque`:
V `1d14`, DMG `4d10`, F `2d10`, HP 60/60, ataques `["melee"]`, mismo bando que Lyra; `view2`: Lyra contra un Ogro con la vida
llena.)

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(combat): inteligencia por puntajes con personalidad`

### Task 5: La pelea: turnos, ataques, reacciones y final (eventos)

**Files:**

- Create: `src/engines/combat/events.ts`, `src/engines/combat/system.ts`, `src/engines/combat/rolleandou/fight.ts`,
  `src/engines/combat/rolleandou/attack.ts`
- Test: `src/engines/combat/rolleandou/fight.test.ts`, `src/engines/combat/rolleandou/attack.test.ts`

**Interfaces:**

- Consumes: Tasks 1–4.
- Produces:
  - `type CombatEvent` — unión con `type` entre: `"start"` (orden de iniciativa con sus tiradas), `"initiative-reroll"`,
    `"round"`, `"turn"`, `"think"` (un `Scored` de la Task 4 con quién piensa), `"attack"` (atacante, objetivo, tipo, tirada
    de velocidad, tirada de daño, crítico), `"reaction-exceeded"`, `"interpose"` (quién, tirada, llegó o no), `"defense"`
    (defensa elegida, tiradas del defensor, resultado), `"tie-response"`, `"exposed"`, `"counter"`, `"loop-round"`,
    `"pushed"` (Empujado), `"damage"` (a quién, cuánto, de dónde, HP antes y después), `"down"` (fuera de combate), `"flee"`,
    `"pursue"`, `"surrender"`, `"end"` (`{ reason: "victory" | "everyone-down" | "round-cap"; winnerSide: number | null }`).
    Todo evento lleva `round: number`. La forma exacta de cada uno queda a criterio de quien construye (spec), siempre que
    alcance para escribir el registro de la Task 6 y para las estadísticas de la parte 3.
  - `type FightConfig = { combatants: Combatant[]; seed: number; maxRounds?: number }` (por defecto 200).
  - `type FightResult = { events: CombatEvent[]; end: Extract<CombatEvent, { type: "end" }>; rounds: number; final: Combatant[] }`
  - `interface Fight { readonly done: boolean; next(): CombatEvent[]; result(): FightResult }` — `next()` resuelve **una
    acción** (un turno completo con todas sus reacciones) y devuelve sus eventos: es lo que usa «Paso a paso». El fin de la
    pelea se comprueba después de cada acción (y después de cada daño dentro de ella: un caído no sigue reaccionando).
  - `interface CombatSystem { id: "rolleandou"; createFight(config: FightConfig): Fight }` y `runFight(system, config):
    FightResult` en `system.ts`; `rolleandou: CombatSystem` exportado desde `rolleandou/fight.ts`.
  - `validateFight(combatants: Combatant[]): string | null` — error en español si hay menos de 2 bandos, más de 6 bandos o más
    de 24 combatientes.
- `attack.ts` orquesta un ataque completo: tiradas del atacante + crítico → Reacción (con «Lejos o preparado» solo Bloquear)
  → interponerse → defensa elegida → su resolución con la Task 2 (empate en Esquivar con improvisado o bloqueo débil;
  desprotegido con ataque extra que solo admite Bloquear o Contraatacar; contraataque gratis; loop con tope de 20;
  Contraatacar con el 70 %) → daños → «fuera de combate». Las reacciones encadenadas se cortan en `MAX_REACTION_DEPTH = 3`.
  Un combatiente nunca se copia fuera del motor: el estado vive dentro de la pelea y `final` devuelve copias.

- [ ] **Step 1: Write the failing tests** — con `createRng` y semillas fijas, y con un `Rng` de secuencia fija (helper
  `sequenceRng(values: number[])` en `test-fixtures.ts`) cuando hay que forzar un caso:

```ts
// determinista
expect(runFight(rolleandou, cfg(42)).events).toEqual(runFight(rolleandou, cfg(42)).events);
// termina con un bando en pie y nadie del otro con HP > 0 que no haya huido o se haya rendido
const r = runFight(rolleandou, cfg(42)); expect(r.end.reason).toBe("victory");
// Review Focus 3: con 0 HP empieza fuera de combate y no actúa
const zero = runFight(rolleandou, { seed: 1, combatants: [lyra, { ...ogro, hp: 0 }] });
expect(zero.events.some((e) => e.type === "turn" && e.combatant === ogro.id)).toBe(false);
// Review Focus 4: nadie puede atacar → tope de rondas, sin colgarse
const idle = runFight(rolleandou, { seed: 1, maxRounds: 5, combatants: [{ ...lyra, attacks: [] }, { ...ogro, attacks: [] }] });
expect(idle.end.reason).toBe("round-cap"); expect(idle.rounds).toBe(5);
// Review Focus 1: stat vacía tira 0 y el ataque sin su dado no se ofrece
const noRange = { ...lyra, stats: { ...lyra.stats, precision: "", dmgD: "" } };
// (en ningún evento "attack" de noRange el tipo es "ranged")
// Reacción superada: sin evento "defense"; con farOrReady solo "block"
// empate de iniciativa → evento "initiative-reroll"
// desprotegido → el ataque extra solo ofrece block/counter
// loop de Desviar → como mucho 20 eventos "loop-round" seguidos
// Contraatacar con V ≥ 1,7 × V del ataque y el atacante cae → no hay "damage" del ataque original
// huir: con V mayor que el perseguidor → "flee" exitoso y sale; rendirse solo con canSurrender
expect(validateFight([lyra])).toMatch(/dos bandos/i);
```

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `pnpm.cmd test` → PASS y la cobertura de
  `src/engines/**` sigue ≥ 95 %.
- [ ] **Step 5: Commit** `feat(combat): la pelea de Rolleandou con turnos, reacciones y eventos`

### Task 6: El registro en texto

**Files:**

- Create: `src/lib/combat/log-text.ts`
- Modify: `src/i18n/es.ts` (bloque `combat.log`)
- Test: `src/lib/combat/log-text.test.ts`

**Interfaces:**

- Consumes: `CombatEvent`, `FightResult` (Task 5).
- Produces:
  - `type LogLine = { round: number; actors: string[]; depth: 0 | 1 | 2; text: string }` (`depth` sangra «piensa» y las
    reacciones bajo su ataque).
  - `logLines(events: CombatEvent[], names: Record<string, string>): LogLine[]`
  - `fightSummary(result: FightResult, names: Record<string, string>, sideNames: Record<number, string>): string[]` — quién
    ganó (o «tope de rondas» / «cayeron todos»), en cuántas rondas y con qué HP terminó cada uno.
- Formato (spec): tiradas con desglose (`3d10 [7, 2, 9] = 18`), números con coma decimal (`effectNumberText`), puntajes con
  una cifra decimal.

- [ ] **Step 1: Write the failing tests** con eventos escritos a mano:

```ts
expect(logLines([attack], names)[0].text).toBe("Ogro ataca a Lyra cuerpo a cuerpo: V 1d10 [7] = 7 · DMG 3d10 [7, 2, 9] = 18");
expect(text(defenseDodgeAvoided)).toBe("Lyra esquiva: V 1d30 [22] = 22 contra 7 → el ataque falla");
expect(text(damage)).toBe("Lyra recibe 9 de daño (20 → 11 HP)");
expect(text(think)).toContain("puntaje 4,2");
expect(fightSummary(result, names, { 0: "Bando 1", 1: "Bando 2" })[0]).toBe("Gana Bando 1 en la ronda 4.");
```

- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(combat): registro en texto del combate`

### Task 7: Ajustes → Combate (sistema del mundo y qué campo es cada stat)

**Files:**

- Create: `supabase/migrations/20261119120000_combat_settings.sql`, `supabase/tests/combat_settings.test.sql`,
  `src/lib/combat/stat-map.ts`, `src/lib/combat/stat-map.test.ts`, `src/server/queries/combat.ts`,
  `src/server/actions/combat.ts`, `src/server/actions/combat.test.ts`, `src/components/settings/combat-settings.tsx`
- Modify: `src/app/w/[worldSlug]/ajustes/page.tsx`, `src/i18n/es.ts`, `src/lib/database.types.ts` (con `pnpm.cmd db:types`)

**Interfaces:**

- Produces:
  - SQL: `worlds.combat_system text not null default 'none' check (combat_system in ('none', 'rolleandou'))`,
    `worlds.combat_stat_map jsonb not null default '{}'` (objeto); `set_world_combat_settings(p_world_id uuid, p_system text,
    p_stat_map jsonb) returns void`, `security definer`, solo GM (`42501`), sistema o claves inválidas (`22023`). Claves
    permitidas: `v, precision, f, dmg, dmgD, dmgM, hp, mana`; valores `^[a-z0-9_]{1,40}$`. Igual que
    `set_world_ability_policy` (migración `20261115150000_ability_use_log.sql`), con `revoke`/`grant`.
  - `type CombatStatKey = StatKey | "hp" | "mana"`, `type CombatStatMap = Record<CombatStatKey, string>`
  - `ROLLEANDOU_DEFAULT_MAP: CombatStatMap` = `{ v: "velocidad", precision: "precision", f: "fuerza", dmg: "dano", dmgD:
    "dano_distancia", dmgM: "dano_magico", hp: "vida", mana: "mana" }`
  - `effectiveStatMap(saved: Partial<CombatStatMap>): CombatStatMap` (lo guardado encima del de fábrica).
  - `getWorldCombatSettings(worldId: string): Promise<{ system: "none" | "rolleandou"; statMap: CombatStatMap }>`
  - `setCombatSettings(raw: { worldSlug: string; system: "none" | "rolleandou"; statMap: Partial<CombatStatMap> }): Promise<{ ok: true } | { ok: false; error: string }>`
  - `CombatSettings` (cliente): un `select` Ninguno / Rolleandou y, con Rolleandou, los 8 campos (texto con la clave), con un
    botón Guardar. Mismo patrón que `ability-policy-setting.tsx`.

- [ ] **Step 1: Write the failing tests**
  - pgTAP: el GM guarda `rolleandou` y un mapa válido; Ana (jugadora) recibe `42501`; sistema `'dnd'` → `22023`; clave
    `'suerte'` → `22023`; valor `'Velocidad!'` → `22023`.
  - `stat-map.test.ts`: `effectiveStatMap({ v: "rapidez" }).v === "rapidez"` y `.dmg === "dano"`.
  - `combat.test.ts` (acción, con el mock de Supabase como en `abilities.test.ts`): entrada inválida → error sin llamar a la
    base; válida → llama a `set_world_combat_settings` con el id del mundo.
- [ ] **Step 2: Run** `pnpm.cmd db:reset; pnpm.cmd db:test` y `pnpm.cmd vitest run src/lib/combat src/server/actions/combat`
  → FAIL.
- [ ] **Step 3: Implement** la migración, `db:types`, query, acción, componente y la sección «Combate» en Ajustes (después de
  la de Habilidades).
- [ ] **Step 4: Run** lo mismo → PASS.
- [ ] **Step 5: Commit** `feat(combat): sistema de combate del mundo y mapa de stats en Ajustes`

### Task 8: De la ficha al combatiente

**Files:**

- Create: `src/lib/combat/from-sheet.ts`, `src/lib/combat/from-sheet.test.ts`
- Modify: `src/server/queries/combat.ts` (roster), `src/server/actions/combat.ts` (`loadCombatant`),
  `src/server/actions/combat.test.ts`

**Interfaces:**

- Consumes: `SheetView`, `sheetDiceNotations` (`src/lib/sheets/variables.ts`), `resolveSheetEffects`
  (`src/lib/sheets/effects.ts`), `getSheet`, `getSheetLockedVariables`, `getSheetEffects`, `getSheetInventory`,
  `getSheetAbilities`, `getWorldSheetList`, `getPlaythroughMinis`, `getWorldMinis`; Task 7.
- Produces:
  - `combatantFromSheet(input: { id: string; side: number; sheet: SheetView; variables: Record<string, VariableResult>; diceBonus: Record<string, number>; map: CombatStatMap }): Combatant`
    — nombre: `sheet.mini?.name ?? sheet.character.name`; stats = `sheetDiceNotations(fields, diceBonus)[map.x] ?? ""`;
    `vars` = las variables numéricas `ok` (para notaciones con `@`); HP y maná de `variables[map.hp]` y `` `${map.hp}_max` ``
    (sin valor → 0); ataques por defecto: `melee` si hay DMG, `unarmed` si hay F, `ranged` si hay Precisión y DMG.D, `magic`
    si hay DMG.M; `personality: "balanced"`, `farOrReady: false`, `canSurrender: true`.
  - `type RosterEntry = { sheetId: string; name: string; kind: "character" | "mini" | "model"; group: string }` (`group`: el
    nombre de la partida, o «Modelos»).
  - `getCombatRoster(worldId: string): Promise<RosterEntry[]>` — fichas de personaje y mini-fichas vivas por partida, y los
    modelos del catálogo.
  - `loadCombatant(raw: { worldSlug: string; sheetId: string }): Promise<{ ok: true; combatant: Omit<Combatant, "id" | "side"> } | { ok: false; error: string }>`
    — solo GM (`getWorldContext(...).myRole === "gm"`), y la ficha tiene que ser del mundo. Efectos como en
    `fichas/[sheetId]/page.tsx`, pasando también las habilidades (`{ id, isActive }`) para las pasivas. **Solo lee.**

- [ ] **Step 1: Write the failing tests**
  - `from-sheet.test.ts` con una `SheetView` armada a mano (molde Rolleandou): V `1d20` con un bono de efecto +2 →
    `stats.v === "1d20 + 2"`; `vida` 15 / `vida_max` 20 → `hp 15, hpMax 20`; sin `dano_distancia` → `stats.dmgD === ""` y
    `attacks` sin `"ranged"`; ficha D&D (sin `velocidad`) → `stats.v === ""` (Review Focus 1); un campo dado
    `1d20 + @mod_destreza` conserva la notación y `vars.mod_destreza` trae el número (Review Focus 2).
  - `combat.test.ts`: `loadCombatant` de un jugador → error; de una ficha de otro mundo → error.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(combat): convertir fichas en combatientes (con sus efectos)`

### Task 9: Pantalla Simulador: armar la pelea

**Files:**

- Create: `src/app/w/[worldSlug]/simulador/page.tsx`, `src/components/combat/simulator.tsx` (estado y conexión),
  `src/components/combat/setup-view.tsx`, `src/components/combat/combatant-editor.tsx`,
  `src/components/combat/setup-view.test.tsx`, `src/components/combat/combatant-editor.test.tsx`
- Modify: `src/components/shell/sidebar.tsx` (+ `simulatorHref`, ícono `Swords` de lucide), `src/app/w/[worldSlug]/layout.tsx`
  (pasa `simulatorHref` solo si es GM y `combat_system !== 'none'`), `src/i18n/es.ts` (`nav.simulator`, `combat.setup`)

**Interfaces:**

- Consumes: Tasks 5, 7 y 8.
- Produces:
  - Página: GM y sistema `rolleandou`, si no `notFound()`. Pasa al cliente el roster y el nombre del sistema.
  - `type SetupState = { sides: { id: string; name: string; combatants: Combatant[] }[] }` (empieza con «Bando 1» y «Bando 2»).
  - `SetupView` (sin acceso a red; recibe estado y callbacks): agregar/quitar bando (hasta 6), agregar desde el roster
    (selector agrupado por partida y «Modelos», con cantidad: «3» → «Ogro 1», «Ogro 2», «Ogro 3»), **Enemigo rápido**
    (nombre, HP, maná y los 6 dados), quitar combatiente, contador «n / 24».
  - `CombatantEditor`: lo de «¿Y si…?» sobre la copia — nombre, HP actual y máximo, maná, los 6 dados (valida con
    `parseFormula(text, { dice: true })` y muestra el error del motor), casillas de ataques básicos (deshabilitadas si falta
    su dado, con el motivo), personalidad (Cauta, Equilibrada, Temeraria, Berserker; elegir Berserker apaga «Puede
    rendirse»), «Lejos o preparado», «Puede rendirse». Una aclaración fija: «Los cambios son solo para esta simulación; la
    ficha no cambia».
  - Avisos: una stat vacía se marca «sin valor» (Review Focus 1); `validateFight` deshabilita los botones de correr con su
    mensaje.

- [ ] **Step 1: Write the failing tests** (Testing Library, como `graph-list-view.test.tsx`): agregar 3 de un modelo da tres
  combatientes numerados; el séptimo bando no se puede agregar; con un solo bando, «Pelea única» está deshabilitado y dice por
  qué; en el editor, `2d` muestra el error de fórmula; sin DMG.D, «A distancia» está deshabilitado; Berserker apaga «Puede
  rendirse».
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(combat): pantalla del simulador para armar bandos`

### Task 10: Correr: pelea única, paso a paso y el registro en pantalla

**Files:**

- Create: `src/components/combat/run-view.tsx`, `src/components/combat/log-view.tsx`,
  `src/components/combat/log-view.test.tsx`, `src/components/combat/run-view.test.tsx`
- Modify: `src/components/combat/simulator.tsx`, `src/i18n/es.ts` (`combat.run`)

**Interfaces:**

- Consumes: `rolleandou`, `runFight`, `Fight` (Task 5); `logLines`, `fightSummary` (Task 6).
- Produces:
  - **Pelea única:** corre `runFight` con una semilla nueva (`crypto.getRandomValues`) y muestra el resumen y el registro.
  - **Paso a paso:** `createFight` y botones **Siguiente** (una acción: `next()`), **Hasta el final** y **Volver a armar**;
    muestra el HP de cada combatiente al momento.
  - `LogView({ lines, names })`: líneas agrupadas bajo «Ronda N», sangradas por `depth`, con filtros por ronda y por
    combatiente (`actors`), y el texto seleccionable.
  - Volver a armar conserva el armado (las copias editadas), no recarga la página.

- [ ] **Step 1: Write the failing tests:** `LogView` filtra por combatiente y por ronda; `RunView` con una pelea de semilla fija
  muestra «Gana Bando 1» (o el bando que gane); en paso a paso, cada «Siguiente» suma líneas y al terminar se deshabilita.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(combat): pelea única, paso a paso y registro en pantalla`

### Task 11: e2e, documentación y cierre

**Files:**

- Create: `e2e/combat.spec.ts`, `docs/guias/SC-simulador-combate.md`
- Modify: `docs/ROADMAP.md`, `docs/STRUCTURE.md`, `docs/DATA_MODEL.md` (columnas de `worlds`), `docs/PERMISSIONS.md`
  (simulador solo GM)

- [ ] **Step 1: Write the e2e** (helpers de `e2e/helpers.ts`, cuentas del seed):
  - Como GM: Ajustes → Combate → Rolleandou → Guardar; aparece «Simulador» en el menú.
  - Armar: Lyra (de Los Lobos) en el bando 1 con V `1d20` y DMG `1d8` cargados en «¿Y si…?» (su ficha D&D no tiene V), un
    enemigo rápido «Bandido» en el bando 2; **Pelea única** → se ve «Gana » y líneas «Ronda 1».
  - **Las fichas no cambian:** después, la ficha de Lyra tiene la misma vida y el Registro de tiradas no tiene entradas nuevas.
  - **Paso a paso:** dos «Siguiente» muestran más líneas.
  - Como Ana: `/w/<demo>/simulador` da 404 y no hay «Simulador» en el menú.
- [ ] **Step 2: Run** `pnpm.cmd e2e e2e/combat.spec.ts` → PASS (con `pnpm.cmd db:reset` y el servidor de desarrollo).
- [ ] **Step 3: Docs:** guía SC con qué hace, decisiones, reglas (resumen y enlace a la spec), «Qué probar» paso a paso y lo
  que queda para las partes 2–4; ROADMAP y los demás docs al día.
- [ ] **Step 4: Run** `pnpm.cmd check; pnpm.cmd format:check; pnpm.cmd db:test` → todo verde.
- [ ] **Step 5: Commit** `docs(combat): guía y documentación de la parte 1 del simulador`
