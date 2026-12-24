import "server-only";
import { WORLD_ASSETS_BUCKET } from "@/server/queries/assets";
import type { createSupabaseServerClient } from "@/server/supabase";

type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/** Tandas por pedido: la base da los archivos de a 1000. Lo que falte queda a la vista, para seguir. */
const MAX_ROUNDS = 10;

/**
 * Borra los archivos de mundos que ya no existen (A8b), con la sesión de quien lo pide; con `worldId`, solo los de ese.
 * Cuáles sobran lo dice la base, y su política lo vuelve a mirar en cada archivo al borrar. `true` si no quedó ninguno.
 */
export async function removeLeftovers(supabase: Client, worldId?: string): Promise<boolean> {
  const bucket = supabase.storage.from(WORLD_ASSETS_BUCKET);
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const { data: paths, error } = await supabase.rpc(
      "leftover_files",
      worldId ? { p_world_id: worldId } : {},
    );
    if (error) return false;
    if (paths.length === 0) return true;
    const { data: removed, error: failed } = await bucket.remove(paths);
    if (failed || removed.length === 0) return false;
  }
  return false;
}
