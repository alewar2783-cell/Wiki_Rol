import { z } from "zod";
import { MAX_DOORS, MAX_ROOMS, MAX_SIDE, MAX_TOKEN_LABEL } from "./limits";

// Lo que el GM manda al dirigir una mazmorra (etapa 2): cambiar el estado de salas, puertas y pines de la
// partida en curso, mover al grupo y revelar u ocultar un piso entero. La partida NUNCA viaja en la entrada:
// la decide el servidor. La base vuelve a comprobarlo todo.

const id = z.uuid();

/** Las dos marcas de una sala; cada una se manda sola o junto a la otra. */
export const ROOM_STATE = {
  revealed: z.boolean(),
  visited: z.boolean(),
};

export const roomStateInput = z
  .object({
    roomId: id,
    revealed: ROOM_STATE.revealed.optional(),
    visited: ROOM_STATE.visited.optional(),
  })
  .refine((input) => input.revealed !== undefined || input.visited !== undefined, {
    message: "Falta revealed o visited",
    path: ["revealed"],
  });
export type RoomStateInput = z.infer<typeof roomStateInput>;

/** `hidden` borra la fila (la puerta vuelve a su estado de fábrica); las otras dos se guardan. */
export const DOOR_STATE_INPUTS = ["hidden", "revealed", "open"] as const;
export type DoorStateInput = (typeof DOOR_STATE_INPUTS)[number];

export const doorStateInput = z.object({ doorId: id, state: z.enum(DOOR_STATE_INPUTS) });

export const pinResolvedInput = z.object({ pinId: id, resolved: z.boolean() });

/** Mostrar u ocultar un pin en la partida, diga lo que diga «Visible para jugadores». */
export const pinRevealedInput = z.object({ pinId: id, revealed: z.boolean() });

/** `roomId` nulo saca al grupo de la sala sin borrar su fila; `revealOnEnter` (por defecto no) revela y marca visitada. */
export const partyInput = z.object({
  dungeonId: id,
  roomId: id.nullable(),
  revealOnEnter: z.boolean().default(false),
});
export type PartyInput = z.infer<typeof partyInput>;

export const FLOOR_REVEAL_MODES = ["all", "none"] as const;
export const floorRevealInput = z.object({ floorId: id, mode: z.enum(FLOOR_REVEAL_MODES) });
export type FloorRevealMode = (typeof FLOOR_REVEAL_MODES)[number];

/** «Deshacer»: cómo dejar lo que tocó un cambio. Solo se escribe lo que se manda. */
export const restorePlayInput = z.object({
  dungeonId: id,
  rooms: z.array(z.object({ roomId: id, ...ROOM_STATE })).max(MAX_ROOMS),
  doors: z.array(doorStateInput).max(MAX_DOORS),
  // `revealed` ausente: vuelve a mandar lo que diga el pin
  pins: z.array(pinResolvedInput.extend({ revealed: z.boolean().optional() })).max(1),
  party: z.object({ roomId: id.nullable() }).nullable(),
});
export type RestorePlayInput = z.infer<typeof restorePlayInput>;

// Niebla pintada y fichas de jugadores (etapa 2b). El servidor vuelve a comprobar el largo del texto contra el
// tamaño real del piso; acá solo se valida la forma.

/** Una niebla de piso: de 1 a MAX_SIDE² símbolos «0» (sin pincelar), «1» (mostrada) o «2» (tapada). */
export const saveDungeonFogInput = z.object({
  floorId: id,
  cells: z
    .string()
    .min(1)
    .max(MAX_SIDE * MAX_SIDE)
    .regex(/^[012]+$/),
});
export type SaveDungeonFogInput = z.infer<typeof saveDungeonFogInput>;

export const clearDungeonFogInput = z.object({ floorId: id });

const cell = z
  .number()
  .int()
  .min(0)
  .max(MAX_SIDE - 1);

/** `participationId` nulo = ficha suelta (sin jugador). La base comprueba que la casilla esté dentro del piso. */
export const addTokenInput = z.object({
  floorId: id,
  participationId: id.nullable(),
  label: z.string().trim().min(1).max(MAX_TOKEN_LABEL),
  col: cell,
  row: cell,
});
export type AddTokenInput = z.infer<typeof addTokenInput>;

/** `revealOnEnter` (por defecto no) revela y marca visitada la sala de la casilla de destino. */
export const moveTokenInput = z.object({
  tokenId: id,
  floorId: id,
  col: cell,
  row: cell,
  revealOnEnter: z.boolean().default(false),
});
export type MoveTokenInput = z.infer<typeof moveTokenInput>;

export const removeTokenInput = z.object({ tokenId: id });
