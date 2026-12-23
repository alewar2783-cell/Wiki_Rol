import "server-only";
import { z } from "zod";
import { recipeSchema } from "@/lib/bestiary/schema";
import type { DungeonPlan } from "@/lib/dungeons/plan";
import type {
  Danger,
  Door,
  DoorKind,
  DoorSide,
  DungeonSummary,
  Floor,
  FloorContent,
  Light,
  Pin,
  PinKind,
  Room,
  RoomType,
} from "@/lib/dungeons/types";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

// Lectura de mazmorras (etapa 1). Todo va con el cliente del usuario y filtra por mundo: RLS decide, y
// solo el GM ve algo (un jugador recibe null o listas vacías).

const isUuid = (value: string) => z.uuid().safeParse(value).success;

const ROOM_COLUMNS =
  "id, x, y, w, h, name, room_type, danger, light, length_text, width_text, height_text, read_aloud, description, gm_notes";
const PIN_COLUMNS =
  "id, room_id, dx, dy, kind, label, quantity, notes, player_visible, target_page_id, target_floor_id, beast, check_target, check_dice, damage_dice";

/** Las mazmorras del mundo con cuántos pisos y salas tiene cada una. */
export async function listDungeons(worldId: string): Promise<DungeonSummary[]> {
  if (!isUuid(worldId)) return [];
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("dungeons")
    .select("id, name, dungeon_floors(id, dungeon_rooms(count))")
    .eq("world_id", worldId)
    .order("name", { ascending: true });
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    floors: row.dungeon_floors.length,
    rooms: row.dungeon_floors.reduce((sum, floor) => sum + (floor.dungeon_rooms[0]?.count ?? 0), 0),
  }));
}

export type DungeonOverview = DungeonSummary & {
  /** Salas reveladas a la partida en curso; null si no hay ninguna partida elegida. */
  revealed: number | null;
  /** El primer piso, en miniatura. */
  plan: DungeonPlan | null;
};

/** Las mazmorras para la pantalla del GM: con el plano del primer piso y lo revelado a una partida. */
export async function listDungeonOverviews(
  worldId: string,
  playthroughId: string | null,
): Promise<DungeonOverview[]> {
  if (!isUuid(worldId)) return [];
  const supabase = await createSupabaseServerClient();
  const [dungeons, states] = await Promise.all([
    readOrThrow(
      supabase
        .from("dungeons")
        .select("id, name, dungeon_floors(id, cols, rows, position, dungeon_rooms(id, x, y, w, h))")
        .eq("world_id", worldId)
        .order("name", { ascending: true }),
      "listDungeonOverviews",
    ),
    playthroughId
      ? readOrThrow(
          supabase
            .from("dungeon_room_states")
            .select("room_id")
            .eq("world_id", worldId)
            .eq("playthrough_id", playthroughId)
            .eq("revealed", true),
          "listDungeonOverviews states",
        )
      : null,
  ]);
  const revealed = new Set((states ?? []).map((row) => row.room_id));
  return (dungeons ?? []).map((row) => {
    const rooms = row.dungeon_floors.flatMap((floor) => floor.dungeon_rooms);
    const first = row.dungeon_floors.toSorted((a, b) =>
      a.position < b.position ? -1 : a.position > b.position ? 1 : 0,
    )[0];
    return {
      id: row.id,
      name: row.name,
      floors: row.dungeon_floors.length,
      rooms: rooms.length,
      revealed: states ? rooms.filter((room) => revealed.has(room.id)).length : null,
      plan: first
        ? {
            cols: first.cols,
            rows: first.rows,
            shapes: first.dungeon_rooms.map(({ id, x, y, w, h }) => ({
              x,
              y,
              w,
              h,
              state: revealed.has(id) ? "solid" : "pending",
            })),
          }
        : null,
    };
  });
}

/** Una mazmorra con sus pisos en orden, o null si no existe o quien mira no la ve. */
export async function getDungeon(
  worldId: string,
  dungeonId: string,
): Promise<{
  id: string;
  name: string;
  description: string;
  page: { id: string; title: string } | null;
  floors: Floor[];
} | null> {
  if (!isUuid(worldId) || !isUuid(dungeonId)) return null;
  const supabase = await createSupabaseServerClient();
  const { data: dungeon } = await supabase
    .from("dungeons")
    .select("id, name, description, page_id")
    .eq("id", dungeonId)
    .eq("world_id", worldId)
    .maybeSingle();
  if (!dungeon) return null;

  const [floorsResult, pageResult] = await Promise.all([
    supabase
      .from("dungeon_floors")
      .select("id, name, cols, rows, position")
      .eq("dungeon_id", dungeon.id)
      .eq("world_id", worldId)
      .order("position", { ascending: true }),
    dungeon.page_id
      ? supabase
          .from("pages")
          .select("id, title")
          .eq("id", dungeon.page_id)
          .eq("world_id", worldId)
          .maybeSingle()
      : null,
  ]);

  return {
    id: dungeon.id,
    name: dungeon.name,
    description: dungeon.description,
    page: pageResult?.data ? { id: pageResult.data.id, title: pageResult.data.title } : null,
    floors: (floorsResult.data ?? []).map((floor) => ({
      id: floor.id,
      name: floor.name,
      cols: floor.cols,
      rows: floor.rows,
      position: floor.position,
    })),
  };
}

