"use client";

import { ImagePlus, Loader2 } from "lucide-react";
import { useState } from "react";
import { es } from "@/i18n/es";
import { compressImage } from "@/lib/images/compress-to-webp";
import { uploadImage } from "@/server/actions/assets";
import type { ImageInfo } from "@/server/queries/assets";

const MAIN_SIDE = 1920; // tamaño máximo de la imagen (ahorra espacio del plan gratuito)
const THUMB_SIDE = 480; // miniatura para listas, Infobox y móviles

type Props = {
  worldId: string;
  caption: string;
  image: ImageInfo | undefined;
  /** El bloque ya tiene un archivo, pero no llegó su URL (borrado o sin permiso). */
  missing: boolean;
  onUploaded: (assetId: string, image: ImageInfo) => void;
  onCaption: (caption: string) => void;
};

// Bloque de imagen del editor (ED-05): elegir, comprimir a WebP en el navegador, subir y poner pie.
export function ImageBlock({ worldId, caption, image, missing, onUploaded, onCaption }: Props) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError(es.blocks.imageErrors.wrongType);
      return;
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
      const result = await uploadImage(formData);
      if (result.image) onUploaded(result.image.assetId, result.image);
      else setError(result.error);
    } catch {
      setError(es.blocks.imageErrors.failed);
    } finally {
      setUploading(false);
    }
  };

  if (!image) {
    return (
      <div className="flex flex-col gap-1">
        {missing && <p className="text-wiki-muted text-xs">{es.blocks.imageMissing}</p>}
        <label
          className={`border-wiki-border bg-wiki-panel rounded-wiki text-wiki-muted hover:text-wiki-text flex cursor-pointer items-center gap-3 border border-dashed p-4 text-sm ${
            uploading ? "pointer-events-none opacity-60" : ""
          }`}
        >
          {uploading ? <Loader2 size={20} className="animate-spin" /> : <ImagePlus size={20} />}
          <span className="flex flex-col">
            <span className="font-bold">
              {uploading ? es.blocks.imageUploading : es.blocks.imagePick}
            </span>
            <span className="text-xs">{es.blocks.imageHint}</span>
          </span>
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={uploading}
            onChange={(event) => void pick(event.target.files?.[0])}
          />
        </label>
        {error && <p className="text-wiki-danger text-xs">{error}</p>}
      </div>
    );
  }

  return (
    <figure className="flex flex-col gap-1">
      {/* URL firmada que caduca en 1 h: next/image no la puede optimizar ni guardar en caché */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={image.url}
        alt={caption}
        width={image.width ?? undefined}
        height={image.height ?? undefined}
        loading="lazy"
        className="rounded-wiki h-auto max-w-full"
      />
      <input
        value={caption}
        onChange={(event) => onCaption(event.target.value)}
        placeholder={es.blocks.imageCaption}
        aria-label={es.blocks.imageCaption}
        className="text-wiki-muted placeholder:text-wiki-muted/60 bg-transparent text-center text-sm outline-none"
      />
    </figure>
  );
}
