import { COPIES, type CopyDates, DB_NAME, DB_VERSION, META, META_KEY } from "./policy";
import type { ReadingCopy } from "./reading-copy";

// Las copias en este dispositivo (IndexedDB). Cada operación es UNA transacción: así, si alguien cierra sesión o apaga la
// opción mientras se está bajando una página, esa página no se guarda (`put` mira de quién es la base al escribir).

export type SavedCopy = ReadingCopy &
  CopyDates & {
    /** La dirección con que se visitó. */
    path: string;
  };

/** Lo que usa sync.ts (en los tests, una versión en memoria). */
export type CopyStore = {
  /** De qué cuenta es lo guardado; null si la opción está apagada. */
  owner(): Promise<string | null>;
  /** Prende la opción para esta cuenta, vacía. */
  start(account: string): Promise<void>;
  list(): Promise<SavedCopy[]>;
  /** Guarda solo si la opción sigue prendida para la cuenta de la copia. */
  put(copy: SavedCopy): Promise<boolean>;
  /** El servidor confirmó estas versiones. */
  confirm(copies: { id: string; version: string }[], checkedAt: number): Promise<void>;
  remove(ids: string[]): Promise<void>;
  /** Borra las copias; con `turnOff`, también apaga la opción. */
  clear(turnOff: boolean): Promise<void>;
};

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

function open(): Promise<IDBDatabase> {
  const request = indexedDB.open(DB_NAME, DB_VERSION);
  request.onupgradeneeded = () => {
    request.result.createObjectStore(COPIES, { keyPath: "id" });
    request.result.createObjectStore(META);
  };
  return done(request);
}

/** Corre `run` en una transacción y espera a que quede escrita. */
async function transaction<T>(
  mode: IDBTransactionMode,
  run: (copies: IDBObjectStore, meta: IDBObjectStore) => Promise<T>,
): Promise<T> {
  const db = await open();
  try {
    const tx = db.transaction([COPIES, META], mode);
    const finished = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
    // Si `run` falla, `finished` también: se espera a los dos para no dejar un rechazo suelto
    const [result] = await Promise.all([
      run(tx.objectStore(COPIES), tx.objectStore(META)),
      finished,
    ]);
    return result;
  } finally {
    db.close();
  }
}

const ownerIn = async (meta: IDBObjectStore): Promise<string | null> => {
  const state: unknown = await done(meta.get(META_KEY));
  const account = (state as { account?: unknown } | undefined)?.account;
  return typeof account === "string" ? account : null;
};

export const deviceStore: CopyStore = {
  owner: () => transaction("readonly", (_copies, meta) => ownerIn(meta)),
  start: (account) =>
    transaction("readwrite", async (copies, meta) => {
      copies.clear();
      await done(meta.put({ account }, META_KEY));
    }),
  list: () => transaction("readonly", (copies) => done(copies.getAll() as IDBRequest<SavedCopy[]>)),
  put: (copy) =>
    transaction("readwrite", async (copies, meta) => {
      if ((await ownerIn(meta)) !== copy.account) return false;
      await done(copies.put(copy));
      return true;
    }),
  confirm: (confirmed, checkedAt) =>
    transaction("readwrite", async (copies) => {
      for (const { id, version } of confirmed) {
        const saved = (await done(copies.get(id))) as SavedCopy | undefined;
        if (saved?.version === version) await done(copies.put({ ...saved, checkedAt }));
      }
    }),
  remove: (ids) =>
    transaction("readwrite", async (copies) => {
      for (const id of ids) await done(copies.delete(id));
    }),
  clear: (turnOff) =>
    transaction("readwrite", async (copies, meta) => {
      if (turnOff) meta.delete(META_KEY);
      await done(copies.clear());
    }),
};
