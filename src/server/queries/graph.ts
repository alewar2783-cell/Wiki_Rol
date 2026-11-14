import "server-only";
import { parseGraphData } from "@/lib/graph/data";
import type { GraphParams } from "@/lib/graph/params";
import type { GraphData } from "@/lib/graph/types";
import { createSupabaseServerClient } from "@/server/supabase";

/**
 * El grafo de conexiones del mundo (get_graph): la visibilidad la calcula la base, así que solo
 * llegan los nodos y aristas que puede ver quien pregunta. `viewAs`: "Ver como…" del GM (ROLE-08).
 * Devuelve null ante un error o una respuesta con forma inválida. Sin caché: son datos del mundo
 * y nunca deben compartirse entre usuarios.
 */
export async function getGraph(
  worldId: string,
  params: GraphParams,
  viewAs?: string | null,
): Promise<GraphData | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_graph", {
    p_world_id: worldId,
    p_center_page_id: params.focus ?? undefined,
    p_hops: params.hops,
    p_collection_ids: params.collectionIds.length ? params.collectionIds : undefined,
    p_include_orphans: params.orphans,
    ...(viewAs ? { p_as_participation: viewAs } : {}),
  });
  if (error) return null;
  return parseGraphData(data);
}
