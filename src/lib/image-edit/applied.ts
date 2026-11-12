import type { AppliedImage } from "./pending";

// F9a: aplicar al estado local del editor de bloques las imágenes nuevas que dejó el editor de imágenes.
// Son funciones puras: el componente se encarga de guardar el resultado en su estado.

type BlockLike = { id: string; type: string; content: Record<string, unknown> };
type ImageLike = { url: string; thumbUrl: string; width: number | null; height: number | null };

/** Un bloque que pasó de la imagen `from` (`null`: ninguna) a la `to`. */
export type AssetChange = { blockId: string; from: string | null; to: string };

/**
 * Pone la imagen nueva en cada bloque de imagen mencionado (`content.asset_id`, el pie no se toca) y deja
 * su dato (URL, miniatura, medidas) en `images`. No inventa operaciones de guardado: el servidor ya cambió
 * el bloque. Sin cambios devuelve las mismas referencias.
 */
export function applyPublishedImages<B extends BlockLike, I extends ImageLike>(
  blocks: B[],
  images: Record<string, I>,
  taken: Record<string, AppliedImage>,
): { blocks: B[]; images: Record<string, I | ImageLike>; changes: AssetChange[] } {
  const changes: AssetChange[] = [];
  let nextImages: Record<string, I | ImageLike> = images;
  const byId = new Map<string, B>();
  for (const block of blocks) byId.set(block.id, block);
  const replaced = new Map<string, B>();

  for (const [blockId, applied] of Object.entries(taken)) {
    const block = byId.get(blockId);
    if (!block || block.type !== "image") continue;
    const from = typeof block.content.asset_id === "string" ? block.content.asset_id : null;
    if (!nextImages[applied.assetId]) {
      nextImages = {
        ...nextImages,
        [applied.assetId]: {
          url: applied.url,
          thumbUrl: applied.thumbUrl,
          width: applied.width,
          height: applied.height,
        },
      };
    }
    if (from === applied.assetId) continue;
    replaced.set(blockId, { ...block, content: { ...block.content, asset_id: applied.assetId } });
    changes.push({ blockId, from, to: applied.assetId });
  }

  return {
    blocks: replaced.size > 0 ? blocks.map((block) => replaced.get(block.id) ?? block) : blocks,
    images: nextImages,
    changes,
  };
}

/**
 * Pone al día una foto vieja del historial de deshacer: donde el bloque tenía la imagen reemplazada, ahora
 * tiene la nueva (si no, deshacer un cambio de pie volvería a apuntar a la imagen vieja en el servidor).
 * Una foto anterior a la subida (otra imagen o ninguna) se queda tal cual.
 */
export function retargetSnapshot<B extends BlockLike>(snapshot: B[], changes: AssetChange[]): B[] {
  const real = changes.filter((change) => change.from !== null);
  if (real.length === 0) return snapshot;
  let touched = false;
  const next = snapshot.map((block) => {
    const change = real.find((c) => c.blockId === block.id);
    if (!change || block.type !== "image" || block.content.asset_id !== change.from) return block;
    touched = true;
    return { ...block, content: { ...block.content, asset_id: change.to } };
  });
  return touched ? next : snapshot;
}
