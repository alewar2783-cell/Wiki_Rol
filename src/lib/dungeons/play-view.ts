import { cellFromPoint } from "./editor";
import { doorCells, roomAt } from "./geometry";
import type { DoorStateInput, FloorRevealMode } from "./play-schema";
import type { DoorState, Party, PinState, PlayState, RoomState } from "./play-types";
import type { Door, DoorKind, FloorContent, Pin, Rect, Room } from "./types";

// Cuentas puras de la pantalla «Dirigir»: cómo se ve una puerta según su estado, a qué estado pasa al
// tocarla, los contadores del piso y dónde está el grupo. Sin React: se prueban solas.

/** Cómo se ve una puerta: oculta (secreta sin revelar), cerrada, revelada (secreta que ya se mostró) o abierta. */
export type DoorLook = "hidden" | "closed" | "revealed" | "open";

/**
 * El aspecto de una puerta. Sin fila: la secreta está oculta y las demás cerradas. Solo una secreta puede estar
 * «revelada»: en una puerta común esa fila (de cuando era secreta) se ve como cerrada.
 */
export function doorLook(kind: DoorKind, state: DoorState | undefined): DoorLook {
  if (state === "open") return "open";
  if (kind === "secret") return state === "revealed" ? "revealed" : "hidden";
  return "closed";
}

/**
 * El estado al que pasa una puerta al tocarla. Secreta: oculta → revelada → abierta → oculta. Las demás:
 * cerrada ↔ abierta. «hidden» borra la fila (vuelve a su estado de fábrica).
 */
export function nextDoorState(kind: DoorKind, state: DoorState | undefined): DoorStateInput {
  if (kind === "secret") {
    if (state === undefined) return "revealed";
    return state === "revealed" ? "open" : "hidden";
  }
  return state === "open" ? "hidden" : "open";
}

export type RoomDoor = { door: Door; to: "n" | "s" | "e" | "w"; room: Room | null };

/** Las puertas que tocan una sala: hacia qué lado dan y a qué sala llevan. */
export function roomDoors(room: Room, rooms: readonly Room[], doors: readonly Door[]): RoomDoor[] {
  const all = [...rooms];
  return doors.flatMap((door): RoomDoor[] => {
    const [before, after] = doorCells(door);
    const one = all[roomAt(all, before.x, before.y)] ?? null;
    const other = all[roomAt(all, after.x, after.y)] ?? null;
    if (one?.id === room.id) {
      return [{ door, to: door.side === "n" ? "s" : "e", room: other }];
    }
    if (other?.id === room.id) {
      return [{ door, to: door.side === "n" ? "n" : "w", room: one }];
    }
    return [];
  });
}

export type PlayCounts = { rooms: number; revealed: number; pins: number; resolved: number };

/** Contadores de UN piso: sus salas (y cuántas están reveladas) y sus pines (y cuántos están resueltos). */
export function playCounts(content: FloorContent, state: PlayState): PlayCounts {
  return {
    rooms: content.rooms.length,
    revealed: content.rooms.filter((room) => state.rooms[room.id]?.revealed === true).length,
    pins: content.pins.length,
    resolved: content.pins.filter((pin) => state.pins[pin.id]?.resolved === true).length,
  };
}

/** Dónde está el grupo respecto de este piso: sin sala, en una sala de este piso o en otra parte (otro piso). */
export type PartyPlace = { kind: "none" } | { kind: "here"; room: Room } | { kind: "elsewhere" };

export function partyPlace(rooms: readonly Room[], party: Party | null): PartyPlace {
  if (!party || party.roomId === null) return { kind: "none" };
  const room = rooms.find((one) => one.id === party.roomId);
  return room ? { kind: "here", room } : { kind: "elsewhere" };
}

/** Una sala sin fila de estado: ni revelada ni visitada. */
export const NO_ROOM_STATE: RoomState = { revealed: false, visited: false };
export const NO_PIN_STATE: PinState = { resolved: false };

/** Si los jugadores de la partida pueden ver el pin (falta que se vea su casilla). */
export const pinShown = (pin: Pick<Pin, "playerVisible">, state: PinState | undefined): boolean =>
  state?.revealed ?? pin.playerVisible;

/** El estado de una mazmorra sin nada marcado (para los contadores cuando no hay partida). */
export const EMPTY_PLAY_STATE: PlayState = {
  rooms: {},
  doors: {},
  pins: {},
  party: null,
  fog: {},
  tokens: {},
};

/**
 * Un punto del puntero en píxeles del plano. `box` es la esquina del SVG en la pantalla y hay que medirla en
 * CADA evento: el contenedor del plano hace scroll, y con una medida vieja la ficha se corre y suelta en otra sala.
 */
export function planPoint(
  box: { left: number; top: number },
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  return { x: clientX - box.left, y: clientY - box.top };
}

/** El id de la sala que contiene un punto del plano (en píxeles), o `null` si cae fuera de toda sala. */
export function roomIdAtPoint(
  rooms: readonly (Rect & { id: string })[],
  px: number,
  py: number,
  cell: number,
): string | null {
  const at = cellFromPoint(px, py, cell);
  return rooms[roomAt([...rooms], at.x, at.y)]?.id ?? null;
}

// Las claves de lo que está en vuelo: mientras una acción las tiene, un toque nuevo sobre lo mismo se ignora.
export const roomKey = (id: string) => `room:${id}`;
export const doorKey = (id: string) => `door:${id}`;

export const tokenKey = (id: string) => `token:${id}`;

/** El id provisorio de una ficha recién puesta (el servidor todavía no le dio el suyo). */
export const newTokenId = (participationId: string) => `new:${participationId}`;
/** Una ficha con id provisorio todavía no existe en el servidor: no se puede mover ni quitar hasta que llegue. */
export const isNewTokenId = (id: string) => id.startsWith("new:");

/** Mover una ficha la ocupa a ella y, si revela, la sala de destino (que también cambia). */
export function tokenMoveKeys(tokenId: string, roomId: string | null): string[] {
  return roomId ? [tokenKey(tokenId), roomKey(roomId)] : [tokenKey(tokenId)];
}

/** «Revelar piso» solo toca salas; «Ocultar piso» también borra el estado de las puertas del piso. */
export function floorRevealKeys(
  mode: FloorRevealMode,
  roomIds: readonly string[],
  doorIds: readonly string[],
): string[] {
  return [...roomIds.map(roomKey), ...(mode === "none" ? doorIds.map(doorKey) : [])];
}

/** Mover al grupo ocupa al grupo y, con «Revelar al entrar», la sala de destino (que también cambia). */
export function partyKeys(roomId: string | null, reveal: boolean): string[] {
  return reveal && roomId ? ["party", roomKey(roomId)] : ["party"];
}
