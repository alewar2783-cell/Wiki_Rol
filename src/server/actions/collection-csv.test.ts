import { beforeEach, describe, expect, test, vi } from "vitest";
import type { PlannedRow } from "@/lib/collections/csv/plan";
import { applyCsvBatch, getCsvImportContext } from "./collection-csv";

const W = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const COL_TEXT = "11111111-1111-4111-8111-111111111111";
const COL_IMG = "22222222-2222-4222-8222-222222222222";
const E1 = "e1e1e1e1-e1e1-4e1e-8e1e-e1e1e1e1e1e1";
const OTHER = "99999999-9999-4999-8999-999999999999";

const mocks = vi.hoisted(() => ({
  getWorldContext: vi.fn(),
  getCollection: vi.fn(),
  getWorldTree: vi.fn(),
  insertEntry: vi.fn(),
  refresh: vi.fn(),
  rpc: vi.fn(),
  collectionRow: { data: null as unknown },
  fromCalls: [] as string[],
}));

vi.mock("@/server/queries/worlds", () => ({ getWorldContext: mocks.getWorldContext }));
vi.mock("@/server/queries/collections", () => ({ getCollection: mocks.getCollection }));
vi.mock("@/server/queries/pages", () => ({ getWorldTree: mocks.getWorldTree }));
vi.mock("@/server/collection-entry", () => ({ insertEntry: mocks.insertEntry }));
vi.mock("next/cache", () => ({ refresh: mocks.refresh }));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({
    from: (table: string) => {
      mocks.fromCalls.push(table);
      const b: Record<string, unknown> = {};
      b.select = () => b;
      b.eq = () => b;
      b.maybeSingle = async () => mocks.collectionRow;
      return b;
    },
    rpc: mocks.rpc,
  }),
}));

const columns = [
  { id: COL_TEXT, type: "text", label: "Lore" },
  { id: COL_IMG, type: "image", label: "Foto" },
];

function row(over: Partial<PlannedRow> = {}): PlannedRow {
  return {
    line: 2,
    title: "Rey",
    entryId: E1,
    cells: [{ columnId: COL_TEXT, type: "text", value: { text: "hola" } }],
    problems: [],
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.fromCalls = [];
  mocks.getWorldContext.mockResolvedValue({ id: W, myRole: "gm" });
  mocks.collectionRow = { data: { world_id: W, root_page_id: "root" } };
  mocks.getCollection.mockResolvedValue({
    id: C,
    rootPageId: "root",
    columns,
    entries: [{ id: E1, title: "Rey" }],
  });
  mocks.getWorldTree.mockResolvedValue([
    { id: "p1", title: "A", children: [{ id: "p2", title: "B", children: [] }] },
  ]);
  mocks.insertEntry.mockResolvedValue({ id: "new1" });
  mocks.rpc.mockResolvedValue({ error: null });
});

describe("getCsvImportContext", () => {
  test("devuelve columnas, entradas y páginas aplanadas", async () => {
    const ctx = await getCsvImportContext("eldoria", C);
    expect(ctx?.columns).toBe(columns);
    expect(ctx?.entries).toEqual([{ id: E1, title: "Rey" }]);
    expect(ctx?.pages).toEqual([
      { id: "p1", title: "A" },
      { id: "p2", title: "B" },
    ]);
  });
  test("no GM -> null", async () => {
    mocks.getWorldContext.mockResolvedValue({ id: W, myRole: "player" });
    expect(await getCsvImportContext("eldoria", C)).toBeNull();
  });
  test("uuid inválido -> null sin tocar la base", async () => {
    expect(await getCsvImportContext("eldoria", "x")).toBeNull();
    expect(mocks.getWorldContext).not.toHaveBeenCalled();
  });
  test("colección de otro mundo -> null", async () => {
    mocks.collectionRow = { data: { world_id: OTHER, root_page_id: "root" } };
    expect(await getCsvImportContext("eldoria", C)).toBeNull();
    expect(mocks.getCollection).not.toHaveBeenCalled();
  });
});

