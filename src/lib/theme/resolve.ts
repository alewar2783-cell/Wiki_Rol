import { FACTORY_THEME, LEGACY_FACTORY_THEME } from "./defaults";
import { isAppFont } from "./fonts";
import { mergeTheme } from "./merge";
import { parseThemeDiff, type Theme, type ThemeDiff, type ThemeFonts } from "./schema";

// De las filas guardadas al tema que se ve. El rediseño cambió el tema de fábrica y un tema guardado antes tiene que
// verse igual que antes: por eso cada fila nueva lleva una marca al final de `preset` (un texto que solo lee esto) y las
// que no la tienen se completan con la fábrica vieja.

const MARK = "@2";
/** Largo máximo del nombre de un estilo: la columna admite 40 y la marca ocupa 2. */
export const PRESET_MAX = 40 - MARK.length;

export type ThemeRow = {
  colors: unknown;
  fonts: unknown;
  shape: unknown;
  background: unknown;
  preset?: string | null;
};

export const markPreset = (preset: string | null | undefined): string => `${preset ?? ""}${MARK}`;

const isLegacy = (row: ThemeRow) => !row.preset?.endsWith(MARK);

export const diffOf = (row: ThemeRow): ThemeDiff =>
  parseThemeDiff({
    colors: row.colors,
    fonts: row.fonts,
    shape: row.shape,
    background: row.background,
  });

/** Fábrica ← mundo ← campaña. Lo guardado que no valida se descarta. */
export function resolveTheme(world: ThemeRow | null, campaign: ThemeRow | null): Theme {
  // Sin tema de mundo, una campaña vieja partía de la fábrica vieja
  const root = world ?? campaign;
  const factory = root && isLegacy(root) ? LEGACY_FACTORY_THEME : FACTORY_THEME;
  const base = world ? mergeTheme(factory, diffOf(world)) : factory;
  return campaign ? mergeTheme(base, diffOf(campaign)) : base;
}

/**
 * Las fuentes tal como se guardan. La base todavía no conoce las dos letras de la app (`theme_font_ids()`; sumarlas pide
 * una migración), así que donde son las que ya se heredan no se escriben: un campo ausente las trae de la fábrica.
 * Devuelve null si hay que guardarlas de verdad y no se puede.
 */
export function storableFonts(
  fonts: Partial<ThemeFonts>,
  inherited: ThemeFonts,
): Partial<ThemeFonts> | null {
  const out: Partial<ThemeFonts> = {};
  for (const key of ["display", "body"] as const) {
    const id = fonts[key];
    if (id === undefined) continue;
    if (!isAppFont(id)) out[key] = id;
    else if (id !== inherited[key]) return null;
  }
  return out;
}
