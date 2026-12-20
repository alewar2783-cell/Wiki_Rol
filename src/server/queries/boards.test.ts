import { beforeEach, describe, expect, test, vi } from "vitest";
import { getPageLinks } from "./anchors";
import { getBoard, listTrashedBoards } from "./boards";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Map() }));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({ rpc: mocks.rpc, from: mocks.from }),
}));

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const board = {
  board: { id: ID(2), kind: "canvas", name: "Intriga", template: "blank" },
  nodes: [
    {
      id: ID(3),
      x: 1,
      y: 2,
      note: null,
      card: { type: "page", id: ID(4), title: "Aldric", icon: null, pageKind: "page" },
    },
    { id: ID(5), x: 0, y: 0, note: "Ojo", card: null },
  ],
  edges: [
    {
      id: ID(6),
      source: ID(3),
      target: ID(5),
      label: "",
      color: "gold",
      directed: false,
      type: null,
      bothWays: false,
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.rpc.mockResolvedValue({ data: board, error: null });
});

describe("getBoard", () => {
  test("devuelve el tablero y solo manda «Ver como» si hay", async () => {
    expect(await getBoard(ID(1), ID(2))).toEqual(board);
    expect(mocks.rpc).toHaveBeenCalledWith("get_board", { p_world_id: ID(1), p_board_id: ID(2) });
  });

  test("oculto o inexistente (null) y un id mal formado dan lo mismo", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    expect(await getBoard(ID(1), ID(2))).toBeNull();
    expect(await getBoard(ID(1), "cualquier-cosa")).toBeNull();
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });
});

test("getPageLinks rechaza una respuesta con forma desconocida", async () => {
  mocks.rpc.mockResolvedValue({ data: [{ reason: "otro" }], error: null });
  expect(await getPageLinks(ID(1), ID(2))).toBeNull();
});

test("con «Ver como…» no hay papelera y no se consulta", async () => {
  expect(await listTrashedBoards(ID(1), ID(2))).toEqual([]);
  expect(mocks.from).not.toHaveBeenCalled();
});
