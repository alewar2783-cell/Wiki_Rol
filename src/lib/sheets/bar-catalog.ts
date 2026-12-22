// Las barras del mundo (Vida, Maná, Poder demoníaco…). El GM arma la lista en los ajustes; en la ficha,
// quien agrega un campo a un módulo con barras toma una de la lista con un clic o crea otra.
// Se guarda en `worlds.settings.sheetBars` como una lista de nombres. Vida va siempre: es la de fábrica.

export const DEFAULT_BAR = "Vida";
export const MAX_BARS = 30;
export const MAX_BAR_LABEL = 40;

const sameLabel = (a: string, b: string) => a.localeCompare(b, "es", { sensitivity: "base" }) === 0;

/** Sin repetidos (sin importar mayúsculas ni tildes), sin vacíos y con Vida primero. */
export function cleanBarList(labels: readonly unknown[]): string[] {
  const out: string[] = [DEFAULT_BAR];
  for (const raw of labels) {
    if (typeof raw !== "string") continue;
    const label = raw.trim().slice(0, MAX_BAR_LABEL);
    if (label && !out.some((other) => sameLabel(other, label))) out.push(label);
    if (out.length >= MAX_BARS) break;
  }
  return out;
}

/** La lista guardada en los ajustes del mundo (si no hay, solo Vida). */
export function barCatalogFrom(settings: unknown): string[] {
  const saved =
    settings && typeof settings === "object" && !Array.isArray(settings)
      ? (settings as Record<string, unknown>).sheetBars
      : undefined;
  return cleanBarList(Array.isArray(saved) ? saved : []);
}

/** Las barras de la lista que el módulo todavía no tiene. */
export function missingBars(catalog: readonly string[], present: readonly string[]): string[] {
  return catalog.filter((label) => !present.some((other) => sameLabel(other, label)));
}
