import "server-only";
import { noteImages } from "@/lib/sheets/note-images";
import { getImageUrls } from "@/server/queries/assets";
import { getPageBlocks } from "@/server/queries/blocks";
import { createSupabaseServerClient } from "@/server/supabase";

/**
 * La primera imagen de cada sección, por id de página. Se lee con los permisos de quien mira: un bloque oculto no llega.
 * En «Ver como…» se vuelve a leer como ese personaje.
 */
export async function getSectionImages(
  pageIds: string[],
  viewAs?: string | null,
): Promise<Record<string, string>> {
  if (pageIds.length === 0) return {};
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("blocks")
    .select("page_id, content, position")
    .eq("type", "image")
    .in("page_id", pageIds)
    .is("deleted_at", null);
  const first = new Map<string, string>();
  const sorted = (data ?? []).sort((a, b) =>
    a.position < b.position ? -1 : a.position > b.position ? 1 : 0,
  );
  for (const block of sorted) {
    const asset = (block.content as Record<string, unknown> | null)?.asset_id;
    if (typeof asset === "string" && !first.has(block.page_id)) first.set(block.page_id, asset);
  }
  if (viewAs) {
    await Promise.all(
      [...first.keys()].map(async (pageId) => {
        const image = noteImages(await getPageBlocks(pageId, viewAs))[0];
        if (image) first.set(pageId, image.assetId);
        else first.delete(pageId);
      }),
    );
  }
  const urls = await getImageUrls([...first.values()]);
  return Object.fromEntries(
    [...first].flatMap(([pageId, asset]) => {
      const info = urls[asset];
      return info ? [[pageId, info.thumbUrl]] : [];
    }),
  );
}
