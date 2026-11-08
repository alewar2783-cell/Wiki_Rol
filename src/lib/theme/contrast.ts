import { type ColorKey, HEX_COLOR, type ThemeColors } from "./schema";

// El validador de contraste (THEME-07, WCAG AA): avisa, no bloquea.

function channel(value: number): number {
  const unit = value / 255;
  return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
}

/** La luminancia relativa de un color `#rrggbb` (0 negro, 1 blanco). */
export function luminance(color: string): number {
  if (!HEX_COLOR.test(color)) return 0;
  const red = Number.parseInt(color.slice(1, 3), 16);
  const green = Number.parseInt(color.slice(3, 5), 16);
  const blue = Number.parseInt(color.slice(5, 7), 16);
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
}

/** La proporción de contraste entre dos colores, de 1 a 21. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

export type ContrastIssue = {
  id: string;
  foreground: ColorKey;
  background: ColorKey;
  ratio: number;
  required: number;
};

// Texto: 4,5:1. Elementos de interfaz y estados: 3:1.
const PAIRS: [ColorKey, ColorKey, number][] = [
  ["text", "canvas", 4.5],
  ["text", "panel_bg", 4.5],
  ["text_muted", "canvas", 4.5],
  ["text_muted", "panel_bg", 4.5],
  ["link", "canvas", 4.5],
  ["link", "panel_bg", 4.5],
  ["panel_header_fg", "panel_header_bg", 4.5],
  ["text", "bg", 4.5],
  ["text_muted", "bg", 4.5],
  ["link", "bg", 4.5],
  ["link_missing", "canvas", 4.5],
  // el texto de los botones principales (`text-wiki-bg` sobre `bg-wiki-accent`)
  ["bg", "accent", 4.5],
  ["accent", "canvas", 3],
  ["success", "panel_bg", 3],
  ["warning", "panel_bg", 3],
  ["danger", "panel_bg", 3],
];

/** Las parejas de colores que no llegan a AA, con la proporción que tienen. */
export function checkContrast(colors: ThemeColors): ContrastIssue[] {
  const issues: ContrastIssue[] = [];
  for (const [foreground, background, required] of PAIRS) {
    const ratio = contrastRatio(colors[foreground], colors[background]);
    if (ratio < required) {
      issues.push({
        id: `${foreground}-${background}`,
        foreground,
        background,
        ratio: Math.round(ratio * 100) / 100,
        required,
      });
    }
  }
  return issues;
}
