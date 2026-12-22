import "server-only";
import { type PieceRow, type RecipeRow, pieceFromRow, toSaved } from "@/lib/bestiary/schema";
import type { Piece, Saved } from "@/lib/bestiary/types";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

// El bestiario del mundo. Las dos tablas son solo del GM (RLS): a cualquier otra persona le llegan cero filas. La base no
// sabe de «Ver como…»: la página y las acciones lo cortan antes de llegar acá.

export const PIECE_COLUMNS = "id, kind, name, data, base_key, starred, hidden, position";
export const RECIPE_COLUMNS = "id, kind, name, data, position";

export async function getBestiary(worldId: string): Promise<{ pieces: Piece[]; saved: Saved }> {
  const supabase = await createSupabaseServerClient();
  const [pieces, recipes] = await Promise.all([
    readOrThrow(
      supabase
        .from("bestiary_pieces")
        .select(PIECE_COLUMNS)
        .eq("world_id", worldId)
        .is("deleted_at", null),
      "getBestiary:pieces",
    ),
    readOrThrow(
      supabase
        .from("bestiary_recipes")
        .select(RECIPE_COLUMNS)
        .eq("world_id", worldId)
        .is("deleted_at", null),
      "getBestiary:recipes",
    ),
  ]);
  return {
    pieces: ((pieces ?? []) as PieceRow[]).flatMap((row) => pieceFromRow(row) ?? []),
    saved: toSaved((recipes ?? []) as RecipeRow[]),
  };
}
