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
    {
      id: "e1",
      kind: "mention",
      source: "a",
      target: "b",
      label: null,
      color: null,
      directed: false,
      manage: null,
    },
    {
      id: "e2",
      kind: "relation",
      source: "a",
      target: "b",
      label: "aliado",
      color: null,
      directed: true,
      manage: null,
    },
    {
      id: "e3",
      kind: "relation",
      source: "a",
      target: "fuera",
      label: null,
      color: null,
      directed: true,
      manage: null,
    },
  ],
  positions: {},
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

  it("los nodos con posicion llevan position y clase pinned", () => {
    const { nodes } = toElements(
      { ...data, positions: { a: { x: 5, y: 7 } } },
      options(["mention"]),
    );
    expect(nodes[0]?.position).toEqual({ x: 5, y: 7 });
    expect(nodes[0]?.classes).toBe("pinned");
    expect(nodes[1]?.position).toBeUndefined();
    expect(nodes[1]?.classes).toBeUndefined();
  });

  describe("manuales", () => {
    const manualData: GraphData = {
      ...data,
      nodes: [
        ...data.nodes,
        { id: "c", title: "C", icon: null, kind: "page", collectionId: null, degree: 1 },
      ],
      edges: [
        {
          id: "m1",
          kind: "manual",
          source: "b",
          target: "c",
          label: "rival",
          color: "red",
          directed: true,
          manage: { linkId: 1, visibility: "gm", visibleTo: [] },
        },
        {
          id: "m2",
          kind: "manual",
          source: "a",
          target: "c",
          label: null,
          color: "blue",
          directed: false,
          manage: { linkId: 2, visibility: "all", visibleTo: [] },
        },
      ],
    };

    it("filtra por manual y no pierde los nodos que solo tienen manuales", () => {
      const on = toElements(manualData, options(["manual"]));
      expect(on.edges.map((e) => e.data.id)).toEqual(["m1", "m2"]);
      expect(on.nodes.map((n) => n.data.id)).toEqual(["a", "b", "c"]);
      const off = toElements(manualData, options(["mention", "relation"]));
      expect(off.edges).toEqual([]);
      expect(off.nodes).toHaveLength(3);
    });

    it("la manual oculta (solo GM) lleva hidden-manual; la visible no", () => {
      const { edges } = toElements(manualData, options(["manual"]));
      expect(edges[0]?.classes).toBe("hidden-manual");
      expect(edges[1]?.classes).toBeUndefined();
    });

    it("lleva color, flecha segun directed y el id de conexion", () => {
      const { edges } = toElements(manualData, options(["manual"]));
      expect(edges[0]?.data).toMatchObject({
        color: expect.any(String),
        arrow: "triangle",
        label: "rival",
        linkId: 1,
      });
      expect(edges[1]?.data.arrow).toBe("none");
      expect(edges[0]?.data.color).not.toBe(edges[1]?.data.color);
    });
  });
});
