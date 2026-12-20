import { z } from "zod";

// Cómo acomoda cada jugador su ficha: qué tarjetas están plegadas y si la barra lateral está
// contraída. Por ahora se recuerda en este dispositivo; lo guardado puede venir roto o viejo.

export type SheetLayoutPrefs = {
  folded: string[];
  sideCollapsed: boolean;
  /** Listas en fila compacta (por ejemplo, los objetos). */
  compact: string[];
};

export const DEFAULT_LAYOUT: SheetLayoutPrefs = { folded: [], sideCollapsed: false, compact: [] };

const stored = z.object({
  folded: z.array(z.string().max(80)).max(200),
  sideCollapsed: z.boolean(),
  compact: z.array(z.string().max(80)).max(50).default([]),
});

export function layoutStorageKey(sheetId: string): string {
  return `wiki-sheet-layout:${sheetId}`;
}

export function readLayout(raw: string | null): SheetLayoutPrefs {
  if (!raw) return DEFAULT_LAYOUT;
  try {
    const parsed = stored.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : DEFAULT_LAYOUT;
  } catch {
    return DEFAULT_LAYOUT;
  }
}

export function isFolded(prefs: SheetLayoutPrefs, key: string): boolean {
  return prefs.folded.includes(key);
}

/** Pliega la tarjeta si estaba abierta y la abre si estaba plegada. */
export function toggleFold(prefs: SheetLayoutPrefs, key: string): SheetLayoutPrefs {
  const folded = isFolded(prefs, key)
    ? prefs.folded.filter((one) => one !== key)
    : [...prefs.folded, key];
  return { ...prefs, folded };
}

export function toggleSide(prefs: SheetLayoutPrefs): SheetLayoutPrefs {
  return { ...prefs, sideCollapsed: !prefs.sideCollapsed };
}

export function isCompact(prefs: SheetLayoutPrefs, key: string): boolean {
  return prefs.compact.includes(key);
}

export function toggleCompact(prefs: SheetLayoutPrefs, key: string): SheetLayoutPrefs {
  return {
    ...prefs,
    compact: isCompact(prefs, key)
      ? prefs.compact.filter((one) => one !== key)
      : [...prefs.compact, key],
  };
}
