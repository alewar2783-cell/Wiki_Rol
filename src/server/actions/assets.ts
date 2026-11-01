"use server";

import { storeWebpImage, type UploadImageResult } from "@/server/upload-image";

export type { UploadImageResult };

/**
 * El GM sube una imagen del mundo. Se guarda en {world_id}/{asset_id}.webp, y las reglas de Storage
 * solo dejan al GM del mundo.
 */
export async function uploadImage(formData: FormData): Promise<UploadImageResult> {
  return storeWebpImage(formData, (worldId) => worldId);
}
