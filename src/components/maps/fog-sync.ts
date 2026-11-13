import { shouldAdoptServerMask } from "./fog-tools";

// F9b (niebla de guerra): la sincronía entre la máscara de trabajo del GM y lo que llega del servidor,
// como pasos puros (sin React). Regla de oro: una lectura del servidor se EVALÚA UNA SOLA VEZ, cuando
// llega. Si en ese momento hay cambios sin guardar o un trazo en curso, se aplaza (`deferred`) y solo esa
// lectura se vuelve a mirar después; nunca se relee «la última vista», que tras un guardado propio sigue
// siendo la anterior al guardado y revertiría los trazos.

/** Cuántas máscaras (la primera leída, las guardadas, las adoptadas) se recuerdan para reconocer lecturas atrasadas. */
export const SEEN_KEPT = 8;

export type SyncState = {
  /** La máscara (base64) que el servidor tiene según lo último guardado o adoptado. */
  known: string | null;
  /** Máscaras ya vistas (adoptadas o guardadas por el GM): una lectura igual a alguna es un eco atrasado. */
  seen: readonly string[];
  /** Una lectura que llegó con cambios sin guardar o un trazo en curso, a evaluar después. */
  deferred: string | null;
};

export const initialSync = (): SyncState => ({ known: null, seen: [], deferred: null });

const remember = (seen: readonly string[], mask: string): string[] =>
  [...seen.filter((item) => item !== mask), mask].slice(-SEEN_KEPT);

export type SyncOutcome = {
  state: SyncState;
  /** La máscara (base64) que hay que poner como máscara de trabajo, o `null` si no cambia nada. */
  adopt: string | null;
};

function decide(state: SyncState, incoming: string): SyncOutcome {
  const next = { ...state, deferred: null };
  if (!shouldAdoptServerMask({ incoming, current: state.known, dirty: false, saved: state.seen })) {
    return { state: next, adopt: null };
  }
  return {
    state: { known: incoming, seen: remember(state.seen, incoming), deferred: null },
    adopt: incoming,
  };
}

/**
 * Llega una lectura del servidor. Con `busy` (cambios sin guardar o un trazo en curso) se aplaza y no se
 * adopta; si no, se decide ya.
 */
export function receive(state: SyncState, incoming: string, busy: boolean): SyncOutcome {
  if (busy) return { state: { ...state, deferred: incoming }, adopt: null };
  return decide(state, incoming);
}

/**
 * Terminó un gesto que no cambió nada y no queda nada sin guardar: se evalúa la lectura aplazada, si la
 * hay. Sin lectura aplazada no se hace nada (no se relee lo ya visto).
 */
export function settle(state: SyncState): SyncOutcome {
  if (state.deferred === null) return { state, adopt: null };
  return decide(state, state.deferred);
}

/**
 * El guardado terminó bien y no hay nada más sin guardar: el servidor ya tiene `packed`. La lectura
 * aplazada se descarta: el guardado propio es posterior a ella (última escritura gana) y su eco
 * confirmará el resultado.
 */
export function didSave(state: SyncState, packed: string): SyncState {
  return { known: packed, seen: remember(state.seen, packed), deferred: null };
}
