"use server";

import { generateKeyBetween } from "fractional-indexing";
import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import { esDungeons } from "@/i18n/dungeons";
import { generateFloor } from "@/lib/dungeons/generator";
import {
  addContentToRooms,
  generateRoomContent as buildRoomContent,
  roomContentPayload,
} from "@/lib/dungeons/room-content";
import {
  doorInput,
  dungeonInput,
  floorInput,
  generateInput,
  generateRoomInput,
  pinInput,
  roomInput,
  roomRectInput,
} from "@/lib/dungeons/schema";
import { type Floor, type FloorContent, ROOM_TYPES } from "@/lib/dungeons/types";
import { getDungeon, getFloorContent } from "@/server/queries/dungeons";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Edición de mazmorras (solo el GM: lo deciden las reglas RLS y los disparadores de la base). Cada acción
// valida con zod ANTES de tocar la base, comprueba que quien llama es GM y no está en «Ver como…», y escribe
// encadenando `.select("id")`: un UPDATE o DELETE que RLS deja en 0 filas no devuelve error, así que 0 filas
// cuenta como fallo. La geometría (superposición, que quepa en la grilla) y los límites los impone la base y
// acá solo se traducen sus errores.

export type DungeonOutcome = { ok: true; id?: string } | { ok: false; error: string };

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type DbError = { code?: string; message?: string };
type Written = { error: DbError | null; data: unknown[] | null };

const errors = esDungeons.errors;
const failure = (error: string) => ({ ok: false as const, error });
const invalid = () => failure(errors.invalid);

/** Traduce el error de la base: 23P01 = sala superpuesta; 23514 = fuera de la grilla o sobre un límite. */
function fail(error: DbError) {
  if (error.code === "23P01") return failure(errors.overlap);
  if (error.code === "23514") return failure(errors.invalid);
  return failure(errors.failed);
}

/** Termina bien: refresca la pantalla y las dos pantallas de mazmorras. */
function done(id?: string): DungeonOutcome {
  refresh();
  revalidatePath("/w/[worldSlug]/mazmorras", "page");
  revalidatePath("/w/[worldSlug]/mazmorras/[dungeonId]", "page");
  return id === undefined ? { ok: true } : { ok: true, id };
}

/** Resultado de un UPDATE o DELETE que pidió `.select("id")`; 0 filas = no se pudo (RLS o ya no existe). */
function settle(result: Written, id?: string): DungeonOutcome {
  if (result.error) return fail(result.error);
  if (!result.data || result.data.length === 0) return failure(errors.failed);
  return done(id);
}

/** Corre una escritura: solo el GM del mundo, y no en «Ver como…» (que es para mirar). */
async function run<T extends DungeonOutcome>(
  worldSlug: string,
  write: (supabase: Supabase, worldId: string) => Promise<T>,
): Promise<T | { ok: false; error: string }> {
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm") return failure(errors.onlyGm);
  if (await getViewAs(world)) return failure(es.dice.errors.viewAs);
  return write(await createSupabaseServerClient(), world.id);
}

const id = z.uuid();
const worldSlugSchema = z.string().min(1).max(100);
const base = z.object({ worldSlug: worldSlugSchema });

// --- Mazmorras -------------------------------------------------------------------------------------

const createDungeonInput = base.extend({
  name: dungeonInput.shape.name,
  description: dungeonInput.shape.description.default(""),
  cols: floorInput.shape.cols.default(20),
  rows: floorInput.shape.rows.default(15),
});

/** Crea la mazmorra y su primer piso («Piso 1», 20 × 15 si no se pide otro tamaño). */
export async function createDungeon(input: {
  worldSlug: string;
  name: string;
  description?: string;
  cols?: number;
  rows?: number;
}): Promise<DungeonOutcome> {
  const parsed = createDungeonInput.safeParse(input);
  if (!parsed.success) return invalid();
  const { worldSlug, name, description, cols, rows } = parsed.data;
  return run(worldSlug, async (supabase, worldId) => {
    const dungeonId = crypto.randomUUID();
    const dungeon = await supabase
      .from("dungeons")
      .insert({ id: dungeonId, world_id: worldId, name, description });
    if (dungeon.error) return fail(dungeon.error);
    const floor = await supabase.from("dungeon_floors").insert({
      world_id: worldId,
      dungeon_id: dungeonId,
      name: esDungeons.firstFloorName,
      cols,
      rows,
    });
    if (floor.error) {
      // Sin piso no hay mazmorra a medias: se borra la recién creada
      await supabase.from("dungeons").delete().eq("id", dungeonId).eq("world_id", worldId);
      return fail(floor.error);
    }
    return done(dungeonId);
  });
}

