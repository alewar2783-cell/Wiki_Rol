import "server-only";
import { es } from "@/i18n/es";
import { MAX_MAP_BYTES, MAX_MAP_SIDE } from "@/lib/maps/limits";
import { UUID } from "@/lib/theme/schema";
import { dropOverflow, roomProblem } from "@/server/storage/room";
import { createSupabaseServerClient } from "@/server/supabase";

// Imágenes de mapa en Supabase Storage (F8b). Misma mecánica que el audio (F8a): el navegador sube la imagen
// (hasta 30 MiB, Vercel corta las peticiones de ~4,5 MB) DIRECTO a Storage con una URL firmada; el servidor solo
// emite el permiso de subida y, después, comprueba lo que de verdad quedó guardado antes de registrarlo.
// La imagen siempre es WebP: {mundo}/{asset}.webp, y la miniatura (opcional) {mundo}/{asset}_thumb.webp.

const BUCKET = "world-assets";
const MIME = "image/webp";
const SIGNED_URL_SECONDS = 60 * 60;
const failed = { error: es.maps.errors.failed } as const;

const imagePath = (worldId: string, assetId: string) => `${worldId}/${assetId}.webp`;
const thumbPathOf = (worldId: string, assetId: string) => `${worldId}/${assetId}_thumb.webp`;

// Tipo de asset con el que se registra la imagen subida. Por defecto 'map'; el editor de imágenes (F9a) usa 'image'.
// El tope de lado (MAX_MAP_SIDE) cubre ambos: las imágenes de bloque son ≤1920 y los mapas editados ≤4096.
const IMAGE_KINDS = ["image", "map"] as const;
export type ImageKind = (typeof IMAGE_KINDS)[number];

const validSide = (n: unknown): n is number =>
  typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= MAX_MAP_SIDE;

export type MapImageUploadTicket =
  | { error: string }
  | {
      error: null;
      assetId: string;
      path: string;
      token: string;
      thumb: { path: string; token: string } | null;
    };

/** El GM pide permiso para subir la imagen de un mapa (y su miniatura). Storage solo lo da si es GM de ese mundo. */
export async function createMapImageUpload(input: {
  worldId: string;
  size: number;
  thumbSize: number | null;
}): Promise<MapImageUploadTicket> {
  if (!UUID.test(input.worldId)) return failed;
  if (typeof input.size !== "number" || !Number.isFinite(input.size) || input.size <= 0) {
    return { error: es.maps.errors.decode };
  }
  if (input.size > MAX_MAP_BYTES) return { error: es.maps.errors.tooBig };
  if (input.thumbSize !== null) {
    if (typeof input.thumbSize !== "number" || !Number.isFinite(input.thumbSize)) return failed;
    if (input.thumbSize <= 0) return failed;
    if (input.thumbSize > MAX_MAP_BYTES) return { error: es.maps.errors.tooBig };
  }

  const assetId = crypto.randomUUID();
  const path = imagePath(input.worldId, assetId);
  const supabase = await createSupabaseServerClient();
  const bucket = supabase.storage.from(BUCKET);

  const size = input.size + (input.thumbSize ?? 0);
  const full = await roomProblem(supabase, input.worldId, size, failed.error);
  if (full) return { error: full };

  const { data, error } = await bucket.createSignedUploadUrl(path);
  if (error || !data) return failed;

  let thumb: { path: string; token: string } | null = null;
  if (input.thumbSize !== null) {
    const thumbPath = thumbPathOf(input.worldId, assetId);
    const { data: thumbData, error: thumbError } = await bucket.createSignedUploadUrl(thumbPath);
    if (thumbError || !thumbData) return failed;
    thumb = { path: thumbPath, token: thumbData.token };
  }
  return { error: null, assetId, path, token: data.token, thumb };
}

/**
 * Después de subir: registra la imagen y comprueba lo que de verdad quedó guardado (el navegador podría mentir).
 * Storage solo deja LEER un objeto si ya hay una fila en `assets` (can_read_world_object), así que la fila se crea
 * primero, con tamaño 0; después se leen el tamaño y el tipo reales de los objetos. Si no cumplen, se descarta la fila
 * (queda en la papelera, sin uso) y se borran los objetos; si cumplen, la fila recibe el tamaño real (imagen + miniatura).
 */
