import type { SheetField } from "./variables";

// Los colores de las barras y de las monedas de la ficha. Son ids de colores del tema, nunca un color libre:
// así cada mundo con su tema se ve bien. El de una barra se guarda en `config.color` del campo.

export const BAR_COLORS = [
  "hp",
  "mp",
  "accent",
  "success",
  "warning",
  "private",
  "link",
  "gm",
] as const;
export type BarColor = (typeof BAR_COLORS)[number];

const VARIABLES: Record<BarColor, string> = {
  hp: "var(--res-hp)",
  mp: "var(--res-mp)",
  accent: "var(--wiki-accent)",
  success: "var(--wiki-success)",
  warning: "var(--wiki-warning)",
  private: "var(--vis-private)",
  link: "var(--wiki-link)",
  gm: "var(--vis-gm)",
};

export const barColorVar = (color: BarColor): string => VARIABLES[color];

const isBarColor = (value: unknown): value is BarColor =>
  (BAR_COLORS as readonly unknown[]).includes(value);

/** El color de una barra: el que le pusieron o, si no, el de su nombre (vida, rojo; maná, azul). */
export function barColorOf(field: Pick<SheetField, "key" | "config">): BarColor {
  if (isBarColor(field.config.color)) return field.config.color;
  if (/^(vida|hp|pv|salud)/.test(field.key)) return "hp";
  if (/^(mana|mp|pm|magia)/.test(field.key)) return "mp";
  return "accent";
}

// Las de nombre conocido llevan su metal
const METALS: readonly [RegExp, string][] = [
  [/^plat(a|as)$/, "var(--wiki-text-muted)"],
  [/^platino/, "color-mix(in srgb, var(--wiki-text) 85%, var(--wiki-link))"],
  [/^cobre/, "color-mix(in srgb, var(--wiki-danger) 50%, var(--wiki-warning))"],
  [/^oro/, "var(--wiki-accent)"],
];
// Las propias se reparten estos, sin el del oro
const OWN_COINS: readonly BarColor[] = ["private", "success", "link", "gm", "mp", "hp"];

/** El color de cada moneda, por id de campo: ninguna moneda propia se confunde con el oro. */
export function coinColors(fields: readonly SheetField[]): Record<string, string> {
  const colors: Record<string, string> = {};
  let own = 0;
  for (const field of fields) {
    if (field.config.coin_value === undefined) continue;
    const metal = METALS.find(([name]) => name.test(field.key))?.[1];
    const next = metal ?? VARIABLES[OWN_COINS[own % OWN_COINS.length]!];
    if (!metal) own += 1;
    colors[field.id] = isBarColor(field.config.color) ? VARIABLES[field.config.color] : next;
  }
  return colors;
}
