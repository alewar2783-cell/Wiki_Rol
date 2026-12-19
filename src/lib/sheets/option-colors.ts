// Colores de las opciones de tipo y rareza de los objetos. Son ids de los 8 colores del tema (los mismos
// de las fichas de mazmorra), nunca un color libre: así cada mundo con su tema y el modo oscuro se ven bien.

export const ITEM_OPTION_COLORS = [
  "link",
  "success",
  "danger",
  "private",
  "unknown",
  "accent",
  "missing",
  "muted",
] as const;
export type ItemOptionColor = (typeof ITEM_OPTION_COLORS)[number];

const VARIABLES: Record<ItemOptionColor, string> = {
  link: "var(--wiki-link)",
  success: "var(--wiki-success)",
  danger: "var(--wiki-danger)",
  private: "var(--vis-private)",
  unknown: "var(--vis-unknown)",
  accent: "var(--wiki-accent)",
  missing: "var(--wiki-link-missing)",
  muted: "var(--wiki-text-muted)",
};

/** La variable CSS del color de una opción; `null` si no tiene color (se ve neutra). */
export function optionColor(
  colors: Readonly<Record<string, string>> | undefined,
  name: string,
): string | null {
  const id = colors?.[name];
  return id && id in VARIABLES ? VARIABLES[id as ItemOptionColor] : null;
}
