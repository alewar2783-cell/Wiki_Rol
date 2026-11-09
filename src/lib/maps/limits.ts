// Tamaños y límites de los mapas (F8b). Los usa el navegador (para avisar y achicar antes de subir)
// y el servidor (que no confía en el navegador). Deben coincidir con las reglas de la base.

/** Lado máximo, en píxeles, de la imagen base y de cada capa. */
export const MAX_MAP_SIDE = 8000;
/** Lado máximo de la miniatura de la lista de mapas. */
export const THUMB_SIDE = 480;

/** Desde acá se rechaza la imagen (ya comprimida). Igual al límite del bucket world-assets (30 MiB). */
export const MAX_MAP_BYTES = 30 * 1024 * 1024;
/** Desde acá se avisa de que consume mucha transferencia. */
export const WARN_MAP_BYTES = 10 * 1024 * 1024;

export const MAX_LAYERS = 12;
export const MAX_PINS = 300;

export const MAX_MAP_NAME = 120;
export const MAX_LAYER_NAME = 60;
export const MAX_PIN_LABEL = 80;
