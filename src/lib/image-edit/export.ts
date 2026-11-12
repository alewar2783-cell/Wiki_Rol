import { THUMB_SIDE } from "@/lib/maps/limits";
import { QUALITY_START, nextQuality, sizeVerdict } from "@/lib/maps/upload";
import { MAX_EDIT_SIDE } from "./schema";

// F9a: decisiones puras de la exportación. La codificación real (canvas -> WebP) se inyecta, así se prueba sin DOM.

type Size = { width: number; height: number };

/** ¿Se puede abrir en el editor? Ancho y alto conocidos, enteros, > 0 y ≤ 4096. */
export function canEdit(width: number | null, height: number | null): boolean {
  const ok = (v: number | null): v is number =>
    v !== null && Number.isInteger(v) && v > 0 && v <= MAX_EDIT_SIDE;
  return ok(width) && ok(height);
}

/** Tamaño del archivo exportado: idéntico al origen (los pines y las capas de mapa no se mueven). */
export function exportSize(source: Size): Size {
  return { width: source.width, height: source.height };
}

/** Miniatura: lado mayor `THUMB_SIDE` (480), sin agrandar. */
export function thumbSize(source: Size): Size {
  const scale = Math.min(1, THUMB_SIDE / Math.max(source.width, source.height));
  return {
    width: Math.max(1, Math.round(source.width * scale)),
    height: Math.max(1, Math.round(source.height * scale)),
  };
}

/**
 * Codifica bajando la calidad de 0,9 de a 0,1 hasta que pese ≤ 10 MB. `ok: false` si aun con la calidad
 * mínima pasa de 30 MB; `warn` si queda entre 10 y 30 MB (se sube igual, con aviso).
 */
export async function encodeWithinBudget(
  encode: (quality: number) => Promise<Blob>,
): Promise<{ ok: true; blob: Blob; warn: boolean } | { ok: false }> {
  let quality = QUALITY_START;
  let blob = await encode(quality);
  let next = nextQuality(quality, blob.size);
  while (next !== null) {
    quality = next;
    blob = await encode(quality);
    next = nextQuality(quality, blob.size);
  }
  const verdict = sizeVerdict(blob.size);
  if (verdict === "reject") return { ok: false };
  return { ok: true, blob, warn: verdict === "warn" };
}

/** Escala para que la imagen entre en el contenedor; nunca agranda (≤ 1). */
export function fitScale(container: Size, image: Size): number {
  if (image.width <= 0 || image.height <= 0) return 1;
  return Math.max(0, Math.min(1, container.width / image.width, container.height / image.height));
}
