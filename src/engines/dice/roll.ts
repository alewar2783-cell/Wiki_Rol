import { evaluate, LOCKED, type Locked } from "../formula/evaluate";
import { type DiceTerm, fail, ok, parseFormula, type Result } from "../formula/parse";
import { rollDie, type Rng } from "./roll-die";

// Tiradas (DICE-01, DICE-02): "2d8 + 1d14 + 4", "4d6kh3", "2d20kl1 + @destreza".
// El azar se inyecta: en el servidor es crypto.randomInt (DICE-05); en los tests, uno fijo.

/** Un dado tirado: su valor y si cuenta (los descartados por kh/kl salen tachados). */
export type DieResult = { value: number; kept: boolean };

/** Un término de dados ya tirado, en el orden en que aparece en la fórmula. */
export type RolledTerm = {
  notation: string;
  sides: number;
  dice: DieResult[];
  subtotal: number;
};

export type RollResult = {
  total: number;
  terms: RolledTerm[];
};

/** La notación de un término: 4d6kh3, 1d20, 2d20kl1. */
export function notationOf(term: DiceTerm): string {
  const keep = term.keep ? `k${term.keep.mode === "highest" ? "h" : "l"}${term.keep.count}` : "";
  return `${term.count}d${term.sides}${keep}`;
}

/** Tira un término: todos los dados y, si hay kh/kl, marca cuáles cuentan. */
export function rollTerm(term: DiceTerm, rng: Rng): RolledTerm {
  const values = Array.from({ length: term.count }, () => rollDie(term.sides, rng));
  const kept = new Set<number>(values.map((_, index) => index));
  if (term.keep) {
    // Orden por valor (y por posición si empatan) para decidir cuáles se quedan
    const order = values
      .map((value, index) => ({ value, index }))
      .sort(
        (a, b) =>
          (term.keep?.mode === "highest" ? b.value - a.value : a.value - b.value) ||
          a.index - b.index,
      );
    kept.clear();
    order.slice(0, term.keep.count).forEach((item) => kept.add(item.index));
  }
  const dice = values.map((value, index) => ({ value, kept: kept.has(index) }));
  return {
    notation: notationOf(term),
    sides: term.sides,
    dice,
    subtotal: dice.reduce((sum, die) => (die.kept ? sum + die.value : sum), 0),
  };
}

/**
 * Tira una fórmula de dados. `variables`: los valores de la ficha (@fuerza); una variable oculta
 * (LOCKED) impide tirar, como en las fórmulas (SHEET-07).
 */
export function rollFormula(
  formula: string,
  options: { variables?: Record<string, number | Locked>; rng?: Rng } = {},
): Result<RollResult> {
  const parsed = parseFormula(formula, { dice: true });
  if (!parsed.ok) return parsed;
  const terms: RolledTerm[] = [];
  const rng = options.rng ?? Math.random;
  const result = evaluate(parsed.value, {
    variable: (name) => options.variables?.[name],
    dice: (term) => {
      const rolled = rollTerm(term, rng);
      terms.push(rolled);
      return rolled.subtotal;
    },
  });
  if (!result.ok) return result;
  if (result.value === LOCKED) {
    return fail("locked", "Esta tirada usa un valor que no puedes ver.");
  }
  return ok({ total: result.value, terms });
}

/** El desglose en texto: "4d6kh3 [6, 5, ~2~, 4] = 15". Los descartados van entre ~. */
export function describeTerms(terms: RolledTerm[]): string {
  return terms
    .map((term) => {
      const dice = term.dice.map((die) => (die.kept ? String(die.value) : `~${die.value}~`));
      return `${term.notation} [${dice.join(", ")}] = ${term.subtotal}`;
    })
    .join(" · ");
}
