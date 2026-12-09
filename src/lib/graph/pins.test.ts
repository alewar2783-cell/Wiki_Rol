import { describe, expect, it } from "vitest";
import { pinnedAfterFailure } from "./pins";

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