describe("applyCsvBatch", () => {
  test("no GM -> null", async () => {
    mocks.getWorldContext.mockResolvedValue({ id: W, myRole: "player" });
    expect(await applyCsvBatch("eldoria", C, [row()])).toBeNull();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  test("uuid inválido -> null sin tocar la base", async () => {
    expect(await applyCsvBatch("eldoria", "x", [row()])).toBeNull();
    expect(mocks.getWorldContext).not.toHaveBeenCalled();
  });
  test("51 filas -> null", async () => {
    const rows = Array.from({ length: 51 }, (_, i) => row({ line: i + 2 }));
    expect(await applyCsvBatch("eldoria", C, rows)).toBeNull();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  test("actualiza: escribe la celda y cuenta updated, un solo refresh", async () => {
    const res = await applyCsvBatch("eldoria", C, [row(), row({ line: 3 })]);
    expect(res).toEqual({ created: 0, updated: 2, failed: [] });
    expect(mocks.rpc).toHaveBeenCalledWith("set_cell_values", {
      p_property_id: COL_TEXT,
      p_page_ids: [E1],
      p_value: { text: "hola" },
    });
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });
  test("fila nueva: inserta y escribe cada celda", async () => {
    const res = await applyCsvBatch("eldoria", C, [row({ entryId: null, title: "Nuevo" })]);
    expect(res).toEqual({ created: 1, updated: 0, failed: [] });
    expect(mocks.insertEntry).toHaveBeenCalledWith(expect.anything(), {
      worldId: W,
      collectionId: C,
      rootPageId: "root",
      title: "Nuevo",
    });
    expect(mocks.rpc).toHaveBeenCalledWith(
      "set_cell_values",
      expect.objectContaining({ p_page_ids: ["new1"] }),
    );
  });
  test("entryId de otra colección -> failed; las demás siguen", async () => {
    const res = await applyCsvBatch("eldoria", C, [
      row({ line: 2, entryId: OTHER }),
      row({ line: 3 }),
    ]);
    expect(res?.updated).toBe(1);
    expect(res?.failed).toHaveLength(1);
    expect(res?.failed[0]?.line).toBe(2);
  });
  test("tipo que no coincide con la columna -> failed", async () => {
    const res = await applyCsvBatch("eldoria", C, [
      row({ cells: [{ columnId: COL_TEXT, type: "number", value: { number: 1 } }] }),
    ]);
    expect(res?.failed).toHaveLength(1);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  test("columna ajena -> failed", async () => {
    const res = await applyCsvBatch("eldoria", C, [
      row({ cells: [{ columnId: OTHER, type: "text", value: { text: "x" } }] }),
    ]);
    expect(res?.failed).toHaveLength(1);
  });
  test("valor que no pasa parsePropertyValue -> failed", async () => {
    const res = await applyCsvBatch("eldoria", C, [
      row({ cells: [{ columnId: COL_TEXT, type: "text", value: { nope: 1 } }] }),
    ]);
    expect(res?.failed).toHaveLength(1);
  });
  test("imagen -> failed", async () => {
    const res = await applyCsvBatch("eldoria", C, [
      row({ cells: [{ columnId: COL_IMG, type: "image", value: {} }] }),
    ]);
    expect(res?.failed).toHaveLength(1);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  test("error de la rpc -> failed con texto genérico y no frena", async () => {
    mocks.rpc.mockResolvedValueOnce({ error: { code: "XX000", message: "secreto" } });
    const res = await applyCsvBatch("eldoria", C, [row({ line: 2 }), row({ line: 3 })]);
    expect(res?.updated).toBe(1);
    expect(res?.failed).toHaveLength(1);
    expect(res?.failed[0]?.reason).not.toContain("secreto");
  });
  test("error al insertar -> failed y no escribe celdas", async () => {
    mocks.insertEntry.mockResolvedValue({ code: "42501" });
    const res = await applyCsvBatch("eldoria", C, [row({ entryId: null })]);
    expect(res?.created).toBe(0);
    expect(res?.failed).toHaveLength(1);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  test("no toca maps ni map_fog", async () => {
    await applyCsvBatch("eldoria", C, [row()]);
    expect(mocks.fromCalls.filter((t) => t.startsWith("map"))).toEqual([]);
  });
});
