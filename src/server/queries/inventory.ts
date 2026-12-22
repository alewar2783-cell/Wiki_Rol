import "server-only";
import { OBJECTS_MODULE } from "@/lib/sheets/definition";
import type { CatalogItem, CatalogOptions, SheetInventory } from "@/lib/sheets/inventory";
import { getCatalogEffectLines } from "@/server/queries/effects";
import { createSupabaseServerClient } from "@/server/supabase";

/** Los objetos de una ficha, según quién mira. Null si no los puede ver. */
export async function getSheetInventory(
  sheetId: string,
  asParticipation?: string,
): Promise<SheetInventory | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("get_sheet_items", {
    p_sheet_id: sheetId,
    ...(asParticipation ? { p_as_participation: asParticipation } : {}),
  });
  return (data as unknown as SheetInventory | null) ?? null;
}

/** El catálogo del mundo: RLS deja solo lo que quien mira puede ver. */
export async function getCatalogItems(worldId: string): Promise<CatalogItem[]> {
  const supabase = await createSupabaseServerClient();
  const [{ data }, effects] = await Promise.all([
    supabase
      .from("world_items")
      .select(
        "id, name, quantity, uses, types, rarity, grade, slot_key, slot_cost, description, page_id, position, is_public",
      )
      .eq("world_id", worldId)
      .order("position")
      .order("id"),
    getCatalogEffectLines(worldId),
  ]);
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    quantity: row.quantity,
    uses: row.uses,
    types: row.types,
    rarity: row.rarity,
    grade: row.grade,
    slotKey: row.slot_key,
    slotCost: row.slot_cost,
    description: row.description,
    pageId: row.page_id,
    position: row.position,
    isPublic: row.is_public,
    effects: effects[row.id] ?? [],
  }));
}

/** Las fichas con tabla de objetos: a las demás no se les ofrece tomar. Lo aplica el GM desde el molde. */
export async function getSheetIdsWithObjects(worldId: string): Promise<Set<string>> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("sheet_modules")
    .select("sheet_id")
    .eq("world_id", worldId)
    .eq("key", OBJECTS_MODULE)
    .is("archived_at", null);
  return new Set((data ?? []).map((row) => row.sheet_id));
}

/** Las listas de tipos y rarezas y los espacios del molde predeterminado del mundo. */
export async function getCatalogOptions(worldId: string): Promise<CatalogOptions> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("get_catalog_options", { p_world_id: worldId });
  return (data as unknown as CatalogOptions | null) ?? { types: [], rarities: [], slots: [] };
}
