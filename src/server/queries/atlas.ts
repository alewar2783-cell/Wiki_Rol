import "server-only";
import { type AtlasGmInfo, atlasGmInfoSchema } from "@/lib/atlas/gm";
import { type Atlas, atlasSchema } from "@/lib/atlas/types";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

/**
 * El atlas al que pertenece un mapa, recortado por la base a lo que ve quien pregunta (o el personaje de «Ver como…»).
 * Null si no lo ve o si es un mapa común: no se distinguen.
 */
export async function getAtlas(
  worldId: string,
  mapId: string,
  viewAs?: string | null,
): Promise<Atlas | null> {
  const supabase = await createSupabaseServerClient();
  const result = await supabase.rpc("get_atlas", {
    p_world_id: worldId,
    p_map_id: mapId,
    ...(viewAs ? { p_as_participation: viewAs } : {}),
  });
  // Si la web se publica antes que la migración, la función todavía no existe: los mapas de siempre tienen que abrir igual
  if (result.error?.code === "PGRST202") return null;
  const data = await readOrThrow(Promise.resolve(result), "getAtlas");
  const parsed = atlasSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

/**
 * Quién ve cada marca y cada mapa, para que el GM descubra y enlace. Null si no es el GM, o si todavía falta la migración:
 * el atlas se abre igual, sin las herramientas.
 */
export async function getAtlasGmInfo(
  worldId: string,
  playthroughId: string | null,
): Promise<AtlasGmInfo | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("atlas_gm_info", {
    p_world_id: worldId,
    ...(playthroughId ? { p_playthrough_id: playthroughId } : {}),
  });
  if (error) return null;
  const parsed = atlasGmInfoSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}
