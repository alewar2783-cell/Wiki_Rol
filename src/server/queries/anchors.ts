import "server-only";
import {
  idInput,
  pageAnchorsSchema,
  pageLinksSchema,
  type PageAnchor,
  type PageLink,
} from "@/lib/boards/types";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

// «Ancladas acá» y «Vínculos» de una página. La base filtra todo por visibilidad.
// `null`: la página no existe, no se ve o es de otro mundo (indistinguibles).

const args = (worldId: string, pageId: string, viewAs?: string | null) => ({
  p_world_id: worldId,
  p_page_id: pageId,
  ...(viewAs ? { p_as_participation: viewAs } : {}),
});

export async function getPageAnchors(
  worldId: string,
  pageId: string,
  viewAs?: string | null,
): Promise<PageAnchor[] | null> {
  if (!idInput.safeParse(pageId).success) return null;
  const supabase = await createSupabaseServerClient();
  const data = await readOrThrow(
    supabase.rpc("get_page_anchors", args(worldId, pageId, viewAs)),
    "getPageAnchors",
  );
  const parsed = pageAnchorsSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

export async function getPageLinks(
  worldId: string,
  pageId: string,
  viewAs?: string | null,
): Promise<PageLink[] | null> {
  if (!idInput.safeParse(pageId).success) return null;
  const supabase = await createSupabaseServerClient();
  const data = await readOrThrow(
    supabase.rpc("get_page_links", args(worldId, pageId, viewAs)),
    "getPageLinks",
  );
  const parsed = pageLinksSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}