/**
 * Salas, puertas y pines de un piso. Los pines que apuntan a una página o a un piso traen su título,
 * ícono o nombre; un destino que ya no existe (o que no se ve) queda como «sin destino».
 */
export async function getFloorContent(worldId: string, floorId: string): Promise<FloorContent> {
  const empty: FloorContent = { rooms: [], doors: [], pins: [] };
  if (!isUuid(worldId) || !isUuid(floorId)) return empty;
  const supabase = await createSupabaseServerClient();

  const [roomsResult, doorsResult] = await Promise.all([
    supabase
      .from("dungeon_rooms")
      .select(ROOM_COLUMNS)
      .eq("floor_id", floorId)
      .eq("world_id", worldId)
      .order("y", { ascending: true })
      .order("x", { ascending: true }),
    supabase
      .from("dungeon_doors")
      .select("id, x, y, side, kind")
      .eq("floor_id", floorId)
      .eq("world_id", worldId),
  ]);

  const rooms: Room[] = (roomsResult.data ?? []).map((row) => ({
    id: row.id,
    x: row.x,
    y: row.y,
    w: row.w,
    h: row.h,
    name: row.name,
    roomType: row.room_type as RoomType,
    danger: row.danger as Danger,
    light: row.light as Light,
    lengthText: row.length_text,
    widthText: row.width_text,
    heightText: row.height_text,
    readAloud: row.read_aloud,
    description: row.description,
    gmNotes: row.gm_notes,
  }));
  const doors: Door[] = (doorsResult.data ?? []).map((row) => ({
    id: row.id,
    x: row.x,
    y: row.y,
    side: row.side as DoorSide,
    kind: row.kind as DoorKind,
  }));
  if (rooms.length === 0) return { rooms, doors, pins: [] };

  const { data: pinRows } = await supabase
    .from("dungeon_pins")
    .select(PIN_COLUMNS)
    .eq("world_id", worldId)
    .in(
      "room_id",
      rooms.map((room) => room.id),
    )
    .order("created_at", { ascending: true });
  const rawPins = pinRows ?? [];

  const pageIds = [
    ...new Set(rawPins.flatMap((pin) => (pin.target_page_id ? [pin.target_page_id] : []))),
  ];
  const floorIds = [
    ...new Set(rawPins.flatMap((pin) => (pin.target_floor_id ? [pin.target_floor_id] : []))),
  ];
  const [pagesResult, floorsResult] = await Promise.all([
    pageIds.length > 0
      ? supabase.from("pages").select("id, title, icon").eq("world_id", worldId).in("id", pageIds)
      : null,
    floorIds.length > 0
      ? supabase
          .from("dungeon_floors")
          .select("id, name")
          .eq("world_id", worldId)
          .in("id", floorIds)
      : null,
  ]);
  const pages = new Map((pagesResult?.data ?? []).map((row) => [row.id, row]));
  const floors = new Map((floorsResult?.data ?? []).map((row) => [row.id, row]));

  const pins: Pin[] = rawPins.map((row) => {
    const page = row.target_page_id ? pages.get(row.target_page_id) : undefined;
    const floor = row.target_floor_id ? floors.get(row.target_floor_id) : undefined;
    const target: Pin["target"] = page
      ? { kind: "page", pageId: page.id, title: page.title, icon: page.icon }
      : floor
        ? { kind: "floor", floorId: floor.id, floorName: floor.name }
        : { kind: "none" };
    return {
      id: row.id,
      roomId: row.room_id,
      dx: row.dx,
      dy: row.dy,
      kind: row.kind as PinKind,
      label: row.label,
      quantity: row.quantity,
      notes: row.notes,
      playerVisible: row.player_visible,
      beast: recipeSchema.nullable().catch(null).parse(row.beast),
      trap: {
        target: row.check_target,
        checkDice: row.check_dice,
        damageDice: row.damage_dice,
      },
      target,
    };
  });
  return { rooms, doors, pins };
}
