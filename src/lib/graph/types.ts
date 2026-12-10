// Los tipos del grafo de conexiones (F10a): lo que devuelve la función `get_graph`, ya en camelCase.

/** Una mención (`@página` en el texto) o una relación explícita entre dos páginas. */
export type GraphEdgeKind = "mention" | "relation" | "manual";

/** Los 8 colores de una conexión manual (los mismos nombres que los pines de mapa). */
export const MANUAL_COLORS = [
  "gold",
  "red",
  "green",
  "blue",
  "purple",
  "white",
  "black",
  "gray",
] as const;
export type ManualColor = (typeof MANUAL_COLORS)[number];

/** Datos de gestión de una conexión manual: solo los recibe el GM (no en "ver como"). */
export type GraphEdgeManage = {
  linkId: number;
  visibility: "gm" | "all" | "custom";
  visibleTo: string[];
};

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
  /** Solo las manuales tienen color. */
  color: ManualColor | null;
  directed: boolean;
  manage: GraphEdgeManage | null;
};

export type GraphCollection = { id: string; name: string; count: number };

export type GraphData = {
  nodes: GraphNode[];
  edges: GraphEdge[];
  collections: GraphCollection[];
  /** Posiciones fijas de nodos por id de página (vacío si no hay o no se pueden ver). */
  positions: Record<string, { x: number; y: number }>;
  /** El mundo supera el tope: la base no devuelve nodos y hay que filtrar o enfocar. */
  truncated: boolean;
  /** El grafo local se recortó para respetar el tope. */
  trimmed: boolean;
  totalNodes: number;
};

/** Máximo de saltos del grafo local. */
export const GRAPH_MAX_HOPS = 3;
