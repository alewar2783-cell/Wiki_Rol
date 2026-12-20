"use server";

import type { Crumb } from "@/lib/links/mentions";
import type { SearchResult } from "@/lib/search/results";
import { pageIdInScope } from "@/lib/scope/playthrough-scope";
import { getPageScopes, getPlaythroughScope } from "@/server/queries/playthrough-scope";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

const KINDS = new Set(["page", "block", "property"]);

/**
 * Búsqueda global (NAV-05, NAV-06): se hace en la base (search_world), que filtra todo lo que
 * quien busca no puede ver. Con "Ver como…", busca como ese personaje.
 */
export async function searchWorld(worldSlug: string, query: string): Promise<SearchResult[]> {
  const text = query.trim().slice(0, 200);
  if (!text) return [];
  const world = await getWorldContext(worldSlug);
  if (!world) return [];
  const viewAs = await getViewAs(world);

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("search_world", {
    p_world_id: world.id,
    p_query: text,
    p_limit: 40,
    ...(viewAs ? { p_as_participation: viewAs.id } : {}),
  });
  // Filtro de vista por partida (solo GM): lo de otras partidas no aparece, salvo en «Todas las partidas»
  const scope = await getPlaythroughScope(world, viewAs);
  const scopes = scope ? await getPageScopes(world.id) : new Map();
  return (data ?? [])
    .filter((row) => KINDS.has(row.kind))
    .filter((row) => !row.page_id || pageIdInScope(scope, scopes, row.page_id))
    .slice(0, 20)
    .map((row) => ({
      kind: row.kind as SearchResult["kind"],
      pageId: row.page_id,
      blockId: row.block_id,
      title: row.title,
      icon: row.icon,
      snippet: row.snippet,
      crumbs: (Array.isArray(row.crumbs) ? row.crumbs : []) as Crumb[],
    }));
}
