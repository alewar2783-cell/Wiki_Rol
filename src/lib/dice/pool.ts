/** Los dados elegidos en la bandeja: cuántos de cada uno. */
export type Pool = Record<number, number>;

/** "2d6 + 1d20 + 3": lo que se tira con esos dados y ese modificador ("" si no hay ninguno). */
export function poolFormula(pool: Pool, modifier: number): string {
  const dice = Object.entries(pool)
    .filter(([, count]) => count > 0)
    .map(([sides, count]) => `${count}d${sides}`)
    .join(" + ");
  return withModifier(dice, modifier);
}

/** La fórmula (elegida o escrita) con el modificador de la bandeja: "3d7 + 2" y −1 → "3d7 + 2 - 1". */
export function withModifier(formula: string, modifier: number): string {
  if (!formula || modifier === 0) return formula;
  return `${formula} ${modifier > 0 ? "+" : "-"} ${Math.abs(modifier)}`;
}
