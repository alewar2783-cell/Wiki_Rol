// La lista curada de tipografías para títulos y cuerpo de un tema (THEME-04). Son fuentes libres de Google Fonts que la
// app incluye ella misma (src/app/fonts.ts): al navegar no se le pide nada a Google. Si cambia esta lista, cambia también
// `theme_font_ids()` en la migración de temas (lo vigila db-fonts.test.ts); las dos letras de la app son la excepción.

export type FontCategory =
  "sans" | "lectura" | "fantasia" | "maquina" | "manuscrita" | "terror" | "pixel";

export const THEME_FONTS: { id: string; label: string; category: FontCategory }[] = [
  { id: "source-sans-3", label: "Source Sans 3", category: "sans" },
  { id: "inter", label: "Inter", category: "sans" },
  { id: "alegreya", label: "Alegreya", category: "lectura" },
  { id: "lora", label: "Lora", category: "lectura" },
  { id: "eb-garamond", label: "EB Garamond", category: "lectura" },
  { id: "cormorant-garamond", label: "Cormorant Garamond", category: "lectura" },
  { id: "merriweather", label: "Merriweather", category: "lectura" },
  { id: "playfair-display", label: "Playfair Display", category: "lectura" },
  { id: "roboto-slab", label: "Roboto Slab", category: "lectura" },
  { id: "cinzel", label: "Cinzel", category: "fantasia" },
  { id: "medievalsharp", label: "MedievalSharp", category: "fantasia" },
  { id: "uncial-antiqua", label: "Uncial Antiqua", category: "fantasia" },
  { id: "almendra", label: "Almendra", category: "fantasia" },
  { id: "im-fell-english", label: "IM Fell English", category: "fantasia" },
  { id: "special-elite", label: "Special Elite", category: "maquina" },
  { id: "orbitron", label: "Orbitron", category: "maquina" },
  { id: "rajdhani", label: "Rajdhani", category: "maquina" },
  { id: "caveat", label: "Caveat", category: "manuscrita" },
  { id: "creepster", label: "Creepster", category: "terror" },
  { id: "press-start-2p", label: "Press Start 2P", category: "pixel" },
  { id: "vt323", label: "VT323", category: "pixel" },
];

const IDS: ReadonlySet<string> = new Set(THEME_FONTS.map((font) => font.id));

/** ¿Es una fuente de la lista? (lo único que puede entrar al CSS del tema) */
export function isFontId(id: unknown): id is string {
  return typeof id === "string" && IDS.has(id);
}

/** Las letras de la app desde el rediseño: son las de fábrica y la base todavía no las acepta por nombre (ver resolve.ts). */
export const APP_FONTS = { display: "alegreya", body: "source-sans-3" } as const;

export const isAppFont = (id: string): boolean => id === APP_FONTS.display || id === APP_FONTS.body;

/**
 * La variable CSS de esa fuente: `var(--font-lora)`. Solo para ids de la lista.
 * Alegreya va detrás de una fuente que trae solo las cifras de Source Sans 3: su 1 se confunde con una I, así que los
 * números salen siempre con la otra, también en medio de un título.
 */
export function fontVar(id: string): string {
  if (id === "alegreya") return "var(--font-wiki-numeros), var(--font-alegreya)";
  return `var(--font-${id})`;
}
