import { describe, expect, it } from "vitest";
import { toElements } from "./elements";
import { nodeSize } from "./style";
import type { GraphData, GraphEdgeKind } from "./types";

const data: GraphData = {
  nodes: [
    { id: "a", title: "A", icon: null, kind: "page", collectionId: "c1", degree: 4 },
    { id: "b", title: "B", icon: "🗡️", kind: "page", collectionId: null, degree: 1 },
  ],
  edges: [
    { id: "e1", kind: "mention", source: "a", target: "b", label: null },
    { id: "e2", kind: "relation", source: "a", target: "b", label: "aliado" },
    { id: "e3", kind: "relation", source: "a", target: "fuera", label: null },
  ],
  collections: [{ id: "c1", name: "Reinos", count: 1 }],
  truncated: false,
  trimmed: false,
  totalNodes: 2,
};

const options = (kinds: GraphEdgeKind[]) => ({
  enabledKinds: new Set<GraphEdgeKind>(kinds),
  worldSlug: "eldoria",
  colors: new Map([["c1", "#ff0000"]]),
  fallbackColor: "#888888",
});

describe("toElements", () => {
  it("sin relation activada no salen aristas de relación", () => {
    const { edges } = toElements(data, options(["mention"]));
    expect(edges.map((e) => e.data.id)).toEqual(["e1"]);
  });

  it("descarta la arista cuyo extremo no está en los nodos", () => {
    const { edges } = toElements(data, options(["mention", "relation"]));
    expect(edges.map((e) => e.data.id)).toEqual(["e1", "e2"]);
  });

  it("el nodo lleva etiqueta, color, tamaño e ícono", () => {
    const { nodes } = toElements(data, options(["mention"]));
    expect(nodes[0]?.data).toMatchObject({
      id: "a",
      label: "A",
      color: "#ff0000",
      size: nodeSize(4, 4),
    });
    // Sin ícono la clave no existe (un `null` activaría el selector `node[icon]` de Cytoscape)
    expect(nodes[0]?.data).not.toHaveProperty("icon");
    expect(nodes[1]?.data.color).toBe("#888888");
    expect(nodes[1]?.data.icon).toMatch(/^data:image\/svg\+xml/);
  });
});
