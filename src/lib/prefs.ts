import { z } from "zod";

// Preferencias de la app en este navegador: tamaño de la letra y de la interfaz. No son datos del mundo.
// Se guardan como porcentajes (de una lista cerrada) y se aplican como variables del documento.

export const FONT_SIZES = [90, 100, 115, 130] as const;
export const UI_SIZES = [90, 100, 110] as const;

const schema = z.object({
  font: z
    .number()
    .refine((v) => (FONT_SIZES as readonly number[]).includes(v))
    .catch(100),
  ui: z
    .number()
    .refine((v) => (UI_SIZES as readonly number[]).includes(v))
    .catch(100),
});
export type Prefs = z.infer<typeof schema>;
export const defaultPrefs: Prefs = schema.parse({});

export const PREFS_KEY = "wiki:prefs";

export function readPrefs(raw: string | null): Prefs {
  if (!raw) return defaultPrefs;
  try {
    return schema.parse(JSON.parse(raw));
  } catch {
    return defaultPrefs;
  }
}

/** Letra: el tamaño base del documento (todo lo que va en rem la sigue). Interfaz: el zoom del marco. */
export function applyPrefs(prefs: Prefs, root: HTMLElement) {
  root.style.fontSize = prefs.font === 100 ? "" : `${prefs.font}%`;
  if (prefs.ui === 100) root.style.removeProperty("--ui-zoom");
  else root.style.setProperty("--ui-zoom", String(prefs.ui / 100));
}
