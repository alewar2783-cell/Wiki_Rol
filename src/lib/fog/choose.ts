// F9b (niebla de guerra): de las nieblas guardadas de un mapa (una por partida), cuál se muestra.

export type FogRow = { playthroughId: string; updatedAt: string };

/** Instante de una fecha ISO; si no se puede leer, cuenta como la más vieja. */
const time = (iso: string): number => {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? -Infinity : t;
};

/**
 * La fila de la partida activa; si no hay ninguna que coincida (o no hay partida activa), la de
 * `updatedAt` más reciente (en un empate, la primera de la lista). Una sola fila es siempre la más
 * reciente. Sin filas, `null`.
 */
export function chooseFogRow<T extends FogRow>(
  rows: T[],
  activePlaythroughId: string | null,
): T | null {
  if (activePlaythroughId !== null) {
    const active = rows.find((row) => row.playthroughId === activePlaythroughId);
    if (active) return active;
  }
  let best: T | null = null;
  for (const row of rows) {
    if (best === null || time(row.updatedAt) > time(best.updatedAt)) best = row;
  }
  return best;
}
