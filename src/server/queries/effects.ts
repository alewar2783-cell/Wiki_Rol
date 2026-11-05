import "server-only";
import { sheetDefinitionSchema } from "@/lib/sheets/definition";
import {
  type CatalogEffectLine,
  type EffectTarget,
  effectTargets,
  type SheetEffects,
} from "@/lib/sheets/effects";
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

/**
 * Los números que un efecto puede cambiar en este mundo: los del molde predeterminado (el catálogo no
 * es de una ficha). Los moldes solo los lee el GM: para los demás llega vacío y se muestran las claves.
 */
export async function getWorldEffectTargets(worldId: string): Promise<EffectTarget[]> {
  const supabase = await createSupabaseServerClient();
  const { data: world } = await supabase
    .from("worlds")
    .select("default_sheet_template_id")
    .eq("id", worldId)
    .maybeSingle();
  if (!world?.default_sheet_template_id) return [];
  const { data: template } = await supabase
    .from("sheet_templates")
    .select("definition")
    .eq("id", world.default_sheet_template_id)
    .maybeSingle();
  const parsed = sheetDefinitionSchema.safeParse(template?.definition);
  if (!parsed.success) return [];
  return effectTargets(
    parsed.data.modules
      .filter((module) => module.enabled !== false)
      .flatMap((module) =>
        module.fields.map((field) => ({
          id: field.key,
          moduleId: module.key,
          key: field.key,
          label: field.label,
          kind: field.kind,
          config: field.config ?? {},
          value: {},
          formula: field.formula ?? null,
          origin: "template" as const,
          isHidden: false,
          position: "",
        })),
      ),
  );
}