const updateDungeonInput = base.extend({ dungeonId: id });

/** Cambia nombre, descripción y página asociada (`page_id` ausente la deja como está; `null` la quita). */
export async function updateDungeon(input: {
  worldSlug: string;
  dungeonId: string;
  name: string;
  description: string;
  page_id?: string | null;
}): Promise<DungeonOutcome> {
  const ids = updateDungeonInput.safeParse(input);
  const fields = dungeonInput.safeParse(input);
  if (!ids.success || !fields.success) return invalid();
  const { name, description, page_id } = fields.data;
  return run(ids.data.worldSlug, async (supabase, worldId) =>
    settle(
      await supabase
        .from("dungeons")
        .update({ name, description, ...(page_id !== undefined && { page_id }) })
        .eq("id", ids.data.dungeonId)
        .eq("world_id", worldId)
        .select("id"),
    ),
  );
}

const deleteDungeonInput = base.extend({ dungeonId: id, confirmName: z.string().max(200) });

/** Borra la mazmorra con todo lo que cuelga de ella; hay que escribir su nombre para confirmar. */
export async function deleteDungeon(input: {
  worldSlug: string;
  dungeonId: string;
  confirmName: string;
}): Promise<DungeonOutcome> {
  const parsed = deleteDungeonInput.safeParse(input);
  if (!parsed.success) return invalid();
  const { worldSlug, dungeonId, confirmName } = parsed.data;
  return run(worldSlug, async (supabase, worldId) => {
    const { data: dungeon } = await supabase
      .from("dungeons")
      .select("name")
      .eq("id", dungeonId)
      .eq("world_id", worldId)
      .maybeSingle();
    if (!dungeon) return failure(errors.failed);
    if (dungeon.name.trim() !== confirmName.trim()) return failure(errors.nameMismatch);
    return settle(
      await supabase
        .from("dungeons")
        .delete()
        .eq("id", dungeonId)
        .eq("world_id", worldId)
        .select("id"),
    );
  });
}

// --- Pisos -----------------------------------------------------------------------------------------

const createFloorInput = base.extend({ dungeonId: id });

/** Agrega un piso al final de la mazmorra. */
export async function createFloor(input: {
  worldSlug: string;
  dungeonId: string;
  name: string;
  cols: number;
  rows: number;
}): Promise<DungeonOutcome> {
  const ids = createFloorInput.safeParse(input);
  const fields = floorInput.safeParse(input);
  if (!ids.success || !fields.success) return invalid();
  return run(ids.data.worldSlug, async (supabase, worldId) => {
    const { data: last } = await supabase
      .from("dungeon_floors")
      .select("position")
      .eq("dungeon_id", ids.data.dungeonId)
      .eq("world_id", worldId)
      .order("position", { ascending: false })
      .limit(1)
      .maybeSingle();
    const floorId = crypto.randomUUID();
    const { error } = await supabase.from("dungeon_floors").insert({
      id: floorId,
      world_id: worldId,
      dungeon_id: ids.data.dungeonId,
      position: generateKeyBetween(last?.position ?? null, null),
      ...fields.data,
    });
    return error ? fail(error) : done(floorId);
  });
}

const updateFloorInput = base.extend({ floorId: id });

/** Cambia nombre y tamaño de un piso (la base no deja achicarlo si una sala quedaría afuera). */
export async function updateFloor(input: {
  worldSlug: string;
  floorId: string;
  name: string;
  cols: number;
  rows: number;
}): Promise<DungeonOutcome> {
  const ids = updateFloorInput.safeParse(input);
  const fields = floorInput.safeParse(input);
  if (!ids.success || !fields.success) return invalid();
  return run(ids.data.worldSlug, async (supabase, worldId) =>
    settle(
      await supabase
        .from("dungeon_floors")
        .update(fields.data)
        .eq("id", ids.data.floorId)
        .eq("world_id", worldId)
        .select("id"),
    ),
  );
}

const moveFloorInput = base.extend({ floorId: id, direction: z.enum(["up", "down"]) });

