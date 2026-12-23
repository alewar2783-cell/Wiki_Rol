"use client";

import { useState } from "react";
import { es } from "@/i18n/es";
import { compressImage, ImageDecodeError } from "@/lib/images/compress-to-webp";
import { THUMB_SIDE } from "@/lib/maps/limits";
import { compressMapImage, isAcceptedMapType } from "@/lib/maps/upload";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import { confirmMapImage, requestMapImageUpload } from "@/server/actions/map-images";

const BUCKET = "world-assets";
const MIME = "image/webp";
const THUMB_QUALITY = 0.8;
const ONE_YEAR_SECONDS = "31536000"; // una imagen de mapa nunca cambia: una nueva es un id nuevo

export type UploadedMapImage = { assetId: string; width: number; height: number };

/**
 * Subir la imagen de un mapa o de una capa (MAP-01): se achica a 8 000 px y se pasa a WebP en el navegador (bajando la
 * calidad si pesa más de 10 MB), el servidor da permisos de subida, los archivos van DIRECTO a Storage (no pasan por
 * Vercel) y el servidor los registra después de comprobar lo que de verdad quedó guardado.
 */
export function useMapUpload(worldId: string) {
  const [uploading, setUploading] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const upload = async (
    file: File | undefined,
    options: { thumb: boolean },
  ): Promise<UploadedMapImage | null> => {
    if (!file) return null;
    setError(null);
    setWarning(null);
    if (!isAcceptedMapType(file.type)) {
      setError(es.maps.errors.type);
      return null;
    }

    setUploading(true);
    try {
      const compressed = await compressMapImage(file, compressImage);
      if (!compressed.ok) {
        setError(es.maps.errors.tooBig);
        return null;
      }
      const { image } = compressed;
      const thumb = options.thumb ? await compressImage(file, THUMB_SIDE, THUMB_QUALITY) : null;
      if (compressed.warn) setWarning(es.maps.warnBig);

      const ticket = await requestMapImageUpload({
        worldId,
        size: image.blob.size,
        thumbSize: thumb ? thumb.blob.size : null,
      });
      if (ticket.error !== null) {
        setError(ticket.error);
        return null;
      }

      const bucket = (await getSupabaseBrowserClient()).storage.from(BUCKET);
      const sent = await bucket.uploadToSignedUrl(ticket.path, ticket.token, image.blob, {
        contentType: MIME,
        cacheControl: ONE_YEAR_SECONDS,
      });
      if (sent.error) {
        setError(es.maps.errors.failed);
        return null;
      }
      if (thumb) {
        if (!ticket.thumb) {
          setError(es.maps.errors.failed);
          return null;
        }
        const sentThumb = await bucket.uploadToSignedUrl(
          ticket.thumb.path,
          ticket.thumb.token,
          thumb.blob,
          { contentType: MIME, cacheControl: ONE_YEAR_SECONDS },
        );
        if (sentThumb.error) {
          setError(es.maps.errors.failed);
          return null;
        }
      }

      const confirmed = await confirmMapImage({
        worldId,
        assetId: ticket.assetId,
        width: image.width,
        height: image.height,
        withThumb: thumb !== null,
      });
      if (confirmed.error !== null) {
        setError(confirmed.error);
        return null;
      }
      return { assetId: confirmed.assetId, width: image.width, height: image.height };
    } catch (caught) {
      setError(caught instanceof ImageDecodeError ? es.maps.errors.decode : es.maps.errors.failed);
      return null;
    } finally {
      setUploading(false);
    }
  };

  /** Borra el error y el aviso (cuando la persona cambia el archivo o el nombre). */
  const clear = () => {
    setError(null);
    setWarning(null);
  };

  return { upload, uploading, warning, error, clear };
}
