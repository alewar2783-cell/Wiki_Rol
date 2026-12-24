// Lo mínimo para usar IndexedDB con promesas. Lo comparten la web y la app sin conexión.

export const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** Termina cuando la transacción quedó escrita en el disco. */
export const finished = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    tx.onerror = () => reject(tx.error);
  });

export type Table<T> = {
  all(): Promise<T[]>;
  get(id: string): Promise<T | undefined>;
  put(row: T): Promise<unknown>;
  delete(id: string): Promise<unknown>;
  clear(): Promise<unknown>;
};

export const table = <T>(store: IDBObjectStore): Table<T> => ({
  all: () => done(store.getAll() as IDBRequest<T[]>),
  get: (id) => done(store.get(id) as IDBRequest<T | undefined>),
  put: (row) => done(store.put(row)),
  delete: (id) => done(store.delete(id)),
  clear: () => done(store.clear()),
});

/** Una base con una sola lista de filas: cada `run` es una transacción (en los tests, una versión en memoria). */
export type RowStore<T> = {
  run<R>(mode: "readonly" | "readwrite", work: (rows: Table<T>) => Promise<R>): Promise<R>;
};
export const rowStore = <T>(base: string, name: string): RowStore<T> => ({
  async run(mode, work) {
    const request = indexedDB.open(base, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(name, { keyPath: "id" });
    const db = await done(request);
    try {
      const tx = db.transaction(name, mode);
      const [result] = await Promise.all([work(table<T>(tx.objectStore(name))), finished(tx)]);
      return result;
    } finally {
      db.close();
    }
  },
});

/** Toma un candado mientras dura `work`, también entre pestañas. `wait`: espera su turno; si no, null cuando está tomado. */
export async function withLock<T>(
  name: string,
  wait: boolean,
  work: () => Promise<T>,
): Promise<T | null> {
  // (un navegador sin candados sigue sin ellos)
  const locks = globalThis.navigator?.locks;
  if (!locks) return work();
  return locks.request(name, { ifAvailable: !wait }, async (lock) => (lock ? work() : null));
}