/** Sube o baja un piso un lugar: toma una clave entre sus nuevos vecinos. En el borde no hace nada. */
export async function moveFloor(input: {
  worldSlug: string;
  floorId: string;
  direction: "up" | "down";
}): Promise<DungeonOutcome> {
  const parsed = moveFloorInput.safeParse(input);
  if (!parsed.success) return invalid();
  const { worldSlug, floorId, direction } = parsed.data;
  return run(worldSlug, async (supabase, worldId) => {
    const { data: floor } = await supabase
      .from("dungeon_floors")
      .select("dungeon_id")
      .eq("id", floorId)
      .eq("world_id", worldId)
      .maybeSingle();
    if (!floor) return failure(errors.failed);
    const { data: siblings, error } = await supabase
      .from("dungeon_floors")
      .select("id, position")
      .eq("dungeon_id", floor.dungeon_id)
      .eq("world_id", worldId)
      .order("position", { ascending: true });
    if (error) return fail(error);
    const list = siblings ?? [];
    const at = list.findIndex((item) => item.id === floorId);
    if (at === -1) return failure(errors.failed);
    // Entre qué dos pisos queda: al subir, entre el anterior del anterior y el anterior; al bajar, entre el
    // siguiente y el siguiente del siguiente.
    const [lower, upper] =
      direction === "up" ? [list[at - 2], list[at - 1]] : [list[at + 1], list[at + 2]];
    if (direction === "up" ? at === 0 : at === list.length - 1) return done();
    const position = generateKeyBetween(lower?.position ?? null, upper?.position ?? null);
    return settle(
      await supabase
        .from("dungeon_floors")
        .update({ position })
        .eq("id", floorId)
        .eq("world_id", worldId)
        .select("id"),
    );
  });
}

const deleteFloorInput = base.extend({ floorId: id });

/** Borra un piso con sus salas, puertas y pines. */
export async function deleteFloor(input: {
  worldSlug: string;
  floorId: string;
}): Promise<DungeonOutcome> {
  const parsed = deleteFloorInput.safeParse(input);
  if (!parsed.success) return invalid();
  return run(parsed.data.worldSlug, async (supabase, worldId) => {
    // Una mazmorra sin pisos no se puede editar: el último no se borra (para eso está borrar la mazmorra)
    const { data: floor } = await supabase
      .from("dungeon_floors")
      .select("dungeon_id")
      .eq("id", parsed.data.floorId)
      .eq("world_id", worldId)
      .maybeSingle();
    if (!floor) return failure(errors.failed);
    const { data: siblings, error } = await supabase
      .from("dungeon_floors")
      .select("id")
      .eq("dungeon_id", floor.dungeon_id)
      .eq("world_id", worldId);
    if (error) return fail(error);
    if ((siblings ?? []).length <= 1) return failure(errors.lastFloor);
    return settle(
      await supabase
        .from("dungeon_floors")
        .delete()
        .eq("id", parsed.data.floorId)
        .eq("world_id", worldId)
        .select("id"),
    );
  });
}

// --- Salas -----------------------------------------------------------------------------------------

const createRoomInput = base.extend({
  floorId: id,
  room_type: roomInput.shape.room_type.optional(),
});

/** Dibuja una sala nueva (sin nombre: la pantalla muestra «Sala»). Si pisa a otra, la base responde 23P01. */
export async function createRoom(input: {
  worldSlug: string;
  floorId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  room_type?: (typeof ROOM_TYPES)[number];
}): Promise<DungeonOutcome> {
  const ids = createRoomInput.safeParse(input);
  const rect = roomRectInput.safeParse(input);
  if (!ids.success || !rect.success) return invalid();
  return run(ids.data.worldSlug, async (supabase, worldId) => {
    const roomId = crypto.randomUUID();
    const { error } = await supabase.from("dungeon_rooms").insert({
      id: roomId,
      world_id: worldId,
      floor_id: ids.data.floorId,
      ...rect.data,
      name: "",
      ...(ids.data.room_type && { room_type: ids.data.room_type }),
    });
    return error ? fail(error) : done(roomId);
  });
}

const roomIdInput = base.extend({ roomId: id });

/** Mueve o cambia el tamaño de una sala (solo el rectángulo). */
export async function updateRoomRect(input: {
  worldSlug: string;
  roomId: string;
  x: number;
  y: number;
  w: number;
  h: number;
}): Promise<DungeonOutcome> {
  const ids = roomIdInput.safeParse(input);
  const rect = roomRectInput.safeParse(input);
  if (!ids.success || !rect.success) return invalid();
  return run(ids.data.worldSlug, async (supabase, worldId) =>
    settle(
      await supabase
        .from("dungeon_rooms")
        .update(rect.data)
        .eq("id", ids.data.roomId)
        .eq("world_id", worldId)
        .select("id"),
    ),
  );
}

