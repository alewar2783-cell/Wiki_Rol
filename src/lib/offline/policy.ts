// Las reglas de lo que se guarda para usar sin internet (T4 y T6a, NFR-04c). Funciones puras y sin dependencias: las usan la
// web y la app sin conexión (src/sin-conexion).

export const DB_NAME = "wiki-sin-internet";
export const DB_VERSION = 2;
/** Las copias de páginas de la wiki, por id de página. */
export const COPIES = "copias";
/** Una sola fila («state», OfflineState): de quién es lo guardado y qué eligió. Si no está, todo está apagado. */
export const META = "estado";
export const META_KEY = "state";
/** Mi ficha y mi diario (T6a). */
export const OWN = "propio";
/** Las imágenes de la ficha, el diario y la wiki, achicadas (T6a y T6e). */
export const IMAGES = "imagenes";

/** Lo escrito sin conexión y sin enviar (T6b), en otra base: ver unsent.ts. */
export const UNSENT_DB = "wiki-sin-enviar";
/** Se avisa en la ventana cuando se envió algo, o el servidor no lo aceptó (`detail`: cuántas de cada una). */
export const UNSENT_EVENT = "wiki:sin-enviar";
export type UnsentDetail = { sent: number; refused: number };
/** Los cambios de la ficha hechos sin conexión (T6c), también en su propia base: ver sheet-changes.ts. */
export const CHANGES_DB = "wiki-cambios-ficha";
/** Se avisa en la ventana cuando el servidor contestó por alguno. */
export const CHANGES_EVENT = "wiki:cambios-ficha";
/** Las tiradas hechas sin conexión (T6d), también en su propia base: ver rolls.ts. */
export const ROLLS_DB = "wiki-tiradas";
/** Se avisa en la ventana cuando el servidor contestó por alguna. */
export const ROLLS_EVENT = "wiki:tiradas";

export const MAX_COPIES = 1000;
export const MAX_BYTES = 20 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 30 * 1024 * 1024;
/** Cuántas páginas se arman por pedido, al bajar una sección y al comprobar. */
export const SECTION_BATCH = 50;
export const CHECK_BATCH = 200;
/** Cuánto vale una copia desde la última vez que el servidor la confirmó. */
export const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
/** Una fecha más adelantada que esto es un reloj cambiado: la copia no vale. */
const CLOCK_SLACK_MS = 24 * 60 * 60 * 1000;
/** La forma de la copia de la ficha y del diario. Sube al cambiarla: la app sin conexión solo abre las de su forma. */
export const OWN_FORMAT = 7;

export type SavedSection = { id: string; title: string; worldSlug: string; worldName: string };

/** Qué eligió guardar una persona en este dispositivo. */
export type OfflineState = {
  account: string;
  /** Guardar las páginas que visita: la opción de la T4. Ya no se ofrece; quien la tenía la conserva. */
  visits: boolean;
  sheet: boolean;
  journal: boolean;
  sections: SavedSection[];
  /** Con imágenes, la ficha y la wiki (T6e). Las del diario van siempre con él. */
  sheetImages: boolean;
  wikiImages: boolean;
  /** Alguna imagen no entró por el tope. */
  imagesLeft?: boolean;
  /** Una sección no entró entera por los topes. */
  partial: boolean;
  /** Cuándo se comprobó por última vez toda la wiki guardada, y la ficha y el diario. */
  wikiAt: number;
  ownAt: number;
  /** La versión que mandó el servidor de cada cosa propia, para no volver a bajar lo mismo. */
  tags: { sheet?: string; journal?: string };
  /** Se abrió sin conexión después de la última comprobación: al volver se comprueba todo ya. */
  used: boolean;
  /** Se perdió la sesión sin cerrarla acá: hasta que esta cuenta vuelva a entrar, lo que no envió no se muestra (T6b). */
  closed?: boolean;
};

export const emptyState = (account: string): OfflineState => ({
  account,
  visits: false,
  sheet: false,
  journal: false,
  sections: [],
  // La ficha siempre las trajo; la wiki, nunca
  sheetImages: true,
  wikiImages: false,
  partial: false,
  wikiAt: 0,
  ownAt: 0,
  tags: {},
  used: false,
});

/** Lo guardado como está. Lo de la T4 solo tiene la cuenta: era «guardar las que visito». */
export function readState(raw: unknown): OfflineState | null {
  const saved = raw as Partial<OfflineState> | null | undefined;
  if (!saved || typeof saved.account !== "string") return null;
  return { ...emptyState(saved.account), visits: saved.visits ?? true, ...saved };
}

/** ¿Queda algo prendido? Si no, no hay nada que recordar en el dispositivo. */
export const anythingOn = (state: OfflineState) =>
  state.visits || state.sheet || state.journal || state.sections.length > 0;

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

/** Cuánto ocupa algo guardado como datos. */
export const sizeOf = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;

/** Qué copias hay que borrar: las vencidas y, si no entran, las que hace más que no se abren. `taken`: lo que ocupa lo propio. */
export function toEvict(copies: readonly CopyDates[], now: number, taken = 0): string[] {
  const drop: string[] = [];
  let count = 0;
  let bytes = taken;
  for (const copy of [...copies].sort((a, b) => b.openedAt - a.openedAt)) {
    if (!isExpired(copy, now) && count < MAX_COPIES && bytes + copy.bytes <= MAX_BYTES) {
      count += 1;
      bytes += copy.bytes;
    } else drop.push(copy.id);
  }
  return drop;
}
