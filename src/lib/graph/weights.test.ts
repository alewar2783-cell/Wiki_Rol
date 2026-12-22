import { describe, expect, it } from "vitest";
import type { GraphData, GraphEdge } from "./types";
import { edgeWeights, filterGraph, weightedWidth } from "./weights";

const edge = (id: string, source: string, target: string): GraphEdge => ({
  id,
  kind: "mention",
  source,
  target,
  label: null,
  color: null,
  directed: false,
  manage: null,
});
const node = (id: string, collectionId: string | null) => ({
  id,
  title: id,
  icon: null,
  kind: "page" as const,
  collectionId,
  degree: 1,
});
const data: GraphData = {
  nodes: [node("a", "x"), node("b", "x"), node("c", null)],
  edges: [edge("1", "a", "b"), edge("2", "b", "a"), edge("3", "a", "c")],
  collections: [{ id: "x", name: "X", count: 2 }],
  positions: {},
  truncated: false,
  trimmed: false,
  totalNodes: 3,
};

describe("edgeWeights", () => {
  it("suma las conexiones entre las mismas dos páginas, en cualquier dirección", () => {
    expect([...edgeWeights(data.edges)]).toEqual([
      ["1", 2],
      ["2", 2],
      ["3", 1],
    ]);
  });
});

describe("weightedWidth", () => {
  it("crece con el peso y tiene tope", () => {
    expect(weightedWidth(1, 1)).toBe(1);
    expect(weightedWidth(1, 3)).toBeCloseTo(2.8);
    expect(weightedWidth(1, 50)).toBe(weightedWidth(1, 6));
  });
});

describe("filterGraph", () => {
  it("sin filtros devuelve los mismos datos", () => {
    expect(filterGraph(data, {})).toBe(data);
  });
  it("deja solo las colecciones elegidas y sus conexiones", () => {
    const filtered = filterGraph(data, { collectionIds: ["x"] });
    expect(filtered.nodes.map((one) => one.id)).toEqual(["a", "b"]);
    expect(filtered.edges.map((one) => one.id)).toEqual(["1", "2"]);
  });
  it("el peso mínimo quita líneas, no páginas", () => {
    const filtered = filterGraph(data, { minWeight: 2 });
    expect(filtered.nodes).toHaveLength(3);
    expect(filtered.edges.map((one) => one.id)).toEqual(["1", "2"]);
  });
});
