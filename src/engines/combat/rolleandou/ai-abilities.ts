import type { Rng } from "../../dice/roll-die";
import { evaluate } from "../../formula/evaluate";
import { parseFormula } from "../../formula/parse";
import type { CombatAbility, CombatStatMod, EffectBody, EffectRoll } from "../ability";
import { compare, defenseOutlook, expected } from "../odds";
import { createRng } from "../rng";
import { distOf } from "../stats";
import {
  ATTACK_STATS,
  type BasicAttackKind,
  type Combatant,
  type StatAdjust,
  type StatKey,
} from "../types";
import { readyNow, targetsOf, usableAbilities } from "./abilities";
import {
  attackValue,
  availableAttacks,
  chooseTurn,
  DAMAGE_WEIGHT,
  defenseCost,
  fmt,
  type FightView,
  hpFraction,
  isAlive,
  KO_PENALTY,
  PERSONALITY,
  pickBest,
  type Scored,
  type TurnAction,
} from "./ai";
import { activeCombatants, type AttackContext, bestAttack } from "./attack";
import { LOSE_ON_HIT, LOSE_ON_MISS, CONCENTRATION_DAMAGE } from "./concentration";
import { CRIT_BASE } from "./defenses";
import type { ChoosePart } from "./effects";

// La inteligencia de las habilidades: las suma a las opciones del turno (misma escala de puntajes que
// los ataques básicos), elige la parte del cuerpo, decide si se concentra y quién da el ataque libre.
// Todo lo que estima lleva «≈». Usa su propio azar (semilla fija): nunca gasta el de la pelea.

/** Turnos que se cuentan para un efecto sin fin (las peleas son cortas) y tope para los que duran más. */
const HORIZON = 3;
const MAX_HORIZON = 4;
/** Qué parte de los golpes de un enemigo suponemos que entra cuando medimos cuánto daño nos baja. */
const THREAT_HIT = 0.5;
/** Puntos que cuesta gastar todo el maná (el maná no sirve de nada al terminar la pelea: pesa poco). */
const MANA_WEIGHT = 1;

const fin = (n: number): number => (Number.isFinite(n) ? n : 0);
const withoutApprox = (note: string): string => note.replace(/^≈ /, "");

/** Calcula una fórmula sin tirar dados (promedio) y sin gastar el azar; una variable ausente o un error valen 0. */
function staticValue(formula: string, vars: Record<string, number>): number {
  const parsed = parseFormula(formula, { dice: true });
  if (!parsed.ok) return 0;
  const result = evaluate(parsed.value, {
    variable: (name) => vars[name] ?? 0,
    dice: (term) => (term.count * (term.sides + 1)) / 2,
  });
  return result.ok && typeof result.value === "number" ? fin(result.value) : 0;
}

/** El combatiente con los cambios de unos modificadores sumados a los que ya tenía. */
function withMods(c: Combatant, mods: CombatStatMod[], source: Combatant): Combatant {
  const merged: Partial<Record<StatKey, StatAdjust>> = {};
  for (const [stat, adjust] of Object.entries(c.mods ?? {}))
    merged[stat as StatKey] = { ...(adjust as StatAdjust) };
  for (const m of mods) {
    const adjust = (merged[m.stat] ??= {
      rollFlat: 0,
      rollPct: 0,
      maxFlat: 0,
      maxPct: 0,
      bothFlat: 0,
      bothPct: 0,
    });
    const field = `${m.appliesTo}${m.op === "flat" ? "Flat" : "Pct"}` as keyof StatAdjust;
    adjust[field] += staticValue(m.value, source.vars);
  }
  return { ...c, mods: merged };
}

/** Daño esperado de su mejor ataque básico (sin mirar la defensa). */
function meanDamage(c: Combatant, rng: Rng): number {
  return availableAttacks(c).reduce(
    (best, kind) =>
      Math.max(
        best,
        expected(distOf(c, ATTACK_STATS[kind].damage, rng), (v) => v),
      ),
    0,
  );
}

/** Lo que `att` le saca a `def` por golpe: su daño por la probabilidad de que `def` no esquive (≈). */
function dealtPerTurn(att: Combatant, def: Combatant, rng: Rng): number {
  const vDef = distOf(def, "v", rng);
  const best = availableAttacks(att).reduce((acc, kind) => {
    const { speed, damage } = ATTACK_STATS[kind];
    const lands = 1 - compare(vDef, distOf(att, speed, rng)).win;
    return Math.max(acc, expected(distOf(att, damage, rng), (v) => v) * lands);
  }, 0);
  return Math.min(def.hp, best);
}

