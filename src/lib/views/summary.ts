import { type Column, cellNumber, cellText, type Entry } from "@/lib/collections/table";

// Totales al pie de una vista (contar, sumar, promedio, mínimo, máximo). Es código puro y se calcula
// SOLO con las filas que ya llegaron al navegador: el servidor nunca manda un total, así que un
// total no puede incluir algo que quien mira no ve (PERMISSIONS: «las señales no llevan datos»).

export const summaryKinds = ["count", "filled", "empty", "sum", "avg", "min", "max"] as const;
export type SummaryKind = (typeof summaryKinds)[number];

/** Cuáles tienen sentido para una columna: los de cuenta, siempre; los de números, solo en números. */
export function summariesFor(column: Column): SummaryKind[] {
  return column.type === "number"
    ? [...summaryKinds]
    : summaryKinds.filter((kind) => kind === "count" || kind === "filled" || kind === "empty");
}

/** ¿La celda tiene algo? Una casilla vacía (sin marcar) cuenta como vacía. */
function isFilled(column: Column, entry: Entry): boolean {
  if (column.type === "checkbox") return entry.cells[column.id]?.checked === true;
  return cellText(column, entry) !== "";
}

/**
 * El total de una columna sobre las filas dadas. `null` si no se puede calcular (suma de texto, o
 * promedio, mínimo o máximo sin ningún número). La suma de nada es 0.
 */
export function summarize(
  entries: readonly Entry[],
  column: Column,
  kind: SummaryKind,
): number | null {
  if (kind === "count") return entries.length;
  if (kind === "filled") return entries.filter((entry) => isFilled(column, entry)).length;
  if (kind === "empty") return entries.filter((entry) => !isFilled(column, entry)).length;
  if (column.type !== "number") return null;
  const numbers = entries
    .map((entry) => cellNumber(column, entry))
    .filter((n): n is number => n !== null && Number.isFinite(n));
  if (kind === "sum") return numbers.reduce((total, n) => total + n, 0);
  if (numbers.length === 0) return null;
  if (kind === "min") return Math.min(...numbers);
  if (kind === "max") return Math.max(...numbers);
  return numbers.reduce((total, n) => total + n, 0) / numbers.length;
}
