// Dónde cae un bloque que se arrastra (función pura, se prueba sin navegador).
// Mira solo posiciones: la lista de filas y huecos vacíos la arma use-block-drag con el DOM.

export type DropTarget = { id: string; side: "before" | "after" | "inside" };

export type RowBox = { id: string; top: number; bottom: number; left: number; right: number };

/** Cuánto se tolera soltar fuera de una fila (los 4 px entre bloques y los márgenes). */
export const DROP_REACH = 56;

const inside = (box: RowBox, x: number, y: number) =>
  y >= box.top && y <= box.bottom && x >= box.left - DROP_REACH && x <= box.right + DROP_REACH;

const area = (box: RowBox) => (box.bottom - box.top) * (box.right - box.left);

/**
 * El destino de un bloque soltado en (x, y):
 * - encima de un hueco vacío de un contenedor → adentro de él;
 * - encima de una fila → antes o después, según la mitad (la fila más interna gana);
 * - entre filas o en los márgenes → la fila más cercana en vertical, si está a menos de DROP_REACH;
 * - muy lejos del lienzo → ninguno (soltar ahí cancela).
 */
export function pickDropTarget(
  rows: readonly RowBox[],
  empties: readonly RowBox[],
  x: number,
  y: number,
): DropTarget | null {
  const empty = empties.find((box) => inside(box, x, y));
  if (empty) return { id: empty.id, side: "inside" };

  const hit = rows.filter((box) => inside(box, x, y)).sort((a, b) => area(a) - area(b))[0];
  const row =
    hit ??
    [...rows]
      .map((box) => ({ box, gap: y < box.top ? box.top - y : y - box.bottom }))
      .filter(({ gap }) => gap <= DROP_REACH)
      .sort((a, b) => a.gap - b.gap)[0]?.box;
  if (!row) return null;
  return { id: row.id, side: y < (row.top + row.bottom) / 2 ? "before" : "after" };
}
