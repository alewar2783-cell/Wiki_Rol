import {
  effectiveStatMap,
  ROLLEANDOU_DEFAULT_MAP,
  type CombatStatMap,
} from "@/lib/combat/stat-map";
import { createSupabaseServerClient } from "@/server/supabase";

export type CombatSettingsValue = { system: "none" | "rolleandou"; statMap: CombatStatMap };

/** El sistema de combate del mundo y el mapa de stats (lo guardado sobre el de fábrica). */
export async function getWorldCombatSettings(worldId: string): Promise<CombatSettingsValue> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("worlds")
    .select("combat_system, combat_stat_map")
    .eq("id", worldId)
    .maybeSingle();
  const saved: Partial<CombatStatMap> = {};
  const raw = data?.combat_stat_map;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    for (const key of Object.keys(ROLLEANDOU_DEFAULT_MAP) as (keyof CombatStatMap)[]) {
      const value = (raw as Record<string, unknown>)[key];
      if (typeof value === "string") saved[key] = value;
    }
  }
  return {
    system: data?.combat_system === "rolleandou" ? "rolleandou" : "none",
    statMap: effectiveStatMap(saved),
  };
}
