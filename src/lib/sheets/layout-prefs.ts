import { z } from "zod";

// Cómo acomoda cada jugador su ficha: qué tarjetas están plegadas y si la barra lateral está
// contraída. Por ahora se recuerda en este dispositivo; lo guardado puede venir roto o viejo.

export type SheetLayoutPrefs = {
  folded: string[];
  sideCollapsed: boolean;
  /** Listas en fila compacta (por ejemplo, los objetos). */
  compact: string[];
  /** Los atajos de cada recurso (−50, −10, +10…), por clave del campo. */
  shortcuts: Record<string, number[]>;
};

export const DEFAULT_LAYOUT: SheetLayoutPrefs = {
  folded: [],
  sideCollapsed: false,
  compact: [],
  shortcuts: {},
};

/** Los atajos de un recurso hasta que el jugador arma los suyos. */
export const DEFAULT_SHORTCUTS: readonly number[] = [-50, -10, 10, 50];
const MAX_SHORTCUTS = 8;

/** Con cientos de habilidades comprimidas sigue entrando; son unos 100 KB como mucho. */
export const MAX_FOLDED = 2000;
const MAX_COMPACT = 50;

// Se recorta en vez de rechazar: pasarse del tope o una clave rota no puede borrar todo lo demás
const keyList = (max: number) =>
  z
    .array(z.unknown())
    .transform((list) =>
      list.filter((key): key is string => typeof key === "string" && key.length <= 80).slice(-max),
    );

const stored = z.object({
  folded: keyList(MAX_FOLDED),
  sideCollapsed: z.boolean(),
  compact: keyList(MAX_COMPACT).default([]),
  shortcuts: z
    .record(
      z.string().max(80),
      z.array(z.number().int().min(-1_000_000).max(1_000_000)).max(MAX_SHORTCUTS),
    )
    .default({}),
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

/**
 * Lo que arranca plegado o compacto (el mockup: todo corto de entrada). Para estas claves, estar en
 * la lista guardada quiere decir lo contrario: el jugador la abrió o la agrandó.
 */
export const FOLDED_BY_DEFAULT: readonly string[] = [
  "section:summary:equipment",
  "section:summary:notes",
];
export const COMPACT_BY_DEFAULT: readonly string[] = ["items"];

export function isFolded(prefs: SheetLayoutPrefs, key: string): boolean {
  return prefs.folded.includes(key) !== FOLDED_BY_DEFAULT.includes(key);
}

/** Pliega la tarjeta si estaba abierta y la abre si estaba plegada. */
export function toggleFold(prefs: SheetLayoutPrefs, key: string): SheetLayoutPrefs {
  const folded = prefs.folded.includes(key)
    ? prefs.folded.filter((one) => one !== key)
    : [...prefs.folded, key].slice(-MAX_FOLDED);
  return { ...prefs, folded };
}

/** Pone (o saca) varias claves de la lista guardada de una vez. */
export function setFolds(
  prefs: SheetLayoutPrefs,
  keys: readonly string[],
  listed: boolean,
): SheetLayoutPrefs {
  const rest = prefs.folded.filter((key) => !keys.includes(key));
  return { ...prefs, folded: listed ? [...rest, ...keys].slice(-MAX_FOLDED) : rest };
}

export function toggleSide(prefs: SheetLayoutPrefs): SheetLayoutPrefs {
  return { ...prefs, sideCollapsed: !prefs.sideCollapsed };
}

export function isCompact(prefs: SheetLayoutPrefs, key: string): boolean {
  return prefs.compact.includes(key) !== COMPACT_BY_DEFAULT.includes(key);
}

export function toggleCompact(prefs: SheetLayoutPrefs, key: string): SheetLayoutPrefs {
  return {
    ...prefs,
    compact: prefs.compact.includes(key)
      ? prefs.compact.filter((one) => one !== key)
      : [...prefs.compact, key],
  };
}

export function shortcutsOf(prefs: SheetLayoutPrefs, key: string): readonly number[] {
  return prefs.shortcuts[key] ?? DEFAULT_SHORTCUTS;
}

export function setShortcuts(
  prefs: SheetLayoutPrefs,
  key: string,
  values: readonly number[],
): SheetLayoutPrefs {
  return { ...prefs, shortcuts: { ...prefs.shortcuts, [key]: [...values] } };
}

/** «−50, -10, +10, 50» → [-50, -10, 10, 50]. Nulo si algo no es un entero distinto de cero. */
export function parseShortcuts(text: string): number[] | null {
  const parts = text
    .replace(/[−–]/g, "-")
    .split(/[,;\s]+/)
    .filter((part) => part !== "");
  if (parts.length === 0 || parts.length > MAX_SHORTCUTS) return null;
  const values = parts.map((part) => (/^[+-]?\d{1,7}$/.test(part) ? Number(part) : NaN));
  return values.every((value) => Number.isInteger(value) && value !== 0) ? values : null;
}

/** Cómo se escribe un atajo: −10 o +10. */
export function shortcutText(value: number): string {
  return value > 0 ? `+${value}` : `−${-value}`;
}
