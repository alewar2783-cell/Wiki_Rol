import type { ElementDefinition } from "cytoscape";
import { edgeStyle, type NodeIconArt, nodeIconUrl, nodeSize } from "./style";
import type { GraphData, GraphEdgeKind } from "./types";

export type ElementsOptions = {
  /** Qué tipos de arista se dibujan. */
  enabledKinds: ReadonlySet<GraphEdgeKind>;
  worldSlug: string;
  /** Los trazos de los íconos de la galería, con su color. */
  iconArt?: NodeIconArt | undefined;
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
    const icon = nodeIconUrl(node.icon, options.worldSlug, options.iconArt);
    const position = data.positions[node.id];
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
      ...(position ? { position: { x: position.x, y: position.y }, classes: "pinned" } : {}),
    };
  });

  const edges: ElementDefinition[] = data.edges
    .filter(
      (edge) => options.enabledKinds.has(edge.kind) && ids.has(edge.source) && ids.has(edge.target),
    )
    .map((edge) => {
      const hidden = edge.manage?.visibility === "gm";
      const style = edgeStyle(edge.kind, { color: edge.color, hidden, directed: edge.directed });
      return {
        data: {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          kind: edge.kind,
          label: edge.label ?? "",
          width: style.width,
          ...(style.color ? { color: style.color } : {}),
          ...(edge.kind === "manual"
            ? { arrow: style.arrow ? "triangle" : "none", linkId: edge.manage?.linkId }
            : {}),
        },
        ...(hidden ? { classes: "hidden-manual" } : {}),
      };
    });

  return { nodes, edges };
}
