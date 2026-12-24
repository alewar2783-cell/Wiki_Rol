// Al cerrar sesión: ningún audio, mapa ni imagen queda en el dispositivo para la persona que venga después. El nombre de la
// caché es el mismo que usa public/sw.js; «wiki.audio.v1» es la clave de src/lib/audio/persist.ts.
export const AUDIO_CACHE_NAME = "wiki-audio-v1";
/** La de public/sw-images.js. */
export const IMAGE_CACHE_NAME = "wiki-imagenes-v1";
const SAVED_PLAYER_KEY = "wiki.audio.v1";

export async function clearAudioData(): Promise<void> {
  try {
    await globalThis.caches?.delete(AUDIO_CACHE_NAME);
    await globalThis.caches?.delete(IMAGE_CACHE_NAME);
  } catch {
    // sin Cache API o sin permiso: no hay nada que borrar
  }
  try {
    globalThis.localStorage?.removeItem(SAVED_PLAYER_KEY);
  } catch {
    // almacenamiento bloqueado
  }
}
