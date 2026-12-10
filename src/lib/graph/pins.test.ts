import { describe, expect, it } from "vitest";
import { pinnedAfterFailure, savedPositions } from "./pins";

describe("pinnedAfterFailure", () => {
  it("suelta los nodos del lote que no estaban guardados", () => {
    expect([...pinnedAfterFailure(["a", "b", "c"], ["b"], {})].sort()).toEqual(["a", "c"]);
  });
  it("conserva los que la base ya tenía fijados", () => {
    expect([...pinnedAfterFailure(["a", "b"], ["b"], { b: { x: 1, y: 2 } })].sort()).toEqual([
      "a",
      "b",
    ]);
  });
});

describe("savedPositions", () => {
  it("devuelve solo los nodos con posición guardada, como copias", () => {
    const position = { x: 1, y: 2 };
    const result = savedPositions([{ data: { id: "a" }, position }, { data: { id: "b" } }]);
    expect(result).toEqual([{ nodeId: "a", position: { x: 1, y: 2 } }]);
    expect(result[0]!.position).not.toBe(position);
  });
});
