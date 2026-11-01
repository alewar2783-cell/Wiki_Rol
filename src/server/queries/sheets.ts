import "server-only";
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
