import "server-only";
import { type AttentionItem, gmAttention, playerAttention } from "@/lib/panels/attention";
import { type PlaythroughScope, playthroughInScope } from "@/lib/scope/playthrough-scope";
import { getSheetInventory } from "@/server/queries/inventory";
import { getGmRequests } from "@/server/queries/requests";
import { getWorldSheetList } from "@/server/queries/sheets";
import type { WorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Lo que espera respuesta, para el inicio. Sale de las mismas consultas que las pantallas (la base filtra). Si algo falla,
// falta el renglón: el inicio no se rompe.

/** Las fichas de personaje de estas participaciones. */
async function sheetsOf(participationIds: string[]) {
  if (participationIds.length === 0) return [];
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("character_sheets")
    .select(
      "id, participations!character_sheets_participation_id_world_id_fkey!inner ( id, characters ( name ) )",
    )
    .eq("kind", "character")
    .in("participation_id", participationIds);
  return (data ?? []).map((row) => ({
    sheetId: row.id,
    characterName: row.participations.characters?.name ?? "—",
  }));
}

export async function getAttention(
  world: WorldContext,
  viewAs: { id: string } | null,
  scope: PlaythroughScope | null,
): Promise<AttentionItem[]> {
  if (world.myRole === "gm" && !viewAs) {
    const [requests, sheets] = await Promise.all([
      getGmRequests(world.id),
      getWorldSheetList(world.id),
    ]);
    const deliveries = await Promise.all(
      sheets
        .filter((sheet) => playthroughInScope(scope, sheet.playthroughId))
        .map(async (sheet) => ({
          sheetId: sheet.sheetId,
          characterName: sheet.characterName,
          count: (await getSheetInventory(sheet.sheetId))?.outgoing.length ?? 0,
        })),
    );
    const pending = requests.filter((request) => request.status === "pending").length;
    return gmAttention(world.slug, pending, deliveries);
  }
  // Jugador, o el GM «viendo como» un personaje: solo las fichas de ese personaje
  const mine = viewAs ? [viewAs.id] : world.myParticipations.map((one) => one.id);
  const offers = await Promise.all(
    (await sheetsOf(mine)).map(async (sheet) => ({
      ...sheet,
      count: (await getSheetInventory(sheet.sheetId, viewAs?.id))?.incoming.length ?? 0,
    })),
  );
  return playerAttention(world.slug, offers);
}
