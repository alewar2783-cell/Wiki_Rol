import { DB_NAME } from "./policy";

/**
 * Trae lo que guarda y comprueba (sync.ts) solo si en este dispositivo ya hay algo guardado: así quien no lo usa no baja ese
 * código en cada página. Null si no hay nada.
 */
export async function loadSync(): Promise<typeof import("./sync") | null> {
  if (typeof indexedDB === "undefined") return null;
  // Un navegador sin `databases` no lo puede saber: se trae igual
  const known = await indexedDB.databases?.().catch(() => null);
  if (known && !known.some((one) => one.name === DB_NAME)) return null;
  return import("./sync");
}
