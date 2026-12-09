/** Qué nodos siguen fijados tras un guardado fallido: los del lote que la base no tenía fijados se sueltan. */
export function pinnedAfterFailure(
  pinned: Iterable<string>,
  failedIds: Iterable<string>,
  saved: Record<string, unknown>,
): Set<string> {
  const failed = new Set(failedIds);
  return new Set([...pinned].filter((id) => !failed.has(id) || id in saved));
}
