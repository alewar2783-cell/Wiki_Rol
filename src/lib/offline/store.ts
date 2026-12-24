import { done, finished, table, type Table } from "./idb";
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
    /** Si la trajo «Toda la wiki», de qué sección es; las sueltas no llevan nada. */
    group?: { id: string; title: string };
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

/** Una imagen o una letra del tema (letters.ts), que además dice qué grosores trae. */
export type SavedImage = { id: string; blob: Blob; bytes: number; weight?: string };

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

export const deviceStore: OfflineStore = {
  async run(mode, work) {
    const db = await open();
    try {
      const tx = db.transaction([COPIES, META, OWN, IMAGES], mode);
      const written = finished(tx);
      const meta = tx.objectStore(META);
      // Si `work` falla, `written` también: se espera a los dos para no dejar un rechazo suelto
      const [result] = await Promise.all([
        work({
          state: async () => readState(await done(meta.get(META_KEY))),
          setState: (state) =>
            state ? done(meta.put(state, META_KEY)) : done(meta.delete(META_KEY)),
          copies: table(tx.objectStore(COPIES)),
          own: table(tx.objectStore(OWN)),
          images: table(tx.objectStore(IMAGES)),
        }),
        written,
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
