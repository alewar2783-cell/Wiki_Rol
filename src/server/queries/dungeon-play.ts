import "server-only";
import { z } from "zod";
import type {
  DoorState,
  PinState,
  PlayContext,
  PlayState,
  RoomState,
} from "@/lib/dungeons/play-types";
import { createSupabaseServerClient } from "@/server/supabase";
import { getViewAs } from "@/server/queries/view-as";
import type { WorldContext } from "@/server/queries/worlds";

// Lectura del estado por partida de una mazmorra (etapa 2). Todo va con el cliente del usuario: RLS deja
// pasar solo al GM del mundo. Aquí además se elige UNA sola partida, y la mazmorra se recorta por el piso.

const isUuid = (value: string) => z.uuid().safeParse(value).success;

/**
 * Sobre qué partida dirige el GM: la partida en curso de la barra superior (la misma que usa la niebla de
 * mapas: `world.currentPlaythrough`), o por qué no hay ninguna. «Ver como…» es solo para mirar y un
 * jugador nunca dirige (para él es siempre «no-playthrough»).
 */
export async function getPlayContext(world: WorldContext): Promise<PlayContext> {
  if (world.myRole !== "gm") return { reason: "no-playthrough" };
  if (await getViewAs(world)) return { reason: "view-as" };
  const current = world.currentPlaythrough;
  if (!current) return { reason: "no-playthrough" };
  return { reason: null, playthroughId: current.id, playthroughName: current.name };
}

// `fog` y `tokens` quedan vacíos hasta que la Tarea 3 los lea de la base.
const emptyState = (): PlayState => ({
  rooms: {},
  doors: {},
  pins: {},
  party: null,
  fog: {},
  tokens: {},
});

/**
 * El estado de una mazmorra para una partida: salas, puertas y pines (solo los de esa mazmorra, que se
 * reconocen por el piso del que cuelgan) y la ficha del grupo. Los estados vienen indexados por id. Ante
 * un error de lectura devuelve el estado vacío con `failed: true`: quien ya tenía un estado debe conservarlo.
 */
export async function getPlayState(
  worldId: string,
  dungeonId: string,
  playthroughId: string,
): Promise<PlayState> {
  if (!isUuid(worldId) || !isUuid(dungeonId) || !isUuid(playthroughId)) return emptyState();
  const supabase = await createSupabaseServerClient();

  const [rooms, doors, pins, party] = await Promise.all([
    supabase
      .from("dungeon_room_states")
      .select("room_id, revealed, visited, dungeon_rooms!inner(dungeon_floors!inner(dungeon_id))")
      .eq("playthrough_id", playthroughId)
      .eq("world_id", worldId)
      .eq("dungeon_rooms.dungeon_floors.dungeon_id", dungeonId),
    supabase
      .from("dungeon_door_states")
      .select("door_id, state, dungeon_doors!inner(dungeon_floors!inner(dungeon_id))")
      .eq("playthrough_id", playthroughId)
      .eq("world_id", worldId)
      .eq("dungeon_doors.dungeon_floors.dungeon_id", dungeonId),
    supabase
      .from("dungeon_pin_states")
      .select(
        "pin_id, resolved, dungeon_pins!inner(dungeon_rooms!inner(dungeon_floors!inner(dungeon_id)))",
      )
      .eq("playthrough_id", playthroughId)
      .eq("world_id", worldId)
      .eq("dungeon_pins.dungeon_rooms.dungeon_floors.dungeon_id", dungeonId),
    supabase
      .from("dungeon_parties")
      .select("room_id")
      .eq("playthrough_id", playthroughId)
      .eq("dungeon_id", dungeonId)
      .eq("world_id", worldId)
      .maybeSingle(),
  ]);
  if (rooms.error || doors.error || pins.error || party.error) {
    return { ...emptyState(), failed: true };
  }

  const roomStates: Record<string, RoomState> = {};
  for (const row of rooms.data ?? []) {
    roomStates[row.room_id] = { revealed: row.revealed, visited: row.visited };
  }
  const doorStates: Record<string, DoorState> = {};
  for (const row of doors.data ?? []) {
    // la base solo admite estos dos valores (check); cualquier otro se ignora
    if (row.state === "revealed" || row.state === "open") doorStates[row.door_id] = row.state;
  }
  const pinStates: Record<string, PinState> = {};
  for (const row of pins.data ?? []) pinStates[row.pin_id] = { resolved: row.resolved };

  return {
    rooms: roomStates,
    doors: doorStates,
    pins: pinStates,
    party: party.data ? { roomId: party.data.room_id } : null,
    fog: {},
    tokens: {},
  };
}
