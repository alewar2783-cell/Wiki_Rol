import type { Theme } from "./schema";

/**
 * El tema de fábrica: «Fantasía oscura», los mismos valores que `src/styles/theme-tokens.css`. Un mundo sin fila de tema
 * se ve así, y es la base de la que parte todo (fábrica ← mundo ← campaña).
 */
export const FACTORY_THEME: Theme = {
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
