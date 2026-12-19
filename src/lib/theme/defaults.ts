import type { Theme } from "./schema";

/**
 * El tema de fábrica: «Noche azul» (rediseño, 2026-12), los mismos valores que `src/styles/theme-tokens.css`. Un mundo
 * sin fila de tema se ve así, y es la base de la que parte todo (fábrica ← mundo ← campaña).
 */
export const FACTORY_THEME: Theme = {
  colors: {
    bg: "#090f1a",
    canvas: "#0f1827",
    panel_bg: "#162236",
    panel_border: "#34486a",
    panel_header_bg: "#1b2a42",
    panel_header_fg: "#ebe8df",
    text: "#ebe8df",
    text_muted: "#98a6bc",
    link: "#a5c8ea",
    link_missing: "#d99a86",
    accent: "#e2a44f",
    success: "#86b98a",
    warning: "#d6bd78",
    danger: "#dd7f70",
  },
  fonts: { display: "alegreya", body: "source-sans-3" },
  shape: { radius: 6, borderWidth: 1, shadow: "soft" },
  background: { assetId: null, fit: "cover", veil: 70, fixed: true },
};

/**
 * El tema de fábrica de antes del rediseño («Fantasía oscura»). Un tema guardado entonces pudo dejar valores sin
 * escribir porque los heredaba de acá: se completa con estos para que se siga viendo igual (ver `resolve.ts`).
 */
export const LEGACY_FACTORY_THEME: Theme = {
  colors: {
    bg: "#14161c",
    canvas: "#1b1e26",
    panel_bg: "#232733",
    panel_border: "#3b4256",
    panel_header_bg: "#2e3446",
    panel_header_fg: "#e8d9a8",
    text: "#e6e6eb",
    text_muted: "#9aa0ae",
    link: "#7fb4ff",
    link_missing: "#ff8a7a",
    accent: "#d4a24c",
    success: "#5fbf77",
    warning: "#e0b341",
    danger: "#e0605a",
  },
  fonts: { display: "cinzel", body: "inter" },
  shape: { radius: 6, borderWidth: 1, shadow: "none" },
  background: { assetId: null, fit: "cover", veil: 70, fixed: true },
};
