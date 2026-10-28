import "server-only";
import { createSupabaseServerClient } from "@/server/supabase";

/** Una expansión (DLC) del mundo, con dónde está habilitada y activa (solo para el GM). */
export type ExpansionAdmin = {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  /** Campañas donde está habilitada. */
  campaignIds: string[];
  /** Partidas donde está activa. */
  activePlaythroughIds: string[];
  /** Partidas donde estuvo activa y se desactivó (sus datos se conservan). */
  inactivePlaythroughIds: string[];
};

export type ExpansionOption = { id: string; name: string; icon: string | null };

/** Las expansiones que ve el usuario (el GM, todas; un jugador, las activas en sus partidas). */
export async function getExpansions(worldId: string): Promise<ExpansionOption[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("expansions")
    .select("id, name, icon")
    .eq("world_id", worldId)
    .order("name");
  return (data ?? []).map((row) => ({ id: row.id, name: row.name, icon: row.icon }));
}

export async function getExpansionsAdmin(worldId: string): Promise<ExpansionAdmin[]> {
  const supabase = await createSupabaseServerClient();
  const [expansions, campaigns, playthroughs] = await Promise.all([
    supabase
      .from("expansions")
      .select("id, name, description, icon")
      .eq("world_id", worldId)
      .order("name"),
    supabase
      .from("campaign_expansions")
      .select("campaign_id, expansion_id")
      .eq("world_id", worldId),
    supabase
      .from("playthrough_expansions")
      .select("playthrough_id, expansion_id, active")
      .eq("world_id", worldId),
  ]);
  return (expansions.data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    icon: row.icon,
    campaignIds: (campaigns.data ?? [])
      .filter((item) => item.expansion_id === row.id)
      .map((item) => item.campaign_id),
    activePlaythroughIds: (playthroughs.data ?? [])
      .filter((item) => item.expansion_id === row.id && item.active)
      .map((item) => item.playthrough_id),
    inactivePlaythroughIds: (playthroughs.data ?? [])
      .filter((item) => item.expansion_id === row.id && !item.active)
      .map((item) => item.playthrough_id),
  }));
}

/** La insignia de expansión de una página (EXP-08), si quien lee la ve. */
export async function getPageExpansion(
  pageId: string,
  viewAs?: string | null,
): Promise<{ id: string; name: string; icon: string | null } | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("get_page_badges", {
    p_page_id: pageId,
    ...(viewAs ? { p_as_participation: viewAs } : {}),
  });
  const expansion = (data as { expansion?: Record<string, unknown> } | null)?.expansion;
  if (!expansion || typeof expansion.id !== "string") return null;
  return {
    id: expansion.id,
    name: String(expansion.name),
    icon: typeof expansion.icon === "string" ? expansion.icon : null,
  };
}
