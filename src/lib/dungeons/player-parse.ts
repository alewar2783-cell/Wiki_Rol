import { z } from "zod";
import type { PlayerDungeon } from "./player-types";
import { DOOR_SIDES, LIGHTS, ROOM_TYPES } from "./types";

// Lo que `get_player_dungeon` devuelve, comprobado en el borde del servidor antes de dibujarlo (mazmorras, etapa 3).
// La función SQL ya recorta lo que un jugador no puede ver; esto solo se asegura de que la FORMA es la del contrato
// (`player-types.ts`) y descarta cualquier clave que el contrato no menciona. Una respuesta que no cuadra no se
// «arregla»: se rechaza (`null`), y quien llama decide qué hacer (conservar lo que se veía, o avisar).

// Los ids son solo claves y valores de comparación (nunca se dibujan): basta con que sean texto no vacío.
const id = z.string().min(1);
const count = z.number().int().min(0);
const dim = z.number().int().min(1);
const text = z.string();

const floor = z.object({ id, name: text, cols: dim, rows: dim, position: count });

const room = z.object({
  id,
  x: count,
  y: count,
  w: dim,
  h: dim,
  name: text,
  roomType: z.enum(ROOM_TYPES),
  light: z.enum(LIGHTS),
  readAloud: text,
});

// Una puerta secreta ya revelada llega como `normal`: «secret» no es un valor válido para un jugador.
const door = z.object({
  id,
  x: count,
  y: count,
  side: z.enum(DOOR_SIDES),
  kind: z.enum(["normal", "locked"]),
  open: z.boolean(),
});

const pin = z
  .object({
    id,
    x: count.nullable(),
    y: count.nullable(),
    pinType: text,
    label: text,
    quantity: count.nullable(),
    resolved: z.boolean(),
  })
  .refine((one) => (one.x === null) === (one.y === null), {
    message: "x e y van juntos o ninguno",
  });

const token = z.object({ id, label: text, col: count, row: count, colorIndex: count });

const playerDungeon = z
  .object({
    dungeon: z.object({ id, name: text }),
    playthroughId: id,
    floors: z.array(floor),
    floorId: id,
    cols: dim,
    rows: dim,
    visible: z.string().regex(/^[01]+$/),
    rooms: z.array(room),
    doors: z.array(door),
    pins: z.array(pin),
    tokens: z.array(token),
    partyRoomId: id.nullable(),
  })
  .refine((one) => one.visible.length === one.cols * one.rows, {
    message: "`visible` no mide cols * rows",
    path: ["visible"],
  });

/** El resultado de `get_player_dungeon` ya comprobado, o `null` si no tiene la forma del contrato. */
export function parsePlayerDungeon(json: unknown): PlayerDungeon | null {
  const result = playerDungeon.safeParse(json);
  return result.success ? result.data : null;
}
