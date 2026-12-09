import type { Rng } from "../../dice/roll-die";
import { compare, type DefenseOutlook, defenseOutlook, expected } from "../odds";
import { createRng } from "../rng";
import { distOf } from "../stats";
import {
  ATTACK_STATS,
  type BasicAttackKind,
  type Combatant,
  type Defense,
  defenseDamageStat,
  type Personality,
} from "../types";
import { blockDamage } from "./defenses";

// La inteligencia por puntajes: conoce los dados de todos, calcula probabilidades y puntúa cada opción.
// Cada decisión devuelve también todas sus opciones con su puntaje (más alto = mejor) y una nota corta
// en español para el registro.

export type Scored<T> = { choice: T; options: { option: T; score: number; note: string }[] };

/** Lo que la inteligencia puede mirar: todo. */
export type FightView = { combatants: Combatant[]; round: number };

export type TurnAction =
  | { kind: "attack"; target: string; attack: BasicAttackKind }
  | { kind: "ability"; abilityId: string; target: string }
  | { kind: "flee" }
  | { kind: "surrender" }
  | { kind: "wait" };

/** Cuánto le teme al riesgo y con qué fracción de vida (0 a 1) huye o se rinde; null = nunca. */
export const PERSONALITY: Record<
  Personality,
  { riskAversion: number; fleeBelow: number | null; surrenderBelow: number | null }
> = {
  cautious: { riskAversion: 2, fleeBelow: 0.3, surrenderBelow: 0.15 },
  balanced: { riskAversion: 1, fleeBelow: 0.2, surrenderBelow: 0.1 },
  reckless: { riskAversion: 0.4, fleeBelow: 0.1, surrenderBelow: null },
  berserker: { riskAversion: 0, fleeBelow: null, surrenderBelow: null },
};

/** Castigo (en puntos) por una defensa que en un mal día lo deja fuera de combate. */
export const KO_PENALTY = 25;
/** Puntos por dejar fuera de combate a un enemigo (pesa mucho). */
export const KO_WEIGHT = 12;
/** Puntos por la fracción de vida máxima del enemigo que se le saca. */
export const DAMAGE_WEIGHT = 4;
/** Cuánto pesa el riesgo propio al interponerse frente al riesgo del aliado al que cubre. */
const SELF_RISK_FACTOR = 1.25;
/** Interponerse solo si gana por al menos esto («ligeramente óptimo»). */
const INTERPOSE_MARGIN = 0.15;
/** Una estimación (≈) no se descarta, pero se toma con un poco más de cautela. */
const ESTIMATE_CAUTION = 1.05;

export const hpFraction = (c: Combatant) => (c.hpMax > 0 ? c.hp / c.hpMax : 0);
export const isAlive = (c: Combatant) => c.hp > 0;
export const pct = (fraction: number) => `${Math.round(fraction * 100)} %`;
export const fmt = (n: number) => (Math.round(n * 10) / 10).toString().replace(".", ",");

/** Los ataques básicos que el combatiente puede hacer: con velocidad y daño cargados. */
export function availableAttacks(c: Combatant): BasicAttackKind[] {
  return c.attacks.filter((kind) => {
    const { speed, damage } = ATTACK_STATS[kind];
    return c.stats[speed].trim() !== "" && c.stats[damage].trim() !== "";
  });
}

/** La opción de mayor puntaje; ante un empate, la primera. */
export function pickBest<T>(options: { option: T; score: number }[]): T {
  let best = options[0] as { option: T; score: number };
  for (const o of options) if (o.score > best.score + 1e-9) best = o;
  return best.option;
}

/** Lo que cuesta una defensa (menor = mejor): lo que se come, con el miedo de su vida, menos lo que devuelve. */
export function defenseCost(defender: Combatant, o: DefenseOutlook): number {
  const risk = PERSONALITY[defender.personality].riskAversion;
  const taken = o.expectedTaken * (1 + risk * (1 - hpFraction(defender)));
  const penalty = o.worstLikelyTaken >= defender.hp ? KO_PENALTY : 0;
  return (taken + penalty) * (o.exact ? 1 : ESTIMATE_CAUTION) - o.expectedDealt;
}

export function chooseDefense(
  defender: Combatant,
  attacker: Combatant,
  attack: BasicAttackKind,
  allowed: Defense[],
  rng: Rng,
): Scored<Defense> {
  const options = defenseOutlook(attacker, attack, defender, rng)
    .filter((o) => allowed.includes(o.defense))
    .map((o) => ({
      option: o.defense,
      score: -defenseCost(defender, o),
      note: `${o.exact ? "" : "≈ "}recibe ~${fmt(o.expectedTaken)}, devuelve ~${fmt(o.expectedDealt)}${
        o.worstLikelyTaken >= defender.hp ? ", puede caer" : ""
      }`,
    }));
  return { choice: pickBest(options), options };
}

