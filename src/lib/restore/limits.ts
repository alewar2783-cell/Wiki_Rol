export const MAX_ZIP_BYTES = 200 * 1024 ** 2;
export const MAX_ROWS = 500_000;
/** El límite del almacenamiento por archivo. */
export const MAX_FILE_BYTES = 30 * 1024 ** 2;
/** El espacio gratis para los archivos de todos los mundos. */
export const FREE_SPACE_BYTES = 1024 ** 3;

/** Dónde guarda la app los archivos de un mundo: su carpeta (o una de adentro) y un nombre sin nada raro. */
export const FILE_PATH = /^[\w-]{1,60}(\/[\w-]{1,100}){1,4}\.(webp|mp3|ogg|wav|m4a)$/;
