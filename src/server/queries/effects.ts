import "server-only";
import type { CatalogEffectLine, SheetEffects } from "@/lib/sheets/effects";
import {
  defaultEffectRecipe,
  type EffectRecipe,
  effectRecipeSchema,
} from "@/lib/sheets/effects-recipe";
import { createSupabaseServerClient } from "@/server/supabase";

/** Los efectos de una ficha (receta, renglones y temporales), según quién mira. Null si no los puede ver. */
export async function getSheetEffects(
  sheetId: string,
  asParticipation?: string,
): Promise<SheetEffects | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("get_sheet_effects", {
    p_sheet_id: sheetId,
    ...(asParticipation ? { p_as_participation: asParticipation } : {}),
  });
  return (data as unknown as SheetEffects | null) ?? null;
}

/** La receta de efectos del mundo (cualquier miembro la lee: es una regla del sistema). */
export async function getWorldEffectRecipe(worldId: string): Promise<EffectRecipe> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("get_world_effect_recipe", { p_world_id: worldId });
  const parsed = effectRecipeSchema.safeParse(data);
  return parsed.success ? parsed.data : defaultEffectRecipe();
}

/** Los renglones de los objetos del catálogo, por objeto: el GM todos; un jugador solo los visibles de lo público. */
export async function getCatalogEffectLines(
  worldId: string,
): Promise<Record<string, CatalogEffectLine[]>> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("get_catalog_effect_lines", { p_world_id: worldId });
  return (data as unknown as Record<string, CatalogEffectLine[]> | null) ?? {};
}
