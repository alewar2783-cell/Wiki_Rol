import { cloneMask, type FogMask } from "./mask";

// F9b (niebla de guerra): historial de deshacer como funciones puras. Solo hacia atrás (no hay rehacer):
// cada trazo, rectángulo o botón de "revelar todo" guarda antes una copia de la máscara.

export type FogHistory = { past: FogMask[] };

/** Cuántas copias se recuerdan como máximo (cada una pesa como mucho ~32 KB). */
export const FOG_HISTORY_LIMIT = 20;

export function emptyHistory(): FogHistory {
  return { past: [] };
}

/**
 * Guarda una copia de `mask` (mutar la original después no cambia lo guardado). Si se pasa del tope,
 * descarta la más vieja.
 */
export function pushSnapshot(history: FogHistory, mask: FogMask): FogHistory {
  const past = [...history.past, cloneMask(mask)];
  return {
    past: past.length > FOG_HISTORY_LIMIT ? past.slice(past.length - FOG_HISTORY_LIMIT) : past,
  };
}

/** Quita la última copia y la devuelve; sin nada que deshacer, `mask` es `null` y el historial no cambia. */
export function undoSnapshot(history: FogHistory): { history: FogHistory; mask: FogMask | null } {
  const mask = history.past.at(-1);
  if (mask === undefined) return { history, mask: null };
  return { history: { past: history.past.slice(0, -1) }, mask };
}

export const canUndo = (history: FogHistory): boolean => history.past.length > 0;
