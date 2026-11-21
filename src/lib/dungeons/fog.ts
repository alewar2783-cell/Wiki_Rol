import type { Rect } from "./types";
import type { RoomState } from "./play-types";

// Niebla pintada de un piso (mazmorras 2b) como funciones puras. Sin DOM ni React: sirve en el navegador y en
// Node (Vitest).
//
// Convenciones (definidas aquí una sola vez; la base de datos y la vista de jugadores las asumen):
// - La niebla de un piso es un TEXTO de `cols * rows` símbolos, uno por casilla, fila mayor primero: la casilla
//   (col, row) es el índice `row * cols + col`.
// - Cada símbolo: «0» = sin pincelar (sigue a su sala), «1» = mostrada a la fuerza, «2» = tapada a la fuerza.
// - Sin fila de niebla en el piso (`null`) equivale a todo «0».
// - Una casilla es VISIBLE para los jugadores si `cells[i] = '1'`, o si `cells[i] = '0'` y la casilla está dentro
//   de una sala con `revealed = true`. `visibleGrid` / `isCellVisible` son la ÚNICA definición de «visible»:
//   la etapa 3 la reproduce en SQL y se prueban con los mismos casos.

export type FogCell = "0" | "1" | "2";

export type CellPoint = { col: number; row: number };

export type PaintInput = {
  /** «brush» = trazo (de `from` a `to`, con el tamaño del pincel); «rect» = rectángulo entre las dos esquinas. */
  shape: "brush" | "rect";
  /** «show» pinta «1» (mostrada); «hide» pinta «2» (tapada). */
  mode: "show" | "hide";
  from: CellPoint;
  to: CellPoint;
  /** Lado del pincel cuadrado, en casillas. El rectángulo lo ignora. */
  size: 1 | 2 | 3;
};

const VALID_RE = /^[012]*$/;

const isDim = (n: number): boolean => Number.isInteger(n) && n > 0;

/** Niebla sin pincelar: todo «0». Con medidas que no son enteros positivos no hay casillas: cadena vacía. */
export function emptyFog(cols: number, rows: number): string {
  return isDim(cols) && isDim(rows) ? "0".repeat(cols * rows) : "";
}

/** Lo mismo que `emptyFog`, con el nombre de lo que hace el botón «Borrar pincel». */
export function clearFog(cols: number, rows: number): string {
  return emptyFog(cols, rows);
}

/** Es un texto de largo exacto `cols * rows` con solo «0», «1» y «2» (y la grilla tiene medidas enteras positivas). */
export function isValidFog(cells: unknown, cols: number, rows: number): cells is string {
  return (
    typeof cells === "string" &&
    isDim(cols) &&
    isDim(rows) &&
    cells.length === cols * rows &&
    VALID_RE.test(cells)
  );
}

/**
 * Lleva una coordenada de casilla al rango [0, size - 1]. Regla única para coordenadas dudosas (la usan también las
 * fichas): NaN cuenta como 0, ±Infinity se lleva al borde más cercano y las fracciones se redondean hacia abajo.
 * Así ningún recorrido sobre las casillas puede quedar sin terminar.
 */
export function clampCell(n: number, size: number): number {
  const whole = Number.isNaN(n) ? 0 : Math.floor(n);
  return Math.max(0, Math.min(whole, size - 1));
}

/**
 * Pinta casillas y devuelve el texto nuevo (el recibido no se modifica). Si `cells` no es válido para la
 * grilla, parte de una niebla vacía.
 *
 * - Pincel: sella un cuadrado de `size × size` en cada casilla de la línea de `from` a `to` (así un arrastre
 *   rápido no deja huecos). El cuadrado de 3 queda centrado en la casilla apuntada; el de 2 la tiene arriba a la
 *   izquierda. Se recorta a los bordes del piso.
 * - Rectángulo: todas las casillas entre las dos esquinas, en cualquier dirección de arrastre.
 * - Un punto fuera del piso se lleva al borde más cercano (el puntero salió del plano mientras arrastraba).
 */
