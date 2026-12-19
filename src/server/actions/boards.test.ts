import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import { moveAnchor, removeAnchor } from "./anchors";
import {
  connect,
  createBoard,
  deleteBoard,
  moveNodes,
  place,
  removeNodes,
  trashBoard,
  updateEdge,
} from "./boards";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  getWorldContext: vi.fn(),
  getViewAs: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), refresh: vi.fn() }));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({ from: mocks.from, rpc: mocks.rpc }),
}));
vi.mock("@/server/queries/worlds", () => ({ getWorldContext: mocks.getWorldContext }));
vi.mock("@/server/queries/view-as", () => ({ getViewAs: mocks.getViewAs }));

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const WORLD = ID(1);
const errors = es.boards.errors;

type Call = [method: string, ...args: unknown[]];
type Answer = { data: unknown; error: { code?: string } | null };

/** Cada `from()` consume una respuesta y anota la cadena de llamadas. */
let calls: { table: string; chain: Call[] }[] = [];
function answers(...list: Answer[]) {
  mocks.from.mockImplementation((table: string) => {
    const chain: Call[] = [];
    calls.push({ table, chain });
    const answer = list.shift() ?? { data: [{ id: ID(9) }], error: null };
    const query: unknown = new Proxy(
      {},
      {
        get: (_, method: string) =>
          method === "then"
            ? (resolve: (a: Answer) => void) => resolve(answer)
            : (...args: unknown[]) => {
                chain.push([method, ...args]);
                return query;
              },
      },
    );
    return query;
  });
}

const argOf = (i: number, method: string) => calls[i]?.chain.find((c) => c[0] === method)?.[1];

beforeEach(() => {
  vi.clearAllMocks();
  calls = [];
  answers();
  mocks.getWorldContext.mockResolvedValue({ id: WORLD, slug: "mi-mundo", myRole: "gm" });
  mocks.getViewAs.mockResolvedValue(null);
});

