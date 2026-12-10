import { dayToX } from "./scale";
import type { Placed, Scale, Span } from "./types";

// Apilado de un carril: hasta tres filas; lo que no entra se agrupa.

const ROWS = 3;
const MIN_WIDTH = 12;
/** El lugar que ocupa cada elemento al apilar, para que se lea el título; y el ancho de un grupo. */
const TITLE_WIDTH = 120;

type Group = { ids: string[]; row: number; from: number; to: number };
/** El último grupo de una fila; `held` es hasta qué día la ocupan los anteriores. */
type Row = { group: Group; held: number };

export function layoutLane(spans: Span[], s: Scale, width: number): Placed[] {
  // La ocupación se compara en días: en píxeles las filas cambiarían al desplazarse
  const reach = TITLE_WIDTH * s.daysPerPixel;
  const endOf = ({ group, held }: Row) => {
    const days = group.ids.length > 1 ? reach : Math.max(group.to + 1 - group.from, reach);
    return Math.max(held, group.from + days);
  };

  const groups: Group[] = [];
  const rows: Row[] = [];
  // Se apila todo y se recorta al final: así las filas no saltan al desplazarse
  const sorted = [...spans].sort((a, b) => a.from - b.from || a.id.localeCompare(b.id));
  for (const { id, from, to } of sorted) {
    let row = 0;
    while (row < ROWS && rows[row] && endOf(rows[row]!) > from) row++;
    let held = -Infinity;
    if (row === ROWS) {
      const near = rows.filter(({ group }) => from < group.from + reach);
      if (near.length > 0) {
        const { group } = near.reduce((best, other) =>
          other.group.from > best.group.from ? other : best,
        );
        group.ids.push(id);
        group.to = Math.max(group.to, to);
        continue;
      }
      // Todo ocupado por duraciones largas: otro grupo, donde el título anterior quedó más atrás
      const oldest = rows.reduce((best, other) =>
        other.group.from < best.group.from ? other : best,
      );
      row = oldest.group.row;
      held = endOf(oldest);
    }
    const group = { ids: [id], row, from, to };
    rows[row] = { group, held };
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
