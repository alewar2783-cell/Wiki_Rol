import { getDefaultTemplateId } from "@/server/queries/templates";
import { endPosition } from "@/server/page-position";
import type { createSupabaseServerClient } from "@/server/supabase";

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/**
 * Inserta una entrada nueva al final de la carpeta de la colección (desde su plantilla por
 * defecto si tiene). Nace oculta (R-06). No refresca la página: quien llama decide cuándo.
 * Devuelve el id, o el código de error de la base.
 */
export async function insertEntry(
  supabase: Supabase,
  input: { worldId: string; collectionId: string; rootPageId: string; title: string },
): Promise<{ id: string } | { code: string | undefined }> {
  const position = await endPosition(supabase, input.worldId, input.rootPageId);
  const templateId = await getDefaultTemplateId(input.collectionId);
  if (templateId) {
    const { data, error } = await supabase.rpc("create_page_from_template", {
      p_template_id: templateId,
      p_title: input.title,
      p_collection_id: input.collectionId,
      p_position: position,
    });
    if (error || !data) return { code: error?.code };
    return { id: data };
  }
  const pageId = crypto.randomUUID();
  const { error } = await supabase.from("pages").insert({
    id: pageId,
    world_id: input.worldId,
    parent_id: input.rootPageId,
    collection_id: input.collectionId,
    title: input.title,
    position,
  });
  return error ? { code: error.code } : { id: pageId };
}
