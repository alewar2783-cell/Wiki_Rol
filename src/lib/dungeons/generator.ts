import { insideGrid, rectsOverlap, roomAt } from "./geometry";
import { MAX_DOORS, MAX_ROOMS } from "./limits";
import type { DoorSide, Rect, RoomType } from "./types";

// Generador de pisos con semilla. Puro: sin base ni Math.random, misma entrada → mismo piso.

type GeneratedRoom = Rect & { name: string; roomType: RoomType };
type GeneratedDoor = { x: number; y: number; side: DoorSide; kind: "normal" };
type Cell = { x: number; y: number };

export type GenerateFloorInput = { cols: number; rows: number; roomCount: number; seed: number };
export type GenerateFloorResult = {
  rooms: GeneratedRoom[];
  doors: GeneratedDoor[];
  /** Salas que no son pasillo. */
  placed: number;
};

const ATTEMPTS_PER_ROOM = 40;
const MIN_W = 2;
const MAX_W = 6;
const MIN_H = 2;
const MAX_H = 5;

/** mulberry32: generador de números pseudoaleatorios chico y determinista. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Entero en [min, max], ambos incluidos. */
function randInt(rand: () => number, min: number, max: number): number {
  return min + Math.floor(rand() * (max - min + 1));
}

/** Rectángulo agrandado una casilla por lado: dos salas no pueden pisarse ni quedar pegadas. */
function withMargin(r: Rect): Rect {
  return { x: r.x - 1, y: r.y - 1, w: r.w + 2, h: r.h + 2 };
}

function placeRooms(rand: () => number, cols: number, rows: number, count: number): Rect[] {
  const placed: Rect[] = [];
  for (let i = 0; i < count; i++) {
    for (let attempt = 0; attempt < ATTEMPTS_PER_ROOM; attempt++) {
      const w = Math.min(cols, randInt(rand, MIN_W, MAX_W));
      const h = Math.min(rows, randInt(rand, MIN_H, MAX_H));
      const room = { x: randInt(rand, 0, cols - w), y: randInt(rand, 0, rows - h), w, h };
      if (!placed.some((p) => rectsOverlap(withMargin(p), room))) {
        placed.push(room);
        break;
      }
    }
  }
  return placed;
}

function center(r: Rect): Cell {
  return { x: r.x + Math.floor(r.w / 2), y: r.y + Math.floor(r.h / 2) };
}

/** Casillas de una «L» de `a` a `b`: primero en horizontal y después en vertical. */
function lPath(a: Cell, b: Cell): Cell[] {
  const cells: Cell[] = [{ x: a.x, y: a.y }];
  let { x, y } = a;
  while (x !== b.x) {
    x += Math.sign(b.x - x);
    cells.push({ x, y });
  }
  while (y !== b.y) {
    y += Math.sign(b.y - y);
    cells.push({ x, y });
  }
  return cells;
}

/** Agrupa casillas en rectángulos: corridas horizontales unidas con las de igual x y ancho en filas seguidas. */
function groupCells(cells: Set<string>): Rect[] {
  const byRow = new Map<number, number[]>();
  for (const key of cells) {
    const [x = 0, y = 0] = key.split(",").map(Number);
    byRow.set(y, [...(byRow.get(y) ?? []), x]);
  }
  const rects: Rect[] = [];
  let open: Rect[] = [];
  const ys = [...byRow.keys()].sort((a, b) => a - b);
  let prevY = Number.NaN;
  for (const y of ys) {
    const xs = byRow.get(y)!.sort((a, b) => a - b);
    const runs: { x: number; w: number }[] = [];
    for (const x of xs) {
      const last = runs[runs.length - 1];
      if (last && last.x + last.w === x) last.w++;
      else runs.push({ x, w: 1 });
    }
    const continuing = y === prevY + 1 ? open : [];
    const next: Rect[] = [];
    for (const run of runs) {
      const above = continuing.find((r) => r.x === run.x && r.w === run.w);
      if (above) {
        above.h++;
        next.push(above);
      } else {
        const rect = { x: run.x, y, w: run.w, h: 1 };
        rects.push(rect);
        next.push(rect);
      }
    }
    open = next;
    prevY = y;
  }
  return rects;
}

