// F9b (niebla de guerra): de las nieblas guardadas de un mapa (una por partida), cuál se muestra.

export type FogRow = { playthroughId: string; updatedAt: string };

/** Instante de una fecha ISO; si no se puede leer, cuenta como la más vieja. */
const time = (iso: string): number => {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? -Infinity : t;
};

/**
 * Con partida activa: solo la fila de esa partida, o `null` si no tiene (sin fila = el mapa está
 * entero; nunca se muestra la niebla de otra partida). Sin partida activa: la única fila, o la de
 * `updatedAt` más reciente (en un empate, la primera de la lista). Sin filas, `null`.
 */
export function chooseFogRow<T extends FogRow>(
  rows: T[],
  activePlaythroughId: string | null,
): T | null {
  if (activePlaythroughId !== null) {
    return rows.find((row) => row.playthroughId === activePlaythroughId) ?? null;
  }
  let best: T | null = null;
  for (const row of rows) {
    if (best === null || time(row.updatedAt) > time(best.updatedAt)) best = row;
  }
  return best;
}
