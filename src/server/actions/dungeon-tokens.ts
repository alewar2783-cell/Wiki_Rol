"use server";

import { esDungeons } from "@/i18n/dungeons";
import { isValidFog } from "@/lib/dungeons/fog";
import {
  addTokenInput,
  clearDungeonFogInput,
  moveTokenInput,
  removeTokenInput,
  saveDungeonFogInput,
} from "@/lib/dungeons/play-schema";
import {
  base,
  done,
  fail,
  failure,
  errors,
  invalid,
  run,
  settle,
  type PlayOutcome,
  type Supabase,
} from "./dungeon-play-core";

// Niebla pintada y fichas de jugadores de «Dirigir» (mazmorras 2b). Mismo patrón que `dungeon-play.ts`: zod
// ANTES de tocar la base, solo el GM, con una partida en curso y fuera de «Ver como…»; la partida y el mundo
// los decide el servidor, y el tamaño del piso se lee de la base (nunca se cree al cliente).

export type { PlayOutcome };

type Floor = { dungeonId: string; cols: number; rows: number };

/** El tamaño y la mazmorra REALES de un piso del mundo del GM; `null` si no existe (o es de otro mundo) o no se pudo leer. */
async function readFloor(
  supabase: Supabase,
  worldId: string,
  floorId: string,
): Promise<Floor | null> {
  const { data, error } = await supabase
    .from("dungeon_floors")
    .select("id, dungeon_id, cols, rows")
    .eq("id", floorId)
    .eq("world_id", worldId)
    .maybeSingle();
  if (error || !data) return null;
  return { dungeonId: data.dungeon_id, cols: data.cols, rows: data.rows };
}

// --- Niebla pintada ------------------------------------------------------------------------------------

/** Borra la niebla de un piso en la partida en curso. Sin fila que borrar también sale bien (ya estaba sin niebla). */
async function deleteFog(
  supabase: Supabase,
  worldId: string,
  playthroughId: string,
  floorId: string,
): Promise<PlayOutcome> {
  const { error } = await supabase
    .from("dungeon_fog")
    .delete()
    .eq("playthrough_id", playthroughId)
    .eq("floor_id", floorId)
    .eq("world_id", worldId)
    .select("floor_id");
  return error ? fail(error) : done();
}

/**
 * Guarda la niebla pintada de un piso en la partida en curso (un upsert por partida y piso). El largo y los
 * símbolos del texto se validan contra el tamaño REAL del piso, leído en el servidor. Con todo «0» (nada
 * pincelado) no se guarda nada: se borra la fila, que equivale a «sin niebla».
 */
export async function saveDungeonFog(input: {
  worldSlug: string;
  floorId: string;
  cells: string;
}): Promise<PlayOutcome> {
  const slug = base.safeParse(input);
  const fields = saveDungeonFogInput.safeParse(input);
  if (!slug.success || !fields.success) return invalid();
  const { floorId, cells } = fields.data;
  return run(slug.data.worldSlug, async (supabase, { worldId, playthroughId }) => {
    const floor = await readFloor(supabase, worldId, floorId);
    if (!floor) return failure(errors.failed);
    if (!isValidFog(cells, floor.cols, floor.rows)) return invalid();
    if (!/[12]/.test(cells)) return deleteFog(supabase, worldId, playthroughId, floorId);
    return settle(
      await supabase
        .from("dungeon_fog")
        .upsert(
          {
            playthrough_id: playthroughId,
            floor_id: floorId,
            world_id: worldId,
            dungeon_id: floor.dungeonId,
            cols: floor.cols,
            rows: floor.rows,
            cells,
          },
          { onConflict: "playthrough_id,floor_id" },
        )
        .select("floor_id"),
    );
  });
}

/** «Borrar pincel»: quita toda la niebla pintada de un piso en la partida en curso. */
export async function clearDungeonFog(input: {
  worldSlug: string;
  floorId: string;
}): Promise<PlayOutcome> {
  const slug = base.safeParse(input);
  const fields = clearDungeonFogInput.safeParse(input);
  if (!slug.success || !fields.success) return invalid();
  const { floorId } = fields.data;
  return run(slug.data.worldSlug, (supabase, { worldId, playthroughId }) =>
    deleteFog(supabase, worldId, playthroughId, floorId),
  );
}

