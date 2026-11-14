"use server";

import { z } from "zod";
import { GRAPH_MAX_HOPS, type GraphData } from "@/lib/graph/types";
import { getGraph } from "@/server/queries/graph";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

const input = z.object({ worldSlug: z.string().min(1).max(200), pageId: z.uuid() });

/**
 * El grafo local de una página (F10a): lo que la rodea a 1–3 saltos, ya filtrado por la base según quién
 * pregunta ("Ver como…" incluido). Lo pide el panel «Conexiones» solo al desplegarse. Devuelve null ante
 * una entrada inválida, un mundo que no es del usuario o un error: nunca dice por qué.
 */
export async function loadLocalGraph(
  worldSlug: string,
  pageId: string,
  hops: number,
): Promise<GraphData | null> {
  const parsed = input.safeParse({ worldSlug, pageId });
  if (!parsed.success) return null;
  const world = await getWorldContext(parsed.data.worldSlug);
  if (!world) return null;
  const viewAs = (await getViewAs(world))?.id ?? null;
  // Los saltos se recortan a 1..3 (un valor raro no debe romper la consulta)
  const safeHops = Math.min(Math.max(Math.trunc(Number(hops)) || 1, 1), GRAPH_MAX_HOPS) as
    1 | 2 | 3;
  return getGraph(
    world.id,
    { collectionIds: [], focus: parsed.data.pageId, hops: safeHops, orphans: false },
    viewAs,
  );
}
