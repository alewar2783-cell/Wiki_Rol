import { describeTerms, rollFormula } from "../dice/roll";
import type { Rng } from "../dice/roll-die";
import { evaluate } from "../formula/evaluate";
import { type Node, parseFormula } from "../formula/parse";

// Tiradas de las stats del combate (A, D, V, DE, DJ…): usan el motor de dados de la app.

export type StatRoll = { notation: string; total: number; detail: string };

/** Tira una notación ("1d20 + @mod"). Vacía o inválida → 0, con "—" de detalle. */
export function rollStat(notation: string, vars: Record<string, number>, rng: Rng): StatRoll {
  const result = rollFormula(notation, { variables: vars, rng });
  if (!result.ok) return { notation, total: 0, detail: "—" };
  return { notation, total: result.value.total, detail: describeTerms(result.value.terms) };
}

/** El resultado más alto posible de una notación (cada dado da su máximo). Vacía o inválida → 0. */
export function diceMax(notation: string, vars: Record<string, number>): number {
  const parsed = parseFormula(notation, { dice: true });
  return parsed.ok ? (nodeMax(parsed.value, vars) ?? 0) : 0;
}

/** Lo mismo para una fórmula ya leída; null si no se puede calcular. */
export function nodeMax(node: Node, vars: Record<string, number>): number | null {
  const result = evaluate(node, {
    variable: (name) => vars[name],
    dice: (term) => (term.keep?.count ?? term.count) * term.sides,
  });
  return result.ok && typeof result.value === "number" ? result.value : null;
}
