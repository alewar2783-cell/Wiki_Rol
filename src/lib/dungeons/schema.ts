import { z } from "zod";
import { recipeSchema } from "@/lib/bestiary/schema";
import {
  MAX_DUNGEON_DESCRIPTION,
  MAX_DUNGEON_NAME,
  MAX_FLOOR_NAME,
  MAX_PIN_LABEL,
  MAX_PIN_NOTES,
  MAX_PIN_QUANTITY,
  MAX_ROOM_DIM_TEXT,
  MAX_ROOM_NAME,
  MAX_ROOM_TEXT,
  MAX_SIDE,
} from "./limits";
import { MAX_TRAP_DICE, MAX_TRAP_TARGET, validTrapDice } from "./trap";
import { DANGERS, DOOR_KINDS, DOOR_SIDES, LIGHTS, PIN_KINDS, ROOM_TYPES } from "./types";

// Lo que el GM manda al crear o cambiar una mazmorra, un piso, una sala, una puerta o un pin
// (mazmorras, etapa 1). Los nombres de campo van en snake_case porque las Server Actions los
// pasan tal cual a Supabase. La base vuelve a comprobarlo todo.

const id = z.uuid();
const side = z.number().int().min(1).max(MAX_SIDE);

export const dungeonInput = z.object({
  name: z.string().trim().min(1).max(MAX_DUNGEON_NAME),
  description: z.string().trim().max(MAX_DUNGEON_DESCRIPTION),
  /** Página del mundo a la que se asocia la mazmorra (opcional). */
  page_id: id.nullable().optional(),
});
export type DungeonInput = z.infer<typeof dungeonInput>;

export const floorInput = z.object({
  name: z.string().trim().min(1).max(MAX_FLOOR_NAME),
  cols: side,
  rows: side,
});
export type FloorInput = z.infer<typeof floorInput>;

/** La ficha fija de una sala (sin su rectángulo). */
export const roomInput = z.object({
  // puede ir vacío: la pantalla muestra «Sala»
  name: z.string().trim().max(MAX_ROOM_NAME),
  room_type: z.enum(ROOM_TYPES),
  danger: z.enum(DANGERS),
  light: z.enum(LIGHTS),
  length_text: z.string().trim().max(MAX_ROOM_DIM_TEXT),
  width_text: z.string().trim().max(MAX_ROOM_DIM_TEXT),
  height_text: z.string().trim().max(MAX_ROOM_DIM_TEXT),
  read_aloud: z.string().max(MAX_ROOM_TEXT),
  description: z.string().max(MAX_ROOM_TEXT),
  gm_notes: z.string().max(MAX_ROOM_TEXT),
});
export type RoomInput = z.infer<typeof roomInput>;

export const roomRectInput = z.object({
  x: z.number().int().min(0),
  y: z.number().int().min(0),
  w: side,
  h: side,
});
export type RoomRectInput = z.infer<typeof roomRectInput>;

export const doorInput = z.object({
  x: z.number().int().min(0),
  y: z.number().int().min(0),
  side: z.enum(DOOR_SIDES),
  kind: z.enum(DOOR_KINDS),
});
export type DoorInput = z.infer<typeof doorInput>;

const offset = z.number().int().min(0).nullable();

const trapDice = z.string().trim().max(MAX_TRAP_DICE).refine(validTrapDice);

export const pinInput = z
  .object({
    // Posición relativa a la sala: los dos o ninguno.
    dx: offset,
    dy: offset,
    kind: z.enum(PIN_KINDS),
    label: z.string().trim().max(MAX_PIN_LABEL),
    quantity: z.number().int().min(1).max(MAX_PIN_QUANTITY),
    notes: z.string().trim().max(MAX_PIN_NOTES),
    target_page_id: id.nullable(),
    target_floor_id: id.nullable(),
    /** Si los jugadores ven el pin (etapa 3). Ausente: no se toca al editar y es falso al crear. */
    player_visible: z.boolean().optional(),
    /** La criatura de un enemigo. Ausente: no se toca al editar y queda sin criatura al crear. */
    beast: recipeSchema.nullable().optional(),
    /** La tirada de una trampa. Ausente: no se toca al editar y queda sin tirada al crear. */
    check_target: z.number().int().min(1).max(MAX_TRAP_TARGET).nullable().optional(),
    check_dice: trapDice.optional(),
    damage_dice: trapDice.optional(),
  })
  .refine((pin) => (pin.dx === null) === (pin.dy === null), {
    message: "dx y dy van los dos o ninguno",
    path: ["dy"],
  })
  .refine((pin) => pin.target_floor_id === null || pin.kind === "stairs", {
    message: "Solo una escalera puede llevar a otro piso",
    path: ["target_floor_id"],
  })
  .refine((pin) => !pin.beast || pin.kind === "enemy", {
    message: "Solo un enemigo puede ser una criatura del bestiario",
    path: ["beast"],
  })
  .refine(
    (pin) => pin.kind === "trap" || (!pin.check_target && !pin.check_dice && !pin.damage_dice),
    { message: "Solo una trampa lleva tirada", path: ["check_target"] },
  );
export type PinInput = z.infer<typeof pinInput>;

const seed = z.number().int().min(0).max(2147483647);

export const generateInput = z.object({
  roomCount: z.number().int().min(3).max(30),
  seed,
  /** Rellenar también cada sala con contenido (por defecto sí). */
  withContent: z.boolean().optional(),
});
export type GenerateInput = z.infer<typeof generateInput>;

/** Generar el contenido de una sala: la semilla es opcional (sin ella, la acción sortea una). */
export const generateRoomInput = z.object({ seed: seed.optional() });
export type GenerateRoomInput = z.infer<typeof generateRoomInput>;
