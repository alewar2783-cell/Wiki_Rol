import { z } from "zod";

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
