import { CHANGES_DB, DB_NAME, ROLLS_DB, UNSENT_DB } from "./policy";

/** ¿Hay algo guardado en este dispositivo? Un navegador sin `databases` no lo puede saber: se supone que sí. */
async function hasAny(names: readonly string[]): Promise<boolean> {
  if (typeof indexedDB === "undefined") return false;
  const known = await indexedDB.databases?.().catch(() => null);
  return !known || known.some((one) => one.name !== undefined && names.includes(one.name));
}

/**
 * Trae lo que guarda y comprueba (sync.ts) solo si en este dispositivo ya hay algo guardado: así quien no lo usa no baja ese
 * código en cada página. Null si no hay nada.
 */
export const loadSync = async (): Promise<typeof import("./sync") | null> =>
  (await hasAny([DB_NAME, UNSENT_DB, CHANGES_DB, ROLLS_DB])) ? import("./sync") : null;

/** Lo mismo para el aviso de lo que falta enviar, al cerrar sesión (T6b). */
export const loadSignOut = async (): Promise<
  typeof import("@/components/offline/unsent-sign-out") | null
> =>
  (await hasAny([UNSENT_DB, CHANGES_DB, ROLLS_DB]))
    ? import("@/components/offline/unsent-sign-out")
    : null;

/** Y lo que dibuja una copia guardada mientras llega la página de verdad. */
export const loadQuick = async (): Promise<
  typeof import("@/components/offline/quick-view") | null
> => ((await hasAny([DB_NAME])) ? import("@/components/offline/quick-view") : null);
