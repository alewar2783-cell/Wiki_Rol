import "server-only";
import { es } from "@/i18n/es";
import {
  AUDIO_MIME_TYPES,
  type AudioMime,
  audioExtension,
  checkAudioFile,
  MAX_AUDIO_BYTES,
} from "@/lib/audio/files";
import { UUID } from "@/lib/theme/schema";
import { dropOverflow, roomProblem } from "@/server/storage/room";
import { createSupabaseServerClient } from "@/server/supabase";

// Archivos de audio en Supabase Storage (F8a). El navegador sube el archivo DIRECTO a Storage con una
// URL firmada (Vercel corta las peticiones de ~4,5 MB y un audio pesa hasta 20 MB); el servidor solo emite el
// permiso de subida y, después, comprueba lo que de verdad quedó guardado antes de registrarlo.

const BUCKET = "world-assets";
const SIGNED_URL_SECONDS = 60 * 60;
const failed = { error: es.audio.errors.failed } as const;

const reasonMessage = {
  type: es.audio.errors.type,
  empty: es.audio.errors.empty,
  tooBig: es.audio.errors.tooBig,
} as const;

export type AudioUploadTicket =
  | { error: string }
  | { error: null; assetId: string; path: string; token: string; mime: AudioMime };

/** El GM pide permiso para subir un audio. Storage solo lo da si es GM de ese mundo (sus reglas). */
export async function createAudioUpload(input: {
  worldId: string;
  name: string;
  mime: string;
  size: number;
}): Promise<AudioUploadTicket> {
  if (!UUID.test(input.worldId)) return failed;
  const check = checkAudioFile({ name: input.name, type: input.mime, size: input.size });
  if (!check.ok) return { error: reasonMessage[check.reason] };

  const assetId = crypto.randomUUID();
  const path = `${input.worldId}/${assetId}.${audioExtension(check.mime)}`;
  const supabase = await createSupabaseServerClient();
  const full = await roomProblem(supabase, input.worldId, input.size, failed.error);
  if (full) return { error: full };
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) return failed;
  return { error: null, assetId, path, token: data.token, mime: check.mime };
}

/**
 * Después de subir: registra el audio y comprueba lo que de verdad quedó guardado (el navegador podría mentir).
 * Storage solo deja LEER un objeto si ya hay una fila en `assets` (can_read_world_object), así que la fila se crea
 * primero, con tamaño 0; después se lee el tamaño y el tipo reales del objeto. Si no cumple, se descarta la fila
 * (queda en la papelera, sin uso) y se borra el objeto; si cumple, la fila recibe el tamaño real.
 */
export async function finalizeAudioUpload(input: {
  worldId: string;
  assetId: string;
  mime: AudioMime;
  durationS: number | null;
}): Promise<{ error: string } | { error: null; assetId: string }> {
  if (
    !UUID.test(input.worldId) ||
    !UUID.test(input.assetId) ||
    !(AUDIO_MIME_TYPES as readonly string[]).includes(input.mime)
  ) {
    return failed;
  }
  const path = `${input.worldId}/${input.assetId}.${audioExtension(input.mime)}`;
  const supabase = await createSupabaseServerClient();
  const bucket = supabase.storage.from(BUCKET);

  const durationS =
    typeof input.durationS === "number" && Number.isFinite(input.durationS) && input.durationS > 0
      ? input.durationS
      : null;
  const { error: insertError } = await supabase.from("assets").insert({
    id: input.assetId,
    world_id: input.worldId,
    storage_path: path,
    kind: "audio",
    mime: input.mime,
    size_bytes: 0,
    duration_s: durationS,
  });
  // Ojo: si la fila no se pudo crear NO se toca el objeto. Puede ser que ese audio ya esté registrado (una segunda
  // confirmación con los mismos datos) y borrarlo dejaría rotos los bloques que lo usan. Quien no es GM nunca llega
  // acá con un archivo: Storage no le da permiso de subida. La excepción es el que pasó el tope de espacio (A8a).
  if (insertError) {
    const { worldId, assetId } = input;
    const full = await dropOverflow(supabase, {
      worldId,
      assetId,
      paths: [path],
      bucket: BUCKET,
      generic: failed.error,
    });
    return full ? { error: full } : failed;
  }

  const discard = async (error: string) => {
    await supabase
      .from("assets")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", input.assetId);
    await bucket.remove([path]);
    return { error };
  };

  const { data: info, error: infoError } = await bucket.info(path);
  if (infoError || !info) return discard(es.audio.errors.failed);
  const stored = info as { size?: number; contentType?: string; content_type?: string };
  const size = stored.size ?? 0;
  const contentType = stored.contentType ?? stored.content_type;
  if (size <= 0 || size > MAX_AUDIO_BYTES) return discard(es.audio.errors.tooBig);
  if (contentType !== input.mime) return discard(es.audio.errors.type);

  const { error: sizeError } = await supabase
    .from("assets")
    .update({ size_bytes: size })
    .eq("id", input.assetId);
  if (sizeError) return discard(es.audio.errors.failed);
  return { error: null, assetId: input.assetId };
}

/**
 * URL firmada de un audio que el usuario PUEDE leer (se pide con su sesión: si PostgreSQL no le deja ver
 * el asset, no hay fila y no hay URL).
 */
export async function getAudioSignedUrl(assetId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data: asset } = await supabase
    .from("assets")
    .select("storage_path")
    .eq("id", assetId)
    .eq("kind", "audio")
    .is("deleted_at", null)
    .maybeSingle();
  if (!asset) return null;
  const { data: signed } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(asset.storage_path, SIGNED_URL_SECONDS);
  return signed?.signedUrl ?? null;
}
