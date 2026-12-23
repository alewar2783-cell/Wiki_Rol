import "server-only";
import { z } from "zod";
import { type DungeonClock, NEW_CLOCK } from "@/lib/dungeons/clock";
import { isValidFog } from "@/lib/dungeons/fog";
import type {
  DoorState,
  FogState,
  PinState,
  PlayContext,
  PlayState,
  Roster,
  RoomState,
} from "@/lib/dungeons/play-types";
import type { Token } from "@/lib/dungeons/tokens";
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
 * reconocen por el piso del que cuelgan), la ficha del grupo, la niebla pintada (por piso) y las fichas de
 * jugadores. Los estados vienen indexados por id. Ante un error de lectura devuelve el estado vacío con
 * `failed: true`: quien ya tenía un estado debe conservarlo.
 */
export async function getPlayState(
  worldId: string,
  dungeonId: string,
  playthroughId: string,
): Promise<PlayState> {
  if (!isUuid(worldId) || !isUuid(dungeonId) || !isUuid(playthroughId)) return emptyState();
  const supabase = await createSupabaseServerClient();

  const [rooms, doors, pins, party, fogRows, tokenRows] = await Promise.all([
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
        "pin_id, resolved, revealed, dungeon_pins!inner(dungeon_rooms!inner(dungeon_floors!inner(dungeon_id)))",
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
    supabase
      .from("dungeon_fog")
      .select("floor_id, cols, rows, cells")
      .eq("playthrough_id", playthroughId)
      .eq("world_id", worldId)
      .eq("dungeon_id", dungeonId),
    supabase
      .from("dungeon_tokens")
      .select("id, participation_id, label, floor_id, col, row")
      .eq("playthrough_id", playthroughId)
      .eq("world_id", worldId)
      .eq("dungeon_id", dungeonId),
  ]);
  if (rooms.error || doors.error || pins.error || party.error || fogRows.error || tokenRows.error) {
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
  for (const row of pins.data ?? []) {
    pinStates[row.pin_id] = {
      resolved: row.resolved,
      ...(row.revealed !== null && { revealed: row.revealed }),
    };
  }
  const fog: Record<string, FogState> = {};
  for (const row of fogRows.data ?? []) {
    // la base ya lo garantiza (check y disparador); un texto que no cuadra se ignora en vez de romper la pantalla
    if (isValidFog(row.cells, row.cols, row.rows)) {
      fog[row.floor_id] = { cols: row.cols, rows: row.rows, cells: row.cells };
    }
  }
  const tokens: Record<string, Token> = {};
  for (const row of tokenRows.data ?? []) {
    tokens[row.id] = {
      id: row.id,
      participationId: row.participation_id,
      label: row.label,
      floorId: row.floor_id,
      col: row.col,
      row: row.row,
    };
  }

  return {
    rooms: roomStates,
    doors: doorStates,
    pins: pinStates,
    party: party.data ? { roomId: party.data.room_id } : null,
    fog,
    tokens,
  };
}

/** Turnos, luz y encuentros de la mazmorra en la partida (solo el GM los lee); `null` si falló la lectura. */
export async function getDungeonClock(
  worldId: string,
  dungeonId: string,
  playthroughId: string,
): Promise<DungeonClock | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("dungeon_clocks")
    .select(
      "turn, light_left, encounter_every, encounter_die, encounters, last_roll, last_encounter",
    )
    .eq("playthrough_id", playthroughId)
    .eq("dungeon_id", dungeonId)
    .eq("world_id", worldId)
    .maybeSingle();
  if (error) return null;
  if (!data) return NEW_CLOCK;
  return {
    turn: data.turn,
    lightLeft: data.light_left,
    encounterEvery: data.encounter_every,
    encounterDie: data.encounter_die,
    encounters: data.encounters,
    lastRoll: data.last_roll,
    lastEncounter: data.last_encounter,
  };
}

/**
 * Las participaciones activas de una partida con el nombre del personaje, en orden de llegada (así el color
 * de cada ficha es estable cuando entra alguien; puede cambiar si alguien sale). SOLO PARA LA PÁGINA DEL GM: la pantalla «Dirigir» la llama
 * únicamente cuando quien mira es el GM con una partida en curso, y lista a todos los jugadores de la partida
 * (nunca debe llegar a la vista de un jugador). Un error de lectura (o ids que no son UUID) no se confunde con
 * «no hay jugadores»: devuelve `failed: true`.
 */
export async function getPlaythroughRoster(
  worldId: string,
  playthroughId: string,
): Promise<Roster> {
  const failed: Roster = { entries: [], failed: true };
  if (!isUuid(worldId) || !isUuid(playthroughId)) return failed;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("participations")
    .select("id, characters(name)")
    .eq("playthrough_id", playthroughId)
    .eq("world_id", worldId)
    .eq("status", "active")
    .order("joined_at")
    .order("id");
  if (error) return failed;
  const entries = (data ?? [])
    .map((row) => ({ participationId: row.id, name: (row.characters?.name ?? "").trim() }))
    .filter((entry) => entry.name !== "");
  return { entries, failed: false };
}
