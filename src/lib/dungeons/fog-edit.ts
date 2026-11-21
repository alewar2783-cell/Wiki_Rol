import { emptyFog, isValidFog } from "./fog";
import {
  canUndoFog,
  emptyFogHistory,
  pushFogSnapshot,
  undoFogSnapshot,
  type FogHistory,
} from "./fog-history";

// La edición de la niebla pintada de UN piso en «Dirigir», como transiciones puras (sin React): qué se ve, qué
// confirmó el servidor, qué se está guardando y qué espera. Cada guardado manda el texto ENTERO de la niebla,
// así que si llegan varios trazos mientras uno viaja alcanza con mandar el último: nunca van dos guardados a la
// vez y nunca uno viejo pisa a uno nuevo. Si un guardado falla se vuelve a lo último que el servidor aceptó.

export type FogEdit = {
  /** Lo que se dibuja ahora (lo confirmado más lo que todavía viaja o espera). */
  shown: string;
  /** El último texto que el servidor aceptó (o que se leyó de él). */
  confirmed: string;
  /** El texto que está viajando; `null` = ningún guardado en vuelo. */
  sending: string | null;
  /** El texto más nuevo, esperando a que termine el que viaja. */
  queued: string | null;
  history: FogHistory;
};

/** El resultado de un paso: la edición nueva y, si hay que guardar algo ahora, el texto a mandar. */
export type FogStep = { edit: FogEdit; send: string | null };

/** Una edición que parte de la niebla del servidor (`null` o una que no sirve para la grilla = sin niebla). */
export function newFogEdit(server: string | null, cols: number, rows: number): FogEdit {
  const start = server !== null && isValidFog(server, cols, rows) ? server : emptyFog(cols, rows);
  return { shown: start, confirmed: start, sending: null, queued: null, history: emptyFogHistory() };
}

/** Sin nada viajando ni esperando. */
export const isFogIdle = (edit: FogEdit): boolean => edit.sending === null && edit.queued === null;

export const canUndoPaint = (edit: FogEdit): boolean => canUndoFog(edit.history);

/** Hay algún símbolo pintado («1» o «2») en lo que se ve. */
export const hasPaint = (edit: FogEdit): boolean => /[12]/.test(edit.shown);

/** Pide guardar lo que se ve: lo manda si no hay nada en vuelo; si no, lo deja esperando (reemplazando lo anterior). */
function requestSave(edit: FogEdit): FogStep {
  if (edit.sending === null) {
    if (edit.shown === edit.confirmed) return { edit, send: null };
    return { edit: { ...edit, sending: edit.shown }, send: edit.shown };
  }
  const queued = edit.shown === edit.sending ? null : edit.shown;
  return { edit: { ...edit, queued }, send: null };
}

/** Un trazo (o rectángulo) terminado: se ve ya, se recuerda cómo estaba para deshacer y se pide guardar. */
export function commitPaint(edit: FogEdit, next: string): FogStep {
  if (next === edit.shown) return { edit, send: null };
  return requestSave({ ...edit, shown: next, history: pushFogSnapshot(edit.history, edit.shown) });
}

/** «Deshacer»: vuelve a la niebla anterior y pide guardarla. */
export function undoPaint(edit: FogEdit): FogStep {
  const { history, cells } = undoFogSnapshot(edit.history);
  if (cells === null) return { edit, send: null };
  return requestSave({ ...edit, shown: cells, history });
}

/** «Borrar pincel»: deja todo sin pincelar (se puede deshacer). Con la niebla ya vacía no hace nada. */
export function clearPaint(edit: FogEdit): FogStep {
  return commitPaint(edit, "0".repeat(edit.shown.length));
}

/**
 * «Ocultar piso»: igual que borrar, pero sin deshacer (se olvida el historial): las salas ya se ocultaron y
 * volver a pintar lo de antes no tendría sentido.
 */
export function wipePaint(edit: FogEdit): FogStep {
  const step = clearPaint(edit);
  return { edit: { ...step.edit, history: emptyFogHistory() }, send: step.send };
}

/** El guardado que viajaba salió bien: pasa a ser lo confirmado y, si algo esperaba, sale ese. */
export function saveSucceeded(edit: FogEdit): FogStep {
  const confirmed = edit.sending ?? edit.confirmed;
  const queued = edit.queued;
  if (queued === null || queued === confirmed) {
    return { edit: { ...edit, confirmed, sending: null, queued: null }, send: null };
  }
  return { edit: { ...edit, confirmed, sending: queued, queued: null }, send: queued };
}

/**
 * El guardado falló: se vuelve a lo último que el servidor aceptó, lo que esperaba se descarta (se armó sobre lo
 * que falló) y el historial se vacía (sus instantáneas ya no encajan con lo que hay).
 */
export function saveFailed(edit: FogEdit): FogEdit {
  return {
    shown: edit.confirmed,
    confirmed: edit.confirmed,
    sending: null,
    queued: null,
    history: emptyFogHistory(),
  };
}

/**
 * Llegó el estado del servidor: con todo quieto se toma como lo que hay (otra pestaña pudo cambiarlo) y se
 * adapta al tamaño del piso. Con un guardado en vuelo no se toca nada: ese guardado va a dejar al servidor al día.
 */
export function adoptServerFog(
  edit: FogEdit,
  server: string | null,
  cols: number,
  rows: number,
): FogEdit {
  if (!isFogIdle(edit)) return edit;
  const next = newFogEdit(server, cols, rows);
  if (next.shown === edit.shown && next.confirmed === edit.confirmed) return edit;
  return next;
}
