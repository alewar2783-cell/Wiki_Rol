import "server-only";
import { z } from "zod";
import { esDungeons } from "@/i18n/dungeons";
import { recipeSchema } from "@/lib/bestiary/schema";
import type { Library } from "@/lib/bestiary/types";
import { type RoomEnemy, roomEnemies } from "@/lib/dungeons/room-fight";
import type { FighterInput } from "@/lib/live-combat/fight";
import { fromBeast, fromScratch } from "@/lib/live-combat/from-app";
import type { FightOrigin } from "@/lib/live-combat/types";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

// Una sala de mazmorra lista para pelear. Las tablas son solo del GM (RLS): a cualquier otra persona le da null.

/** La vida de un enemigo que no está en el bestiario: el GM la corrige en la pelea. */
const UNKNOWN_HP = 10;
/** Más que los que entran en una pelea: la pantalla avisa que son demasiados. */
const MAX_COPIES = 99;

/** Los enemigos sin resolver de una sala; null si la sala no existe en este mundo. */
export async function getRoomEnemies(
  worldId: string,
  playthroughId: string | null,
  roomId: string,
  lib: Library,
): Promise<{ origin: FightOrigin; enemies: RoomEnemy[] } | null> {
  if (!z.uuid().safeParse(roomId).success) return null;
  const supabase = await createSupabaseServerClient();
  const [room, pins] = await Promise.all([
    readOrThrow(
      supabase
        .from("dungeon_rooms")
        .select("id, name, floor_id, dungeon_floors ( dungeon_id )")
        .eq("id", roomId)
        .eq("world_id", worldId)
        .maybeSingle(),
      "getRoomEnemies:room",
    ),
    readOrThrow(
      supabase
        .from("dungeon_pins")
        .select("id, label, quantity, player_visible, beast")
        .eq("room_id", roomId)
        .eq("world_id", worldId)
        .eq("kind", "enemy")
        .order("created_at", { ascending: true }),
      "getRoomEnemies:pins",
    ),
  ]);
  if (!room?.dungeon_floors) return null;
  const ids = (pins ?? []).map((pin) => pin.id);
  const states =
    playthroughId && ids.length > 0
      ? await readOrThrow(
          supabase
            .from("dungeon_pin_states")
            .select("pin_id, resolved, revealed")
            .eq("playthrough_id", playthroughId)
            .in("pin_id", ids),
          "getRoomEnemies:states",
        )
      : [];
  const stateOf = new Map((states ?? []).map((one) => [one.pin_id, one]));
  const enemies = roomEnemies(
    lib,
    (pins ?? [])
      .filter((pin) => !stateOf.get(pin.id)?.resolved)
      .map((pin) => ({
        id: pin.id,
        label: pin.label,
        quantity: pin.quantity,
        // lo que el GM mostró u ocultó en esta partida manda sobre el pin
        playerVisible: stateOf.get(pin.id)?.revealed ?? pin.player_visible,
        beast: recipeSchema.nullable().catch(null).parse(pin.beast),
      })),
    esDungeons.pinKinds.enemy,
  );
  return {
    origin: {
      dungeonId: room.dungeon_floors.dungeon_id,
      floorId: room.floor_id,
      roomId: room.id,
      room: room.name || esDungeons.defaultRoomName,
      pins: Object.fromEntries(enemies.map((one) => [one.pinId, one.count])),
    },
    enemies,
  };
}

export type RoomFight = {
  origin: FightOrigin;
  enemies: { fighter: FighterInput; count: number; hidden: boolean }[];
  /** Los que entraron con números inventados. */
  unknown: string[];
  /** Los que se buscaron por su nombre: [cómo se llama, qué criatura es]. */
  guessed: [string, string][];
};

/** Los enemigos de una sala, listos para «Armar la pelea». */
export async function getRoomFight(
  worldId: string,
  playthroughId: string,
  roomId: string,
  lib: Library,
): Promise<RoomFight | null> {
  const read = await getRoomEnemies(worldId, playthroughId, roomId, lib);
  if (!read) return null;
  return {
    origin: read.origin,
    enemies: read.enemies.map(({ pinId, name, count, beast, hidden }) => ({
      fighter: {
        ...(beast ? fromBeast(lib, beast) : fromScratch(name, UNKNOWN_HP)),
        name,
        pin: pinId,
      },
      count: Math.min(count, MAX_COPIES),
      hidden,
    })),
    unknown: read.enemies.flatMap((one) => (one.beast ? [] : [one.name])),
    guessed: read.enemies.flatMap((one): [string, string][] =>
      one.beast && one.guessed ? [[one.name, one.beast.name]] : [],
    ),
  };
}
