// Las reglas de lo que se guarda para leer sin internet (T4, NFR-04c). Funciones puras.
// El nombre de la base, los almacenes y el vencimiento están repetidos en public/sin-conexion.js, que no puede importar
// nada de acá: src/lib/offline/reader.test.ts comprueba que coincidan.

export const DB_NAME = "wiki-sin-internet";
export const DB_VERSION = 1;
/** Las copias, por id de página. */
export const COPIES = "copias";
/** Una sola fila («state»): de qué cuenta es lo guardado. Si no está, la opción está apagada. */
export const META = "estado";
export const META_KEY = "state";

export const MAX_COPIES = 200;
export const MAX_BYTES = 20 * 1024 * 1024;
/** Cuánto vale una copia desde la última vez que el servidor la confirmó. */
export const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
/** Una fecha más adelantada que esto es un reloj cambiado: la copia no vale. */
const CLOCK_SLACK_MS = 24 * 60 * 60 * 1000;

export type CopyDates = {
  id: string;
  /** Cuánto ocupa. */
  bytes: number;
  /** La última vez que el servidor dijo que esta copia era lo que la persona ve. */
  checkedAt: number;
  /** La última vez que se abrió, con o sin internet. */
  openedAt: number;
};

export function isExpired(copy: Pick<CopyDates, "checkedAt">, now: number): boolean {
  const age = now - copy.checkedAt;
  return !(age <= MAX_AGE_MS && age >= -CLOCK_SLACK_MS);
}

/** Qué copias hay que borrar: las vencidas y, si no entran, las que hace más que no se abren. */
export function toEvict(copies: readonly CopyDates[], now: number): string[] {
  const drop: string[] = [];
  let count = 0;
  let bytes = 0;
  for (const copy of [...copies].sort((a, b) => b.openedAt - a.openedAt)) {
    if (!isExpired(copy, now) && count < MAX_COPIES && bytes + copy.bytes <= MAX_BYTES) {
      count += 1;
      bytes += copy.bytes;
    } else drop.push(copy.id);
  }
  return drop;
}
