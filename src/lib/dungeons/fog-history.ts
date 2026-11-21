// Historial de deshacer de la niebla pintada (mazmorras 2b) como funciones puras. Solo hacia atrás (no hay
// rehacer): antes de cada trazo, rectángulo o «Borrar pincel» se guarda el texto de la niebla del piso.
// Los textos son inmutables, así que no hace falta clonarlos como en `src/lib/fog/history.ts`.

export type FogHistory = { past: string[] };

/** Cuántas instantáneas se recuerdan como máximo (cada una pesa como mucho 3600 caracteres). */
export const FOG_HISTORY_LIMIT = 20;

export function emptyFogHistory(): FogHistory {
  return { past: [] };
}

/** Guarda el texto de la niebla. Si se pasa del tope, descarta la más vieja. */
export function pushFogSnapshot(history: FogHistory, cells: string): FogHistory {
  const past = [...history.past, cells];
  return {
    past: past.length > FOG_HISTORY_LIMIT ? past.slice(past.length - FOG_HISTORY_LIMIT) : past,
  };
}

/** Quita la última instantánea y la devuelve; sin nada que deshacer, `cells` es `null` y el historial no cambia. */
export function undoFogSnapshot(history: FogHistory): {
  history: FogHistory;
  cells: string | null;
} {
  const cells = history.past.at(-1);
  if (cells === undefined) return { history, cells: null };
  return { history: { past: history.past.slice(0, -1) }, cells };
}

export const canUndoFog = (history: FogHistory): boolean => history.past.length > 0;
