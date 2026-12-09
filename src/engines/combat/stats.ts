import { describeTerms, type RolledTerm, termFrom } from "../dice/roll";
import type { Rng } from "../dice/roll-die";
import { evaluate } from "../formula/evaluate";
import { type Node, parseFormula, variablesOf } from "../formula/parse";
import { diceMax, nodeMax, rollStat, type StatRoll } from "./dice";
import { type Dist, distributionOf, exactDist, mapDist, point, sampledDist } from "./odds";
import { roundHalfUp } from "./rng";
import type { Combatant, StatAdjust, StatKey } from "./types";

// La puerta a las stats de un combatiente: tirar, máximo y distribución, con sus ajustes (`mods`).
// Sin ajustes sobre la stat es exactamente rollStat / diceMax / distributionOf (mismo azar).
// odds.ts y este archivo se importan entre sí; solo se usan dentro de funciones.

/** Las caras de un dado con el ajuste al máximo; `maxFlat` va solo al primer dado de la fórmula. */
function adjustSides(sides: number, first: boolean, adjust: StatAdjust): number {
  const scaled = Math.max(1, roundHalfUp((sides * (100 + adjust.maxPct)) / 100));
  return first ? Math.max(1, roundHalfUp(scaled + adjust.maxFlat)) : scaled;
}

/** La misma fórmula con las caras de sus dados ajustadas. */
function adjustDice(node: Node, adjust: StatAdjust): Node {
  switch (node.type) {
    case "dice":
      return { ...node, sides: adjustSides(node.sides, node.index === 0, adjust) };
    case "negate":
      return { ...node, arg: adjustDice(node.arg, adjust) };
    case "binary":
      return {
        ...node,
        left: adjustDice(node.left, adjust),
        right: adjustDice(node.right, adjust),
      };
    case "call":
      return { ...node, args: node.args.map((arg) => adjustDice(arg, adjust)) };
    case "number":
    case "variable":
      return node;
  }
}

/** La fórmula de la stat ya ajustada; null si está vacía, es inválida o le falta una variable. */
function adjustedNode(c: Combatant, stat: StatKey, adjust: StatAdjust): Node | null {
  const parsed = parseFormula(c.stats[stat], { dice: true });
  if (!parsed.ok || variablesOf(parsed.value).some((name) => c.vars[name] === undefined))
    return null;
  return adjustDice(parsed.value, adjust);
}

/** Aplica el porcentaje y el fijo, redondea una sola vez y no baja de 0. */
function applyAdjust(base: number, pct: number, flat: number): number {
  return Math.max(0, roundHalfUp((base * (100 + pct)) / 100 + flat));
}

/** Tira la stat. Si no se puede tirar → 0 con "—", aunque haya ajustes. */
export function rollOf(c: Combatant, stat: StatKey, rng: Rng): StatRoll {
  const notation = c.stats[stat];
  const adjust = c.mods?.[stat];
  if (!adjust) return rollStat(notation, c.vars, rng);
  const failed: StatRoll = { notation, total: 0, detail: "—" };
  const node = adjustedNode(c, stat, adjust);
  if (!node) return failed;
  const terms: RolledTerm[] = [];
  const result = evaluate(node, {
    variable: (name) => c.vars[name],
    // No pasa por rollDie: un dado ajustado puede quedar fuera de las 2 a 1000 caras que admite
    dice: (term) => {
      const faces = Array.from({ length: term.count }, () => Math.floor(rng() * term.sides) + 1);
      const rolled = termFrom(term, faces);
      terms.push(rolled);
      return rolled.subtotal;
    },
  });
  if (!result.ok || typeof result.value !== "number") return failed;
  const total = applyAdjust(
    result.value,
    adjust.rollPct + adjust.bothPct,
    adjust.rollFlat + adjust.bothFlat,
  );
  const detail = describeTerms(terms);
  // Si los ajustes cambiaron el resultado, el detalle lo dice (los dados solos no alcanzan para verlo)
  return {
    notation,
    total,
    detail: total === result.value ? detail : `${detail} → ${total} (con ajustes)`,
  };
}

/** El máximo de la stat, el que define la Reacción: cuentan los ajustes `max` y `both`, no los `roll`. */
export function maxOf(c: Combatant, stat: StatKey): number {
  const adjust = c.mods?.[stat];
  if (!adjust) return diceMax(c.stats[stat], c.vars);
  const node = adjustedNode(c, stat, adjust);
  const max = node && nodeMax(node, c.vars);
  return max === null ? 0 : applyAdjust(max, adjust.bothPct, adjust.bothFlat);
}

/** La distribución de lo que da `rollOf`. */
export function distOf(c: Combatant, stat: StatKey, rng: Rng): Dist {
  const adjust = c.mods?.[stat];
  if (!adjust) return distributionOf(c.stats[stat], c.vars, rng);
  const node = adjustedNode(c, stat, adjust);
  if (!node) return point(0);
  const exact = exactDist(node, c.vars);
  if (!exact) return sampledDist(() => rollOf(c, stat, rng).total);
  return mapDist(exact, (base) =>
    applyAdjust(base, adjust.rollPct + adjust.bothPct, adjust.rollFlat + adjust.bothFlat),
  );
}
