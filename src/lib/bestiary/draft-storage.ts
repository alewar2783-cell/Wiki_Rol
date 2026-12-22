// Dónde se guarda lo que queda a medio armar en el bestiario. Sin dependencias: también lo usa «Cerrar sesión», que está
// en todas las pantallas.

const PREFIX = "wiki:bestiary:v1:";
const CHANGED = "wiki:bestiary-draft";
export const draftKey = (worldId: string, userId: string) => `${PREFIX}${worldId}:${userId}`;

/** Lo último escrito: sirve aunque el navegador no deje guardar. */
const memory = new Map<string, string>();

export function readDraft(key: string): string | null {
  const kept = memory.get(key);
  if (kept !== undefined) return kept;
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function writeDraft(key: string, text: string): void {
  memory.set(key, text);
  try {
    globalThis.localStorage.setItem(key, text);
  } catch {
    // almacenamiento bloqueado o lleno: se pierde solo al recargar
  }
  globalThis.dispatchEvent?.(new Event(CHANGED));
}

export function subscribeDraft(onChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key?.startsWith(PREFIX)) memory.delete(event.key); // lo cambió otra pestaña
    onChange();
  };
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** Al cerrar sesión: lo armado por el GM no es de quien venga después en esta computadora. */
export function clearBestiaryDrafts(): void {
  memory.clear();
  try {
    const storage = globalThis.localStorage;
    if (!storage) return;
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
    for (const key of keys) if (key?.startsWith(PREFIX)) storage.removeItem(key);
  } catch {
    // almacenamiento bloqueado
  }
}
