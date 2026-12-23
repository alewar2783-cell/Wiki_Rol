"use server";

import { z } from "zod";
import { esDungeons } from "@/i18n/dungeons";
import { toCombatant } from "@/lib/bestiary/combatant";
import { toLibrary } from "@/lib/bestiary/schema";
import type { Library, Saved } from "@/lib/bestiary/types";
import type { Handoff } from "@/lib/combat/handoff";
import { getBestiary } from "@/server/queries/bestiary";
import { getRoomEnemies } from "@/server/queries/dungeon-fight";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext, type WorldContext } from "@/server/queries/worlds";

// De la mazmorra al Bestiario y al Simulador. Solo el GM, y nunca en «Ver como…».

type Failure = { ok: false; error: string };
const errors = esDungeons.errors;
const failure = (error: string): Failure => ({ ok: false, error });
const slug = z.string().min(1).max(100);

async function gmWorld(worldSlug: string): Promise<WorldContext | null> {
  if (!slug.safeParse(worldSlug).success) return null;
  const world = await getWorldContext(worldSlug);
  return !world || world.myRole !== "gm" || (await getViewAs(world)) ? null : world;
}

/** Las criaturas para elegir en un pin de enemigo. */
export async function loadBeastShelf(
  worldSlug: string,
): Promise<{ ok: true; lib: Library; saved: Saved } | Failure> {
  const world = await gmWorld(worldSlug);
  if (!world) return failure(errors.onlyGm);
  try {
    const { pieces, saved } = await getBestiary(world.id);
    return { ok: true, lib: toLibrary(pieces), saved };
  } catch {
    return failure(errors.failed);
  }
}

/** El Simulador recibe hasta 100 copias por renglón. */
const MAX_COPIES = 100;

/** Los enemigos sin resolver de una sala, para «Simular esta sala». `skipped`: los que no están en el bestiario. */
export async function loadRoomForSimulator(input: {
  worldSlug: string;
  roomId: string;
}): Promise<
  { ok: true; worldId: string; entries: Handoff["entries"]; skipped: string[] } | Failure
> {
  const world = await gmWorld(input.worldSlug);
  if (!world) return failure(errors.onlyGm);
  try {
    const lib = toLibrary((await getBestiary(world.id)).pieces);
    const read = await getRoomEnemies(
      world.id,
      world.currentPlaythrough?.id ?? null,
      input.roomId,
      lib,
    );
    if (!read) return failure(errors.failed);
    return {
      ok: true,
      worldId: world.id,
      entries: read.enemies.flatMap(({ name, count, beast }) =>
        beast
          ? [{ template: { ...toCombatant(beast), name }, count: Math.min(count, MAX_COPIES) }]
          : [],
      ),
      skipped: read.enemies.flatMap((one) => (one.beast ? [] : [one.name])),
    };
  } catch {
    return failure(errors.failed);
  }
}
