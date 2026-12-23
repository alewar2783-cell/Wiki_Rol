import type { Unsent, UnsentStore } from "./unsent";

/** Lo que falta enviar, en memoria: el mismo contrato que `deviceUnsent` (solo para los tests). */
export function memoryUnsent(initial: Unsent[] = []) {
  const rows = new Map(initial.map((row) => [row.id, row]));
  const store: UnsentStore = {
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
