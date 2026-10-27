/**
 * Evento con el que otras partes de la página (p. ej. "Volver a esta versión") piden al editor
 * que termine el autoguardado. Quien lo lanza pasa un array: el editor mete ahí una promesa que
 * se cumple cuando todo llegó al servidor.
 */
export const SETTLE_AUTOSAVE_EVENT = "wiki:settle-autosave";

/**
 * Tipo de dato con el que viaja un bloque al arrastrarlo. No es "text/plain" a propósito: si no,
 * al soltarlo encima de un bloque de texto, el editor pegaría su id como si fuera texto.
 */
export const BLOCK_DRAG_TYPE = "application/x-wiki-block";
