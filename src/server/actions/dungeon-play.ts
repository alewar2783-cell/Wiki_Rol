"use server";

import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import {
  doorStateInput,
  floorRevealInput,
  partyInput,
  pinResolvedInput,
  roomStateInput,
} from "@/lib/dungeons/play-schema";
import { getPlayContext } from "@/server/queries/dungeon-play";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Dirigir una mazmorra (mazmorras, etapa 2): cambiar el estado de salas, puertas y pines de LA PARTIDA EN
// CURSO del GM, mover al grupo y revelar u ocultar un piso entero. Cada acción valida con zod ANTES de tocar
// la base, comprueba que quien llama es GM, que no está en «Ver como…» y que hay una partida en curso; esa
// partida (y el mundo) las decide el servidor, nunca el cliente. Las escrituras encadenan `.select(...)`:
// un cambio que RLS deja en 0 filas no devuelve error, así que 0 filas cuenta como fallo donde la fila
// tiene que existir.

export type PlayOutcome = { ok: true } | { ok: false; error: string };

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type DbError = { code?: string; message?: string };
type Written = { error: DbError | null; data: unknown[] | null };
type Target = { worldId: string; playthroughId: string };

const errors = es.dungeons.errors;
const failure = (error: string) => ({ ok: false as const, error });

/** Cuántos ids caben en un filtro `in (...)` sin armar una URL enorme (una sala ocupa ~37 letras). */
const CHUNK = 100;

/** Traduce el error de la base: 23514 = valor no válido o sala de otra mazmorra; lo demás (RLS, otro mundo, …) = failed. */
function fail(error: DbError) {
  if (error.code === "23514") return failure(errors.invalid);
  return failure(errors.failed);
}

/** Termina bien: refresca la pantalla y las dos pantallas de mazmorras. */
function done(): PlayOutcome {
  refresh();
  revalidatePath("/w/[worldSlug]/mazmorras", "page");
  revalidatePath("/w/[worldSlug]/mazmorras/[dungeonId]", "page");
  return { ok: true };
}

/** Resultado de una escritura que pidió `.select(...)`; 0 filas = no se pudo. */
function settle(result: Written): PlayOutcome {
  if (result.error) return fail(result.error);
  if (!result.data || result.data.length === 0) return failure(errors.failed);
  return done();
}

/**
 * Corre una escritura sobre la partida en curso: solo el GM del mundo, fuera de «Ver como…» (que es para
 * mirar) y con una partida en curso (si no, no hay a quién anotarle el estado).
 */
async function run(
  worldSlug: string,
  write: (supabase: Supabase, target: Target) => Promise<PlayOutcome>,
): Promise<PlayOutcome> {
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm") return failure(errors.onlyGm);
  const context = await getPlayContext(world);
  if (context.reason === "view-as") return failure(es.dice.errors.viewAs);
  if (context.reason !== null) return failure(es.dungeons.play.errors.noPlaythrough);
  return write(await createSupabaseServerClient(), {
    worldId: world.id,
    playthroughId: context.playthroughId,
  });
}

const worldSlugSchema = z.string().min(1).max(100);
const base = z.object({ worldSlug: worldSlugSchema });
const invalid = () => failure(errors.invalid);

const chunks = <T>(items: T[]): T[][] => {
  const parts: T[][] = [];
  for (let at = 0; at < items.length; at += CHUNK) parts.push(items.slice(at, at + CHUNK));
  return parts;
};

// --- Salas, puertas y pines ----------------------------------------------------------------------------

const roomStateAction = base.extend({ roomId: z.uuid() });

/**
 * Anota si una sala está revelada y/o visitada en la partida en curso. Solo se escribe lo que se manda:
 * pedir `revealed` no pisa `visited`, y al revés. Repetirla es seguro (upsert por partida y sala).
 */
export async function setRoomState(input: {
  worldSlug: string;
  roomId: string;
  revealed?: boolean;
  visited?: boolean;
}): Promise<PlayOutcome> {
  const ids = roomStateAction.safeParse(input);
  const fields = roomStateInput.safeParse(input);
  if (!ids.success || !fields.success) return invalid();
  const { roomId, revealed, visited } = fields.data;
  return run(ids.data.worldSlug, async (supabase, { worldId, playthroughId }) =>
    settle(
      await supabase
        .from("dungeon_room_states")
        .upsert(
          {
            playthrough_id: playthroughId,
            room_id: roomId,
            world_id: worldId,
            ...(revealed !== undefined && { revealed }),
            ...(visited !== undefined && { visited }),
          },
          { onConflict: "playthrough_id,room_id" },
        )
        .select("room_id"),
    ),
  );
}

const doorStateAction = base.extend({ doorId: z.uuid() });

/**
 * Anota el estado de una puerta: «revealed» o «open» se guardan; «hidden» borra la fila (la puerta vuelve a
 * su estado de fábrica). Ocultar una puerta que ya estaba oculta sale bien.
 */
export async function setDoorState(input: {
  worldSlug: string;
  doorId: string;
  state: "hidden" | "revealed" | "open";
}): Promise<PlayOutcome> {
  const ids = doorStateAction.safeParse(input);
  const fields = doorStateInput.safeParse(input);
  if (!ids.success || !fields.success) return invalid();
  const { doorId, state } = fields.data;
  return run(ids.data.worldSlug, async (supabase, { worldId, playthroughId }) => {
    if (state === "hidden") {
      const { error } = await supabase
        .from("dungeon_door_states")
        .delete()
        .eq("playthrough_id", playthroughId)
        .eq("door_id", doorId)
        .eq("world_id", worldId)
        .select("door_id");
      return error ? fail(error) : done();
    }
    return settle(
      await supabase
        .from("dungeon_door_states")
        .upsert(
          { playthrough_id: playthroughId, door_id: doorId, world_id: worldId, state },
          { onConflict: "playthrough_id,door_id" },
        )
        .select("door_id"),
    );
  });
}

