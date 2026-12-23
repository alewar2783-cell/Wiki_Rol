"use server";

import { z } from "zod";
import {
  doorStateInput,
  floorRevealInput,
  partyInput,
  pinResolvedInput,
  pinRevealedInput,
  restorePlayInput,
  roomStateInput,
  type RestorePlayInput,
} from "@/lib/dungeons/play-schema";
import {
  base,
  done,
  errors,
  fail,
  failure,
  invalid,
  run,
  settle,
  type PlayOutcome,
  type Supabase,
} from "./dungeon-play-core";

// Dirigir una mazmorra (mazmorras, etapa 2): cambiar el estado de salas, puertas y pines de LA PARTIDA EN
// CURSO del GM, mover al grupo y revelar u ocultar un piso entero. Cada acción valida con zod ANTES de tocar
// la base, comprueba que quien llama es GM, que no está en «Ver como…» y que hay una partida en curso; esa
// partida (y el mundo) las decide el servidor, nunca el cliente. Los ayudantes comunes (`run`, `settle`, …)
// están en `dungeon-play-core.ts`; la niebla pintada y las fichas de jugadores, en `dungeon-tokens.ts`.

export type { PlayOutcome };

/** Cuántos ids caben en un filtro `in (...)` sin armar una URL enorme (una sala ocupa ~37 letras). */
const CHUNK = 100;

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

/** Muestra u oculta un pin en la partida en curso. No toca si está resuelto. */
export async function setPinRevealed(input: {
  worldSlug: string;
  pinId: string;
  revealed: boolean;
}): Promise<PlayOutcome> {
  const ids = pinResolvedAction.safeParse(input);
  const fields = pinRevealedInput.safeParse(input);
  if (!ids.success || !fields.success) return invalid();
  const { pinId, revealed } = fields.data;
  return run(ids.data.worldSlug, async (supabase, { worldId, playthroughId }) =>
    settle(
      await supabase
        .from("dungeon_pin_states")
        .upsert(
          { playthrough_id: playthroughId, pin_id: pinId, world_id: worldId, revealed },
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

// --- Deshacer ------------------------------------------------------------------------------------------

/** De estos ids, los que todavía existen en el mundo; `null` si no se pudo leer. */
async function existing(
  supabase: Supabase,
  table: "dungeon_rooms" | "dungeon_doors" | "dungeon_pins",
  worldId: string,
  ids: string[],
): Promise<Set<string> | null> {
  const found = new Set<string>();
  for (const part of chunks(ids)) {
    const { data, error } = await supabase
      .from(table)
      .select("id")
      .eq("world_id", worldId)
      .in("id", part);
    if (error) return null;
    for (const row of data ?? []) found.add(row.id);
  }
  return found;
}

/**
 * «Deshacer» de Dirigir: deja salas, puertas, pines y grupo como estaban. Lo que se haya borrado del plano desde
 * entonces se saltea (si no, ese paso fallaría siempre y taparía a los anteriores). Son consultas sueltas, como en
 * «Ocultar piso»: si una falla, la pantalla vuelve a leer lo que quedó.
 */
export async function restorePlay(
  input: { worldSlug: string } & RestorePlayInput,
): Promise<PlayOutcome> {
  const slug = base.safeParse(input);
  const fields = restorePlayInput.safeParse(input);
  if (!slug.success || !fields.success) return invalid();
  const { dungeonId, rooms, doors, pins, party } = fields.data;
  return run(slug.data.worldSlug, async (supabase, { worldId, playthroughId }) => {
    const partyRoom = party?.roomId ? [party.roomId] : [];
    const [roomIds, doorIds, pinIds] = await Promise.all([
      existing(supabase, "dungeon_rooms", worldId, [...rooms.map((r) => r.roomId), ...partyRoom]),
      existing(
        supabase,
        "dungeon_doors",
        worldId,
        doors.map((door) => door.doorId),
      ),
      existing(
        supabase,
        "dungeon_pins",
        worldId,
        pins.map((pin) => pin.pinId),
      ),
    ]);
    if (!roomIds || !doorIds || !pinIds) return failure(errors.failed);
    const row = { playthrough_id: playthroughId, world_id: worldId };

    const roomRows = rooms
      .filter((room) => roomIds.has(room.roomId))
      .map(({ roomId, revealed, visited }) => ({ ...row, room_id: roomId, revealed, visited }));
    if (roomRows.length > 0) {
      const { data, error } = await supabase
        .from("dungeon_room_states")
        .upsert(roomRows, { onConflict: "playthrough_id,room_id" })
        .select("room_id");
      if (error) return fail(error);
      if (!data?.length) return failure(errors.failed);
    }

    const doorRows = doors
      .filter((door) => doorIds.has(door.doorId))
      .flatMap(({ doorId, state }) =>
        state === "hidden" ? [] : [{ ...row, door_id: doorId, state }],
      );
    if (doorRows.length > 0) {
      const { data, error } = await supabase
        .from("dungeon_door_states")
        .upsert(doorRows, { onConflict: "playthrough_id,door_id" })
        .select("door_id");
      if (error) return fail(error);
      if (!data?.length) return failure(errors.failed);
    }
    const hidden = doors.filter((door) => door.state === "hidden").map((door) => door.doorId);
    for (const part of chunks(hidden)) {
      const { error } = await supabase
        .from("dungeon_door_states")
        .delete()
        .eq("playthrough_id", playthroughId)
        .eq("world_id", worldId)
        .in("door_id", part);
      if (error) return fail(error);
    }

    const pinRows = pins
      .filter((pin) => pinIds.has(pin.pinId))
      .map(({ pinId, resolved, revealed }) => ({
        ...row,
        pin_id: pinId,
        resolved,
        revealed: revealed ?? null,
      }));
    if (pinRows.length > 0) {
      const { data, error } = await supabase
        .from("dungeon_pin_states")
        .upsert(pinRows, { onConflict: "playthrough_id,pin_id" })
        .select("pin_id");
      if (error) return fail(error);
      if (!data?.length) return failure(errors.failed);
    }

    if (party) {
      const roomId = party.roomId && roomIds.has(party.roomId) ? party.roomId : null;
      const { error } = await supabase.rpc("dungeon_move_party", {
        p_playthrough_id: playthroughId,
        p_dungeon_id: dungeonId,
        p_room_id: roomId as string,
        p_reveal: false,
      });
      if (error) return fail(error);
    }
    return done();
  });
}
