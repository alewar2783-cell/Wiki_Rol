import "server-only";
import { chunks } from "@/lib/chunks";
import { noteImages } from "@/lib/sheets/note-images";
import { getImageUrls } from "@/server/queries/assets";
import { getPageBlocks } from "@/server/queries/blocks";
import { getPageInfobox } from "@/server/queries/infobox";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

type Found = { page: string; asset: string; position: string };

/** La primera de cada página, por su orden. */
function firstOf(found: Found[]): Map<string, string> {
  const first = new Map<string, string>();
  for (const { page, asset } of found.sort((a, b) =>
    a.position < b.position ? -1 : a.position > b.position ? 1 : 0,
  ))
    if (!first.has(page)) first.set(page, asset);
  return first;
}

/**
 * La imagen de cada página, por id: la de su Infobox o, si no tiene, la primera de su texto. Se lee con los permisos de quien
 * mira: lo oculto no llega. En «Ver como…» se vuelve a leer como ese personaje. Si la lectura falla queda en el registro y no
 * hay imagen: es un adorno, no rompe la página.
 */
export async function getPageImages(
  pageIds: string[],
  viewAs?: string | null,
): Promise<Record<string, string>> {
  if (pageIds.length === 0) return {};
  const supabase = await createSupabaseServerClient();
  const parts = await Promise.all(
    chunks(pageIds).map(async (ids) => {
      const [box, blocks] = await Promise.all([
        readOrThrow(
          supabase
            .from("infobox_images")
            .select("page_id, asset_id, position")
            .in("page_id", ids)
            .not("asset_id", "is", null),
          "getPageImages",
        ).catch(() => null),
        readOrThrow(
          supabase
            .from("blocks")
            .select("page_id, content, position")
            .eq("type", "image")
            .in("page_id", ids)
            .is("deleted_at", null),
          "getPageImages",
        ).catch(() => null),
      ]);
      return { box: box ?? [], blocks: blocks ?? [] };
    }),
  );
  const images = new Map([
    ...firstOf(
      parts.flatMap(({ blocks }) =>
        blocks.flatMap(({ page_id, content, position }) => {
          const asset = (content as Record<string, unknown> | null)?.asset_id;
          return typeof asset === "string" ? [{ page: page_id, asset, position }] : [];
        }),
      ),
    ),
    ...firstOf(
      parts.flatMap(({ box }) =>
        box.flatMap(({ page_id, asset_id, position }) =>
          asset_id ? [{ page: page_id, asset: asset_id, position }] : [],
        ),
      ),
    ),
  ]);
  if (viewAs) {
    await Promise.all(
      [...images.keys()].map(async (pageId) => {
        const [box, blocks] = await Promise.all([
          getPageInfobox(pageId, viewAs),
          getPageBlocks(pageId, viewAs),
        ]);
        const asset =
          box.images.find((image) => image.assetId)?.assetId ?? noteImages(blocks)[0]?.assetId;
        if (asset) images.set(pageId, asset);
        else images.delete(pageId);
      }),
    );
  }
  const urls = await getImageUrls([...images.values()]);
  return Object.fromEntries(
    [...images].flatMap(([pageId, asset]) => {
      const info = urls[asset];
      return info ? [[pageId, info.thumbUrl]] : [];
    }),
  );
}

/** Cuándo se cambió cada página. Solo para el GM: a un jugador le diría que hubo cambios que no ve. */
export async function getPageDates(pageIds: string[]): Promise<Record<string, string>> {
  if (pageIds.length === 0) return {};
  const supabase = await createSupabaseServerClient();
  const parts = await Promise.all(
    chunks(pageIds).map((ids) =>
      readOrThrow(
        supabase.from("pages").select("id, updated_at").in("id", ids),
        "getPageDates",
      ).catch(() => null),
    ),
  );
  return Object.fromEntries(
    parts.flatMap((data) => (data ?? []).map((row) => [row.id, row.updated_at])),
  );
}
