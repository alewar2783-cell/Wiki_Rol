"use server";

import type { AudioMime } from "@/lib/audio/files";
import {
  type AudioUploadTicket,
  createAudioUpload,
  finalizeAudioUpload,
} from "@/server/storage/audio";

/** El GM pide permiso para subir un audio directo a Storage (F8a, AUD-01). */
export async function requestAudioUpload(input: {
  worldId: string;
  name: string;
  mime: string;
  size: number;
}): Promise<AudioUploadTicket> {
  return createAudioUpload(input);
}

/** Después de subir el archivo: se comprueba lo guardado y se registra el audio del mundo. */
export async function confirmAudioUpload(input: {
  worldId: string;
  assetId: string;
  mime: AudioMime;
  durationS: number | null;
}): Promise<{ error: string } | { error: null; assetId: string }> {
  return finalizeAudioUpload(input);
}
