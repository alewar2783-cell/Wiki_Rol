import type { RowStore } from "./idb";
import type { Unsent } from "./unsent";

/** Una lista de filas en memoria: el mismo contrato que `rowStore` (solo para los tests). */
export function memoryRows<T extends { id: string }>(initial: T[] = []) {
  const rows = new Map(initial.map((row) => [row.id, row]));
  const store: RowStore<T> = {
    run: (_mode, work) =>
      work({
        all: async () => [...rows.values()],
        get: async (id) => rows.get(id),
        put: async (row) => rows.set(row.id, row),
        delete: async (id) => rows.delete(id),
        clear: async () => rows.clear(),
      }),
  };
  return { store, rows };
}

export const memoryUnsent = (initial: Unsent[] = []) => memoryRows(initial);
