import { done } from "@/lib/offline/idb";
import type { SavedCopy, SavedImage, SavedOwn } from "@/lib/offline/store";
import { listChanges, type SheetChange } from "@/lib/offline/sheet-changes";
import { listRolls, type OfflineRoll } from "@/lib/offline/rolls";
import { listUnsent, type Unsent } from "@/lib/offline/unsent";
import {
  COPIES,
  DB_NAME,
  IMAGES,
  isExpired,
  META,
  META_KEY,
  OWN,
  OWN_FORMAT,
  type OfflineState,
  readState,
} from "@/lib/offline/policy";

// Lo guardado en el dispositivo, visto desde la app sin conexión. La base la crea y la cambia la web (src/lib/offline): acá
// se abre como esté, sin decir versión, porque puede ser de una publicación anterior o posterior a esta app.

export type Saved = {
  sheets: Extract<SavedOwn, { kind: "sheet" }>[];
  journals: Extract<SavedOwn, { kind: "journal" }>[];
  pages: SavedCopy[];
  state: OfflineState | null;
  /** Qué imágenes están: alguna puede no haber entrado, o se apagó «Con imágenes». */
  images: ReadonlySet<string>;
};
export const nothing: Saved = {
  sheets: [],
  journals: [],
  pages: [],
  state: null,
  images: new Set(),
};

/** Sin crearla: si la base no existe es que nunca se guardó nada. */
async function withDb<T>(work: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const request = indexedDB.open(DB_NAME);
  request.onupgradeneeded = () => request.transaction?.abort();
  const db = await done(request);
  try {
    return await work(db);
  } finally {
    db.close();
  }
}

/** Lo que se puede mostrar: de la cuenta que lo guardó, comprobado hace 7 días o menos y de una forma que esta app entiende. */
export function readable(
  state: OfflineState | null,
  pages: readonly SavedCopy[],
  own: readonly SavedOwn[],
  now: number,
  images: readonly string[] = [],
): Saved {
  if (!state) return nothing;
  const valid = (row: { account: string; checkedAt: number }) =>
    row.account === state.account && !isExpired(row, now);
  const mine = own.filter((row) => valid(row) && row.format === OWN_FORMAT);
  return {
    state,
    sheets: mine.flatMap((row) => (row.kind === "sheet" ? [row] : [])),
    journals: mine.flatMap((row) => (row.kind === "journal" ? [row] : [])),
    pages: pages.filter(valid),
    images: new Set(images),
  };
}

const loadCopies = () =>
  withDb(async (db) => {
    const stores = [COPIES, META, OWN, IMAGES].filter((name) => db.objectStoreNames.contains(name));
    const tx = db.transaction(stores, "readwrite");
    const all = <T>(name: string) =>
      stores.includes(name)
        ? done(tx.objectStore(name).getAll() as IDBRequest<T[]>)
        : Promise.resolve([]);
    const meta = tx.objectStore(META);
    const [raw, pages, own, images] = await Promise.all([
      done(meta.get(META_KEY)),
      all<SavedCopy>(COPIES),
      all<SavedOwn>(OWN),
      stores.includes(IMAGES) ? done(tx.objectStore(IMAGES).getAllKeys()) : [],
    ]);
    // Se usó sin conexión: al volver, la web comprueba todo en vez de esperar su turno
    if (raw) await done(meta.put({ ...raw, used: true }, META_KEY));
    return readable(readState(raw), pages, own, Date.now(), images.map(String));
  });

/**
 * Las copias, y lo que esta cuenta escribió, cambió o tiró y falta enviar, que no vence (T6b a T6d). Si se perdió la sesión no se muestra hasta que
 * vuelva a entrar; y sin saber de quién es el dispositivo, tampoco.
 */
export async function load(): Promise<{
  saved: Saved;
  account: string | null;
  unsent: Unsent[];
  changes: SheetChange[];
  rolls: OfflineRoll[];
}> {
  const saved = await loadCopies();
  const account = saved.state?.closed ? null : (saved.state?.account ?? null);
  if (!account) return { saved, account, unsent: [], changes: [], rolls: [] };
  const [unsent, changes, rolls] = await Promise.all([
    listUnsent(account).catch(() => []),
    listChanges(account).catch(() => []),
    listRolls(account).catch(() => []),
  ]);
  return { saved, account, unsent, changes, rolls };
}

/** Abrir una página cuenta como uso: al llegar al tope se borran las que hace más que no se abren. */
export const markOpened = (id: string) =>
  withDb(async (db) => {
    const store = db.transaction(COPIES, "readwrite").objectStore(COPIES);
    const copy = (await done(store.get(id))) as SavedCopy | undefined;
    if (copy) await done(store.put({ ...copy, openedAt: Date.now() }));
  });

/** Una imagen o una letra del tema. */
export const readSaved = (id: string) =>
  withDb(async (db) => {
    if (!db.objectStoreNames.contains(IMAGES)) return undefined;
    const row = await done(db.transaction(IMAGES).objectStore(IMAGES).get(id));
    return row as SavedImage | undefined;
  });
export const readImage = async (id: string) => (await readSaved(id))?.blob ?? null;
