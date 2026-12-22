import "server-only";
import {
  idInput,
  layersSchema,
  notesSchema,
  type PageLayer,
  type PageNote,
} from "@/lib/layers/types";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

// Capas de campaña / partida de una página y notas de jugador. La base filtra todo por visibilidad.
// `null`: la página no existe, no se ve o es de otro mundo (indistinguibles).

const args = (worldId: string, pageId: string, viewAs?: string | null) => ({
  p_world_id: worldId,
  p_page_id: pageId,
  ...(viewAs ? { p_as_participation: viewAs } : {}),
});

export async function getPageLayers(
  worldId: string,
  pageId: string,
  viewAs?: string | null,
): Promise<PageLayer[] | null> {
  if (!idInput.safeParse(pageId).success) return null;
  const supabase = await createSupabaseServerClient();
  const data = await readOrThrow(
    supabase.rpc("get_page_layers", args(worldId, pageId, viewAs)),
    "getPageLayers",
  );
  const parsed = layersSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

export async function getPageNotes(
  worldId: string,
  pageId: string,
  viewAs?: string | null,
): Promise<PageNote[] | null> {
  if (!idInput.safeParse(pageId).success) return null;
  const supabase = await createSupabaseServerClient();
  const data = await readOrThrow(
    supabase.rpc("get_page_notes", args(worldId, pageId, viewAs)),
    "getPageNotes",
  );
  const parsed = notesSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}
