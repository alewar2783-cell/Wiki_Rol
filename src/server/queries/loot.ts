import "server-only";

import { z } from "zod";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";
import type { WorldContext } from "./worlds";

/** Un personaje de la partida en curso y la suerte de su ficha (0 si no la tiene cargada). */
export type ChestMember = { id: string; name: string; luck: number };

const numberValue = z.object({ number: z.number() });

/** Para quién puede ser un cofre. Vacío si no hay partida elegida. Solo la usa la pantalla del GM. */
export async function getChestParty(world: WorldContext): Promise<ChestMember[]> {
  const playthrough = world.currentPlaythrough;
  if (!playthrough) return [];
  const supabase = await createSupabaseServerClient();
  const rows = await readOrThrow(
    supabase
      .from("participations")
      .select(
        "id, characters ( name ), character_sheets!character_sheets_participation_id_world_id_fkey ( kind, sheet_fields ( key, value ) )",
      )
      .eq("world_id", world.id)
      .eq("playthrough_id", playthrough.id)
      .eq("status", "active")
      .eq("character_sheets.kind", "character")
      .eq("character_sheets.sheet_fields.key", "suerte"),
    "getChestParty",
  );
  return (rows ?? [])
    .map((row) => {
      const field = row.character_sheets.flatMap((sheet) => sheet.sheet_fields)[0];
      const luck = numberValue.safeParse(field?.value);
      return {
        id: row.id,
        name: row.characters?.name ?? "",
        luck: luck.success ? Math.round(luck.data.number) : 0,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
