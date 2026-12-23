import { done, finished, table, type Table } from "./idb";
import { UNSENT_DB } from "./policy";

// Lo escrito en el diario sin conexión y todavía sin enviar (T6b, NFR-04c). Vive en una base APARTE de las copias
// (policy.ts): nada de lo que borra copias —cerrar sesión, otra cuenta, el vencimiento, una pestaña vieja— la toca. Cada fila
// es de una cuenta, y todo lo que se lee de acá pide la cuenta: otra persona no ve ni cuántas hay. La usan la web, que envía,
// y la app sin conexión, que escribe.

const STORE = "envios";
/** Quien está escribiendo, o enviando, tiene este candado: así no se envía a mitad de una frase, ni dos veces a la vez. */
const LOCK = "wiki-sin-enviar";
/** Hasta dónde llega un texto. */
export const MAX_UNSENT_CHARS = 10_000;

export type Unsent = {
  /** El identificador del envío: con el mismo, el servidor no lo guarda dos veces. */
  id: string;
  account: string;
  /** Cuándo se escribió (el reloj del dispositivo). */
  at: number;
  participation: string;
  /** El diario, y de quién es, para mostrarlo aunque su copia ya no esté. */
  journal: string;
  name: string;
  worldName: string;
  /** El capítulo que se siguió o se cambió; null = una nota nueva. `title`: su título, o el del capítulo que abra la nota. */
  chapter: string | null;
  title: string;
  /** El párrafo que se cambió y la versión que se vio. */
  block: { id: string; seen: string } | null;
  text: string;
  /** Se intentó enviar y no hubo respuesta: puede haber llegado, así que ya no se cambia. */
  tried?: true;
  /** El servidor no lo aceptó (ya no tiene acceso, o el diario no está): queda para copiarlo. */
  refusedAt?: number;
};

const two = (value: number) => String(value).padStart(2, "0");
/** «23/12 21:40», con la hora del dispositivo: el servidor no sabe en qué huso horario se escribió. */
export function stampOf(at: number): string {
  const date = new Date(at);
  return `${date.getDate()}/${date.getMonth() + 1} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

/** Como OfflineStore: cada `run` es una transacción (en los tests, una versión en memoria). */
export type UnsentStore = {
  run<T>(mode: "readonly" | "readwrite", work: (rows: Table<Unsent>) => Promise<T>): Promise<T>;
};

export const deviceUnsent: UnsentStore = {
  async run(mode, work) {
    const request = indexedDB.open(UNSENT_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    const db = await done(request);
    try {
      const tx = db.transaction(STORE, mode);
      const [result] = await Promise.all([work(table(tx.objectStore(STORE))), finished(tx)]);
      return result;
    } finally {
      db.close();
    }
  },
};

/** Lo que esta cuenta escribió y falta enviar, en el orden en que lo escribió. */
export const listUnsent = (account: string, store: UnsentStore = deviceUnsent): Promise<Unsent[]> =>
  store.run("readonly", async (rows) =>
    (await rows.all())
      .filter((row) => row.account === account)
      .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id)),
  );

/** Guarda lo que se está escribiendo; sin texto, no queda nada. */
export const keepUnsent = (row: Unsent, store: UnsentStore = deviceUnsent) =>
  store.run("readwrite", async (rows) => {
    if (row.text.trim()) await rows.put(row);
    else await rows.delete(row.id);
  });

export const dropUnsent = (ids: readonly string[], store: UnsentStore = deviceUnsent) =>
  store.run("readwrite", async (rows) => {
    for (const id of ids) await rows.delete(id);
  });

/** Toma el candado mientras dura `work`. `wait`: espera su turno; si no, devuelve null cuando está tomado. */
export async function withUnsentLock<T>(wait: boolean, work: () => Promise<T>): Promise<T | null> {
  // (un navegador sin candados sigue sin ellos: lo peor es un envío a mitad de una frase)
  const locks = globalThis.navigator?.locks;
  if (!locks) return work();
  return locks.request(LOCK, { ifAvailable: !wait }, async (lock) => (lock ? work() : null));
}