export function paintCells(cells: string, cols: number, rows: number, input: PaintInput): string {
  if (!isDim(cols) || !isDim(rows)) return cells;
  const out = (isValidFog(cells, cols, rows) ? cells : emptyFog(cols, rows)).split("");
  const symbol: FogCell = input.mode === "show" ? "1" : "2";
  const set = (col: number, row: number): void => {
    if (col >= 0 && col < cols && row >= 0 && row < rows) out[row * cols + col] = symbol;
  };

  const from = { col: clampCell(input.from.col, cols), row: clampCell(input.from.row, rows) };
  const to = { col: clampCell(input.to.col, cols), row: clampCell(input.to.row, rows) };

  if (input.shape === "rect") {
    const c0 = Math.min(from.col, to.col);
    const c1 = Math.max(from.col, to.col);
    const r0 = Math.min(from.row, to.row);
    const r1 = Math.max(from.row, to.row);
    for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) set(col, row);
    return out.join("");
  }

  const back = Math.floor((input.size - 1) / 2);
  const stamp = (col: number, row: number): void => {
    for (let dr = 0; dr < input.size; dr++) {
      for (let dc = 0; dc < input.size; dc++) set(col - back + dc, row - back + dr);
    }
  };
  // Bresenham entre los dos puntos: una casilla por paso, sin saltos. Se recorre siempre desde el extremo de
  // menor columna (y menor fila si empatan) para que el mismo trazo pinte lo mismo en cualquier sentido.
  const swap = from.col > to.col || (from.col === to.col && from.row > to.row);
  const start = swap ? to : from;
  const end = swap ? from : to;
  const dx = Math.abs(end.col - start.col);
  const dy = Math.abs(end.row - start.row);
  const sx = start.col < end.col ? 1 : -1;
  const sy = start.row < end.row ? 1 : -1;
  let err = dx - dy;
  let col = start.col;
  let row = start.row;
  for (;;) {
    stamp(col, row);
    if (col === end.col && row === end.row) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      col += sx;
    }
    if (e2 < dx) {
      err += dx;
      row += sy;
    }
  }
  return out.join("");
}

type RevealRoom = Rect & { id: string };

/** Para cada casilla del piso, si está dentro de una sala revelada (las salas se recortan al piso). */
function revealedByRoom(
  rooms: readonly RevealRoom[],
  roomStates: Readonly<Record<string, RoomState>>,
  cols: number,
  rows: number,
): boolean[] {
  const inRevealed = new Array<boolean>(Math.max(0, cols * rows)).fill(false);
  for (const room of rooms) {
    if (roomStates[room.id]?.revealed !== true) continue;
    const c1 = Math.min(room.x + room.w, cols);
    const r1 = Math.min(room.y + room.h, rows);
    for (let row = Math.max(room.y, 0); row < r1; row++) {
      for (let col = Math.max(room.x, 0); col < c1; col++) inRevealed[row * cols + col] = true;
    }
  }
  return inRevealed;
}

/** Un texto de niebla que no sirve para esta grilla (largo equivocado, símbolos raros) cuenta como «sin niebla». */
const usable = (cells: string | null, cols: number, rows: number): string | null =>
  cells !== null && isValidFog(cells, cols, rows) ? cells : null;

/**
 * Qué casillas del piso ven los jugadores, en el mismo orden que el texto (índice `row * cols + col`):
 * `cells[i] = '1'`, o `cells[i] = '0'` (o no hay niebla) y la casilla cae dentro de una sala con `revealed = true`.
 */
export function visibleGrid(
  cells: string | null,
  rooms: readonly RevealRoom[],
  roomStates: Readonly<Record<string, RoomState>>,
  cols: number,
  rows: number,
): boolean[] {
  const fog = usable(cells, cols, rows);
  const inRevealed = revealedByRoom(rooms, roomStates, cols, rows);
  return inRevealed.map((inside, i) => {
    const symbol = fog === null ? "0" : fog.charAt(i);
    return symbol === "1" || (symbol === "0" && inside);
  });
}

/** Lo mismo que `visibleGrid` para una sola casilla. Fuera del piso nunca es visible. */
export function isCellVisible(
  cells: string | null,
  rooms: readonly RevealRoom[],
  roomStates: Readonly<Record<string, RoomState>>,
  cols: number,
  rows: number,
  col: number,
  row: number,
): boolean {
  if (!Number.isInteger(col) || !Number.isInteger(row)) return false;
  if (col < 0 || row < 0 || col >= cols || row >= rows) return false;
  const fog = usable(cells, cols, rows);
  const symbol = fog === null ? "0" : fog.charAt(row * cols + col);
  if (symbol === "1") return true;
  if (symbol === "2") return false;
  return rooms.some(
    (room) =>
      roomStates[room.id]?.revealed === true &&
      col >= room.x &&
      col < room.x + room.w &&
      row >= room.y &&
      row < room.y + room.h,
  );
}
