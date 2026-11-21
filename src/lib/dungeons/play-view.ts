import type { DoorStateInput } from "./play-schema";
import type { DoorState, Party, PlayState } from "./play-types";
import type { DoorKind, FloorContent, Room } from "./types";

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

/** El estado de una mazmorra sin nada marcado (para los contadores cuando no hay partida). */
export const EMPTY_PLAY_STATE: PlayState = { rooms: {}, doors: {}, pins: {}, party: null };