export async function finalizeMapImage(input: {
  worldId: string;
  assetId: string;
  width: number;
  height: number;
  withThumb: boolean;
  kind?: ImageKind;
}): Promise<{ error: string } | { error: null; assetId: string }> {
  const kind = input.kind ?? "map";
  if (!IMAGE_KINDS.includes(kind)) return failed;
  if (!UUID.test(input.worldId) || !UUID.test(input.assetId)) return failed;
  if (!validSide(input.width) || !validSide(input.height)) {
    return { error: es.maps.errors.decode };
  }
  const withThumb = input.withThumb === true;
  const path = imagePath(input.worldId, input.assetId);
  const thumbPath = thumbPathOf(input.worldId, input.assetId);
  const objects = withThumb ? [path, thumbPath] : [path];

  const supabase = await createSupabaseServerClient();
  const bucket = supabase.storage.from(BUCKET);

  const { error: insertError } = await supabase.from("assets").insert({
    id: input.assetId,
    world_id: input.worldId,
    storage_path: path,
    kind,
    mime: MIME,
    size_bytes: 0,
    width: input.width,
    height: input.height,
    ...(withThumb ? { thumb_path: thumbPath } : {}),
  });
  // Ojo: si la fila no se pudo crear NO se toca ningún objeto. Puede ser que ese mapa ya esté registrado (una segunda
  // confirmación con los mismos datos) y borrarlo dejaría roto el mapa que lo usa. Quien no es GM nunca llega
  // acá con un archivo: Storage no le da permiso de subida. La excepción es el que pasó el tope de espacio (A8a).
  if (insertError) {
    const { worldId, assetId } = input;
    const full = await dropOverflow(supabase, {
      worldId,
      assetId,
      paths: objects,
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
    await bucket.remove(objects);
    return { error };
  };

  type Stored = { size?: number; contentType?: string; content_type?: string };
  // Devuelve el tamaño real si el objeto cumple, o el mensaje de error si no.
  const inspect = async (objectPath: string): Promise<{ size: number } | { error: string }> => {
    const { data: info, error: infoError } = await bucket.info(objectPath);
    if (infoError || !info) return { error: es.maps.errors.failed };
    const stored = info as Stored;
    const size = stored.size ?? 0;
    if (size <= 0 || size > MAX_MAP_BYTES) return { error: es.maps.errors.tooBig };
    if ((stored.contentType ?? stored.content_type) !== MIME) {
      return { error: es.maps.errors.type };
    }
    return { size };
  };

  const image = await inspect(path);
  if ("error" in image) return discard(image.error);
  let total = image.size;
  if (withThumb) {
    const thumb = await inspect(thumbPath);
    if ("error" in thumb) return discard(thumb.error);
    total += thumb.size;
  }

  const { error: sizeError } = await supabase
    .from("assets")
    .update({ size_bytes: total })
    .eq("id", input.assetId);
  if (sizeError) return discard(es.maps.errors.failed);
  return { error: null, assetId: input.assetId };
}

/**
 * URLs firmadas (imagen completa y miniatura) de una imagen de mapa que el usuario PUEDE leer (se piden con su
 * sesión: si PostgreSQL no le deja ver el asset, no hay fila y no hay URL). Sin miniatura, o si no se pudo firmar,
 * la miniatura es la imagen completa.
 */
export async function getMapImageUrls(
  assetId: string,
): Promise<{ url: string; thumbUrl: string } | null> {
  const supabase = await createSupabaseServerClient();
  const { data: asset } = await supabase
    .from("assets")
    .select("storage_path, thumb_path")
    .eq("id", assetId)
    .eq("kind", "map")
    .is("deleted_at", null)
    .maybeSingle();
  if (!asset) return null;

  const bucket = supabase.storage.from(BUCKET);
  const [full, thumb] = await Promise.all([
    bucket.createSignedUrl(asset.storage_path, SIGNED_URL_SECONDS),
    bucket.createSignedUrl(asset.thumb_path ?? asset.storage_path, SIGNED_URL_SECONDS),
  ]);
  const url = full.data?.signedUrl;
  if (!url) return null;
  return { url, thumbUrl: thumb.data?.signedUrl ?? url };
}
