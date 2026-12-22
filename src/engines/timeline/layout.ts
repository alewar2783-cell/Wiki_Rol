import type { Pill, Placed, Point } from "./types";

// Apilado de las pastillas sobre el eje: cada una va en la fila libre más cercana; cuando no quedan filas, se suma a la
// que tiene al lado y forman un grupo.

/** La separación mínima entre dos pastillas de una fila, en píxeles. */
const GAP = 8;
/** Al desplazarse cambia el redondeo de las cuentas: sin este margen, dos que se tocan justo cambiarían de fila. */
const ROUND = 0.01;

type Row = { group: Placed; end: number };

/** Todas en píxeles. Con `rows` infinito nunca se agrupan. */
export function stackPills(pills: Pill[], rows: number): Placed[] {
  const groups: Placed[] = [];
  const last: Row[] = [];
  const sorted = [...pills].sort((a, b) => a.center - b.center || a.id.localeCompare(b.id));
  for (const { id, x, center, size } of sorted) {
    const start = center - size / 2;
    const free = last.findIndex((row) => row.end + GAP <= start + ROUND);
    const row = free < 0 ? last.length : free;
    if (row >= rows) {
      // se suma a la pastilla puesta más cerca (la que empezó último)
      const near = last.reduce((best, one) => (one.group.center >= best.group.center ? one : best));
      near.group.ids.push(id);
      near.group.to = Math.max(near.group.to, x);
      continue;
    }
    const group: Placed = { ids: [id], row, x, center, size, to: x };
    groups.push(group);
    last[row] = { group, end: center + size / 2 };
  }
  return groups;
}

/** Los puntos de una pista, juntando los que se pisarían. */
export function groupPoints(points: Point[], gap: number): { ids: string[]; x: number }[] {
  const groups: { ids: string[]; x: number }[] = [];
  for (const { id, x } of [...points].sort((a, b) => a.x - b.x || a.id.localeCompare(b.id))) {
    const near = groups.at(-1);
    if (near && x - near.x < gap - ROUND) near.ids.push(id);
    else groups.push({ ids: [id], x });
  }
  return groups;
}