/** Cambia la ficha de una sala (todo menos su rectángulo). */
export async function updateRoom(
  input: { worldSlug: string; roomId: string } & z.input<typeof roomInput>,
): Promise<DungeonOutcome> {
  const ids = roomIdInput.safeParse(input);
  const fields = roomInput.safeParse(input);
  if (!ids.success || !fields.success) return invalid();
  return run(ids.data.worldSlug, async (supabase, worldId) =>
    settle(
      await supabase
        .from("dungeon_rooms")
        .update(fields.data)
        .eq("id", ids.data.roomId)
        .eq("world_id", worldId)
        .select("id"),
    ),
  );
}

/** Borra una sala con sus pines (las puertas que la tocaban las vigila la base). */
export async function deleteRoom(input: {
  worldSlug: string;
  roomId: string;
}): Promise<DungeonOutcome> {
  const parsed = roomIdInput.safeParse(input);
  if (!parsed.success) return invalid();
  return run(parsed.data.worldSlug, async (supabase, worldId) =>
    settle(
      await supabase
        .from("dungeon_rooms")
        .delete()
        .eq("id", parsed.data.roomId)
        .eq("world_id", worldId)
        .select("id"),
    ),
  );
}

// --- Puertas ---------------------------------------------------------------------------------------

const setDoorInput = base.extend({ floorId: id });

/** Pone una puerta en un borde, o le cambia el tipo si ya había una (una por piso, x, y y lado). */
export async function setDoor(input: {
  worldSlug: string;
  floorId: string;
  x: number;
  y: number;
  side: "n" | "w";
  kind: "normal" | "locked" | "secret";
}): Promise<DungeonOutcome> {
  const ids = setDoorInput.safeParse(input);
  const fields = doorInput.safeParse(input);
  if (!ids.success || !fields.success) return invalid();
  return run(ids.data.worldSlug, async (supabase, worldId) => {
    const result = await supabase
      .from("dungeon_doors")
      .upsert(
        { world_id: worldId, floor_id: ids.data.floorId, ...fields.data },
        { onConflict: "floor_id,x,y,side" },
      )
      .select("id");
    return settle(result, (result.data?.[0] as { id?: string } | undefined)?.id);
  });
}

const doorIdInput = base.extend({ doorId: id });

/** Quita una puerta. */
export async function deleteDoor(input: {
  worldSlug: string;
  doorId: string;
}): Promise<DungeonOutcome> {
  const parsed = doorIdInput.safeParse(input);
  if (!parsed.success) return invalid();
  return run(parsed.data.worldSlug, async (supabase, worldId) =>
    settle(
      await supabase
        .from("dungeon_doors")
        .delete()
        .eq("id", parsed.data.doorId)
        .eq("world_id", worldId)
        .select("id"),
    ),
  );
}

// --- Pines -----------------------------------------------------------------------------------------

const savePinInput = base.extend({ roomId: id, pinId: id.optional() });

/**
 * Crea un pin en la sala, o edita el que trae `pinId` (la sala de un pin no se cambia). `player_visible` (si los
 * jugadores lo ven) queda oculto al crear salvo que se pida, y al editar solo cambia si se manda.
 */
export async function savePin(
  input: { worldSlug: string; roomId: string; pinId?: string } & z.input<typeof pinInput>,
): Promise<DungeonOutcome> {
  const ids = savePinInput.safeParse(input);
  const fields = pinInput.safeParse(input);
  if (!ids.success || !fields.success) return invalid();
  const { worldSlug, roomId, pinId } = ids.data;
  return run(worldSlug, async (supabase, worldId) => {
    if (pinId) {
      return settle(
        await supabase
          .from("dungeon_pins")
          .update(fields.data)
          .eq("id", pinId)
          .eq("world_id", worldId)
          .select("id"),
        pinId,
      );
    }
    const newId = crypto.randomUUID();
    const { error } = await supabase.from("dungeon_pins").insert({
      id: newId,
      world_id: worldId,
      room_id: roomId,
      ...fields.data,
      // visible para jugadores: oculto salvo que se pida (en la base el valor de fábrica también es falso)
      player_visible: fields.data.player_visible ?? false,
    });
    return error ? fail(error) : done(newId);
  });
}

const pinIdInput = base.extend({ pinId: id });

/** Quita un pin. */
export async function deletePin(input: {
  worldSlug: string;
  pinId: string;
}): Promise<DungeonOutcome> {
  const parsed = pinIdInput.safeParse(input);
  if (!parsed.success) return invalid();
  return run(parsed.data.worldSlug, async (supabase, worldId) =>
    settle(
      await supabase
        .from("dungeon_pins")
        .delete()
        .eq("id", parsed.data.pinId)
        .eq("world_id", worldId)
        .select("id"),
    ),
  );
}

// --- Generador -------------------------------------------------------------------------------------

const generateFloorInput = base.extend({ floorId: id });