type Body = Pick<EffectBody, "modifiers" | "damagePerTurn">;

/**
 * Compara cómo va el duelo entre un combatiente nuestro (`mine`) y un enemigo (`foe`) antes y después de
 * un efecto: cuánto más le sacamos (por su probabilidad de defender) menos cuánto más daño hace
 * (por su vida). Devuelve el valor de un cuerpo de efecto, en puntos de la misma escala que los ataques.
 */
function evaluatorFor(mine: Combatant, foe: Combatant, rng: Rng) {
  const edgeOf = (m: Combatant, f: Combatant): number =>
    dealtPerTurn(m, f, rng) / Math.max(1, f.hpMax) -
    (meanDamage(f, rng) * THREAT_HIT) / Math.max(1, m.hpMax);
  const edge0 = edgeOf(mine, foe);

  /** El valor de un cuerpo de efecto que cae sobre `holder` (el enemigo o uno nuestro) y lo usó `source`. */
  const bodyValue = (holder: "foe" | "mine", body: Body, source: Combatant): number => {
    const groups = new Map<number, CombatStatMod[]>();
    for (const m of body.modifiers) {
      const turns = m.turns === null ? HORIZON : Math.min(MAX_HORIZON, Math.max(1, m.turns));
      groups.set(turns, [...(groups.get(turns) ?? []), m]);
    }
    let total = 0;
    for (const [turns, mods] of groups) {
      const after =
        holder === "foe"
          ? edgeOf(mine, withMods(foe, mods, source))
          : edgeOf(withMods(mine, mods, source), foe);
      total += DAMAGE_WEIGHT * (after - edge0) * turns;
    }
    if (holder === "foe" && body.damagePerTurn !== null) {
      const bleed = Math.max(0, staticValue(body.damagePerTurn, source.vars));
      total += (DAMAGE_WEIGHT * Math.min(foe.hp, bleed * HORIZON)) / Math.max(1, foe.hpMax);
    }
    return fin(total);
  };

  /** El valor de cada opción de una tirada: su cuerpo más lo que valen sus tiradas encadenadas. */
  const optionValues = (roll: EffectRoll, source: Combatant): number[] =>
    roll.options.map(
      (o) => bodyValue("foe", o, source) + o.then.reduce((sum, r) => sum + rollValue(r, source), 0),
    );

  /** El valor de una tirada de efecto: su probabilidad por el valor de la opción (la mejor o la media). */
  const rollValue = (roll: EffectRoll, source: Combatant): number => {
    if (roll.options.length === 0) return 0;
    const values = optionValues(roll, source);
    const pick =
      roll.pick === "attacker"
        ? Math.max(...values)
        : values.reduce((s, v) => s + v, 0) / values.length;
    return fin((roll.chance / 100) * pick);
  };

  return { bodyValue, rollValue, optionValues };
}

// ---------------------------------------------------------------------------------------------
// La parte del cuerpo

export type PartScored = Scored<number> & { labels: string[] };

/** Puntúa cada opción de una tirada «la elige quien ataca»: cuánto baja el daño que hace, su defensa y el sangrado. */
export function scoreParts(roll: EffectRoll, attacker: Combatant, target: Combatant): PartScored {
  const ev = evaluatorFor(attacker, target, createRng(0));
  const values = ev.optionValues(roll, attacker);
  const options = values.map((score, index) => ({
    option: index,
    score: fin(score),
    note: `≈ ventaja ~${fmt(score)} contra ${target.name}`,
  }));
  const choice = options.length > 0 ? pickBest(options) : 0;
  return { choice, options, labels: roll.options.map((o) => o.label) };
}

export const choosePart: ChoosePart = (roll, attacker, target) =>
  scoreParts(roll, attacker, target).choice;

// ---------------------------------------------------------------------------------------------
// Opciones de habilidad en el turno

const manaPenalty = (self: Combatant, ability: CombatAbility): number =>
  self.manaMax > 0 ? MANA_WEIGHT * Math.min(1, ability.manaCost / self.manaMax) : 0;

/** ¿Ya tiene el efecto de esta habilidad (una mejora que no hace falta repetir)? */
function hasActiveBuff(ctx: AttackContext, target: Combatant, ability: CombatAbility): boolean {
  return (ctx.effects[target.id] ?? []).some(
    (e) => e.key === ability.id || e.key.startsWith(`${ability.id}@`),
  );
}

