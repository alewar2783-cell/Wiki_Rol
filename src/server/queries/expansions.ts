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

export type PageBadges = {
  /** De qué expansión es (EXP-08). */
  expansion: { id: string; name: string; icon: string | null } | null;
  /** Su ámbito si no es común a todo el mundo (HIER-10): lore de una campaña o de una partida. */
  scope: { kind: "campaign" | "playthrough"; id: string; name: string } | null;
};

/** Las insignias de una página (get_page_badges), si quien lee la ve. */
export async function getPageBadges(pageId: string, viewAs?: string | null): Promise<PageBadges> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("get_page_badges", {
    p_page_id: pageId,
    ...(viewAs ? { p_as_participation: viewAs } : {}),
  });
  const raw = (data ?? {}) as {
    expansion?: Record<string, unknown>;
    scope?: Record<string, unknown>;
  };
  const { expansion, scope } = raw;
  return {
    expansion:
      expansion && typeof expansion.id === "string"
        ? {
            id: expansion.id,
            name: String(expansion.name),
            icon: typeof expansion.icon === "string" ? expansion.icon : null,
          }
        : null,
    scope:
      scope && typeof scope.id === "string"
        ? {
            kind: scope.kind === "playthrough" ? "playthrough" : "campaign",
            id: scope.id,
            name: String(scope.name),
          }
        : null,
  };
}
