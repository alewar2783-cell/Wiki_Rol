import { beforeEach, describe, expect, test, vi } from "vitest";
import { exportWorldChunk, exportWorldFileUrls, exportWorldPlan } from "./export-world";

type Result = { data?: unknown; count?: number | null; error?: unknown };

const mocks = vi.hoisted(() => ({
  getWorldContext: vi.fn(),
  results: {} as Record<string, Result>,
  calls: [] as { table: string; op: string; args: unknown[] }[],
  signed: vi.fn(),
}));

vi.mock("@/server/queries/worlds", () => ({ getWorldContext: mocks.getWorldContext }));

// Un constructor de consultas falso: cada método se anota y, al esperarlo, devuelve el resultado de la tabla.
function builder(table: string) {
  const b: Record<string, unknown> = {};
  for (const op of ["select", "eq", "is", "in", "order", "range"]) {
    b[op] = (...args: unknown[]) => {
      mocks.calls.push({ table, op, args });
      return b;
    };
  }
  b.then = (resolve: (r: Result) => unknown) =>
    resolve(mocks.results[table] ?? { data: [], count: 0, error: null });
  return b;
}

vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({
    from: (table: string) => builder(table),
    rpc: async (fn: string, args: Record<string, unknown> = {}) => {
      if (fn === "app_schema_version") return { data: "20270101000000", error: null };
      const table = String(args.p_table);
      mocks.calls.push({ table, op: fn, args: [args] });
      if (fn === "export_world_count") {
        const r = mocks.results[table];
        return { data: r?.count ?? 0, error: r?.error ?? null };
      }
      return mocks.results[table] ?? { data: [], error: null };
    },
    storage: { from: () => ({ createSignedUrl: mocks.signed }) },
  }),
}));

const A1 = "11111111-1111-4111-8111-111111111111";
const A2 = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.results = {};
  mocks.calls = [];
  mocks.getWorldContext.mockResolvedValue({ id: "w1", myRole: "gm" });
  mocks.signed.mockImplementation(async (path: string) => ({
    data: { signedUrl: `https://signed/${path}` },
    error: null,
  }));
});

describe("solo el GM", () => {
  beforeEach(() => {
    mocks.getWorldContext.mockResolvedValue({ id: "w1", myRole: "player" });
  });
  test("un player recibe null en las tres", async () => {
    expect(await exportWorldPlan("eldoria")).toBeNull();
    expect(await exportWorldChunk("eldoria", "pages", 0)).toBeNull();
    expect(await exportWorldFileUrls("eldoria", [A1])).toBeNull();
  });
  test("un mundo inexistente recibe null", async () => {
    mocks.getWorldContext.mockResolvedValue(null);
    expect(await exportWorldPlan("x")).toBeNull();
  });
});

