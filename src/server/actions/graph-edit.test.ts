import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import {
  createManualLink,
  deleteManualLink,
  pinGraphNodes,
  unpinGraphNodes,
  updateManualLink,
} from "./graph-edit";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  revalidatePath: vi.fn(),
  refresh: vi.fn(),
  getWorldContext: vi.fn(),
  getViewAs: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath, refresh: mocks.refresh }));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({ rpc: mocks.rpc }),
}));
vi.mock("@/server/queries/worlds", () => ({ getWorldContext: mocks.getWorldContext }));
vi.mock("@/server/queries/view-as", () => ({ getViewAs: mocks.getViewAs }));

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const WORLD = ID(1);
const A = ID(2);
const B = ID(3);
const errors = es.graph.errors;

const linkInput = {
  source: A,
  target: B,
  label: "aliados",
  color: "gold" as const,
  directed: true,
  visibility: "all" as const,
  visibleTo: [] as string[],
};
const { label, color, directed, visibility, visibleTo } = linkInput;
const editInput = { label, color, directed, visibility, visibleTo };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getWorldContext.mockResolvedValue({ id: WORLD, slug: "mi-mundo", myRole: "gm" });
  mocks.getViewAs.mockResolvedValue(null);
  mocks.rpc.mockResolvedValue({ data: 7, error: null });
});

