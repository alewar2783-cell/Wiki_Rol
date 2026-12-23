"use server";

import { z } from "zod";
import { clockInput, type ClockInput } from "@/lib/dungeons/clock";
import { base, done, fail, invalid, run, settle, type PlayOutcome } from "./dungeon-play-core";

// Turnos, luz y encuentros de una mazmorra en la partida en curso (etapa 2). Mismas reglas que el resto de «Dirigir»:
// solo el GM, fuera de «Ver como…», y la partida la decide el servidor.

const target = base.extend({ dungeonId: z.uuid() });

/** Pasa un turno: gasta luz y, si toca, tira por un encuentro. Lo hace la base en un solo paso. */
export async function advanceTurn(input: {
  worldSlug: string;
  dungeonId: string;
}): Promise<PlayOutcome> {
  const ids = target.safeParse(input);
  if (!ids.success) return invalid();
  return run(ids.data.worldSlug, async (supabase, { playthroughId }) => {
    const { error } = await supabase.rpc("dungeon_advance_turn", {
      p_playthrough_id: playthroughId,
      p_dungeon_id: ids.data.dungeonId,
    });
    return error ? fail(error) : done();
  });
}

/** Guarda los ajustes: el turno, la luz que queda y cada cuánto se tira. */
export async function saveClock(
  input: { worldSlug: string; dungeonId: string } & ClockInput,
): Promise<PlayOutcome> {
  const ids = target.safeParse(input);
  const fields = clockInput.safeParse(input);
  if (!ids.success || !fields.success) return invalid();
  const { turn, lightLeft, encounterEvery, encounterDie, encounters } = fields.data;
  return run(ids.data.worldSlug, async (supabase, { worldId, playthroughId }) =>
    settle(
      await supabase
        .from("dungeon_clocks")
        .upsert(
          {
            playthrough_id: playthroughId,
            dungeon_id: ids.data.dungeonId,
            world_id: worldId,
            turn,
            light_left: lightLeft,
            encounter_every: encounterEvery,
            encounter_die: encounterDie,
            encounters,
          },
          { onConflict: "playthrough_id,dungeon_id" },
        )
        .select("dungeon_id"),
    ),
  );
}
