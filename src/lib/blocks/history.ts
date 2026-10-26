import type { BlockOp, BlockType } from "./schema";
import { depthOf, type FlatBlock } from "./tree";

// Historial del editor (ED-11). Antes de cada cambio se guarda una "foto" de los bloques;
// deshacer = volver a la foto anterior. Para eso basta comparar la página de ahora con la foto
// y mandar solo las operaciones que faltan: así funciona igual para texto, tipos, orden y borrados.

export type SnapshotBlock = FlatBlock;

export const HISTORY_LIMIT = 100;

const sameContent = (a: Record<string, unknown>, b: Record<string, unknown>) =>
  JSON.stringify(a) === JSON.stringify(b);

const visibilityOf = (block: SnapshotBlock) => block.visibility ?? "all";
const audienceKey = (block: SnapshotBlock) => [...(block.visibleTo ?? [])].sort().join(",");
const sameVisibility = (a: SnapshotBlock, b: SnapshotBlock) =>
  visibilityOf(a) === visibilityOf(b) && audienceKey(a) === audienceKey(b);
const setVisibility = (block: SnapshotBlock): BlockOp => ({
  op: "setVisibility",
  id: block.id,
  visibility: visibilityOf(block),
  visible_to: visibilityOf(block) === "custom" ? (block.visibleTo ?? []) : [],
});

/** Operaciones que convierten la página `current` en la página `target`. */
export function diffOps(
  current: readonly SnapshotBlock[],
  target: readonly SnapshotBlock[],
): BlockOp[] {
  const now = new Map(current.map((block) => [block.id, block]));
  const wanted = new Set(target.map((block) => block.id));
  const ops: BlockOp[] = [];

  // Los contenedores antes que lo que tienen dentro
  const ordered = [...target].sort((a, b) => depthOf(target, a.id) - depthOf(target, b.id));
  for (const block of ordered) {
    const existing = now.get(block.id);
    if (!existing) {
      ops.push({
        op: "restore",
        id: block.id,
        parent_id: block.parentId,
        type: block.type as BlockType,
        content: block.content,
        position: block.position,
      });
      // un bloque restaurado vuelve también con su visibilidad
      if (visibilityOf(block) !== "all") ops.push(setVisibility(block));
      continue;
    }
    if (existing.type !== block.type || !sameContent(existing.content, block.content)) {
      ops.push({
        op: "update",
        id: block.id,
        type: block.type as BlockType,
        content: block.content,
      });
    }
    if (existing.position !== block.position || existing.parentId !== block.parentId) {
      ops.push({ op: "move", id: block.id, parent_id: block.parentId, position: block.position });
    }
    if (!sameVisibility(existing, block)) ops.push(setVisibility(block));
  }

  // Borrar de lo más profundo a lo más cercano: así ningún borrado encuentra su bloque ya borrado
  const removed = current
    .filter((block) => !wanted.has(block.id))
    .sort((a, b) => depthOf(current, b.id) - depthOf(current, a.id));
  for (const block of removed) ops.push({ op: "delete", id: block.id });
  return ops;
}

/** Ids de los bloques cuyo contenido cambia entre dos fotos: sus editores hay que refrescarlos. */
export function changedBlockIds(
  current: readonly SnapshotBlock[],
  target: readonly SnapshotBlock[],
): string[] {
  const now = new Map(current.map((block) => [block.id, block]));
  return target
    .filter((block) => {
      const existing = now.get(block.id);
      return existing && !sameContent(existing.content, block.content);
    })
    .map((block) => block.id);
}
