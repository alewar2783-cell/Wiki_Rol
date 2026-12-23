"use client";

import { useState } from "react";
import { es } from "@/i18n/es";
import { checkAudioFile } from "@/lib/audio/files";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import { confirmAudioUpload, requestAudioUpload } from "@/server/actions/audio";

const BUCKET = "world-assets";
const METADATA_TIMEOUT_MS = 5000;
const ONE_YEAR_SECONDS = "31536000"; // un audio nunca cambia: uno nuevo es un id nuevo

/** La duración del archivo, leída por el propio navegador; null si no se pudo (el audio se sube igual). */
function readDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const finish = (value: number | null) => {
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(value !== null && Number.isFinite(value) && value > 0 ? value : null);
    };
    const timer = window.setTimeout(() => finish(null), METADATA_TIMEOUT_MS);
    audio.preload = "metadata";
    audio.onloadedmetadata = () => finish(audio.duration);
    audio.onerror = () => finish(null);
    audio.src = url;
  });
}

export type UploadedAudio = { assetId: string; durationS: number | null };

/**
 * Subir un audio del mundo (AUD-01): se valida en el navegador, el servidor da un permiso de subida, el archivo
 * va DIRECTO a Storage (no pasa por Vercel, que corta las peticiones de ~4,5 MB) y el servidor lo registra
 * después de comprobar lo que de verdad quedó guardado.
 */
export function useAudioUpload(worldId: string) {
  const [uploading, setUploading] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const upload = async (file: File | undefined): Promise<UploadedAudio | null> => {
    if (!file) return null;
    setError(null);
    setWarning(null);
    const check = checkAudioFile(file);
    if (!check.ok) {
      setError(es.audio.errors[check.reason]);
      return null;
    }
    if (check.warn) setWarning(es.audio.warnBig);

    setUploading(true);
    try {
      const durationS = await readDuration(file);
      const ticket = await requestAudioUpload({
        worldId,
        name: file.name,
        mime: check.mime,
        size: file.size,
      });
      if (ticket.error !== null) {
        setError(ticket.error);
        return null;
      }
      const { error: uploadError } = await (
        await getSupabaseBrowserClient()
      ).storage
        .from(BUCKET)
        .uploadToSignedUrl(ticket.path, ticket.token, file, {
          contentType: ticket.mime,
          cacheControl: ONE_YEAR_SECONDS,
        });
      if (uploadError) {
        setError(es.audio.errors.failed);
        return null;
      }
      const confirmed = await confirmAudioUpload({
        worldId,
        assetId: ticket.assetId,
        mime: ticket.mime,
        durationS,
      });
      if (confirmed.error !== null) {
        setError(confirmed.error);
        return null;
      }
      return { assetId: confirmed.assetId, durationS };
    } catch {
      setError(es.audio.errors.failed);
      return null;
    } finally {
      setUploading(false);
    }
  };

  return { upload, uploading, warning, error };
}
