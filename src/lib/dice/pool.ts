/** Los dados elegidos en la bandeja: cuántos de cada uno. */
export type Pool = Record<number, number>;

/** "2d6 + 1d20 + 3": lo que se tira con esos dados y ese modificador ("" si no hay ninguno). */
export function poolFormula(pool: Pool, modifier: number): string {
  const dice = Object.entries(pool)
    .filter(([, count]) => count > 0)
    .map(([sides, count]) => `${count}d${sides}`)
    .join(" + ");
  if (!dice || modifier === 0) return dice;
  return `${dice} ${modifier > 0 ? "+" : "-"} ${Math.abs(modifier)}`;
}
