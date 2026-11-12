import type { EditorDoc } from "./schema";

// F9a (editor de imágenes): historial de deshacer/rehacer como funciones puras.
// No usa Zustand ni React: el componente del editor lo envuelve en su propio estado.

export type History = { past: EditorDoc[]; present: EditorDoc; future: EditorDoc[] };

/** Cuántos pasos hacia atrás se recuerdan como máximo. */
export const HISTORY_LIMIT = 50;

/** Historial nuevo: el documento inicial es el presente, sin pasado ni futuro. */
export function createHistory(doc: EditorDoc): History {
  return { past: [], present: doc, future: [] };
}

/**
 * Registra un cambio: el presente pasa al pasado, `next` es el nuevo presente y el futuro
 * se descarta. Si `next` es el mismo objeto que el presente no hay cambio y se devuelve el historial tal cual.
 */
export function commit(history: History, next: EditorDoc): History {
  if (next === history.present) return history;
  const past = [...history.past, history.present];
  // Si se pasa del tope, se descartan los más viejos (el principio del arreglo).
  return {
    past: past.length > HISTORY_LIMIT ? past.slice(past.length - HISTORY_LIMIT) : past,
    present: next,
    future: [],
  };
}

/** Vuelve un paso atrás; sin pasado devuelve el mismo historial. */
export function undo(history: History): History {
  const previous = history.past.at(-1);
  if (previous === undefined) return history;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

/** Rehace un paso deshecho; sin futuro devuelve el mismo historial. */
export function redo(history: History): History {
  const [next, ...rest] = history.future;
  if (next === undefined) return history;
  return {
    past: [...history.past, history.present],
    present: next,
    future: rest,
  };
}

export const canUndo = (history: History): boolean => history.past.length > 0;
export const canRedo = (history: History): boolean => history.future.length > 0;
