import type { GraphData, GraphEdge } from "./types";

// El peso de una unión: cuántas conexiones distintas hay entre las mismas dos páginas (menciones de ida y de vuelta,
// relaciones y manuales), sin importar la dirección.

const pairKey = (edge: Pick<GraphEdge, "source" | "target">) =>
  edge.source < edge.target ? `${edge.source}|${edge.target}` : `${edge.target}|${edge.source}`;

export const MAX_WEIGHT_FILTER = 4;

/** El peso de cada conexión, por su id. */
export function edgeWeights(
  edges: readonly Pick<GraphEdge, "id" | "source" | "target">[],
): Map<string, number> {
  const pairs = new Map<string, number>();
  for (const edge of edges) pairs.set(pairKey(edge), (pairs.get(pairKey(edge)) ?? 0) + 1);
  return new Map(edges.map((edge) => [edge.id, pairs.get(pairKey(edge)) ?? 1]));
}

/** El grosor de una línea: el de su tipo, y más gruesa cuanto más pesa la unión. */
export const weightedWidth = (base: number, weight: number) => base + Math.min(weight - 1, 5) * 0.9;

/** Lo que se filtra en el navegador. Sin nada que filtrar devuelve los mismos datos (misma identidad). */
export function filterGraph(
  data: GraphData,
  { collectionIds = [], minWeight = 1 }: { collectionIds?: readonly string[]; minWeight?: number },
): GraphData {
  if (collectionIds.length === 0 && minWeight <= 1) return data;
  const nodes =
    collectionIds.length === 0
      ? data.nodes
      : data.nodes.filter((node) => node.collectionId && collectionIds.includes(node.collectionId));
  const ids = new Set(nodes.map((node) => node.id));
  const weights = edgeWeights(data.edges);
  const edges = data.edges.filter(
    (edge) =>
      ids.has(edge.source) && ids.has(edge.target) && (weights.get(edge.id) ?? 1) >= minWeight,
  );
  return { ...data, nodes, edges };
}
