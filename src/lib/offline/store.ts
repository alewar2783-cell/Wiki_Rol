import type { JournalCopy, SheetCopy } from "./own-copy";
import {
  COPIES,
  type CopyDates,
  DB_NAME,
  DB_VERSION,
  IMAGES,
  META,
  META_KEY,
  type OfflineState,
  OWN,
  readState,
} from "./policy";
import type { ReadingCopy } from "./reading-copy-shape";

// Lo guardado en este dispositivo (IndexedDB). Cada `run` es UNA transacción: así, si alguien cierra sesión o apaga algo
// mientras se está bajando, eso no se guarda (quien escribe mira de quién es la base y qué está prendido al escribir).

export type SavedCopy = ReadingCopy &
  CopyDates & {
    /** Su dirección: la que se visitó, o la que dio el servidor. */
    path: string;
    /** La sección tildada que la trajo. */
    section?: string;
    /** La visitó con la opción de la T4 (las de antes de la T6a no llevan nada: son todas visitadas). */
    visited?: boolean;
  };

export type OwnKind = "sheet" | "journal";
type OwnRow = {
  id: string;
  account: string;
  format: number;
  bytes: number;
  checkedAt: number;
  /** Las imágenes que nombra, en el orden en que conviene bajarlas. */
  images: string[];
};
export type SavedOwn = OwnRow &
  ({ kind: "sheet"; copy: SheetCopy } | { kind: "journal"; copy: JournalCopy });

export type SavedImage = { id: string; blob: Blob; bytes: number };

export type Table<T> = {
  all(): Promise<T[]>;
  get(id: string): Promise<T | undefined>;
  put(row: T): Promise<unknown>;
  delete(id: string): Promise<unknown>;
  clear(): Promise<unknown>;
};

export type Tx = {
  state(): Promise<OfflineState | null>;
  setState(state: OfflineState | null): Promise<unknown>;
  copies: Table<SavedCopy>;
  own: Table<SavedOwn>;
  images: Table<SavedImage>;
};

/** Lo que usa sync.ts (en los tests, una versión en memoria). */
export type OfflineStore = {
  run<T>(mode: "readonly" | "readwrite", work: (tx: Tx) => Promise<T>): Promise<T>;
};

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

function open(): Promise<IDBDatabase> {
  const request = indexedDB.open(DB_NAME, DB_VERSION);
  request.onupgradeneeded = () => {
    const db = request.result;
    // La base de la T4 (versión 1) ya tiene los dos primeros, con lo que esa persona guardó: se conserva
    if (!db.objectStoreNames.contains(COPIES)) db.createObjectStore(COPIES, { keyPath: "id" });
    if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
    db.createObjectStore(OWN, { keyPath: "id" });
    db.createObjectStore(IMAGES, { keyPath: "id" });
  };
  return done(request);
}

const table = <T>(store: IDBObjectStore): Table<T> => ({
  all: () => done(store.getAll() as IDBRequest<T[]>),
  get: (id) => done(store.get(id) as IDBRequest<T | undefined>),
  put: (row) => done(store.put(row)),
  delete: (id) => done(store.delete(id)),
  clear: () => done(store.clear()),
});

export const deviceStore: OfflineStore = {
  async run(mode, work) {
    const db = await open();
    try {
      const tx = db.transaction([COPIES, META, OWN, IMAGES], mode);
      const finished = new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        tx.onerror = () => reject(tx.error);
      });
      const meta = tx.objectStore(META);
      // Si `work` falla, `finished` también: se espera a los dos para no dejar un rechazo suelto
      const [result] = await Promise.all([
        work({
          state: async () => readState(await done(meta.get(META_KEY))),
          setState: (state) =>
            state ? done(meta.put(state, META_KEY)) : done(meta.delete(META_KEY)),
          copies: table(tx.objectStore(COPIES)),
          own: table(tx.objectStore(OWN)),
          images: table(tx.objectStore(IMAGES)),
        }),
        finished,
      ]);
      return result;
    } finally {
      db.close();
    }
  },
};

/** Borra todo lo guardado y apaga todo. */
export const wipe = (store: OfflineStore) =>
  store.run("readwrite", async (tx) => {
    await Promise.all([tx.setState(null), tx.copies.clear(), tx.own.clear(), tx.images.clear()]);
  });
