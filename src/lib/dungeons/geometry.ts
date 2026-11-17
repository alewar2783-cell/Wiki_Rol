import { PIN_KINDS, type DoorSide, type PinKind, type Rect, type RoomType } from "./types";

// Geometría pura de la grilla de un piso. Sin dependencias.

type Cell = { x: number; y: number };

/** Rectángulo de casillas entre dos esquinas, ambas incluidas. */
export function normalizeRect(a: Cell, b: Cell): Rect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.abs(a.x - b.x) + 1, h: Math.abs(a.y - b.y) + 1 };
}

/** Dos rectángulos se superponen si comparten alguna casilla (pegados no cuentan). */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export function insideGrid(r: Rect, cols: number, rows: number): boolean {
  return r.x >= 0 && r.y >= 0 && r.w >= 1 && r.h >= 1 && r.x + r.w <= cols && r.y + r.h <= rows;
}

/** Índice de la sala que contiene la casilla, o -1. */
export function roomAt(rooms: Rect[], x: number, y: number): number {
  return rooms.findIndex((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
}

/** Las dos casillas que separa una puerta: la de antes y la propia. */
export function doorCells(door: { x: number; y: number; side: DoorSide }): [Cell, Cell] {
  const before = door.side === "n" ? { x: door.x, y: door.y - 1 } : { x: door.x - 1, y: door.y };
  return [before, { x: door.x, y: door.y }];
}

/** Una puerta es válida si une dos salas distintas. */
export function doorIsValid(
  door: { x: number; y: number; side: DoorSide },
  rooms: Rect[],
): boolean {
  const [a, b] = doorCells(door);
  const ia = roomAt(rooms, a.x, a.y);
  const ib = roomAt(rooms, b.x, b.y);
  return ia !== -1 && ib !== -1 && ia !== ib;
}

/** Borde de casilla más cercano a un punto (en casillas, con decimales). */
export function nearestEdge(px: number, py: number): { x: number; y: number; side: DoorSide } {
  const cx = Math.floor(px);
  const cy = Math.floor(py);
  const fx = px - cx;
  const fy = py - cy;
  // Distancia a cada uno de los cuatro bordes de la casilla; gana el más cercano.
  const up = { x: cx, y: cy, side: "n" as DoorSide, d: fy };
  const down = { x: cx, y: cy + 1, side: "n" as DoorSide, d: 1 - fy };
  const left = { x: cx, y: cy, side: "w" as DoorSide, d: fx };
  const right = { x: cx + 1, y: cy, side: "w" as DoorSide, d: 1 - fx };
  const best = [down, left, right].reduce((m, c) => (c.d < m.d ? c : m), up);
  return { x: best.x, y: best.y, side: best.side };
}

type Segment = { x1: number; y1: number; x2: number; y2: number };

/**
 * Bordes exteriores de cada sala como segmentos unitarios. Un borde compartido por dos salas
 * sale una sola vez, y se omite cuando las dos son pasillos (el pasillo se ve continuo).
 */
export function wallSegments(rooms: (Rect & { roomType: RoomType })[]): Segment[] {
  const out: Segment[] = [];
  const seen = new Set<string>();
  const owner = (x: number, y: number) => roomAt(rooms, x, y);

  function edge(i: number, x1: number, y1: number, x2: number, y2: number, nx: number, ny: number) {
    const j = owner(nx, ny);
    if (j === i) return;
    if (j !== -1 && rooms[i]?.roomType === "corridor" && rooms[j]?.roomType === "corridor") return;
    const key = `${x1},${y1},${x2},${y2}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ x1, y1, x2, y2 });
  }

  rooms.forEach((r, i) => {
    for (let x = r.x; x < r.x + r.w; x++) {
      edge(i, x, r.y, x + 1, r.y, x, r.y - 1);
      edge(i, x, r.y + r.h, x + 1, r.y + r.h, x, r.y + r.h);
    }
    for (let y = r.y; y < r.y + r.h; y++) {
      edge(i, r.x, y, r.x, y + 1, r.x - 1, y);
      edge(i, r.x + r.w, y, r.x + r.w, y + 1, r.x + r.w, y);
    }
  });
  return out;
}

/** Suma de cantidades por tipo de pin, en el orden de PIN_KINDS y sin los que suman 0. */
export function summarizePins(
  pins: { kind: PinKind; quantity: number }[],
): { kind: PinKind; total: number }[] {
  return PIN_KINDS.map((kind) => ({
    kind,
    total: pins.reduce((sum, p) => (p.kind === kind ? sum + p.quantity : sum), 0),
  })).filter((s) => s.total > 0);
}