/** El daño esperado del mejor ataque básico del combatiente (lo que devuelve un improvisado). */
function bestBasicDamage(c: Combatant, rng: Rng): number {
  return availableAttacks(c).reduce(
    (best, kind) =>
      Math.max(
        best,
        expected(distOf(c, ATTACK_STATS[kind].damage, rng), (v) => v),
      ),
    0,
  );
}

export function chooseTieResponse(
  defender: Combatant,
  attacker: Combatant,
  rng: Rng,
): Scored<"improvised" | "weakBlock"> {
  const kind = availableAttacks(attacker)[0] ?? "melee";
  const dAtk = distOf(attacker, ATTACK_STATS[kind].damage, rng);
  const dDef = distOf(defender, defenseDamageStat(defender), rng);
  const factor = 1 + PERSONALITY[defender.personality].riskAversion * (1 - hpFraction(defender));

  const fullHit = expected(dAtk, (v) => v);
  let weakTaken = 0;
  let weakWorst = 0;
  dDef.values.forEach((dd, i) =>
    dAtk.values.forEach((da, j) => {
      const taken = blockDamage(dd / 2, da);
      weakTaken += taken * (dDef.probs[i] as number) * (dAtk.probs[j] as number);
      weakWorst = Math.max(weakWorst, taken);
    }),
  );
  const dealt = bestBasicDamage(defender, rng);
  const cost = (taken: number, worst: number, back: number) =>
    taken * factor + (worst >= defender.hp ? KO_PENALTY : 0) - back;
  const options = [
    {
      option: "improvised" as const,
      score: -cost(fullHit, dAtk.values.at(-1) as number, dealt),
      note: `recibe ~${fmt(fullHit)} y devuelve ~${fmt(dealt)}`,
    },
    {
      option: "weakBlock" as const,
      score: -cost(weakTaken, weakWorst, 0),
      note: `recibe ~${fmt(weakTaken)} con la mitad de su daño`,
    },
  ];
  return { choice: pickBest(options), options };
}

/** Lo que le cuesta a `c` recibir un daño: crece con lo que pierde de su vida y si puede caer. */
function harm(c: Combatant, taken: number, worst: number): number {
  const risk = PERSONALITY[c.personality].riskAversion;
  const base = Math.min(1, taken / Math.max(1, c.hp)) * (1 + risk * (1 - hpFraction(c)));
  return base + (worst >= c.hp ? KO_PENALTY / 10 : 0);
}

/** El menor costo que `c` logra al recibir el ataque con alguna de las defensas permitidas. */
function bestHarm(
  c: Combatant,
  attacker: Combatant,
  attack: BasicAttackKind,
  allowed: Defense[],
  rng: Rng,
): { harm: number; taken: number } {
  return defenseOutlook(attacker, attack, c, rng)
    .filter((o) => allowed.includes(o.defense))
    .reduce(
      (best, o) => {
        const h =
          harm(c, o.expectedTaken, o.worstLikelyTaken) - o.expectedDealt / Math.max(1, c.hpMax);
        return h < best.harm ? { harm: h, taken: o.expectedTaken } : best;
      },
      { harm: Infinity, taken: 0 },
    );
}

export function chooseInterposer(
  target: Combatant,
  attacker: Combatant,
  attack: BasicAttackKind,
  view: FightView,
  rng: Rng,
): Scored<string | null> {
  const targetHarm = bestHarm(
    target,
    attacker,
    attack,
    ["dodge", "block", "deflect", "counter"],
    rng,
  ).harm;
  const speed = distOf(attacker, ATTACK_STATS[attack].speed, rng);
  const options: Scored<string | null>["options"] = [
    { option: null, score: 0, note: "nadie se interpone" },
  ];
  for (const c of view.combatants) {
    if (c.id === target.id || c.side !== target.side || !isAlive(c) || !c.stats.v.trim()) continue;
    const reach = compare(distOf(c, "v", rng), speed).win;
    // Interponiéndose no puede esquivar: está cubriendo a otro
    const own = bestHarm(c, attacker, attack, ["block", "deflect", "counter"], rng);
    options.push({
      option: c.id,
      score: reach * (targetHarm - SELF_RISK_FACTOR * own.harm) - INTERPOSE_MARGIN,
      note: `llega ${pct(reach)}, ${c.name} recibiría ~${fmt(own.taken)} (HP ${c.hp})`,
    });
  }
  return { choice: pickBest(options), options };
}

