import "server-only";
import { createSupabaseServerClient } from "@/server/supabase";

/** Una plantilla de página (TPL-01). Solo las ve el GM: para los demás la lista llega vacía. */
export type TemplateOption = {
  id: string;
  name: string;
  icon: string | null;
  /** La colección para la que se hizo (si se guardó desde una entrada). */
  collectionId: string | null;
};

export async function getTemplates(worldId: string): Promise<TemplateOption[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("templates")
    .select("id, name, icon, collection_id")
    .eq("world_id", worldId)
    .order("name");
  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    icon: row.icon,
    collectionId: row.collection_id,
  }));
}

/** La plantilla por defecto de las entradas nuevas de una colección (TPL-04), si tiene. */
export async function getDefaultTemplateId(collectionId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("collections")
    .select("default_template_id")
    .eq("id", collectionId)
    .maybeSingle();
  return data?.default_template_id ?? null;
}
