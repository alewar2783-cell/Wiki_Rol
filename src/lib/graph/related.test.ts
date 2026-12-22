import { expect, test } from "vitest";
import { relatedPages } from "./related";
import type { GraphData, GraphEdge, GraphNode } from "./types";

const node = (id: string, degree: number): GraphNode => ({
  id,
  title: id,
  icon: null,
  kind: "page",
  collectionId: null,
  degree,
});
const edge = (source: string, target: string): GraphEdge => ({
  id: source + target,
  kind: "mention",
  source,
  target,
  label: null,
  color: null,
  directed: true,
  manage: null,
});
const data: GraphData = {
  nodes: [node("yo", 3), node("faro", 1), node("puerto", 2), node("lejos", 1), node("torre", 1)],
  edges: [edge("yo", "faro"), edge("yo", "puerto"), edge("torre", "yo"), edge("puerto", "lejos")],
  collections: [],
  positions: {},
  truncated: false,
  trimmed: false,
  totalNodes: 5,
};

test("solo las vecinas directas, en los dos sentidos y sin las que ya están en otra lista", () => {
  expect(relatedPages(data, "yo").map((one) => one.id)).toEqual(["puerto", "faro", "torre"]);
  expect(relatedPages(data, "yo", new Set(["torre"])).map((one) => one.id)).toEqual([
    "puerto",
    "faro",
  ]);
  expect(relatedPages(null, "yo")).toEqual([]);
});
