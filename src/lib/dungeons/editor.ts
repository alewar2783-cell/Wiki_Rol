import {
  doorIsValid,
  insideGrid,
  nearestEdge,
  normalizeRect,
  rectsOverlap,
  roomAt,
} from "./geometry";
import type { DoorSide, Rect } from "./types";

// Cuentas puras del editor de mazmorras: de un gesto del puntero a un rectángulo de casillas.

export type Tool = "select" | "room" | "corridor" | "door" | "pin" | "erase";

type Cell = { x: number; y: number };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Casilla que contiene un punto del plano (en píxeles del SVG). */
export function cellFromPoint(px: number, py: number, cell: number): Cell {
  return { x: Math.floor(px / cell), y: Math.floor(py / cell) };
}

/** Rectángulo de un arrastre entre dos casillas, recortado a la grilla. */
export function dragToRect(start: Cell, current: Cell, cols: number, rows: number): Rect {
  const clampCell = (c: Cell): Cell => ({
    x: clamp(c.x, 0, cols - 1),
    y: clamp(c.y, 0, rows - 1),
  });
  return normalizeRect(clampCell(start), clampCell(current));
}

/** La sala movida por un desplazamiento de casillas, sin salirse de la grilla. */
export function moveRect(room: Rect, delta: Cell, cols: number, rows: number): Rect {
  return {
    ...room,
    x: clamp(room.x + delta.x, 0, Math.max(0, cols - room.w)),
    y: clamp(room.y + delta.y, 0, Math.max(0, rows - room.h)),
  };
}

/** La sala con su esquina inferior derecha en la casilla dada (mínimo 1×1). */
export function resizeRect(room: Rect, corner: Cell): Rect {
  return {
    x: room.x,
    y: room.y,
    w: Math.max(1, corner.x - room.x + 1),
    h: Math.max(1, corner.y - room.y + 1),
  };
}

/** Un rectángulo se puede poner si cabe en la grilla y no pisa a ninguna otra sala (pegado sí vale). */
export function canPlace(candidate: Rect, others: Rect[], cols: number, rows: number): boolean {
  return (
    insideGrid(candidate, cols, rows) && !others.some((other) => rectsOverlap(candidate, other))
  );
}

/**
 * Qué hacer al soltar un gesto: `original` es la sala antes del gesto (o null si se dibujó una nueva).
 * Sin cambios no se hace nada; si no se puede poner (pisa otra sala) se rechaza sin llamar al servidor.
 */
export function decideCommit(
  candidate: Rect,
  original: Rect | null,
  others: Rect[],
  cols: number,
  rows: number,
): "create" | "change" | "reject" | "none" {
  if (
    original &&
    candidate.x === original.x &&
    candidate.y === original.y &&
    candidate.w === original.w &&
    candidate.h === original.h
  ) {
    return "none";
  }
  if (!canPlace(candidate, others, cols, rows)) return "reject";
  return original ? "change" : "create";
}

export type Edge = { x: number; y: number; side: DoorSide };

/** El borde de casilla más cercano a un punto del plano (en píxeles), solo si ahí cabe una puerta. */
export function doorEdgeAt(px: number, py: number, cell: number, rooms: Rect[]): Edge | null {
  const edge = nearestEdge(px / cell, py / cell);
  return doorIsValid(edge, rooms) ? edge : null;
}

/** La puerta que ya está en ese borde, si hay (una sola por borde). */
export function findDoor<T extends Edge>(doors: T[], edge: Edge): T | null {
  return (
    doors.find((door) => door.x === edge.x && door.y === edge.y && door.side === edge.side) ?? null
  );
}

/** La sala que contiene la casilla y la posición de un pin ahí, relativa a la esquina de la sala. */
export function pinCellAt(
  rooms: (Rect & { id: string })[],
  x: number,
  y: number,
): { roomId: string; dx: number; dy: number } | null {
  const room = rooms[roomAt(rooms, x, y)];
  return room ? { roomId: room.id, dx: x - room.x, dy: y - room.y } : null;
}
