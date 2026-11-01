import "server-only";
import type { SheetView } from "@/lib/sheets/variables";
import { createSupabaseServerClient } from "@/server/supabase";

/** Un molde de ficha. Solo los ve el GM: para los demás la lista llega vacía. */
export type SheetTemplateOption = { id: string; name: string };

/** Los moldes del mundo, con el predeterminado primero. */
export async function getSheetTemplateOptions(worldId: string): Promise<SheetTemplateOption[]> {
  const supabase = await createSupabaseServerClient();
  const [{ data: templates }, { data: world }] = await Promise.all([
    supabase.from("sheet_templates").select("id, name").eq("world_id", worldId).order("name"),
    supabase.from("worlds").select("default_sheet_template_id").eq("id", worldId).maybeSingle(),
  ]);
  const list = templates ?? [];
  const isDefault = (id: string) => id === world?.default_sheet_template_id;
  return [...list.filter((t) => isDefault(t.id)), ...list.filter((t) => !isDefault(t.id))];
}

/** Una ficha, con lo que quien mira puede ver (null si no puede ver nada). */
export async function getSheet(
  sheetId: string,
  asParticipation?: string,
): Promise<SheetView | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("get_sheet", {
    p_sheet_id: sheetId,
    ...(asParticipation ? { p_as_participation: asParticipation } : {}),
  });
  return (data as SheetView | null) ?? null;
}

/** Las variables que usan fórmulas visibles pero quien mira no puede ver (🔒). */
export async function getSheetLockedVariables(
  sheetId: string,
  asParticipation?: string,
): Promise<string[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("get_sheet_locked_variables", {
    p_sheet_id: sheetId,
    ...(asParticipation ? { p_as_participation: asParticipation } : {}),
  });
  return data ?? [];
}

/** La ficha cuya página de notas es esta, si quien mira puede verla. */
export async function getSheetIdOfPage(pageId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("character_sheets")
    .select("id")
    .eq("page_id", pageId)
    .maybeSingle();
  return data?.id ?? null;
}
