"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import { type AtlasPayload, atlasPayloadSchema } from "@/lib/atlas/import";
import { createSupabaseServerClient } from "@/server/supabase";

// Importar un atlas (solo el GM: lo comprueba la base). Las imágenes ya subieron directo a Storage y los mapas nuevos ya
// se crearon con `createMap`, ocultos; acá se guarda todo lo demás de una vez, o nada.

const stateSchema = z.object({
  maps: z.array(z.object({ key: z.string(), id: z.uuid(), hash: z.string() })),
  islands: z.array(z.object({ key: z.string(), asset: z.uuid(), hash: z.string().nullable() })),
});
export type AtlasImportState = z.infer<typeof stateSchema>;

const failure = (code?: string) => ({
  ok: false as const,
  error: code === "42501" ? es.maps.errors.onlyGm : es.maps.atlas.importFailed,
});

/** Qué hay importado, para no volver a subir lo que no cambió. */
export async function getAtlasImportState(
  worldId: string,
): Promise<{ ok: true; state: AtlasImportState } | { ok: false; error: string }> {
  if (!z.uuid().safeParse(worldId).success) return failure();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("atlas_import_state", { p_world_id: worldId });
  if (error) return failure(error.code);
  const parsed = stateSchema.safeParse(data);
  return parsed.success ? { ok: true, state: parsed.data } : failure();
}

export async function saveAtlas(
  worldId: string,
  payload: AtlasPayload,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = atlasPayloadSchema.safeParse(payload);
  if (!z.uuid().safeParse(worldId).success || !parsed.success) return failure();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("import_atlas", {
    p_world_id: worldId,
    p_data: parsed.data,
  });
  if (error) return failure(error.code);
  revalidatePath("/w/[worldSlug]/mapas", "page");
  revalidatePath("/w/[worldSlug]/mapas/[mapId]", "page");
  return { ok: true };
}