describe("exportWorldChunk", () => {
  test.each(["audit_log", "profiles", ""])("la tabla %s fuera de la lista da null", async (t) => {
    expect(await exportWorldChunk("eldoria", t, 0)).toBeNull();
    expect(mocks.calls).toHaveLength(0);
  });

  test.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])("offset %s da null", async (o) => {
    expect(await exportWorldChunk("eldoria", "pages", o)).toBeNull();
  });

  test("descarta filas borradas y quita columnas omit; next null en el último lote", async () => {
    mocks.results.pages = {
      data: [
        { id: "a", deleted_at: null },
        { id: "b", deleted_at: "2026-01-01" },
      ],
      error: null,
    };
    const out = await exportWorldChunk("eldoria", "pages", 0);
    expect(out).toEqual({ rows: [{ id: "a", deleted_at: null }], next: null });
    expect(mocks.calls.find((c) => c.op === "export_world_rows")?.args[0]).toMatchObject({
      p_world_id: "w1",
      p_table: "pages",
      p_offset: 0,
      p_limit: 1000,
    });
  });

  test("un lote lleno devuelve next = offset + 1000", async () => {
    mocks.results.blocks = {
      data: Array.from({ length: 1000 }, (_, i) => ({ id: String(i) })),
      error: null,
    };
    const out = await exportWorldChunk("eldoria", "blocks", 2000);
    expect(out?.rows).toHaveLength(1000);
    expect(out?.next).toBe(3000);
    expect(mocks.calls.find((c) => c.op === "export_world_rows")?.args[0]).toMatchObject({
      p_offset: 2000,
    });
  });

  test("corta el lote por presupuesto de bytes y next avanza sobre lo consumido", async () => {
    const fat = (i: number) => ({ id: String(i), mask: "x".repeat(1_400_000) });
    mocks.results.map_fog = { data: [fat(0), fat(1), fat(2)], error: null };
    const out = await exportWorldChunk("eldoria", "map_fog", 10);
    expect(out?.rows).toHaveLength(2);
    expect(out?.next).toBe(12);
  });

  test("siempre consume al menos una fila aunque sola pase el presupuesto", async () => {
    mocks.results.map_fog = {
      data: [{ id: "a", mask: "x".repeat(3_500_000) }, { id: "b" }],
      error: null,
    };
    const out = await exportWorldChunk("eldoria", "map_fog", 0);
    expect(out?.rows).toHaveLength(1);
    expect(out?.next).toBe(1);
  });

  test("el mundo se filtra por id", async () => {
    mocks.results.worlds = { data: [{ id: "w1" }], error: null };
    await exportWorldChunk("eldoria", "worlds", 0);
    expect(mocks.calls.find((c) => c.op === "export_world_rows")?.args[0]).toMatchObject({
      p_world_id: "w1",
      p_table: "worlds",
    });
  });

  test("un error de la base da null", async () => {
    mocks.results.pages = { data: null, error: { message: "boom" } };
    expect(await exportWorldChunk("eldoria", "pages", 0)).toBeNull();
  });
});

describe("exportWorldPlan", () => {
  test("cuenta tablas y suma los archivos sin papelera", async () => {
    mocks.results.assets = {
      data: [
        { id: A1, storage_path: "w1/a.png", mime: "image/png", size_bytes: 10 },
        { id: A2, storage_path: "w1/b.mp3", mime: "audio/mpeg", size_bytes: 5 },
      ],
      count: 2,
      error: null,
    };
    const plan = await exportWorldPlan("eldoria");
    expect(plan?.worldId).toBe("w1");
    expect(plan?.tables.find((t) => t.name === "assets")?.count).toBe(2);
    expect(plan?.tables.some((t) => t.name === "audit_log")).toBe(false);
    expect(plan?.files).toEqual([
      { id: A1, path: "w1/a.png", mime: "image/png", size: 10 },
      { id: A2, path: "w1/b.mp3", mime: "audio/mpeg", size: 5 },
    ]);
    expect(plan?.totalFileBytes).toBe(15);
  });
});

describe("exportWorldFileUrls", () => {
  test("más de 50 ids o ids inválidos dan null", async () => {
    const many = Array.from({ length: 51 }, () => A1);
    expect(await exportWorldFileUrls("eldoria", many)).toBeNull();
    expect(await exportWorldFileUrls("eldoria", ["no-uuid"])).toBeNull();
  });

  test("solo firma assets del mundo", async () => {
    mocks.results.assets = { data: [{ id: A1, storage_path: "w1/a.png" }], error: null };
    const out = await exportWorldFileUrls("eldoria", [A1, A2]);
    expect(out).toEqual({ [A1]: "https://signed/w1/a.png" });
    expect(mocks.signed).toHaveBeenCalledTimes(1);
    expect(mocks.signed).toHaveBeenCalledWith("w1/a.png", 600);
    expect(mocks.calls.some((c) => c.op === "eq" && c.args[0] === "world_id")).toBe(true);
  });

  test("una lista vacía devuelve un objeto vacío", async () => {
    expect(await exportWorldFileUrls("eldoria", [])).toEqual({});
  });
});