// --- Fichas de jugadores -------------------------------------------------------------------------------

/**
 * Pone una ficha en una casilla de un piso. `participationId` nulo = ficha suelta. La casilla se comprueba
 * contra el tamaño real del piso (la base también lo vigila). Un jugador que ya tiene ficha en la partida
 * recibe `tokenExists`; el tope de 40 fichas por mazmorra lo hace cumplir la base (`invalid`).
 */
export async function addToken(input: {
  worldSlug: string;
  floorId: string;
  participationId: string | null;
  label: string;
  col: number;
  row: number;
}): Promise<PlayOutcome> {
  const slug = base.safeParse(input);
  const fields = addTokenInput.safeParse(input);
  if (!slug.success || !fields.success) return invalid();
  const { floorId, participationId, label, col, row } = fields.data;
  return run(slug.data.worldSlug, async (supabase, { worldId, playthroughId }) => {
    const floor = await readFloor(supabase, worldId, floorId);
    if (!floor) return failure(errors.failed);
    if (col >= floor.cols || row >= floor.rows) return invalid();
    const result = await supabase
      .from("dungeon_tokens")
      .insert({
        world_id: worldId,
        playthrough_id: playthroughId,
        dungeon_id: floor.dungeonId,
        floor_id: floorId,
        participation_id: participationId,
        label,
        col,
        row,
      })
      .select("id");
    // 23505 = ya hay una ficha de esa participación en la partida
    if (result.error?.code === "23505") return failure(esDungeons.play.errors.tokenExists);
    return settle(result);
  });
}

/**
 * Mueve una ficha a una casilla (de este piso o de otro de la misma mazmorra). Con `revealOnEnter` también
 * revela y marca visitada la sala de la casilla de llegada, todo en una sola operación de la base
 * (`dungeon_move_token`). Antes de moverla comprueba que la ficha es de la partida en curso: la función de
 * la base solo mira que sea de un mundo del GM.
 */
export async function moveToken(input: {
  worldSlug: string;
  tokenId: string;
  floorId: string;
  col: number;
  row: number;
  revealOnEnter?: boolean;
}): Promise<PlayOutcome> {
  const slug = base.safeParse(input);
  const fields = moveTokenInput.safeParse(input);
  if (!slug.success || !fields.success) return invalid();
  const { tokenId, floorId, col, row, revealOnEnter } = fields.data;
  return run(slug.data.worldSlug, async (supabase, { worldId, playthroughId }) => {
    const token = await supabase
      .from("dungeon_tokens")
      .select("id")
      .eq("id", tokenId)
      .eq("playthrough_id", playthroughId)
      .eq("world_id", worldId)
      .maybeSingle();
    if (token.error || !token.data) return failure(errors.failed);
    const { error } = await supabase.rpc("dungeon_move_token", {
      p_token_id: tokenId,
      p_floor_id: floorId,
      p_col: col,
      p_row: row,
      p_reveal: revealOnEnter,
    });
    return error ? fail(error) : done();
  });
}

/** Quita una ficha de la partida en curso. Si no había fila que borrar es un fallo (la ficha tenía que existir). */
export async function removeToken(input: {
  worldSlug: string;
  tokenId: string;
}): Promise<PlayOutcome> {
  const slug = base.safeParse(input);
  const fields = removeTokenInput.safeParse(input);
  if (!slug.success || !fields.success) return invalid();
  const { tokenId } = fields.data;
  return run(slug.data.worldSlug, async (supabase, { worldId, playthroughId }) =>
    settle(
      await supabase
        .from("dungeon_tokens")
        .delete()
        .eq("id", tokenId)
        .eq("playthrough_id", playthroughId)
        .eq("world_id", worldId)
        .select("id"),
    ),
  );
}
