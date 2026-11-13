import { es } from "@/i18n/es";

// F9a: paleta del editor de imágenes = 8 colores fijos + los colores del tema activo.
// Todo en `#rrggbb` minúsculas, que es lo que acepta el esquema. Nada aquí toca el DOM:
// quien la usa pasa una función que lee una variable CSS (en el navegador, `getComputedStyle`).

export type PaletteColor = { value: string; label: string };

const p = es.imageEditor.palette;

export const FIXED_PALETTE: PaletteColor[] = [
  { value: "#ef4444", label: p.red },
  { value: "#f97316", label: p.orange },
  { value: "#eab308", label: p.yellow },
  { value: "#22c55e", label: p.green },
  { value: "#3b82f6", label: p.blue },
  { value: "#a855f7", label: p.purple },
  { value: "#ffffff", label: p.white },
  { value: "#000000", label: p.black },
];

/** Variables CSS del tema (ver `src/lib/theme`) que se ofrecen como colores de dibujo. */
export const THEME_COLOR_TOKENS: Array<{ cssVar: string; label: string }> = [
  { cssVar: "--wiki-accent", label: p.themeAccent },
  { cssVar: "--wiki-text", label: p.themeText },
  { cssVar: "--wiki-link", label: p.themeLink },
  { cssVar: "--wiki-success", label: p.themeSuccess },
  { cssVar: "--wiki-warning", label: p.themeWarning },
  { cssVar: "--wiki-danger", label: p.themeDanger },
];

const hex2 = (n: number) => n.toString(16).padStart(2, "0");

/**
 * Lee un color CSS (`#rgb`, `#rrggbb`, `rgb(r, g, b)`, `rgb(r g b / a)`) y lo devuelve como `#rrggbb`
 * en minúsculas. `null` si no sabe leerlo (nombres, `var()`, `oklch()`, fuera de rango…).
 */
export function parseCssColor(raw: string): string | null {
  const value = raw.trim().toLowerCase();
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(value);
  if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`;
  if (/^#[0-9a-f]{6}$/.test(value)) return value;
  const rgb =
    /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*(?:[,/]\s*[\d.]+%?\s*)?\)$/.exec(value);
  if (rgb) {
    const [r, g, b] = [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
    if (r > 255 || g > 255 || b > 255) return null;
    return `#${hex2(r)}${hex2(g)}${hex2(b)}`;
  }
  return null;
}

/** Los 8 colores fijos y, detrás, los del tema que se puedan leer y no estén repetidos. */
export function buildPalette(readVar: (cssVar: string) => string): PaletteColor[] {
  const palette = [...FIXED_PALETTE];
  const seen = new Set(palette.map((c) => c.value));
  for (const token of THEME_COLOR_TOKENS) {
    const color = parseCssColor(readVar(token.cssVar));
    if (color && !seen.has(color)) {
      seen.add(color);
      palette.push({ value: color, label: token.label });
    }
  }
  return palette;
}
