import "server-only";
import { createSupabaseServerClient } from "@/server/supabase";

export const WORLD_ASSETS_BUCKET = "world-assets";
const SIGNED_URL_SECONDS = 60 * 60; // las URLs caducan en 1 h (PERMISSIONS §6, F-23)

/** Lo que el lienzo necesita para dibujar una imagen. */
export type ImageInfo = {
  url: string;
  thumbUrl: string;
  width: number | null;
  height: number | null;
};

/**
 * URLs firmadas de las imágenes que el usuario PUEDE ver. Se piden con su propia sesión:
 * si PostgreSQL no le deja leer el archivo (bloque oculto, página oculta…), no hay URL.
 */
export async function getImageUrls(assetIds: string[]): Promise<Record<string, ImageInfo>> {
  if (assetIds.length === 0) return {};
  const supabase = await createSupabaseServerClient();
  const { data: assets } = await supabase
    .from("assets")
    .select("id, storage_path, thumb_path, width, height")
    .in("id", [...new Set(assetIds)])
    .is("deleted_at", null);
  if (!assets?.length) return {};

  const paths = assets.flatMap((asset) => [
    asset.storage_path,
    asset.thumb_path ?? asset.storage_path,
  ]);
  const { data: signed } = await supabase.storage
    .from(WORLD_ASSETS_BUCKET)
    .createSignedUrls(paths, SIGNED_URL_SECONDS);
  const urlOf = new Map((signed ?? []).map((item) => [item.path, item.signedUrl]));

  const result: Record<string, ImageInfo> = {};
  for (const asset of assets) {
    const url = urlOf.get(asset.storage_path);
    if (!url) continue;
    result[asset.id] = {
      url,
      thumbUrl: urlOf.get(asset.thumb_path ?? asset.storage_path) ?? url,
      width: asset.width,
      height: asset.height,
    };
  }
  return result;
}

/** Los ids de imagen usados por un árbol de bloques. */
export function imageAssetIds(
  blocks: { type: string; content: Record<string, unknown>; children: unknown[] }[],
): string[] {
  return blocks.flatMap((block) => [
    ...(block.type === "image" && typeof block.content.asset_id === "string"
      ? [block.content.asset_id]
      : []),
    ...imageAssetIds(block.children as typeof blocks),
  ]);
}
