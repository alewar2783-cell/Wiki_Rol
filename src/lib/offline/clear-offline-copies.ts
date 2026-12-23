import { DB_NAME } from "./policy";
import { deviceStore, type OfflineStore, wipe } from "./store";

/** Al cerrar sesión: no queda nada guardado en el dispositivo, y todo vuelve a estar apagado (T4 y T6a). */
export async function clearOfflineCopies(store: OfflineStore = deviceStore): Promise<void> {
  try {
    await wipe(store);
  } catch {
    // Una pestaña vieja no entiende una base más nueva: se borra entera. Sin IndexedDB, tampoco se pudo guardar nada
    if (typeof indexedDB !== "undefined") indexedDB.deleteDatabase(DB_NAME);
  }
}
