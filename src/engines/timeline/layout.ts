import { dayToX } from "./scale";
import type { Placed, Scale, Span } from "./types";

// Apilado de un carril: los eventos cortos usan tres filas y lo que no entra se agrupa;
// los largos nunca se agrupan y el carril crece lo que haga falta.

const ROWS = 3;
const MIN_WIDTH = 12;
/** El lugar que ocupa cada elemento corto al apilar, para que se lea el título; y el ancho de un grupo. */
const TITLE_WIDTH = 120;

type Group = { ids: string[]; row: number; from: number; to: number };
/** El último grupo de una fila, hasta qué día la ocupa y si admite que se le sumen otros. */
type Row = { group: Group; end: number; short: boolean };

export function layoutLane(spans: Span[], s: Scale, width: number): Placed[] {
  // La ocupación se compara en días: en píxeles las filas cambiarían al desplazarse
  const reach = TITLE_WIDTH * s.daysPerPixel;

  const groups: Group[] = [];
  const rows: Row[] = [];
  // Se apila todo y se recorta al final: así las filas no saltan al desplazarse
  const sorted = [...spans].sort((a, b) => a.from - b.from || a.id.localeCompare(b.id));
  for (const { id, from, to } of sorted) {
    const days = to + 1 - from;
    const short = days <= reach;
    const free = rows.findIndex((other) => other.end <= from);
    const row = free < 0 ? rows.length : free;
    if (short && row >= ROWS) {
      // Se suma al grupo que empezó último, si empieza dentro de su caja
      let near: Group | undefined;
      for (const { group, short: open } of rows) {
        const inside = open && from < group.from + reach;
        if (inside && (!near || group.from > near.from)) near = group;
      }
      if (near) {
        near.ids.push(id);
        near.to = Math.max(near.to, to);
        continue;
      }
    }
    const group = { ids: [id], row, from, to };
    rows[row] = { group, end: from + (short ? reach : days), short };
    groups.push(group);
  }

  return groups.flatMap(({ ids, row, from, to }): Placed[] => {
    const x = dayToX(s, from);
    const cluster = ids.length > 1;
    const size = cluster ? TITLE_WIDTH : Math.max(MIN_WIDTH, dayToX(s, to + 1) - x);
    if (x + size < -width || x > 2 * width) return [];
    return cluster
      ? [{ kind: "cluster", ids, row, x, width: size, from, to }]
      : [{ kind: "event", id: ids[0]!, row, x, width: size }];
  });
}
