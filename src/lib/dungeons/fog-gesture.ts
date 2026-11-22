import { clampCell, paintCells, type CellPoint, type PaintInput } from "./fog";
import type { Rect } from "./types";

// Un trazo del pincel de niebla como cuentas puras (sin DOM): de la casilla donde se apoya el puntero y de las
// que va recorriendo, al texto de niebla que se ve MIENTRAS se arrastra. Al soltar, ese texto es el trazo.

/** Lo que el GM eligió en la fila del pincel. */
export type PaintOptions = Pick<PaintInput, "shape" | "mode" | "size">;

export type Gesture = {
  pointerId: number;
  /** La niebla antes del trazo. */
  base: string;
  /** La niebla con el trazo hasta ahora (lo que se dibuja). */
  draft: string;
  /** Casilla donde se apoyó el puntero. */
  start: CellPoint;
  /** Última casilla recorrida. */
  last: CellPoint;
  options: PaintOptions;
};

const fit = (at: CellPoint, cols: number, rows: number): CellPoint => ({
  col: clampCell(at.col, cols),
  row: clampCell(at.row, rows),
});

/** El puntero se apoyó en `at`: ya se pinta esa casilla (con el tamaño elegido, o la esquina del rectángulo). */
export function startGesture(
  base: string,
  pointerId: number,
  at: CellPoint,
  options: PaintOptions,
  cols: number,
  rows: number,
): Gesture {
  const start = fit(at, cols, rows);
  return {
    pointerId,
    base,
    draft: paintCells(base, cols, rows, { ...options, from: start, to: start }),
    start,
    last: start,
    options,
  };
}

/**
 * El puntero pasó a `at`. Con el pincel se une la casilla anterior con la nueva (sin huecos); con el rectángulo se
 * recalcula entre la esquina de salida y la casilla actual, siempre desde la niebla de antes del trazo.
 * Si sigue en la misma casilla devuelve el mismo gesto.
 */
export function moveGesture(gesture: Gesture, at: CellPoint, cols: number, rows: number): Gesture {
  const to = fit(at, cols, rows);
  if (to.col === gesture.last.col && to.row === gesture.last.row) return gesture;
  const { options } = gesture;
  const draft =
    options.shape === "rect"
      ? paintCells(gesture.base, cols, rows, { ...options, from: gesture.start, to })
      : paintCells(gesture.draft, cols, rows, { ...options, from: gesture.last, to });
  return { ...gesture, draft, last: to };
}

/** El rectángulo que se está arrastrando, en casillas (para la vista previa); el pincel no tiene. */
export function gestureRect(gesture: Gesture): Rect | null {
  if (gesture.options.shape !== "rect") return null;
  const { start, last } = gesture;
  const x = Math.min(start.col, last.col);
  const y = Math.min(start.row, last.row);
  return {
    x,
    y,
    w: Math.max(start.col, last.col) - x + 1,
    h: Math.max(start.row, last.row) - y + 1,
  };
}
