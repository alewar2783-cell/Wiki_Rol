// La miniatura del plano de una mazmorra, sin React ni servidor.

/** Lo que se dibuja: `solid` es lo que la partida ya ve y `pending` lo que falta revelar (solo le llega al GM). */
export type DungeonPlan = {
  cols: number;
  rows: number;
  shapes: { x: number; y: number; w: number; h: number; state: "solid" | "pending" }[];
};

/**
 * El plano para un jugador: solo las casillas que la base le mandó como visibles, juntadas en rectángulos. No usa las salas,
 * que pueden seguir más allá de lo que se ve.
 */
export function visiblePlan(floor: { cols: number; rows: number; visible: string }): DungeonPlan {
  const shapes: DungeonPlan["shapes"] = [];
  for (let y = 0; y < floor.rows; y++) {
    const row = floor.visible.slice(y * floor.cols, (y + 1) * floor.cols);
    for (const run of row.matchAll(/1+/g)) {
      const w = run[0].length;
      const above = shapes.find((one) => one.x === run.index && one.w === w && one.y + one.h === y);
      if (above) above.h += 1;
      else shapes.push({ x: run.index, y, w, h: 1, state: "solid" });
    }
  }
  return { cols: floor.cols, rows: floor.rows, shapes };
}
