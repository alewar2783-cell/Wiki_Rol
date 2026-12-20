import { describe, expect, it } from "vitest";
import type { PageScope, PlaythroughScope } from "@/lib/scope/playthrough-scope";
import { filterGraphByScope } from "./scope";
import type { GraphData, GraphEdge, GraphNode } from "./types";

const scope: PlaythroughScope = { playthroughId: "p1", campaignId: "c1" };
const node = (id: string, degree = 0): GraphNode => ({
  id,
  title: id,
  icon: null,
  kind: "page",
  collectionId: null,
  degree,
});
const edge = (id: string, source: string, target: string): GraphEdge => ({
  id,
  kind: "mention",
  source,
  target,
  label: null,
  color: null,
  directed: true,
  manage: null,
});

describe("filterGraphByScope", () => {
  it("quita los nodos de otras partidas, sus conexiones y recalcula el grado", () => {
    const scopes = new Map<string, PageScope>([
      ["otra", { campaignId: null, playthroughId: "p2" }],
    ]);
    const data: GraphData = {
      nodes: [node("a", 2), node("b", 1), node("otra", 2)],
      edges: [edge("1", "a", "b"), edge("2", "a", "otra")],
      collections: [],
      positions: { a: { x: 1, y: 1 }, otra: { x: 2, y: 2 } },
      truncated: false,
      trimmed: false,
      totalNodes: 3,
    };
    const out = filterGraphByScope(data, scope, scopes);
    expect(out.nodes.map((n) => [n.id, n.degree])).toEqual([
      ["a", 1],
      ["b", 1],
    ]);
    expect(out.edges.map((e) => e.id)).toEqual(["1"]);
    expect(Object.keys(out.positions)).toEqual(["a"]);
  });
});