type AbilityOption = Scored<TurnAction>["options"][number];

/** Las opciones de una habilidad, una por objetivo, sin mirar si ya se puede usar (la concentración se ve aparte). */
function optionsFor(
  ctx: AttackContext,
  self: Combatant,
  ability: CombatAbility,
  view: FightView,
  rng: Rng,
): AbilityOption[] {
  const { combat } = ability;
  const penalty = manaPenalty(self, ability);
  const targets = targetsOf(ctx, self, ability);

  if (combat.type === "attack") {
    const mult = Math.max(0, staticValue(combat.damageMult, self.vars));
    const pCrit = Math.min(1, CRIT_BASE + combat.critBonus / 100);
    const scale = (mult * (1 + pCrit)) / (1 + CRIT_BASE);
    return targets.map((target) => {
      const v = attackValue(self, target, combat.attack, view, rng, scale);
      const ev = evaluatorFor(self, target, rng);
      const effects = v.hit * combat.onHit.reduce((sum, r) => sum + ev.rollValue(r, self), 0);
      const estimate = !v.exact || combat.onHit.length > 0;
      const bonus = combat.onHit.length > 0 ? `, efectos ≈ ${fmt(effects)}` : "";
      return {
        option: { kind: "ability", abilityId: ability.id, target: target.id },
        score: fin(v.score + effects - penalty),
        note: `${estimate ? "≈ " : ""}${ability.name}: ${withoutApprox(v.note)}${bonus}`,
      };
    });
  }

  // Una mejora: se mide contra el enemigo más peligroso; si ya está activa en el objetivo no se ofrece
  const enemies = view.combatants.filter((c) => c.side !== self.side && isAlive(c));
  const primary = enemies.reduce<Combatant | null>(
    (best, e) => (best === null || meanDamage(e, rng) > meanDamage(best, rng) ? e : best),
    null,
  );
  if (primary === null) return [];
  return targets
    .filter((target) => !hasActiveBuff(ctx, target, ability))
    .map((target) => {
      const gain = evaluatorFor(target, primary, rng).bodyValue(
        "mine",
        { modifiers: combat.modifiers, damagePerTurn: null },
        self,
      );
      return {
        option: { kind: "ability", abilityId: ability.id, target: target.id },
        score: fin(gain - penalty),
        note: `≈ ${ability.name}: mejora a ${target.name} ~${fmt(gain)} mientras dure`,
      };
    });
}

const viewOf = (ctx: AttackContext): FightView => ({
  combatants: activeCombatants(ctx),
  round: ctx.round,
});

/** Las opciones de habilidad para este turno: prendidas, pagables, listas ya y con a quién apuntar. */
export function abilityOptions(ctx: AttackContext, self: Combatant): Scored<TurnAction>["options"] {
  const ready = usableAbilities(ctx, self).filter((a) => readyNow(ctx, self, a));
  if (ready.length === 0) return [];
  const view = viewOf(ctx);
  const rng = createRng(0);
  return ready.flatMap((a) => optionsFor(ctx, self, a, view, rng));
}

/** La decisión del turno: las opciones de `chooseTurn` más las de las habilidades, en la misma lista. */
export function chooseAction(ctx: AttackContext, self: Combatant): Scored<TurnAction> {
  const base = chooseTurn(self, viewOf(ctx), ctx.rng);
  const extra = abilityOptions(ctx, self);
  if (extra.length === 0) return base;
  const options = [...base.options, ...extra];
  return { choice: pickBest(options), options };
}

// ---------------------------------------------------------------------------------------------
// Concentración y ataque libre

type Interrupter = { enemy: Combatant; kind: BasicAttackKind; score: number };

/** Los enemigos que pueden dar el ataque libre contra `who`, con lo que les conviene. */
function interrupters(ctx: AttackContext, who: Combatant, rng: Rng): Interrupter[] {
  const view = viewOf(ctx);
  const found: Interrupter[] = [];
  for (const enemy of view.combatants) {
    const kind = enemy.side === who.side ? null : bestAttack(enemy);
    if (kind !== null)
      found.push({ enemy, kind, score: attackValue(enemy, who, kind, view, rng).score });
  }
  return found;
}