/**
 * Reemplaza TODO el contenido de un piso por uno generado con la semilla (salas y puertas; los pines
 * se van con las salas viejas). Con `withContent` (por defecto sí) cada sala, pasillos incluidos, viene además con
 * su peligro, luz, medidas, textos y pines (con una semilla por sala derivada de la del piso). Es una sola
 * transacción en la base: si algo falla, el piso queda igual.
 */
export async function generateFloorContent(input: {
  worldSlug: string;
  floorId: string;
  roomCount: number;
  seed: number;
  withContent?: boolean;
}): Promise<{ ok: true; placed: number } | { ok: false; error: string }> {
  const ids = generateFloorInput.safeParse(input);
  const fields = generateInput.safeParse(input);
  if (!ids.success || !fields.success) return invalid();
  const { worldSlug, floorId } = ids.data;
  const { roomCount, seed, withContent = true } = fields.data;
  return run(worldSlug, async (supabase, worldId) => {
    const { data: floor } = await supabase
      .from("dungeon_floors")
      .select("cols, rows")
      .eq("id", floorId)
      .eq("world_id", worldId)
      .maybeSingle();
    if (!floor) return failure(errors.failed);
    const generated = generateFloor({ cols: floor.cols, rows: floor.rows, roomCount, seed });
    const { error } = await supabase.rpc("replace_floor_content", {
      p_floor_id: floorId,
      p_rooms: (withContent
        ? addContentToRooms(generated.rooms, seed)
        : generated.rooms.map((room) => ({ ...room, content: null }))
      ).map(({ content, ...room }) => ({
        x: room.x,
        y: room.y,
        w: room.w,
        h: room.h,
        name: room.name,
        room_type: room.roomType,
        ...(content && roomContentPayload(content)),
      })),
      p_doors: generated.doors.map((door) => ({
        x: door.x,
        y: door.y,
        side: door.side,
        kind: door.kind,
      })),
    });
    if (error) return fail(error);
    done();
    return { ok: true as const, placed: generated.placed };
  });
}

/**
 * Rellena UNA sala con contenido generado: peligro, luz, medidas, descripción, texto para leer en voz alta y
 * pines (reemplaza los que tenía). Sin semilla sortea una. Nunca toca el nombre, el tipo, las notas del GM ni el
 * rectángulo; es una sola transacción en la base.
 */
export async function generateRoomContent(input: {
  worldSlug: string;
  roomId: string;
  seed?: number;
}): Promise<DungeonOutcome> {
  const ids = roomIdInput.safeParse(input);
  const fields = generateRoomInput.safeParse(input);
  if (!ids.success || !fields.success) return invalid();
  const { worldSlug, roomId } = ids.data;
  // (acá sí sirve Math.random: la acción no devuelve la semilla, así que cada vez sale un contenido distinto)
  const seed = fields.data.seed ?? Math.floor(Math.random() * 2147483648);
  return run(worldSlug, async (supabase, worldId) => {
    const { data: room } = await supabase
      .from("dungeon_rooms")
      .select("room_type, w, h")
      .eq("id", roomId)
      .eq("world_id", worldId)
      .maybeSingle();
    const roomType = z.enum(ROOM_TYPES).safeParse(room?.room_type);
    if (!room || !roomType.success) return failure(errors.failed);
    const { error } = await supabase.rpc("replace_room_content", {
      p_room_id: roomId,
      p_content: roomContentPayload(
        buildRoomContent({ roomType: roomType.data, w: room.w, h: room.h, seed }),
      ),
    });
    return error ? fail(error) : done();
  });
}

// --- Bloque «Mazmorra» de una página -------------------------------------------------------------------

/**
 * Los datos de una mazmorra para el bloque «Mazmorra» de una página: su nombre y el primer piso con su contenido.
 * Solo el GM (y fuera de «Ver como…») recibe algo; para cualquier otro, o si la mazmorra no existe o no tiene pisos,
 * llega null («Mazmorra no disponible»). Un jugador ni siquiera dispara una lectura.
 */
export async function loadDungeonEmbed(
  worldSlug: string,
  dungeonId: string,
): Promise<{ name: string; floor: Floor; content: FloorContent } | null> {
  if (!worldSlugSchema.safeParse(worldSlug).success || !id.safeParse(dungeonId).success)
    return null;
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm") return null;
  if (await getViewAs(world)) return null;
  try {
    const dungeon = await getDungeon(world.id, dungeonId);
    const floor = dungeon?.floors[0];
    if (!dungeon || !floor) return null;
    return { name: dungeon.name, floor, content: await getFloorContent(world.id, floor.id) };
  } catch {
    return null;
  }
}
