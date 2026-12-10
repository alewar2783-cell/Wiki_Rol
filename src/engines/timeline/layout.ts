import { dayToX } from "./scale";
import type { Placed, Scale, Span } from "./types";

// Apilado de un carril: hasta tres filas; lo que no entra se agrupa.

const ROWS = 3;
const MIN_WIDTH = 12;
/** El lugar que ocupa cada elemento al apilar, para que se lea el título. */
const TITLE_WIDTH = 120;

type Group = { ids: string[]; row: number; from: number; to: number };

export function layoutLane(spans: Span[], s: Scale, width: number): Placed[] {
  const box = ({ from, to }: { from: number; to: number }) => {
    const x = dayToX(s, from);
    return { x, width: Math.max(MIN_WIDTH, dayToX(s, to + 1) - x) };
  };
  const endOf = (group: Group) => {
    const { x, width } = box(group);
    return x + Math.max(width, TITLE_WIDTH);
  };

  const groups: Group[] = [];
  /** El último grupo de cada fila. */
  const rows: Group[] = [];
  // Se apila todo y se recorta al final: así las filas no saltan al desplazarse
  const sorted = [...spans].sort((a, b) => a.from - b.from || a.id.localeCompare(b.id));
  for (const { id, from, to } of sorted) {
    const x = dayToX(s, from);
    let row = 0;
    while (row < ROWS && rows[row] && endOf(rows[row]!) > x) row++;
    if (row < ROWS) {
      const group = { ids: [id], row, from, to };
      rows[row] = group;
      groups.push(group);
    } else {
      // Se suma al grupo que antes deja libre su fila
      const group = rows.reduce((best, other) => (endOf(other) < endOf(best) ? other : best));
      group.ids.push(id);
      group.to = Math.max(group.to, to);
    }
  }

  return groups.flatMap((group): Placed[] => {
    const { ids, row, from, to } = group;
    const place = box(group);
    if (place.x + place.width < -width || place.x > 2 * width) return [];
    return ids.length === 1
      ? [{ kind: "event", id: ids[0]!, row, ...place }]
      : [{ kind: "cluster", ids, row, ...place, from, to }];
  });
}
