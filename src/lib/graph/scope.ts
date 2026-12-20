import {
  type PageScopes,
  type PlaythroughScope,
  pageIdInScope,
} from "@/lib/scope/playthrough-scope";
import type { GraphData } from "./types";

/**
 * Filtro de vista por partida sobre el grafo: salen los nodos de otras partidas y las conexiones que los tocan.
 * El grado de cada nodo se recalcula con las conexiones que quedan.
 */
export function filterGraphByScope(
  data: GraphData,
  scope: PlaythroughScope,
  scopes: PageScopes,
): GraphData {
  const keep = new Set(
    data.nodes.filter((node) => pageIdInScope(scope, scopes, node.id)).map((node) => node.id),
  );
  const edges = data.edges.filter((edge) => keep.has(edge.source) && keep.has(edge.target));
  const degree = new Map<string, number>();
  for (const edge of edges) {
    degree.set(edge.source, (degree.get(edge.source) ?? 0) + 1);
    degree.set(edge.target, (degree.get(edge.target) ?? 0) + 1);
  }
  return {
    ...data,
    nodes: data.nodes
      .filter((node) => keep.has(node.id))
      .map((node) => ({ ...node, degree: degree.get(node.id) ?? 0 })),
    edges,
    positions: Object.fromEntries(Object.entries(data.positions).filter(([id]) => keep.has(id))),
  };
}
