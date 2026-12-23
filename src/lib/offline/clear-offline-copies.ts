import { type CopyStore, deviceStore } from "./store";

/** Al cerrar sesión: no queda ninguna página guardada en el dispositivo, y la opción vuelve a estar apagada (T4). */
export async function clearOfflineCopies(store: CopyStore = deviceStore): Promise<void> {
  try {
    await store.clear(true);
  } catch {
    // sin IndexedDB o bloqueada: tampoco se pudo guardar nada
  }
}
