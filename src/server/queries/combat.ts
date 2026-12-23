import type { CombatAbility } from "@/engines/combat/ability";
import { esCombat } from "@/i18n/combat";
import { combatAbilities } from "@/lib/combat/from-sheet";
import {
  effectiveStatMap,
  ROLLEANDOU_DEFAULT_MAP,
  type CombatStatMap,
} from "@/lib/combat/stat-map";
import { getCatalogAbilities } from "@/server/queries/abilities";
import { getPlaythroughMinis, getWorldMinis } from "@/server/queries/minis";
import { getWorldSheetList } from "@/server/queries/sheets";
import { createSupabaseServerClient } from "@/server/supabase";

export type CombatSettingsValue = { system: "none" | "rolleandou"; statMap: CombatStatMap };

/** El sistema de combate del mundo y el mapa de stats (lo guardado sobre el de fábrica). */
export async function getWorldCombatSettings(worldId: string): Promise<CombatSettingsValue> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("worlds")
    .select("combat_system, combat_stat_map")
    .eq("id", worldId)
    .maybeSingle();
  // Si la lectura falla no se devuelven los valores de fábrica: Ajustes los mostraría como si fueran lo guardado
  if (error) throw new Error(error.message);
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

export type RosterEntry = {
  sheetId: string;
  name: string;
  kind: "character" | "mini" | "model";
  /** El nombre de la partida, o «Modelos» para el catálogo. */
  group: string;
};

/** Las fichas que se pueden llevar al combate: personajes y mini-fichas vivas por partida, y los modelos. */
export async function getCombatRoster(worldId: string): Promise<RosterEntry[]> {
  const supabase = await createSupabaseServerClient();
  // Todas las partidas del mundo, también las que solo tienen mini-fichas (los monstruos del GM)
  const [characters, { data: playthroughs }, models] = await Promise.all([
    getWorldSheetList(worldId),
    supabase.from("playthroughs").select("id, name").eq("world_id", worldId).order("name"),
    getWorldMinis(worldId),
  ]);
  const rows = playthroughs ?? [];
  const minis = await Promise.all(rows.map((row) => getPlaythroughMinis(row.id)));
  const names = new Map(rows.map((row) => [row.id, row.name]));
  const entries: RosterEntry[] = characters.map((item) => ({
    sheetId: item.sheetId,
    name: item.characterName,
    kind: "character",
    group: names.get(item.playthroughId) ?? item.playthroughName,
  }));
  rows.forEach((row, index) => {
    for (const card of minis[index] ?? []) {
      if (card.dismissed) continue;
      entries.push({ sheetId: card.id, name: card.name, kind: "mini", group: row.name });
    }
  });
  for (const model of models) {
    entries.push({
      sheetId: model.id,
      name: model.name,
      kind: "model",
      group: esCombat.roster.models,
    });
  }
  return entries;
}

/** Las habilidades del catálogo con datos de combate válidos, para sumarlas a un combatiente. Sin control de rol: quien llama tiene que ser el GM (a un jugador el catálogo le llega filtrado). */
export async function getCatalogCombatAbilities(
  worldId: string,
): Promise<{ abilities: CombatAbility[]; warnings: string[] }> {
  const [catalog, settings] = await Promise.all([
    getCatalogAbilities(worldId),
    getWorldCombatSettings(worldId),
  ]);
  // Una copia nueva empieza con todos los usos
  return combatAbilities(
    catalog.map((ability) => ({ ...ability, usesCurrent: ability.usesMax })),
    settings.statMap.mana,
  );
}

/** El id de quien tiene la sesión: separa lo que el simulador guarda en el navegador. */
export async function getSimulatorUserId(): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}