/**
 * Quién da el ataque libre cuando `who` se concentra. Lo elige el bando enemigo (spec: «el enemigo que su bando
 * elija»), así que es el que más le conviene pegarle; null si nadie puede.
 */
export function chooseInterrupter(ctx: AttackContext, who: Combatant): string | null {
  const best = interrupters(ctx, who, createRng(0)).reduce<Interrupter | null>(
    (acc, i) => (acc === null || i.score > acc.score + 1e-9 ? i : acc),
    null,
  );
  return best?.enemy.id ?? null;
}

/** Lo que arriesga al concentrarse: el ataque libre (con el +20 % de daño) y la posibilidad de perder la concentración. */
function interruptionRisk(
  ctx: AttackContext,
  self: Combatant,
  rng: Rng,
): { risk: number; retain: number; note: string } {
  const who = chooseInterrupter(ctx, self);
  const enemy = who === null ? null : (ctx.combatants.find((c) => c.id === who) ?? null);
  const kind = enemy === null ? null : bestAttack(enemy);
  if (enemy === null || kind === null)
    return { risk: 0, retain: 1, note: "nadie puede interrumpir" };

  const outlooks = defenseOutlook(enemy, kind, self, rng);
  const best = outlooks.reduce((a, b) => (defenseCost(self, b) < defenseCost(self, a) ? b : a));
  const taken = best.expectedTaken * CONCENTRATION_DAMAGE;
  const worst = best.worstLikelyTaken * CONCENTRATION_DAMAGE;
  const mean = expected(distOf(enemy, ATTACK_STATS[kind].damage, rng), (v) => v);
  const pHit = mean > 0 ? Math.min(1, best.expectedTaken / mean) : 0;
  const fear = 1 + PERSONALITY[self.personality].riskAversion * (1 - hpFraction(self));
  const dies = worst >= self.hp;
  const risk = fin(
    (DAMAGE_WEIGHT * taken * fear) / Math.max(1, self.hpMax) + (dies ? KO_PENALTY : 0),
  );
  const retain = 1 - (LOSE_ON_HIT * pHit + LOSE_ON_MISS * (1 - pHit));
  return {
    risk,
    retain,
    note: `${enemy.name} le pegaría ~${fmt(taken)}${dies ? " y puede dejarlo fuera" : ""}`,
  };
}

/**
 * ¿Se concentra para usar una habilidad que lo pide? Solo si P(éxito) × (mejor puntaje con la habilidad
 * − mejor sin ella) supera el riesgo de la interrupción. Null si ya está concentrado o no tiene con qué.
 */
export function chooseConcentration(
  ctx: AttackContext,
  self: Combatant,
): { ability: CombatAbility; scored: Scored<boolean> } | null {
  if (ctx.concentrating[self.id]) return null;
  const candidates = usableAbilities(ctx, self).filter((a) => a.combat.concentration);
  if (candidates.length === 0) return null;

  const rng = createRng(0);
  const view = viewOf(ctx);
  const without = Math.max(
    0,
    ...chooseTurn(self, view, rng).options.map((o) => o.score),
    ...abilityOptions(ctx, self).map((o) => o.score),
  );
  const { risk, retain, note: riskNote } = interruptionRisk(ctx, self, rng);

  let best: { ability: CombatAbility; scored: Scored<boolean>; net: number } | null = null;
  for (const ability of candidates) {
    const scores = optionsFor(ctx, self, ability, view, rng).map((o) => o.score);
    if (scores.length === 0) continue;
    const chance = (ability.combat.concentration as { chance: number }).chance / 100;
    // El ataque libre solo ocurre si la concentración sale: el riesgo también pesa por su probabilidad
    const gain = chance * retain * Math.max(0, Math.max(...scores) - without);
    const net = fin(chance * (retain * Math.max(0, Math.max(...scores) - without) - risk));
    if (best !== null && net <= best.net) continue;
    const scored: Scored<boolean> = {
      options: [
        { option: false, score: 0, note: "usa lo mejor que tiene sin concentrarse" },
        {
          option: true,
          score: net,
          note: `≈ ${ability.name}: ${Math.round(chance * 100)} % de salir, gana ~${fmt(gain)} contra un riesgo de ~${fmt(chance * risk)} (${riskNote})`,
        },
      ],
      choice: false,
    };
    scored.choice = pickBest(scored.options);
    best = { ability, scored, net };
  }
  return best === null ? null : { ability: best.ability, scored: best.scored };
}
