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
//
// Quien usa esto no recibe «mandá esto» de cada paso: mira `sending` y `seq`. Cada vez que arranca un guardado
// (`sending` pasa a ser un texto nuevo) `seq` sube, así que un efecto puede lanzar exactamente un pedido por `seq`.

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
  /** Cuántos guardados arrancaron en esta edición; sube con cada uno (identifica «el guardado que viaja»). */
  seq: number;
  /**
   * Sube cada vez que lo que se ve cambia «por debajo» del GM: un guardado fallido devuelve la niebla a lo
   * confirmado, o el servidor trae una niebla distinta. Un trazo que empezó en otro `epoch` está armado sobre una
   * base que ya no existe (ver `commitStroke`).
   */
  epoch: number;
};

/** Una edición que parte de la niebla del servidor (`null` o una que no sirve para la grilla = sin niebla). */
export function newFogEdit(server: string | null, cols: number, rows: number): FogEdit {
  const start = server !== null && isValidFog(server, cols, rows) ? server : emptyFog(cols, rows);
  return {
    shown: start,
    confirmed: start,
    sending: null,
    queued: null,
    history: emptyFogHistory(),
    seq: 0,
    epoch: 0,
  };
}

/** Sin nada viajando ni esperando. */
export const isFogIdle = (edit: FogEdit): boolean => edit.sending === null && edit.queued === null;

export const canUndoPaint = (edit: FogEdit): boolean => canUndoFog(edit.history);

/** Hay algún símbolo pintado («1» o «2») en lo que se ve. */
export const hasPaint = (edit: FogEdit): boolean => /[12]/.test(edit.shown);

/** Pide guardar lo que se ve: arranca un guardado si no hay nada en vuelo; si no, lo deja esperando (reemplazando lo anterior). */
function requestSave(edit: FogEdit): FogEdit {
  if (edit.sending === null) {
    if (edit.shown === edit.confirmed) return edit;
    return { ...edit, sending: edit.shown, seq: edit.seq + 1 };
  }
  return { ...edit, queued: edit.shown === edit.sending ? null : edit.shown };
}

/**
 * Termina un trazo que empezó cuando la edición tenía `epochAtStart`. Si en el medio un guardado falló (la niebla
 * volvió a lo confirmado) o el servidor la cambió, el trazo se armó sobre una base que ya no existe y aplicarlo
 * resucitaría lo que falló o pisaría lo nuevo: se DESCARTA (la edición queda como está). Es lo más simple y
 * correcto: rebasar no se puede sin repetir el gesto, y el fallo ya dejó su aviso.
 */
export function commitStroke(edit: FogEdit, draft: string, epochAtStart: number): FogEdit {
  return edit.epoch === epochAtStart ? commitPaint(edit, draft) : edit;
}

/** Un trazo (o rectángulo) terminado: se ve ya, se recuerda cómo estaba para deshacer y se pide guardar. */
export function commitPaint(edit: FogEdit, next: string): FogEdit {
  if (next === edit.shown) return edit;
  return requestSave({ ...edit, shown: next, history: pushFogSnapshot(edit.history, edit.shown) });
}

/** «Deshacer»: vuelve a la niebla anterior y pide guardarla. */
export function undoPaint(edit: FogEdit): FogEdit {
  const { history, cells } = undoFogSnapshot(edit.history);
  if (cells === null) return edit;
  return requestSave({ ...edit, shown: cells, history });
}

/** «Borrar pincel»: deja todo sin pincelar (se puede deshacer). Con la niebla ya vacía no hace nada. */
export function clearPaint(edit: FogEdit): FogEdit {
  return commitPaint(edit, "0".repeat(edit.shown.length));
}

/**
 * «Ocultar piso»: igual que borrar, pero sin deshacer (se olvida el historial): las salas ya se ocultaron y
 * volver a pintar lo de antes no tendría sentido.
 */
export function wipePaint(edit: FogEdit): FogEdit {
  return { ...clearPaint(edit), history: emptyFogHistory() };
}

/**
 * «Deshacer» de «Ocultar piso»: vuelve lo pintado de antes (`cells`), sin pisar lo que se haya pintado después.
 * Si el piso cambió de tamaño en el medio, lo de antes ya no encaja y no se toca nada.
 */
export function restorePaint(edit: FogEdit, cells: string): FogEdit {
  if (cells.length !== edit.shown.length) return edit;
  const shown = Array.from(edit.shown, (now, at) => (now === "0" ? cells[at] : now)).join("");
  return requestSave({ ...edit, shown });
}

/** Una edición que parte de un texto ya conocido (la de un piso que no es el que se está mirando). */
export function fogEditFrom(cells: string): FogEdit {
  return { ...newFogEdit(null, 1, 1), shown: cells, confirmed: cells };
}

/** El guardado que viajaba salió bien: pasa a ser lo confirmado y, si algo esperaba, arranca ese. */
export function saveSucceeded(edit: FogEdit): FogEdit {
  const confirmed = edit.sending ?? edit.confirmed;
  const queued = edit.queued;
  if (queued === null || queued === confirmed) {
    return { ...edit, confirmed, sending: null, queued: null };
  }
  return { ...edit, confirmed, sending: queued, queued: null, seq: edit.seq + 1 };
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
    seq: edit.seq,
    epoch: edit.epoch + 1,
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
  // `seq` sigue contando: quien lanza los guardados no tiene que confundir uno viejo con uno nuevo
  return { ...next, seq: edit.seq, epoch: edit.epoch + 1 };
}

/**
 * Pone al día las ediciones de todos los pisos cuando llega la niebla del servidor del piso que se mira: la de ese
 * piso se adapta (si está quieta) y las de los otros pisos se sueltan salvo que tengan un guardado en vuelo o
 * esperando (esas siguen su camino y, al terminar, ya no hacen falta).
 */
export function reconcileEdits(
  edits: Readonly<Record<string, FogEdit>>,
  floorId: string,
  server: string | null,
  cols: number,
  rows: number,
): Record<string, FogEdit> {
  const next: Record<string, FogEdit> = {};
  for (const [id, edit] of Object.entries(edits)) {
    if (id === floorId) next[id] = adoptServerFog(edit, server, cols, rows);
    else if (!isFogIdle(edit)) next[id] = edit;
  }
  return next;
}
