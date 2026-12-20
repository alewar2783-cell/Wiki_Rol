import { luminance } from "./contrast";
import { FACTORY_THEME } from "./defaults";
import { APP_FONTS, fontVar, isFontId } from "./fonts";
import { effectiveVeil } from "./glass";
import { COLOR_KEYS, HEX_COLOR, type Theme, type ThemeColors, UUID } from "./schema";

// De un tema a CSS. Aquí está la barrera contra la inyección: NADA del tema se copia como texto libre. Cada valor se
// revisa de nuevo (aunque ya venga validado de la base) y, si no pasa, se usa el de fábrica.

const SLUG = /^[a-z0-9-]{1,100}$/;

/** Las variables que el rediseño sumó, con sus valores de fábrica (los mismos que theme-tokens.css). */
export const FACTORY_EXTRAS = {
  focus: "#7fa8d8",
  radiusPanel: 16,
  readSize: "1.0938rem",
} as const;

/** Los colores de visibilidad no son del tema, pero se leen como texto: uno de cada par llega a AA según el fondo. */
export const VISIBILITY_COLORS = {
  dark: {
    "--vis-gm": "#d99a86",
    "--vis-custom": "#d6a24a",
    "--vis-private": "#b39ae0",
    "--vis-unknown": "#e08a3a",
  },
  light: {
    "--vis-gm": "#963832",
    "--vis-custom": "#7a4f0c",
    "--vis-private": "#6440a8",
    "--vis-unknown": "#8f4508",
  },
} as const;

/** Vida y Maná: tampoco son del tema; un par por esquema, como los de visibilidad. */
export const RESOURCE_COLORS = {
  dark: { "--res-hp": "#c96a5f", "--res-mp": "#6c9fd8" },
  light: { "--res-hp": "#a33a30", "--res-mp": "#2c5f9e" },
} as const;

/**
 * Las variables nuevas no se editan ni se guardan: salen de los 14 colores, las fuentes y la forma. Quien no tocó el
 * valor del que dependen tiene el de fábrica; un tema propio conserva el aspecto que esas partes tenían antes de existir
 * la variable (velo del color del texto, foco del color de acento, el mismo redondeo en todo, una sola letra).
 */
function derivedVars(colors: ThemeColors, display: string, body: string, radius: number) {
  const same = (key: keyof ThemeColors) => colors[key] === FACTORY_THEME.colors[key];
  const panels = same("panel_bg") && same("text");
  const reading = display === APP_FONTS.display && body === APP_FONTS.body;
  return {
    "--wiki-focus": same("link") ? FACTORY_EXTRAS.focus : "var(--wiki-accent)",
    // El acento queda para la acción principal, lo elegido y lo pendiente; antes pintaba también títulos y carpetas
    "--wiki-title": panels ? "var(--wiki-text)" : "var(--wiki-accent)",
    "--wiki-decor": panels ? "var(--wiki-text-muted)" : "var(--wiki-accent)",
    "--wiki-radius-panel": `${
      same("panel_bg") && radius === FACTORY_THEME.shape.radius
        ? FACTORY_EXTRAS.radiusPanel
        : radius
    }px`,
    "--wiki-font-read": fontVar(reading ? display : body),
    "--wiki-read-size": reading ? FACTORY_EXTRAS.readSize : "1em",
  };
}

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

  const radius = clampInt(raw.shape?.radius, 0, 24, FACTORY_THEME.shape.radius);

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
    "--wiki-radius": `${radius}px`,
    "--wiki-border-width": `${clampInt(raw.shape?.borderWidth, 0, 4, FACTORY_THEME.shape.borderWidth)}px`,
    "--wiki-shadow": SHADOWS[shadowKey],
    "--wiki-font-display": fontVar(display),
    "--wiki-font-body": fontVar(body),
    ...derivedVars(colors, display, body, radius),
    ...VISIBILITY_COLORS[colorSchemeOf(colors)],
    ...RESOURCE_COLORS[colorSchemeOf(colors)],
    "--wiki-bg-image": image,
    // sin imagen no hay nada que desenfocar: el filtro en 0 no le cuesta nada al celular
    "--wiki-scene-blur": image === "none" ? "0px" : "28px",
    // el vidrio necesita la imagen siempre oscurecida: el velo no baja del mínimo fijo (glass.ts)
    "--wiki-bg-veil": `${effectiveVeil(clampInt(raw.background?.veil, 0, 100, FACTORY_THEME.background.veil))}%`,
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