const pinResolvedAction = base.extend({ pinId: z.uuid() });

/** Marca un pin como resuelto o no en la partida en curso. */
export async function setPinResolved(input: {
  worldSlug: string;
  pinId: string;
  resolved: boolean;
}): Promise<PlayOutcome> {
  const ids = pinResolvedAction.safeParse(input);
  const fields = pinResolvedInput.safeParse(input);
  if (!ids.success || !fields.success) return invalid();
  const { pinId, resolved } = fields.data;
  return run(ids.data.worldSlug, async (supabase, { worldId, playthroughId }) =>
    settle(
      await supabase
        .from("dungeon_pin_states")
        .upsert(
          { playthrough_id: playthroughId, pin_id: pinId, world_id: worldId, resolved },
          { onConflict: "playthrough_id,pin_id" },
        )
        .select("pin_id"),
    ),
  );
}

// --- Grupo ---------------------------------------------------------------------------------------------

const partyAction = base.extend({ dungeonId: z.uuid() });

/**
 * Mueve al grupo a una sala de la mazmorra (`roomId: null` lo saca de la sala pero conserva su fila). Con
 * `revealOnEnter` (y una sala) la sala también queda revelada y visitada, todo en una sola operación de la
 * base (`dungeon_move_party`).
 */
export async function setParty(input: {
  worldSlug: string;
  dungeonId: string;
  roomId: string | null;
  revealOnEnter?: boolean;
}): Promise<PlayOutcome> {
  const ids = partyAction.safeParse(input);
  const fields = partyInput.safeParse(input);
  if (!ids.success || !fields.success) return invalid();
  const { dungeonId, roomId, revealOnEnter } = fields.data;
  return run(ids.data.worldSlug, async (supabase, { playthroughId }) => {
    const { error } = await supabase.rpc("dungeon_move_party", {
      p_playthrough_id: playthroughId,
      p_dungeon_id: dungeonId,
      p_room_id: roomId as string,
      p_reveal: revealOnEnter && roomId !== null,
    });
    return error ? fail(error) : done();
  });
}

// --- Piso entero ---------------------------------------------------------------------------------------

const floorRevealAction = base.extend({ floorId: z.uuid() });

/**
 * Revela u oculta todas las salas de un piso en la partida en curso.
 * - `all`: revela las salas (un solo upsert; no toca «visitada» ni las puertas, que tienen su propio estado).
 * - `none`: oculta las salas (conserva «visitada») y borra el estado de todas las puertas del piso, que
 *   vuelven a su estado de fábrica.
 * Son consultas sueltas (no una transacción): si una falla a mitad de camino, lo ya escrito queda así y la
 * pantalla lo muestra al refrescar.
 */
export async function setFloorReveal(input: {
  worldSlug: string;
  floorId: string;
  mode: "all" | "none";
}): Promise<PlayOutcome> {
  const ids = floorRevealAction.safeParse(input);
  const fields = floorRevealInput.safeParse(input);
  if (!ids.success || !fields.success) return invalid();
  const { floorId, mode } = fields.data;
  return run(ids.data.worldSlug, async (supabase, { worldId, playthroughId }) => {
    const floor = await supabase
      .from("dungeon_floors")
      .select("id")
      .eq("id", floorId)
      .eq("world_id", worldId)
      .maybeSingle();
    if (floor.error || !floor.data) return failure(errors.failed);

    const rooms = await supabase
      .from("dungeon_rooms")
      .select("id")
      .eq("floor_id", floorId)
      .eq("world_id", worldId);
    if (rooms.error) return fail(rooms.error);
    const roomIds = (rooms.data ?? []).map((room) => room.id);

    if (mode === "all") {
      if (roomIds.length === 0) return done();
      return settle(
        await supabase
          .from("dungeon_room_states")
          .upsert(
            roomIds.map((roomId) => ({
              playthrough_id: playthroughId,
              room_id: roomId,
              world_id: worldId,
              revealed: true,
            })),
            { onConflict: "playthrough_id,room_id" },
          )
          .select("room_id"),
      );
    }

    // Una sala sin fila ya está oculta: que el UPDATE no toque nada no es un fallo
    for (const part of chunks(roomIds)) {
      const { error } = await supabase
        .from("dungeon_room_states")
        .update({ revealed: false })
        .eq("playthrough_id", playthroughId)
        .eq("world_id", worldId)
        .in("room_id", part)
        .select("room_id");
      if (error) return fail(error);
    }

    const doors = await supabase
      .from("dungeon_doors")
      .select("id")
      .eq("floor_id", floorId)
      .eq("world_id", worldId);
    if (doors.error) return fail(doors.error);
    for (const part of chunks((doors.data ?? []).map((door) => door.id))) {
      const { error } = await supabase
        .from("dungeon_door_states")
        .delete()
        .eq("playthrough_id", playthroughId)
        .eq("world_id", worldId)
        .in("door_id", part)
        .select("door_id");
      if (error) return fail(error);
    }
    return done();
  });
}
