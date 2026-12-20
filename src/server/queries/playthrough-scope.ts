import "server-only";
import { cookies } from "next/headers";
import {
  filterTree,
  type PageScope,
  type PageScopes,
  type PlaythroughScope,
} from "@/lib/scope/playthrough-scope";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";
import type { TreeNode } from "@/server/queries/pages";
import type { WorldContext } from "@/server/queries/worlds";

/** Cookie del modo «Todas las partidas» del GM: guarda el id del mundo donde está encendido. */
export const ALL_PLAYTHROUGHS_COOKIE = "wiki-all-playthroughs";

/**
 * El filtro de vista por partida (null = sin filtro). Solo lo usa el GM mirando como GM y con una partida en
 * curso elegida; el modo «Todas las partidas» (apagado por defecto) lo desactiva. Un jugador no lo necesita:
 * RLS ya le entrega solo lo suyo. No es un permiso: no oculta nada que el GM no pueda volver a ver.
 */
export async function getPlaythroughScope(
  world: WorldContext,
  viewAs: { id: string } | null,
): Promise<PlaythroughScope | null> {
  if (world.myRole !== "gm" || viewAs) return null;
  const current = world.currentPlaythrough;
  if (!current?.campaignId) return null;
  if ((await cookies()).get(ALL_PLAYTHROUGHS_COOKIE)?.value === world.id) return null;
  return { playthroughId: current.id, campaignId: current.campaignId };
}

/** El ámbito (mundo, campaña o partida) de cada página que quien mira puede leer. */
export async function getPageScopes(worldId: string): Promise<PageScopes> {
  const supabase = await createSupabaseServerClient();
  const scopes = new Map<string, PageScope>();
  const size = 1000;
  for (let from = 0; ; from += size) {
    const rows = await readOrThrow(
      supabase
        .from("pages")
        .select("id, campaign_id, playthrough_id")
        .eq("world_id", worldId)
        .order("id")
        .range(from, from + size - 1),
      "getPageScopes",
    );
    for (const row of rows ?? []) {
      scopes.set(row.id, { campaignId: row.campaign_id, playthroughId: row.playthrough_id });
    }
    if ((rows?.length ?? 0) < size) break;
  }
  return scopes;
}

/** El árbol del mundo ya recortado a la partida elegida (si hay filtro). */
export async function scopeTree(
  worldId: string,
  tree: TreeNode[],
  scope: PlaythroughScope | null,
): Promise<TreeNode[]> {
  if (!scope) return tree;
  return filterTree(tree, scope, await getPageScopes(worldId));
}
