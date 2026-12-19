import { FACTORY_THEME, LEGACY_FACTORY_THEME } from "./defaults";
import type { Theme, ThemeBackground } from "./schema";

// Los diez estilos listos (THEME-08). Son solo datos: un estilo no trae imagen de fondo (la imagen es de cada mundo).
// Una prueba comprueba que todos cumplen AA y validan contra el esquema.

export type ThemePreset = {
  id: string;
  name: string;
  theme: Omit<Theme, "background"> & { background: Omit<ThemeBackground, "assetId"> };
};

const flat = { fit: "cover", veil: 70, fixed: true } as const;

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: "noche-azul",
    name: "Noche azul",
    theme: {
      colors: FACTORY_THEME.colors,
      fonts: FACTORY_THEME.fonts,
      shape: FACTORY_THEME.shape,
      background: flat,
    },
  },
  {
    id: "fantasia-oscura",
    name: "Fantasía oscura",
    theme: {
      colors: LEGACY_FACTORY_THEME.colors,
      fonts: LEGACY_FACTORY_THEME.fonts,
      shape: LEGACY_FACTORY_THEME.shape,
      background: flat,
    },
  },
  {
    id: "pergamino",
    name: "Pergamino",
    theme: {
      colors: {
        bg: "#e9dcc0",
        canvas: "#f4ecd8",
        panel_bg: "#fbf6e8",
        panel_border: "#b9a47a",
        panel_header_bg: "#d8c49a",
        panel_header_fg: "#4a2f12",
        text: "#2b2013",
        text_muted: "#5c4a33",
        link: "#1f4e8c",
        link_missing: "#a3342a",
        accent: "#7f520f",
        success: "#2e6b3a",
        warning: "#8a5f00",
        danger: "#9c2a22",
      },
      fonts: { display: "im-fell-english", body: "lora" },
      shape: { radius: 4, borderWidth: 1, shadow: "soft" },
      background: flat,
    },
  },
  {
    id: "sci-fi",
    name: "Sci-fi",
    theme: {
      colors: {
        bg: "#05080f",
        canvas: "#0a1220",
        panel_bg: "#101c30",
        panel_border: "#1f4a6b",
        panel_header_bg: "#0e2a45",
        panel_header_fg: "#7fe8ff",
        text: "#dbe9f5",
        text_muted: "#8fa8bd",
        link: "#5ac8fa",
        link_missing: "#ff7a8a",
        accent: "#00d1ff",
        success: "#3ddc97",
        warning: "#ffd24a",
        danger: "#ff5a6e",
      },
      fonts: { display: "orbitron", body: "rajdhani" },
      shape: { radius: 2, borderWidth: 1, shadow: "soft" },
      background: flat,
    },
  },
  {
    id: "terror",
    name: "Terror",
    theme: {
      colors: {
        bg: "#0b0506",
        canvas: "#140a0b",
        panel_bg: "#1d0e10",
        panel_border: "#4a1519",
        panel_header_bg: "#2a0e11",
        panel_header_fg: "#e8c4b8",
        text: "#e9dede",
        text_muted: "#a89090",
        link: "#d97a6c",
        link_missing: "#ff9a8a",
        accent: "#e04a50",
        success: "#5aa86b",
        warning: "#d9a441",
        danger: "#e5484d",
      },
      fonts: { display: "creepster", body: "lora" },
      shape: { radius: 2, borderWidth: 1, shadow: "strong" },
      background: flat,
    },
  },
  {
    id: "pixel",
    name: "Pixel",
    theme: {
      colors: {
        bg: "#1a1c2c",
        canvas: "#222438",
        panel_bg: "#2b2e4a",
        panel_border: "#5d6290",
        panel_header_bg: "#3a3f6b",
        panel_header_fg: "#ffe66d",
        text: "#f2f2f8",
        text_muted: "#a9aed0",
        link: "#73eff7",
        link_missing: "#ff8fa3",
        accent: "#ffcd75",
        success: "#38b764",
        warning: "#f4b41b",
        danger: "#ef476f",
      },
      fonts: { display: "press-start-2p", body: "vt323" },
      shape: { radius: 0, borderWidth: 2, shadow: "none" },
      background: flat,
    },
  },
  {
    id: "steampunk",
    name: "Steampunk",
    theme: {
      colors: {
        bg: "#1f140c",
        canvas: "#2a1c11",
        panel_bg: "#3a2818",
        panel_border: "#7a5530",
        panel_header_bg: "#4d3420",
        panel_header_fg: "#f0c987",
        text: "#f1e3cc",
        text_muted: "#c4ab88",
        link: "#e8a95a",
        link_missing: "#ff9a7a",
        accent: "#cd7f32",
        success: "#7dbf6a",
        warning: "#e6b43c",
        danger: "#e0654f",
      },
      fonts: { display: "special-elite", body: "lora" },
      shape: { radius: 3, borderWidth: 2, shadow: "soft" },
      background: flat,
    },
  },
  {
    id: "bosque",
    name: "Bosque",
    theme: {
      colors: {
        bg: "#0f1a12",
        canvas: "#162418",
        panel_bg: "#1e3022",
        panel_border: "#3f6b45",
        panel_header_bg: "#2a4530",
        panel_header_fg: "#d8e8a8",
        text: "#e4eedc",
        text_muted: "#a4bda0",
        link: "#8fd6a0",
        link_missing: "#ffa08a",
        accent: "#b8d45a",
        success: "#6fcf7f",
        warning: "#e6c34a",
        danger: "#e0705a",
      },
      fonts: { display: "cormorant-garamond", body: "merriweather" },
      shape: { radius: 8, borderWidth: 1, shadow: "soft" },
      background: flat,
    },
  },
  {
    id: "maritimo",
    name: "Marítimo",
    theme: {
      colors: {
        bg: "#0b1c2c",
        canvas: "#11293f",
        panel_bg: "#17364f",
        panel_border: "#2f6a8f",
        panel_header_bg: "#1e4a6b",
        panel_header_fg: "#f0e2b6",
        text: "#e8f0f6",
        text_muted: "#9fb9cc",
        link: "#7cc4f0",
        link_missing: "#ff9a8a",
        accent: "#e0b84c",
        success: "#5fd0a0",
        warning: "#f0c24c",
        danger: "#ef6b5f",
      },
      fonts: { display: "playfair-display", body: "inter" },
      shape: { radius: 6, borderWidth: 1, shadow: "soft" },
      background: flat,
    },
  },
  {
    id: "cyberpunk",
    name: "Cyberpunk",
    theme: {
      colors: {
        bg: "#07040d",
        canvas: "#0e0818",
        panel_bg: "#170d28",
        panel_border: "#5b1f8a",
        panel_header_bg: "#22103a",
        panel_header_fg: "#ff4fd8",
        text: "#f2e8ff",
        text_muted: "#b79fd6",
        link: "#3df2ff",
        link_missing: "#ff6b9a",
        accent: "#ff2bd1",
        success: "#39ff88",
        warning: "#ffe14a",
        danger: "#ff4466",
      },
      fonts: { display: "rajdhani", body: "inter" },
      shape: { radius: 0, borderWidth: 1, shadow: "strong" },
      background: flat,
    },
  },
];

/** El estilo como tema completo, sin imagen de fondo. */
export function presetToTheme(preset: ThemePreset): Theme {
  return {
    colors: { ...preset.theme.colors },
    fonts: { ...preset.theme.fonts },
    shape: { ...preset.theme.shape },
    background: { ...preset.theme.background, assetId: null },
  };
}