describe("createManualLink", () => {
  test("crea la conexión y devuelve su id", async () => {
    const r = await createManualLink("mi-mundo", linkInput);
    expect(r).toEqual({ ok: true, id: 7 });
    expect(mocks.rpc).toHaveBeenCalledWith("create_manual_link", {
      p_world_id: WORLD,
      p_source: A,
      p_target: B,
      p_label: "aliados",
      p_color: "gold",
      p_directed: true,
      p_visibility: "all",
      p_visible_to: [],
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/w/mi-mundo/grafo");
  });

  test("un jugador no llega a la base", async () => {
    mocks.getWorldContext.mockResolvedValue({ id: WORLD, slug: "mi-mundo", myRole: "player" });
    expect(await createManualLink("mi-mundo", linkInput)).toEqual({
      ok: false,
      error: errors.notAllowed,
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("con «Ver como…» activo se rechaza", async () => {
    mocks.getViewAs.mockResolvedValue({ id: "x", label: "Ana" });
    expect(await createManualLink("mi-mundo", linkInput)).toEqual({
      ok: false,
      error: errors.viewAs,
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("un mundo que no existe no llega a la base", async () => {
    mocks.getWorldContext.mockResolvedValue(null);
    expect((await createManualLink("nada", linkInput)).ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test.each([
    ["color raro", { ...linkInput, color: "rosa" }],
    ["etiqueta de 61", { ...linkInput, label: "x".repeat(61) }],
    ["visibilidad rara", { ...linkInput, visibility: "todos" }],
    ["id no uuid", { ...linkInput, source: "abc" }],
    [
      "visibleTo con 51",
      { ...linkInput, visibleTo: Array.from({ length: 51 }, (_, i) => ID(i + 10)) },
    ],
  ])("entrada inválida (%s) no llega a la base", async (_n, input) => {
    const r = await createManualLink("mi-mundo", input as never);
    expect(r).toEqual({ ok: false, error: errors.invalid });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("42501 y 22023 se traducen", async () => {
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: "42501" } });
    expect(await createManualLink("mi-mundo", linkInput)).toEqual({
      ok: false,
      error: errors.notAllowed,
    });
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: "22023" } });
    expect(await createManualLink("mi-mundo", linkInput)).toEqual({
      ok: false,
      error: errors.invalid,
    });
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: "XX000" } });
    expect(await createManualLink("mi-mundo", linkInput)).toEqual({
      ok: false,
      error: errors.generic,
    });
  });
});

describe("updateManualLink", () => {
  test("edita con swap", async () => {
    const r = await updateManualLink("mi-mundo", 5, { ...editInput, swap: true });
    expect(r).toEqual({ ok: true });
    expect(mocks.rpc).toHaveBeenCalledWith("update_manual_link", {
      p_link_id: 5,
      p_label: "aliados",
      p_color: "gold",
      p_directed: true,
      p_visibility: "all",
      p_visible_to: [],
      p_swap: true,
    });
  });

  test("jugador no llega a la base; id inválido tampoco", async () => {
    expect((await updateManualLink("mi-mundo", 0, editInput)).ok).toBe(false);
    expect((await updateManualLink("mi-mundo", 1.5, editInput)).ok).toBe(false);
    mocks.getWorldContext.mockResolvedValue({ id: WORLD, slug: "mi-mundo", myRole: "player" });
    expect(await updateManualLink("mi-mundo", 5, editInput)).toEqual({
      ok: false,
      error: errors.notAllowed,
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("color inválido no llega a la base", async () => {
    const r = await updateManualLink("mi-mundo", 5, { ...editInput, color: "rosa" as never });
    expect(r.ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe("deleteManualLink", () => {
  test("borra", async () => {
    expect(await deleteManualLink("mi-mundo", 5)).toEqual({ ok: true });
    expect(mocks.rpc).toHaveBeenCalledWith("delete_manual_link", { p_link_id: 5 });
  });

  test("jugador no llega a la base; 42501 se traduce", async () => {
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: "42501" } });
    expect(await deleteManualLink("mi-mundo", 5)).toEqual({ ok: false, error: errors.notAllowed });
    mocks.rpc.mockClear();
    mocks.getWorldContext.mockResolvedValue({ id: WORLD, slug: "mi-mundo", myRole: "player" });
    expect((await deleteManualLink("mi-mundo", 5)).ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe("pinGraphNodes", () => {
  const first = { id: A, x: 10, y: -20.5 };
  const nodes = [first, { id: B, x: 0, y: 100000 }];

  test("fija y no compara el conteo con el tamaño del lote", async () => {
    mocks.rpc.mockResolvedValue({ data: 1, error: null });
    expect(await pinGraphNodes("mi-mundo", [...nodes, first])).toEqual({ ok: true });
    expect(mocks.rpc).toHaveBeenCalledWith("pin_graph_nodes", {
      p_world_id: WORLD,
      p_nodes: [...nodes, first],
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/w/mi-mundo/grafo");
  });

  test.each([
    ["x NaN", [{ id: A, x: Number.NaN, y: 0 }]],
    ["x > 100000", [{ id: A, x: 100001, y: 0 }]],
    ["y < -100000", [{ id: A, x: 0, y: -100001 }]],
    ["x infinito", [{ id: A, x: Infinity, y: 0 }]],
    ["lote de 501", Array.from({ length: 501 }, () => ({ id: A, x: 0, y: 0 }))],
    ["id no uuid", [{ id: "a", x: 0, y: 0 }]],
  ])("entrada inválida (%s) no llega a la base", async (_n, input) => {
    expect(await pinGraphNodes("mi-mundo", input)).toEqual({ ok: false, error: errors.invalid });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("lote de 500 pasa; jugador no llega a la base", async () => {
    expect(
      (
        await pinGraphNodes(
          "mi-mundo",
          Array.from({ length: 500 }, () => ({ id: A, x: 0, y: 0 })),
        )
      ).ok,
    ).toBe(true);
    mocks.rpc.mockClear();
    mocks.getWorldContext.mockResolvedValue({ id: WORLD, slug: "mi-mundo", myRole: "player" });
    expect((await pinGraphNodes("mi-mundo", nodes)).ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("22023 se traduce", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "22023" } });
    expect(await pinGraphNodes("mi-mundo", nodes)).toEqual({ ok: false, error: errors.invalid });
  });
});

describe("unpinGraphNodes", () => {
  test("null suelta todo", async () => {
    mocks.rpc.mockResolvedValue({ data: 3, error: null });
    expect(await unpinGraphNodes("mi-mundo", null)).toEqual({ ok: true });
    expect(mocks.rpc).toHaveBeenCalledWith("unpin_graph_nodes", {
      p_world_id: WORLD,
    });
  });

  test("lista de ids; inválida o de jugador no llega a la base", async () => {
    expect((await unpinGraphNodes("mi-mundo", [A, B])).ok).toBe(true);
    mocks.rpc.mockClear();
    expect((await unpinGraphNodes("mi-mundo", ["x"])).ok).toBe(false);
    mocks.getWorldContext.mockResolvedValue({ id: WORLD, slug: "mi-mundo", myRole: "player" });
    expect((await unpinGraphNodes("mi-mundo", null)).ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