/**
 * Qué tan bueno es un ataque contra un objetivo que se defiende como mejor le conviene.
 * `scale` multiplica el daño (habilidades: multiplicador y crítico); distinto de 1 es una estimación (≈).
 * `hit` es la probabilidad estimada de que el golpe llegue.
 */
export function attackValue(
  self: Combatant,
  target: Combatant,
  kind: BasicAttackKind,
  view: FightView,
  rng: Rng,
  scale = 1,
): { score: number; note: string; hit: number; exact: boolean } {
  const damage = distOf(self, ATTACK_STATS[kind].damage, rng);
  const mean = expected(damage, (v) => v);
  const outlooks = defenseOutlook(self, kind, target, rng);
  const best = outlooks.reduce((a, b) => (defenseCost(target, b) < defenseCost(target, a) ? b : a));
  const hitFactor = mean > 0 ? Math.min(1, best.expectedTaken / mean) : 0;
  const pKo = expected(damage, (v) => (v * scale >= target.hp ? 1 : 0)) * hitFactor;
  const dealt = Math.min(target.hp, best.expectedTaken * scale);

  // El riesgo que corren los aliados en manos de este objetivo (dejarlo fuera los salva)
  const targetStat = ATTACK_STATS[availableAttacks(target)[0] ?? "melee"].damage;
  const targetMean = expected(distOf(target, targetStat, rng), (v) => v);
  const allyRisk = view.combatants
    .filter((a) => a.side === self.side && a.id !== self.id && isAlive(a))
    .reduce((sum, a) => sum + Math.min(1, targetMean / Math.max(1, a.hp)), 0);

  const score =
    KO_WEIGHT * pKo * (1 + allyRisk) + (DAMAGE_WEIGHT * dealt) / Math.max(1, target.hpMax);
  const state = `${target.name} ${pct(hpFraction(target))} HP, ${
    pKo >= 0.5 ? "puede caer este turno" : "no cae este turno"
  }`;
  const exact = best.exact && scale === 1;
  return { score, note: exact ? state : `≈ ${state}`, hit: hitFactor, exact };
}

export function chooseTurn(self: Combatant, view: FightView, rng: Rng): Scored<TurnAction> {
  const personality = PERSONALITY[self.personality];
  const frac = hpFraction(self);
  const options: Scored<TurnAction>["options"] = [];

  const enemies = view.combatants.filter((c) => c.side !== self.side && isAlive(c));
  for (const kind of availableAttacks(self)) {
    for (const target of enemies) {
      const { score, note } = attackValue(self, target, kind, view, rng);
      options.push({ option: { kind: "attack", target: target.id, attack: kind }, score, note });
    }
  }

  // Huir y rendirse: solo si la personalidad los admite y la vida cayó bajo su umbral
  if (personality.fleeBelow !== null && frac < personality.fleeBelow) {
    options.push({
      option: { kind: "flee" },
      score: 10 + 10 * (1 - frac / personality.fleeBelow),
      note: `HP ${pct(frac)}, huye antes de caer`,
    });
  }
  if (
    self.canSurrender &&
    personality.surrenderBelow !== null &&
    frac < personality.surrenderBelow
  ) {
    options.push({
      option: { kind: "surrender" },
      score: 21 + 10 * (1 - frac / personality.surrenderBelow),
      note: `HP ${pct(frac)}, se rinde`,
    });
  }

  if (options.length === 0) {
    options.push({ option: { kind: "wait" }, score: 0, note: "no tiene nada que hacer" });
  }
  return { choice: pickBest(options), options };
}

/** El promedio de la V de un combatiente (determinista: no gasta el azar de la pelea). */
function meanV(c: Combatant): number {
  return expected(distOf(c, "v", createRng(0)), (v) => v);
}

/** ¿Persigue a quien huye? Los temerarios siempre; los demás solo si lo alcanzan y ningún aliado herido los necesita. */
export function wantsToPursue(self: Combatant, fleeing: Combatant, view: FightView): boolean {
  if (!isAlive(self) || self.side === fleeing.side) return false;
  if (self.personality === "berserker" || self.personality === "reckless") return true;
  const allyInNeed = view.combatants.some(
    (a) => a.side === self.side && a.id !== self.id && isAlive(a) && hpFraction(a) < 0.3,
  );
  if (allyInNeed || meanV(self) <= meanV(fleeing)) return false;
  return self.personality !== "cautious" || hpFraction(self) >= 0.5;
}

/** ¿Sigue otra vuelta del loop de Desviar? Sí, salvo que esté bajo su umbral de huida y peor que el otro. */
export function wantsToContinueLoop(self: Combatant, other: Combatant): boolean {
  const { fleeBelow } = PERSONALITY[self.personality];
  if (fleeBelow === null) return true;
  return hpFraction(self) > fleeBelow || hpFraction(self) >= hpFraction(other);
}
