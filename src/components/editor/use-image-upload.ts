"use client";

import { useState } from "react";
import { es } from "@/i18n/es";
import { compressImage } from "@/lib/images/compress-to-webp";
import { uploadImage, type UploadImageResult } from "@/server/actions/assets";
import type { ImageInfo } from "@/server/queries/assets";

const MAIN_SIDE = 1920; // tamaño máximo de la imagen (ahorra espacio del plan gratuito)
const THUMB_SIDE = 480; // miniatura para la Infobox, listas y móviles

export type UploadedImage = ImageInfo & { assetId: string };

/**
 * Subir una imagen del mundo: se comprime a WebP EN EL NAVEGADOR (más una miniatura) y se manda
 * al servidor. Devuelve la imagen subida, o null si falló (el error queda en `error`).
 */
export function useImageUpload(
  worldId: string,
  send: (formData: FormData) => Promise<UploadImageResult> = uploadImage,
) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (file: File | undefined): Promise<UploadedImage | null> => {
    if (!file) return null;
    if (!file.type.startsWith("image/")) {
      setError(es.blocks.imageErrors.wrongType);
      return null;
    }
    setError(null);
    setUploading(true);
    try {
      const [main, thumb] = await Promise.all([
        compressImage(file, MAIN_SIDE),
        compressImage(file, THUMB_SIDE, 0.8),
      ]);
      const formData = new FormData();
      formData.set("worldId", worldId);
      formData.set("image", new File([main.blob], "image.webp", { type: "image/webp" }));
      formData.set("thumb", new File([thumb.blob], "thumb.webp", { type: "image/webp" }));
      formData.set("width", String(main.width));
      formData.set("height", String(main.height));
      const result = await send(formData);
      if (result.image) return result.image;
      setError(result.error);
      return null;
    } catch {
      setError(es.blocks.imageErrors.failed);
      return null;
    } finally {
      setUploading(false);
    }
  };

  return { upload, uploading, error };
}
