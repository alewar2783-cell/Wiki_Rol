import "server-only";
import type { CatalogAbility, SheetAbilities } from "@/lib/sheets/abilities";
import { ABILITIES_MODULE } from "@/lib/sheets/definition";
import { createSupabaseServerClient } from "@/server/supabase";

/** Las habilidades de una ficha, según quién mira. Null si no las puede ver. */
export async function getSheetAbilities(
  sheetId: string,
  asParticipation?: string,
): Promise<SheetAbilities | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("get_sheet_abilities", {
    p_sheet_id: sheetId,
    ...(asParticipation ? { p_as_participation: asParticipation } : {}),
  });
  return (data as unknown as SheetAbilities | null) ?? null;
}

/** Qué hace el mundo si no alcanza el costo de una habilidad. */
export async function getAbilityUsePolicy(worldId: string): Promise<"warn" | "block"> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("worlds")
    .select("ability_use_policy")
    .eq("id", worldId)
    .maybeSingle();
  return data?.ability_use_policy === "block" ? "block" : "warn";
}

/** El catálogo de habilidades del mundo: el GM recibe todas; un jugador, solo las públicas. */
export async function getCatalogAbilities(worldId: string): Promise<CatalogAbility[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("get_world_abilities", { p_world_id: worldId });
  return Array.isArray(data) ? (data as unknown as CatalogAbility[]) : [];
}

/** Las fichas con módulo de habilidades: a las demás no se les ofrece tomar del catálogo. */
export async function getSheetIdsWithAbilities(worldId: string): Promise<Set<string>> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("sheet_modules")
    .select("sheet_id")
    .eq("world_id", worldId)
    .eq("key", ABILITIES_MODULE)
    .is("archived_at", null);
  return new Set((data ?? []).map((row) => row.sheet_id));
}
