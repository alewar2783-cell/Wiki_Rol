import { luminance } from "./contrast";
import { FACTORY_THEME } from "./defaults";
import { fontVar, isFontId } from "./fonts";
import { COLOR_KEYS, HEX_COLOR, type Theme, type ThemeColors, UUID } from "./schema";

// De un tema a CSS. Aquí está la barrera contra la inyección: NADA del tema se copia como texto libre. Cada valor se
// revisa de nuevo (aunque ya venga validado de la base) y, si no pasa, se usa el de fábrica.

const SLUG = /^[a-z0-9-]{1,100}$/;

const SHADOWS = {
  none: "none",
  soft: "0 1px 3px rgb(0 0 0 / 0.25)",
  strong: "0 4px 14px rgb(0 0 0 / 0.45)",
} as const;

const clampInt = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max
    ? value
    : fallback;

/** «Claro» u «oscuro» según el fondo: para que los controles nativos y las barras de desplazamiento combinen. */
export function colorSchemeOf(colors: ThemeColors): "light" | "dark" {
  return luminance(colors.bg) > 0.179 ? "light" : "dark";
}

/**
 * Las variables CSS del tema, ya verificadas. También sirve de estilo para la vista previa del editor (que suma
 * `colorScheme: colorSchemeOf(…)` por su cuenta: en un objeto de estilo de React no va con guion).
 */
export function themeStyleVars(theme: Theme, worldSlug: string): Record<string, string> {
  const raw = theme as unknown as Partial<Record<string, Record<string, unknown>>>;
  const colors = {} as ThemeColors;
  for (const key of COLOR_KEYS) {
    const value = raw.colors?.[key];
    colors[key] =
      typeof value === "string" && HEX_COLOR.test(value) ? value : FACTORY_THEME.colors[key];
  }

  const display = isFontId(raw.fonts?.display) ? raw.fonts.display : FACTORY_THEME.fonts.display;
  const body = isFontId(raw.fonts?.body) ? raw.fonts.body : FACTORY_THEME.fonts.body;

  const shadow = raw.shape?.shadow;
  const shadowKey: keyof typeof SHADOWS =
    shadow === "soft" || shadow === "strong" || shadow === "none" ? shadow : "none";

  const fit = raw.background?.fit;
  const fitKey = fit === "repeat" || fit === "center" || fit === "cover" ? fit : "cover";
  const assetId = raw.background?.assetId;
  const image =
    typeof assetId === "string" && UUID.test(assetId) && SLUG.test(worldSlug)
      ? `url("/w/${worldSlug}/imagen/${assetId}")`
      : "none";

  return {
    "--wiki-bg": colors.bg,
    "--wiki-canvas": colors.canvas,
    "--wiki-panel-bg": colors.panel_bg,
    "--wiki-panel-border": colors.panel_border,
    "--wiki-panel-header-bg": colors.panel_header_bg,
    "--wiki-panel-header-fg": colors.panel_header_fg,
    "--wiki-text": colors.text,
    "--wiki-text-muted": colors.text_muted,
    "--wiki-link": colors.link,
    "--wiki-link-missing": colors.link_missing,
    "--wiki-accent": colors.accent,
    "--wiki-success": colors.success,
    "--wiki-warning": colors.warning,
    "--wiki-danger": colors.danger,
    "--wiki-radius": `${clampInt(raw.shape?.radius, 0, 24, FACTORY_THEME.shape.radius)}px`,
    "--wiki-border-width": `${clampInt(raw.shape?.borderWidth, 0, 4, FACTORY_THEME.shape.borderWidth)}px`,
    "--wiki-shadow": SHADOWS[shadowKey],
    "--wiki-font-display": fontVar(display),
    "--wiki-font-body": fontVar(body),
    "--wiki-bg-image": image,
    "--wiki-bg-veil": `${clampInt(raw.background?.veil, 0, 100, FACTORY_THEME.background.veil)}%`,
    "--wiki-bg-size": fitKey === "cover" ? "cover" : "auto",
    "--wiki-bg-repeat": fitKey === "repeat" ? "repeat" : "no-repeat",
    "--wiki-bg-attachment": raw.background?.fixed === false ? "scroll" : "fixed",
    // la capa del fondo: fija a la pantalla, o extendida por toda la página para que se desplace con ella
    "--wiki-bg-layer": raw.background?.fixed === false ? "absolute" : "fixed",
  };
}

/** El bloque `:root { … }` que se escribe en el `<style>` del mundo. */
export function buildThemeCss(theme: Theme, worldSlug: string): string {
  const vars = themeStyleVars(theme, worldSlug);
  const scheme = colorSchemeOf({ ...FACTORY_THEME.colors, bg: vars["--wiki-bg"] as string });
  const declarations = [...Object.entries(vars), ["color-scheme", scheme]]
    .map(([name, value]) => `${name}:${value}`)
    .join(";");
  return `:root{${declarations}}`;
}
