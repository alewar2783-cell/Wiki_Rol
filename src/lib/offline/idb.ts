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
