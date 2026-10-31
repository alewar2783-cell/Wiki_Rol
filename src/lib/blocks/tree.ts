// El lienzo es un árbol de bloques (ED-01, LAY-06): columnas › columna › bloques, panel › bloques…
// El editor lo guarda como una lista plana con `parentId`; estas funciones lo recorren.

export type FlatBlock = {
  id: string;
  parentId: string | null;
  type: string;
  content: Record<string, unknown>;
  position: string;
  /**
   * Visibilidad propia (solo la conoce el GM; el autor de una entrada del diario conoce la de sus
   * bloques); sin ella = "como su contenedor". "private" = solo el autor y el GM (F6.2).
   */
  visibility?: "gm" | "all" | "custom" | "private";
  visibleTo?: string[];
};

/** Un bloque con sus hijos ya anidados (lo que devuelve el servidor). */
export type NestedBlock = Omit<FlatBlock, "parentId"> & { children: NestedBlock[] };

/** Árbol → lista plana (padres antes que hijos). */
export function flattenTree(
  nodes: readonly NestedBlock[],
  parentId: string | null = null,
): FlatBlock[] {
  return nodes.flatMap(({ children, ...block }) => [
    { ...block, parentId },
    ...flattenTree(children, block.id),
  ]);
}

/** Hijos de cada bloque (clave "" = la raíz del lienzo), ya ordenados por posición. */
export function childrenMap<T extends FlatBlock>(blocks: readonly T[]): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const block of blocks) {
    const key = block.parentId ?? "";
    const list = map.get(key) ?? [];
    list.push(block);
    map.set(key, list);
  }
  // Las posiciones son textos ordenables letra a letra (igual que collate "C" en la base)
  for (const list of map.values())
    list.sort((a, b) => (a.position < b.position ? -1 : a.position > b.position ? 1 : 0));
  return map;
}

/** Los hermanos de un bloque (incluido él), en orden. */
export function siblingsOf<T extends FlatBlock>(blocks: readonly T[], id: string): T[] {
  const block = blocks.find((item) => item.id === id);
  if (!block) return [];
  return childrenMap(blocks).get(block.parentId ?? "") ?? [];
}

/** Todos los descendientes de un bloque, de los más profundos a los más cercanos. */
export function descendantsDeepestFirst<T extends FlatBlock>(
  blocks: readonly T[],
  id: string,
): T[] {
  const children = childrenMap(blocks);
  const walk = (parent: string): T[] =>
    (children.get(parent) ?? []).flatMap((child) => [...walk(child.id), child]);
  return walk(id);
}

/** ¿`id` es `ancestorId` o está dentro de él? */
export function isInside(blocks: readonly FlatBlock[], id: string, ancestorId: string): boolean {
  const byId = new Map(blocks.map((block) => [block.id, block]));
  for (
    let current = byId.get(id);
    current;
    current = current.parentId ? byId.get(current.parentId) : undefined
  ) {
    if (current.id === ancestorId) return true;
  }
  return false;
}

/** Orden de lectura (de arriba abajo, entrando en los contenedores): para moverse con las flechas. */
export function readingOrder<T extends FlatBlock>(blocks: readonly T[]): T[] {
  const children = childrenMap(blocks);
  const walk = (parent: string): T[] =>
    (children.get(parent) ?? []).flatMap((child) => [child, ...walk(child.id)]);
  return walk("");
}

/** Profundidad de cada bloque (0 = raíz): para crear padres antes que hijos al restaurar. */
export function depthOf(blocks: readonly FlatBlock[], id: string): number {
  const byId = new Map(blocks.map((block) => [block.id, block]));
  let depth = 0;
  for (let current = byId.get(id); current?.parentId; current = byId.get(current.parentId))
    depth += 1;
  return depth;
}
