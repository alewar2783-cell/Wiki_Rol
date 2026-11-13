import "server-only";
import { z } from "zod";
import { createSupabaseServerClient } from "@/server/supabase";

// F9a: qué imágenes son el resultado de una edición (y de qué original salen). `image_edits` es solo del
// GM (RLS): para cualquier otra persona la consulta devuelve 0 filas y el resultado es siempre vacío,
// nunca la fila ni las anotaciones. Solo se piden dos columnas: ni anotaciones ni filtros.

/** `{ [assetId]: sourceAssetId }` de las imágenes (de las dadas) que salieron de una edición. */
export async function getEditedSources(assetIds: string[]): Promise<Record<string, string>> {
  const ids = [...new Set(assetIds)].filter((id) => z.uuid().safeParse(id).success);
  if (ids.length === 0) return {};
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("image_edits")
    .select("asset_id, source_asset_id")
    .in("asset_id", ids);
  return Object.fromEntries((data ?? []).map((row) => [row.asset_id, row.source_asset_id]));
}