describe("quién puede escribir", () => {
  const all = () => [
    createBoard("mi-mundo", { kind: "canvas", name: "Intriga" }),
    trashBoard("mi-mundo", ID(2)),
    deleteBoard("mi-mundo", ID(2)),
    place("mi-mundo", { type: "page", pageId: ID(2) }, { type: "page", id: ID(3) }),
    moveNodes("mi-mundo", ID(2), [{ id: ID(3), x: 0, y: 0 }]),
    removeNodes("mi-mundo", [ID(3)]),
    connect("mi-mundo", ID(2), { from: ID(3), to: ID(4) }),
    updateEdge("mi-mundo", ID(2), { label: "x" }),
    removeAnchor("mi-mundo", ID(2)),
    moveAnchor("mi-mundo", ID(2), null),
  ];

  test.each([
    ["un jugador", "player", null, errors.notAllowed],
    ["el GM con «Ver como…»", "gm", { id: "x", label: "Ana" }, errors.viewAs],
  ])("%s no llega a la base", async (_, myRole, viewAs, error) => {
    mocks.getWorldContext.mockResolvedValue({ id: WORLD, slug: "mi-mundo", myRole });
    mocks.getViewAs.mockResolvedValue(viewAs);
    for (const result of await Promise.all(all())) {
      expect(result).toEqual({ ok: false, error });
    }
    expect(mocks.from).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe("tableros", () => {
  test("crea en el mundo del GM, sin plantilla por defecto y sin elegir visibilidad", async () => {
    const r = await createBoard("mi-mundo", { kind: "canvas", name: "  Intriga " });
    expect(r).toEqual({ ok: true, id: undefined });
    expect(argOf(0, "insert")).toEqual({
      world_id: WORLD,
      kind: "canvas",
      name: "Intriga",
      template: "blank",
    });
  });

  test("un lienzo con plantilla es inválido", async () => {
    const r = await createBoard("mi-mundo", { kind: "canvas", name: "x", template: "family" });
    expect(r).toEqual({ ok: false, error: errors.invalid });
    expect(mocks.from).not.toHaveBeenCalled();
  });

  test("0 filas (inexistente o de otro mundo) no es éxito", async () => {
    answers({ data: [], error: null });
    expect(await trashBoard("mi-mundo", ID(2))).toEqual({ ok: false, error: errors.notFound });
    expect(calls[0]?.chain).toContainEqual(["eq", "world_id", WORLD]);
  });
});

describe("place", () => {
  test("ancla al final de la página", async () => {
    answers({ data: [{ position: "a0" }], error: null }, { data: { id: ID(9) }, error: null });
    const r = await place("mi-mundo", { type: "page", pageId: ID(2) }, { type: "map", id: ID(3) });
    expect(r).toEqual({ ok: true, id: ID(9) });
    expect(argOf(1, "insert")).toEqual({
      world_id: WORLD,
      container_page_id: ID(2),
      position: "a1",
      target_map_id: ID(3),
    });
  });

  test("pone una nota en un tablero con la visibilidad pedida", async () => {
    answers({ data: { id: ID(9) }, error: null });
    await place(
      "mi-mundo",
      { type: "board", boardId: ID(2), x: 1, y: 2 },
      { type: "note", text: "Ojo" },
      { visibility: "all" },
    );
    expect(argOf(0, "insert")).toEqual({
      world_id: WORLD,
      board_id: ID(2),
      x: 1,
      y: 2,
      note: "Ojo",
      visibility: "all",
      visible_to: [],
    });
  });

  test("si la tarjeta ya estaba, devuelve la que había", async () => {
    answers({ data: null, error: { code: "23505" } }, { data: { id: ID(8) }, error: null });
    const r = await place(
      "mi-mundo",
      { type: "board", boardId: ID(2), x: 0, y: 0 },
      { type: "page", id: ID(3) },
    );
    expect(r).toEqual({ ok: true, id: ID(8) });
  });

  test("una nota no se ancla a una página", async () => {
    const r = await place(
      "mi-mundo",
      { type: "page", pageId: ID(2) },
      { type: "note", text: "Ojo" },
    );
    expect(r).toEqual({ ok: false, error: errors.invalid });
    expect(mocks.from).not.toHaveBeenCalled();
  });

  test.each([
    ["22023", errors.invalid],
    ["54000", errors.limit],
    ["42501", errors.notAllowed],
    ["XX000", errors.generic],
  ])("traduce el error %s de la base", async (code, error) => {
    answers({ data: null, error: { code } });
    const r = await place(
      "mi-mundo",
      { type: "board", boardId: ID(2), x: 0, y: 0 },
      { type: "page", id: ID(3) },
    );
    expect(r).toEqual({ ok: false, error });
  });
});

describe("tarjetas, conexiones y anclas", () => {
  test("mover: si la base movió menos de lo pedido, avisa", async () => {
    answers({ data: { id: ID(2) }, error: null });
    mocks.rpc.mockResolvedValue({ data: 1, error: null });
    const nodes = [
      { id: ID(3), x: 0, y: 0 },
      { id: ID(4), x: 0, y: 0 },
    ];
    expect(await moveNodes("mi-mundo", ID(2), nodes)).toEqual({
      ok: false,
      error: errors.notFound,
    });
  });

  test("mover rechaza coordenadas que no son números finitos", async () => {
    const r = await moveNodes("mi-mundo", ID(2), [{ id: ID(3), x: Number.NaN, y: 0 }]);
    expect(r).toEqual({ ok: false, error: errors.invalid });
  });

  test("no se conecta una tarjeta consigo misma", async () => {
    const r = await connect("mi-mundo", ID(2), { from: ID(3), to: ID(3) });
    expect(r).toEqual({ ok: false, error: errors.invalid });
  });

  test("invertir una conexión cambia las puntas sin tocar lo demás", async () => {
    answers({ data: { from_node_id: ID(3), to_node_id: ID(4) }, error: null });
    await updateEdge("mi-mundo", ID(2), { swap: true });
    expect(argOf(1, "update")).toEqual({ from_node_id: ID(4), to_node_id: ID(3) });
  });

  test("reordenar un ancla la deja entre sus vecinas", async () => {
    answers(
      { data: { container_page_id: ID(2) }, error: null },
      {
        data: [
          { id: ID(3), position: "a0" },
          { id: ID(4), position: "a1" },
          { id: ID(5), position: "a2" },
        ],
        error: null,
      },
    );
    expect(await moveAnchor("mi-mundo", ID(5), ID(4))).toMatchObject({ ok: true });
    const { position } = argOf(2, "update") as { position: string };
    expect(position > "a0" && position < "a1").toBe(true);
  });
});
