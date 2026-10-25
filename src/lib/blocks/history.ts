import type { BlockOp, BlockType } from "./schema";

// Historial del editor (ED-11). Antes de cada cambio se guarda una "foto" de los bloques;
// deshacer = volver a la foto anterior. Para eso basta comparar la página de ahora con la foto
// y mandar solo las operaciones que faltan: así funciona igual para texto, tipos, orden y borrados.

export type SnapshotBlock = {
  id: string;
  type: string;
  content: Record<string, unknown>;
  position: string;
};

export const HISTORY_LIMIT = 100;

const sameContent = (a: Record<string, unknown>, b: Record<string, unknown>) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Operaciones que convierten la página `current` en la página `target`. */
export function diffOps(
  current: readonly SnapshotBlock[],
  target: readonly SnapshotBlock[],
): BlockOp[] {
  const now = new Map(current.map((block) => [block.id, block]));
  const wanted = new Set(target.map((block) => block.id));
  const ops: BlockOp[] = [];

  for (const block of target) {
    const existing = now.get(block.id);
    if (!existing) {
      ops.push({
        op: "restore",
        id: block.id,
        parent_id: null,
        type: block.type as BlockType,
        content: block.content,
        position: block.position,
      });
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
    if (existing.position !== block.position) {
      ops.push({ op: "move", id: block.id, parent_id: null, position: block.position });
    }
  }
  for (const block of current) {
    if (!wanted.has(block.id)) ops.push({ op: "delete", id: block.id });
  }
  return ops;
}

/** Ids de los bloques cuyo texto (o tipo) cambia entre dos fotos: sus editores hay que refrescarlos. */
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
