import { generateNKeysBetween } from "fractional-indexing";
import type { createSupabaseServerClient } from "@/server/supabase";

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/**
 * Posiciones para poner páginas al final de una carpeta, o del primer nivel (orden por "índice fraccionario"). La carpeta
 * de una página no se lee por la API (F-22): la última posición la da la base.
 */
export async function endPositions(
  supabase: Supabase,
  worldId: string,
  parentId: string | null,
  count: number,
): Promise<string[]> {
  const { data } = await supabase.rpc("last_page_position", {
    p_world_id: worldId,
    ...(parentId ? { p_parent_id: parentId } : {}),
  });
  return generateNKeysBetween(data ?? null, null, count);
}

/** Lo mismo, para una sola página. */
export async function endPosition(supabase: Supabase, worldId: string, parentId: string | null) {
  return (await endPositions(supabase, worldId, parentId, 1))[0] as string;
}
