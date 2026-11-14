// Los tipos del grafo de conexiones (F10a): lo que devuelve la función `get_graph`, ya en camelCase.

/** Una mención (`@página` en el texto) o una relación explícita entre dos páginas. */
export type GraphEdgeKind = "mention" | "relation";

export type GraphNode = {
  id: string;
  title: string;
  icon: string | null;
  /** Página o carpeta (las carpetas solo salen en el grafo del mundo entero). */
  kind: "page" | "folder";
  collectionId: string | null;
  /** Cuántas aristas visibles tocan al nodo. */
  degree: number;
};

export type GraphEdge = {
  id: string;
  kind: GraphEdgeKind;
  source: string;
  target: string;
  label: string | null;
};

export type GraphCollection = { id: string; name: string; count: number };

export type GraphData = {
  nodes: GraphNode[];
  edges: GraphEdge[];
  collections: GraphCollection[];
  /** El mundo supera el tope: la base no devuelve nodos y hay que filtrar o enfocar. */
  truncated: boolean;
  /** El grafo local se recortó para respetar el tope. */
  trimmed: boolean;
  totalNodes: number;
};

/** Tope de nodos del grafo del mundo entero. */
export const GRAPH_NODE_CAP = 1500;
/** Tope de nodos del grafo local (alrededor de una página). */
export const GRAPH_LOCAL_CAP = 500;
/** Máximo de saltos del grafo local. */
export const GRAPH_MAX_HOPS = 3;
