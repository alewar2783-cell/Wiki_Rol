import { MAX_MAP_BYTES, MAX_MAP_SIDE, WARN_MAP_BYTES } from "./limits";

// Decisiones puras de la subida de mapas (F8b): qué archivos se aceptan, cuánto se baja la calidad para que la
// imagen pese menos de 10 MB y cuándo se avisa o se rechaza. No toca el navegador: la compresión de verdad se
// inyecta (la hace `compressImage`), así se puede probar sin canvas.

export const ACCEPTED_MAP_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export const isAcceptedMapType = (mime: string) =>
  (ACCEPTED_MAP_TYPES as readonly string[]).includes(mime);

/** Calidad WebP con la que se empieza; baja de a `QUALITY_STEP` hasta que la imagen entra en 10 MB. */
export const QUALITY_START = 0.9;
export const QUALITY_STEP = 0.1;
/** Por debajo de esto el WebP se ve mal y casi no se gana peso: se sube como está (con aviso) o se rechaza. */
export const QUALITY_MIN = 0.4;

export type MapSizeVerdict = "ok" | "warn" | "reject";

/** ok: ≤ 10 MB · warn: ≤ 30 MB (se sube, con aviso) · reject: más de 30 MB. */
export function sizeVerdict(bytes: number): MapSizeVerdict {
  if (bytes > MAX_MAP_BYTES) return "reject";
  return bytes > WARN_MAP_BYTES ? "warn" : "ok";
}

/** La calidad del próximo intento, o null si ya no hace falta (entra en 10 MB) o no se puede bajar más. */
export function nextQuality(quality: number, bytes: number): number | null {
  if (bytes <= WARN_MAP_BYTES) return null;
  // Se redondea a un decimal: 0.7 - 0.1 en coma flotante da 0.6000000000000001
  const next = Math.round((quality - QUALITY_STEP) * 10) / 10;
  return next < QUALITY_MIN ? null : next;
}

export type Compressed = { blob: Blob; width: number; height: number };
export type Compress = (file: File, maxSide: number, quality: number) => Promise<Compressed>;

/**
 * Achica la imagen a 8 000 px y la pasa a WebP, bajando la calidad de a 0,1 hasta que pese ≤ 10 MB.
 * `ok: false` si aun con la calidad mínima pasa de 30 MB. `warn`: pesa entre 10 y 30 MB (se sube igual).
 * Si la imagen no se puede leer, `compress` lanza y el error sale tal cual.
 */
export async function compressMapImage(
  file: File,
  compress: Compress,
): Promise<{ ok: true; image: Compressed; warn: boolean } | { ok: false }> {
  let quality = QUALITY_START;
  let image = await compress(file, MAX_MAP_SIDE, quality);
  let next = nextQuality(quality, image.blob.size);
  while (next !== null) {
    quality = next;
    image = await compress(file, MAX_MAP_SIDE, quality);
    next = nextQuality(quality, image.blob.size);
  }
  const verdict = sizeVerdict(image.blob.size);
  if (verdict === "reject") return { ok: false };
  return { ok: true, image, warn: verdict === "warn" };
}