/** Borde entre dos casillas vecinas, con la convención de las puertas. */
function borderBetween(a: Cell, b: Cell): { x: number; y: number; side: DoorSide } {
  if (b.x === a.x + 1) return { x: b.x, y: b.y, side: "w" };
  if (b.x === a.x - 1) return { x: a.x, y: a.y, side: "w" };
  if (b.y === a.y + 1) return { x: b.x, y: b.y, side: "n" };
  return { x: a.x, y: a.y, side: "n" };
}

function build(input: GenerateFloorInput, roomCount: number): GenerateFloorResult {
  const { cols, rows } = input;
  const rand = mulberry32(input.seed);
  const rects = placeRooms(rand, cols, rows, roomCount);
  // Si ninguna entra (no pasa con una grilla válida), se garantiza una sala mínima.
  if (rects.length === 0)
    rects.push({ x: 0, y: 0, w: Math.min(cols, MIN_W), h: Math.min(rows, MIN_H) });
  rects.sort((a, b) => {
    const ca = center(a);
    const cb = center(b);
    return ca.x - cb.x || ca.y - cb.y;
  });

  // Caminos en «L» entre salas consecutivas; las casillas libres pasan a ser pasillo.
  const paths: Cell[][] = [];
  const corridorCells = new Set<string>();
  for (let i = 0; i + 1 < rects.length; i++) {
    const from = rects[i];
    const to = rects[i + 1];
    if (!from || !to) continue;
    const path = lPath(center(from), center(to));
    paths.push(path);
    for (const c of path) {
      if (roomAt(rects, c.x, c.y) === -1) corridorCells.add(`${c.x},${c.y}`);
    }
  }
  const corridors = groupCells(corridorCells);

  const last = rects.length - 1;
  const rooms: GeneratedRoom[] = [
    ...rects.map((r, i) => ({
      ...r,
      name: `Sala ${i + 1}`,
      roomType: (i === 0 ? "entrance" : i === last ? "boss" : "chamber") as RoomType,
    })),
    ...corridors.map((r) => ({ ...r, name: "", roomType: "corridor" as RoomType })),
  ];

  // Puerta en cada paso que cruza entre dos salas distintas, salvo entre dos pasillos.
  const doors: GeneratedDoor[] = [];
  const seen = new Set<string>();
  for (const path of paths) {
    for (let i = 0; i + 1 < path.length; i++) {
      const a = path[i];
      const b = path[i + 1];
      if (!a || !b) continue;
      const ia = roomAt(rooms, a.x, a.y);
      const ib = roomAt(rooms, b.x, b.y);
      if (ia === ib) continue;
      if (rooms[ia]?.roomType === "corridor" && rooms[ib]?.roomType === "corridor") continue;
      const door = borderBetween(a, b);
      const key = `${door.x},${door.y},${door.side}`;
      if (seen.has(key)) continue;
      seen.add(key);
      doors.push({ ...door, kind: "normal" });
    }
  }
  return { rooms, doors, placed: rects.length };
}

export function generateFloor(input: GenerateFloorInput): GenerateFloorResult {
  let count = Math.max(1, Math.min(Math.floor(input.roomCount) || 1, MAX_ROOMS));
  for (;;) {
    const res = build(input, count);
    const fits =
      res.rooms.length <= MAX_ROOMS &&
      res.doors.length <= MAX_DOORS &&
      res.rooms.every((r) => insideGrid(r, input.cols, input.rows));
    if (fits || count === 1) return res;
    // Los pasillos también cuentan como salas: se pide menos y se reintenta.
    count = Math.max(1, Math.floor(count * 0.8));
  }
}
