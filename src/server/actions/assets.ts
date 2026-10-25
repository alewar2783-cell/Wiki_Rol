"use server";

import { es } from "@/i18n/es";
import { getImageUrls, type ImageInfo, WORLD_ASSETS_BUCKET } from "@/server/queries/assets";
import { createSupabaseServerClient } from "@/server/supabase";

export type UploadImageResult =
  { error: string; image?: undefined } | { error: null; image: ImageInfo & { assetId: string } };

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // = límite del bucket world-assets
const MAX_THUMB_BYTES = 1024 * 1024;

const positiveInt = (value: FormDataEntryValue | null) => {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 && number <= 20_000 ? number : null;
};

/**
 * El GM sube una imagen del mundo (ya comprimida a WebP en el navegador, con su miniatura).
 * Se guarda en {world_id}/{asset_id}.webp: nunca con el nombre original (podría ser un spoiler).
 * La subida usa la sesión del usuario: las reglas de Storage solo dejan al GM del mundo.
 */
export async function uploadImage(formData: FormData): Promise<UploadImageResult> {
  const worldId = formData.get("worldId");
  const image = formData.get("image");
  const thumb = formData.get("thumb");
  const width = positiveInt(formData.get("width"));
  const height = positiveInt(formData.get("height"));
  if (typeof worldId !== "string" || !(image instanceof File) || !(thumb instanceof File)) {
    return { error: es.blocks.imageErrors.noFile };
  }
  if (image.type !== "image/webp" || thumb.type !== "image/webp") {
    return { error: es.blocks.imageErrors.wrongType };
  }
  if (image.size > MAX_IMAGE_BYTES || thumb.size > MAX_THUMB_BYTES) {
    return { error: es.blocks.imageErrors.tooBig };
  }

  const supabase = await createSupabaseServerClient();
  const assetId = crypto.randomUUID();
  const path = `${worldId}/${assetId}.webp`;
  const thumbPath = `${worldId}/${assetId}_thumb.webp`;
  const bucket = supabase.storage.from(WORLD_ASSETS_BUCKET);

  const uploads = await Promise.all([
    bucket.upload(path, image, { contentType: "image/webp" }),
    bucket.upload(thumbPath, thumb, { contentType: "image/webp" }),
  ]);
  const { error: insertError } = uploads.some((upload) => upload.error)
    ? { error: true }
    : await supabase.from("assets").insert({
        id: assetId,
        world_id: worldId,
        storage_path: path,
        thumb_path: thumbPath,
        kind: "image",
        mime: "image/webp",
        size_bytes: image.size + thumb.size,
        width,
        height,
      });
  if (insertError) {
    await bucket.remove([path, thumbPath]); // no dejar archivos huérfanos
    return { error: es.blocks.imageErrors.failed };
  }

  const info = (await getImageUrls([assetId]))[assetId];
  if (!info) return { error: es.blocks.imageErrors.failed };
  return { error: null, image: { ...info, assetId } };
}
