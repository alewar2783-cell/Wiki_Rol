/** Qué nodos siguen fijados tras un guardado fallido: los del lote que la base no tenía fijados se sueltan. */
export function pinnedAfterFailure(
  pinned: Iterable<string>,
  failedIds: Iterable<string>,
  saved: Record<string, unknown>,
): Set<string> {
  const failed = new Set(failedIds);
  return new Set([...pinned].filter((id) => !failed.has(id) || id in saved));
}

/** Los nodos con posición guardada, en la forma de `fixedNodeConstraint` de fcose (copias: el layout no toca el original). */
export function savedPositions(
  nodes: readonly { data: { id?: string }; position?: { x: number; y: number } }[],
): { nodeId: string; position: { x: number; y: number } }[] {
  return nodes.flatMap(({ data: { id }, position }) =>
    id && position ? [{ nodeId: id, position: { x: position.x, y: position.y } }] : [],
  );
}
