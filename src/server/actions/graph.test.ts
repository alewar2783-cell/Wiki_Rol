import { beforeEach, describe, expect, test, vi } from "vitest";
import { loadLocalGraph } from "./graph";

const mocks = vi.hoisted(() => ({
  getViewAs: vi.fn(),
  getWorldContext: vi.fn(),
  getGraph: vi.fn(),
}));

vi.mock("@/server/queries/view-as", () => ({ getViewAs: mocks.getViewAs }));
vi.mock("@/server/queries/worlds", () => ({ getWorldContext: mocks.getWorldContext }));
vi.mock("@/server/queries/graph", () => ({ getGraph: mocks.getGraph }));

const pageId = "33333333-3333-4333-8333-333333333333";
const graph = {
  nodes: [],
  edges: [],
  collections: [],
  truncated: false,
  trimmed: false,
  totalNodes: 0,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getViewAs.mockResolvedValue(null);
  mocks.getWorldContext.mockResolvedValue({ id: "w1", myRole: "player" });
  mocks.getGraph.mockResolvedValue(graph);
});

describe("loadLocalGraph", () => {
  test("pide el grafo local con el centro y los saltos", async () => {
    expect(await loadLocalGraph("eldoria", pageId, 2)).toBe(graph);
    expect(mocks.getGraph).toHaveBeenCalledWith(
      "w1",
      { collectionIds: [], focus: pageId, hops: 2, orphans: false },
      null,
    );
  });

  test("un id que no es uuid devuelve null sin tocar la base", async () => {
    expect(await loadLocalGraph("eldoria", "no-es-uuid", 1)).toBeNull();
    expect(mocks.getWorldContext).not.toHaveBeenCalled();
    expect(mocks.getGraph).not.toHaveBeenCalled();
  });

  test("un mundo que no existe (o no es del usuario) devuelve null", async () => {
    mocks.getWorldContext.mockResolvedValue(null);
    expect(await loadLocalGraph("otro", pageId, 1)).toBeNull();
    expect(mocks.getGraph).not.toHaveBeenCalled();
  });

  test.each([
    [0, 1],
    [-5, 1],
    [1, 1],
    [3, 3],
    [4, 3],
    [99, 3],
    [2.9, 2],
    [Number.NaN, 1],
    [Number.POSITIVE_INFINITY, 3],
    [Number.NEGATIVE_INFINITY, 1],
  ])("los saltos %s se recortan a %s", async (input, expected) => {
    await loadLocalGraph("eldoria", pageId, input);
    expect(mocks.getGraph.mock.calls[0]?.[1].hops).toBe(expected);
  });

  test("pasa «Ver como…» del GM a la consulta", async () => {
    mocks.getViewAs.mockResolvedValue({ id: "p1", label: "Ana" });
    await loadLocalGraph("eldoria", pageId, 1);
    expect(mocks.getGraph.mock.calls[0]?.[2]).toBe("p1");
  });

  test("si la consulta falla devuelve lo mismo que ella (null)", async () => {
    mocks.getGraph.mockResolvedValue(null);
    expect(await loadLocalGraph("eldoria", pageId, 1)).toBeNull();
  });
});
