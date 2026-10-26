"use client";

import { ImagePlus, Loader2 } from "lucide-react";
import { es } from "@/i18n/es";
import type { ImageInfo } from "@/server/queries/assets";
import { useImageUpload } from "./use-image-upload";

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
  const { upload, uploading, error } = useImageUpload(worldId);

  const pick = async (file: File | undefined) => {
    const uploaded = await upload(file);
    if (uploaded) onUploaded(uploaded.assetId, uploaded);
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
