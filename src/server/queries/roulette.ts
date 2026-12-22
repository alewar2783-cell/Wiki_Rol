import "server-only";

import type { GameSkill, PlayerView, RouletteState } from "@/lib/roulette";
import { newDesk, parseSkill } from "@/lib/roulette";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";
import type { WorldContext } from "./worlds";

// La Ruleta. El catálogo y la bolsa los lee solo el GM (RLS); un jugador lee la vista recortada de su personaje.

const PAGE = 1000; // lo más que devuelve la base por lectura

/** El catálogo del mundo entero. */
export async function getRouletteCatalog(worldId: string): Promise<GameSkill[]> {
  const supabase = await createSupabaseServerClient();
  const skills: GameSkill[] = [];
  for (let from = 0; ; from += PAGE) {
    const rows =
      (await readOrThrow(
        supabase
          .from("roulette_skills")
          .select("key, game, name, rank, data")
          .eq("world_id", worldId)
          .order("game")
          .order("name")
          .order("id")
          .range(from, from + PAGE - 1),
        "getRouletteCatalog",
      )) ?? [];
    for (const { key, game, name, rank, data } of rows) {
      const skill = parseSkill({ ...(data as object), id: key, name, rank });
      if (skill) skills.push({ ...skill, game });
    }
    if (rows.length < PAGE) return skills;
  }
}

/** `version` 0: la partida todavía no usó la ruleta. */
export type RouletteRead = { state: RouletteState; version: number };

export async function getRouletteState(playthroughId: string): Promise<RouletteRead> {
  const supabase = await createSupabaseServerClient();
  const row = await readOrThrow(
    supabase
      .from("roulette_states")
      .select("state, version")
      .eq("playthrough_id", playthroughId)
      .maybeSingle(),
    "getRouletteState",
  );
  // La arma y la guarda el servidor (desk.ts): la forma es la suya
  return row
    ? { state: row.state as unknown as RouletteState, version: row.version }
    : { state: newDesk(), version: 0 };
}

export type RouletteMember = {
  id: string;
  name: string;
  /** Sigue en la partida. */
  active: boolean;
  hasPlayer: boolean;
  hasSheet: boolean;
};

export type RouletteDesk = {
  playthrough: { id: string; name: string };
  party: RouletteMember[];
  catalog: GameSkill[];
  read: RouletteRead;
};

/** Todo lo que necesita la pantalla del GM. null: no hay partida elegida. */
export async function getRouletteDesk(world: WorldContext): Promise<RouletteDesk | null> {
  const playthrough = world.currentPlaythrough;
  if (!playthrough) return null;
  const supabase = await createSupabaseServerClient();
  const [rows, catalog, read] = await Promise.all([
    readOrThrow(
      supabase
        .from("participations")
        .select(
          "id, status, characters ( name, player_user_id ), character_sheets!character_sheets_participation_id_world_id_fkey ( kind )",
        )
        .eq("world_id", world.id)
        .eq("playthrough_id", playthrough.id),
      "getRouletteDesk",
    ),
    getRouletteCatalog(world.id),
    getRouletteState(playthrough.id),
  ]);
  const party = (rows ?? []).map((row) => ({
    id: row.id,
    name: row.characters?.name ?? "",
    active: row.status === "active",
    hasPlayer: !!row.characters?.player_user_id,
    hasSheet: row.character_sheets.some((sheet) => sheet.kind === "character"),
  }));
  party.sort((a, b) => Number(b.hasPlayer) - Number(a.hasPlayer) || a.name.localeCompare(b.name));
  return { playthrough: { id: playthrough.id, name: playthrough.name }, party, catalog, read };
}

/** Lo que ve un jugador: su fila, ya recortada. */
export async function getPlayerRoulette(participationId: string): Promise<PlayerView> {
  const supabase = await createSupabaseServerClient();
  const row = await readOrThrow(
    supabase
      .from("roulette_views")
      .select("view")
      .eq("participation_id", participationId)
      .maybeSingle(),
    "getPlayerRoulette",
  );
  return (row?.view as unknown as PlayerView | undefined) ?? { state: "none", mine: [] };
}
