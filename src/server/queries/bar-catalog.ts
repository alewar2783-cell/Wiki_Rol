import "server-only";
import { barCatalogFrom, cleanBarList } from "@/lib/sheets/bar-catalog";
import { createSupabaseServerClient } from "@/server/supabase";

/** Las barras del mundo, como las armó el GM (siempre con Vida). */
export async function getBarCatalog(worldId: string): Promise<string[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("worlds").select("settings").eq("id", worldId).maybeSingle();
  return barCatalogFrom(data?.settings);
}

/**
 * Las barras que ya usan las fichas del mundo, de la más usada a la menos: el GM las ve como
 * sugerencias para la lista. Solo tiene sentido para el GM (un jugador solo ve sus fichas).
 */
export async function getBarSuggestions(worldId: string): Promise<string[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("world_bar_labels", { p_world_id: worldId });
  return cleanBarList((data ?? []).map((row) => row.label)).slice(1);
}
