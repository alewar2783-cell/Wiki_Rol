import "server-only";
import type { EditTarget } from "@/lib/image-edit/targets";
import { flattenBlocks, getPageBlocks } from "@/server/queries/blocks";
import type { createSupabaseServerClient } from "@/server/supabase";

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/** A qué imagen apunta hoy el destino de una edición (y lo que hace falta para moverlo). */
export type TargetPointer = {
  assetId: string;
  /** Solo en un bloque: su contenido actual (el RPC de bloques reemplaza el contenido entero). */
  blockContent?: Record<string, unknown>;
  /** Solo en un mapa: su tamaño (la imagen base nueva debe medir lo mismo). */
  mapSize?: { width: number; height: number };
};

/**
 * Lee a qué imagen apunta el destino (bloque, base de mapa o capa) DENTRO de este mundo.
 * `null` si no existe, no se ve o no apunta a ninguna imagen. Los bloques no se leen directo
 * (`revoke all` sobre la tabla): se pasa por la RPC `get_page_blocks`, que ya filtra por permisos, pero esa RPC no
 * mira el mundo: por eso se comprueba primero que la página es de ESTE mundo (igual que el mapa y la capa se
 * filtran por `world_id`). Ojo: `authenticated` no tiene permiso sobre `pages.deleted_at` (pedirlo da «permission
 * denied», que `maybeSingle` convierte en «no hay fila»): solo `id` y `world_id`. Si la página está en la papelera,
 * lo resuelven la RLS y la RPC de bloques.
 */
export async function readTargetPointer(
  supabase: Supabase,
  worldId: string,
  target: EditTarget,
): Promise<TargetPointer | null> {
  if (target.kind === "bloque") {
    const { data: page } = await supabase
      .from("pages")
      .select("id")
      .eq("id", target.pageId)
      .eq("world_id", worldId)
      .maybeSingle();
    if (!page) return null;
    const block = flattenBlocks(await getPageBlocks(target.pageId)).find(
      (node) => node.id === target.id && node.type === "image",
    );
    const assetId = block?.content.asset_id;
    return block && typeof assetId === "string" ? { assetId, blockContent: block.content } : null;
  }
  if (target.kind === "mapa") {
    const { data } = await supabase
      .from("maps")
      .select("base_asset_id, width, height")
      .eq("id", target.id)
      .eq("world_id", worldId)
      .maybeSingle();
    return data
      ? { assetId: data.base_asset_id, mapSize: { width: data.width, height: data.height } }
      : null;
  }
  const { data } = await supabase
    .from("map_layers")
    .select("asset_id")
    .eq("id", target.id)
    .eq("world_id", worldId)
    .maybeSingle();
  return data ? { assetId: data.asset_id } : null;
}
