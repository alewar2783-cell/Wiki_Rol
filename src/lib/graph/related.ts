import type { GraphData, GraphNode } from "./types";

/** Las páginas a un paso de esta, de la más conectada a la menos, sin las de `skip` (las que ya salen en otra lista). */
export function relatedPages(
  data: GraphData | null,
  pageId: string,
  skip: ReadonlySet<string> = new Set(),
): GraphNode[] {
  if (!data) return [];
  const near = new Set(
    data.edges.flatMap(({ source, target }) =>
      source === pageId ? [target] : target === pageId ? [source] : [],
    ),
  );
  return data.nodes
    .filter((node) => node.id !== pageId && near.has(node.id) && !skip.has(node.id))
    .toSorted((a, b) => b.degree - a.degree || a.title.localeCompare(b.title, "es"));
}
