import type { ElementDefinition } from "cytoscape";
import { edgeStyle, nodeIconUrl, nodeSize } from "./style";
import type { GraphData, GraphEdgeKind } from "./types";

export type ElementsOptions = {
  /** Qué tipos de arista se dibujan. */
  enabledKinds: ReadonlySet<GraphEdgeKind>;
  worldSlug: string;
  /** Color por id de colección. */
  colors: Map<string, string>;
  /** Color de los nodos sin colección (o sin color asignado). */
  fallbackColor: string;
};

/** Pasa `GraphData` a los elementos de Cytoscape. No deja aristas cuyo extremo no sea un nodo. */
export function toElements(
  data: GraphData,
  options: ElementsOptions,
): { nodes: ElementDefinition[]; edges: ElementDefinition[] } {
  const maxDegree = data.nodes.reduce((max, node) => Math.max(max, node.degree), 0);
  const ids = new Set(data.nodes.map((node) => node.id));

  const nodes: ElementDefinition[] = data.nodes.map((node) => {
    const icon = nodeIconUrl(node.icon, options.worldSlug);
    return {
      data: {
        id: node.id,
        label: node.title,
        color:
          (node.collectionId ? options.colors.get(node.collectionId) : undefined) ??
          options.fallbackColor,
        size: nodeSize(node.degree, maxDegree),
        // Sin ícono la clave no existe: el selector `node[icon]` de Cytoscape da por presente un `null`
        ...(icon ? { icon } : {}),
        kind: node.kind,
      },
    };
  });

  const edges: ElementDefinition[] = data.edges
    .filter(
      (edge) => options.enabledKinds.has(edge.kind) && ids.has(edge.source) && ids.has(edge.target),
    )
    .map((edge) => ({
      data: {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        kind: edge.kind,
        label: edge.label ?? "",
        width: edgeStyle(edge.kind).width,
      },
    }));

  return { nodes, edges };
}
