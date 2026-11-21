import { stackOffsets } from "@/lib/dungeons/token-view";
import { tokenColor, type Token } from "@/lib/dungeons/tokens";
import { PIN_KINDS, type PinKind } from "@/lib/dungeons/types";
import type { PlayerPin, PlayerRoom, PlayerToken } from "@/lib/dungeons/player-types";
import type { TokenLayer } from "./token-marks";

// Cuentas puras de la vista de jugadores (mazmorras 3): de lo que entrega `get_player_dungeon` a lo que se dibuja.
// Sin React ni DOM, así que se prueban solas. Todo parte de `visible` (el texto de casillas) y nunca inventa nada.

/** Las casillas que ven los jugadores como banderas (`índice = fila * cols + col`); solo el `1` cuenta. */
export function visibleFlags(visible: string, cols: number, rows: number): boolean[] {
  const total = Math.max(0, cols) * Math.max(0, rows);
  return Array.from({ length: total }, (_, index) => visible[index] === "1");
}

/** Si hay al menos una casilla visible (sin ninguna, no se dibuja contenido). */
export function hasVisibleCell(visible: string): boolean {
  return visible.includes("1");
}

/** Las salas para el panel: la del grupo primero y el resto en orden de lectura. No toca la lista original. */
export function sortRoomsForPanel(
  rooms: readonly PlayerRoom[],
  partyRoomId: string | null,
): PlayerRoom[] {
  return [...rooms].sort((a, b) => {
    const partyA = a.id === partyRoomId ? 0 : 1;
    const partyB = b.id === partyRoomId ? 0 : 1;
    return partyA - partyB || a.y - b.y || a.x - b.x || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  });
}

/** Las casillas visibles que están dentro de una sala (el resto, `false`): así el contorno no delata lo tapado. */
export function roomFlags(
  room: Pick<PlayerRoom, "x" | "y" | "w" | "h">,
  flags: readonly boolean[],
  cols: number,
  rows: number,
): boolean[] {
  const out = new Array<boolean>(Math.max(0, cols) * Math.max(0, rows)).fill(false);
  for (let row = Math.max(0, room.y); row < Math.min(rows, room.y + room.h); row++) {
    for (let col = Math.max(0, room.x); col < Math.min(cols, room.x + room.w); col++) {
      out[row * cols + col] = flags[row * cols + col] === true;
    }
  }
  return out;
}

/** La primera casilla visible de la sala (de arriba a abajo, de izquierda a derecha) y cuántas seguidas hay en su fila. */
export function roomLabelSpot(
  room: Pick<PlayerRoom, "x" | "y" | "w" | "h">,
  flags: readonly boolean[],
  cols: number,
  rows: number,
): { col: number; row: number; len: number } | null {
  const inside = roomFlags(room, flags, cols, rows);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (!inside[row * cols + col]) continue;
      let len = 1;
      while (col + len < cols && inside[row * cols + col + len]) len++;
      return { col, row, len };
    }
  }
  return null;
}

/** Dónde dibujar la ficha del grupo: la casilla visible de la sala más cercana a su centro (la primera si empatan). */
export function partyAnchor(
  room: Pick<PlayerRoom, "x" | "y" | "w" | "h">,
  flags: readonly boolean[],
  cols: number,
  rows: number,
): { col: number; row: number } | null {
  const inside = roomFlags(room, flags, cols, rows);
  const cx = room.x + (room.w - 1) / 2;
  const cy = room.y + (room.h - 1) / 2;
  let best: { col: number; row: number } | null = null;
  let bestDistance = Infinity;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (!inside[row * cols + col]) continue;
      const distance = (col - cx) ** 2 + (row - cy) ** 2;
      if (distance < bestDistance) {
        best = { col, row };
        bestDistance = distance;
      }
    }
  }
  return best;
}

/** Los pines con lugar fijo que caen dentro de una sala. */
export function pinsInRoom(
  room: Pick<PlayerRoom, "x" | "y" | "w" | "h">,
  pins: readonly PlayerPin[],
): PlayerPin[] {
  return pins.filter(
    (pin) =>
      pin.x !== null &&
      pin.y !== null &&
      pin.x >= room.x &&
      pin.x < room.x + room.w &&
      pin.y >= room.y &&
      pin.y < room.y + room.h,
  );
}

/** Los pines sin lugar fijo (no se dibujan en el plano; van en el panel). */
export function loosePins(pins: readonly PlayerPin[]): PlayerPin[] {
  return pins.filter((pin) => pin.x === null || pin.y === null);
}

/** El tipo de un pin; uno desconocido cae en «objeto» en vez de romper el dibujo. */
export function pinKindOf(pinType: string): PinKind {
  return (PIN_KINDS as readonly string[]).includes(pinType) ? (pinType as PinKind) : "object";
}

const MIN_FIT_CELL = 8;
const MAX_FIT_CELL = 96;
const FALLBACK_CELL = 28;

/**
 * El lado de casilla (entero) con el que el plano entra entero en un contenedor. Con un mínimo (si no entra, se
 * desplaza dentro del contenedor) y un máximo. Sin medidas válidas, un valor razonable.
 */
export function fitCellLocal(
  containerW: number,
  containerH: number,
  cols: number,
  rows: number,
): number {
  if (![containerW, containerH, cols, rows].every(Number.isFinite)) return FALLBACK_CELL;
  if (containerW <= 0 || containerH <= 0 || cols <= 0 || rows <= 0) return FALLBACK_CELL;
  const fit = Math.floor(Math.min(containerW / cols, containerH / rows));
  return Math.min(MAX_FIT_CELL, Math.max(MIN_FIT_CELL, fit));
}

/**
 * Las fichas como la capa de `TokenMarks`: orden estable (por id), color por `colorIndex` y apiladas con corrimiento
 * si caen en la misma casilla. Sin manejadores: solo se mira.
 */
export function tokenLayerOf(tokens: readonly PlayerToken[], floorId: string): TokenLayer {
  const items: Token[] = [...tokens]
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((token) => ({
      id: token.id,
      // `TokenMarks` busca el color por participación: aquí la «participación» es el índice de color
      participationId: `color-${token.colorIndex}`,
      label: token.label,
      floorId,
      col: token.col,
      row: token.row,
    }));
  const colors: Record<string, string> = {};
  for (const token of tokens) colors[`color-${token.colorIndex}`] = tokenColor(token.colorIndex);
  return { items, colors, offsets: stackOffsets(items) };
}
