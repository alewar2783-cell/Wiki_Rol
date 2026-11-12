import { beforeEach, describe, expect, test, vi } from "vitest";
import { getEditedSources } from "./edited-assets";

const mocks = vi.hoisted(() => ({
  rows: [] as unknown[],
  calls: [] as string[][],
}));

// Un cliente de mentira: la cadena termina en las filas configuradas
function chain() {
  const proxy: Record<string, unknown> = {};
  for (const name of ["select", "in"]) {
    proxy[name] = (...args: unknown[]) => {
      mocks.calls.push([name, ...args.map(String)]);
      return proxy;
    };
  }
  proxy.then = (resolve: (value: unknown) => void) => resolve({ data: mocks.rows });
  return proxy;
}

vi.mock("server-only", () => ({}));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({
    from: (table: string) => {
      mocks.calls.push(["from", table]);
      return chain();
    },
  }),
}));

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const SRC = "00000000-0000-4000-8000-0000000000f0";

beforeEach(() => {
  mocks.rows = [];
  mocks.calls = [];
});

describe("getEditedSources", () => {
  test("devuelve la original de cada imagen que es resultado de una edición", async () => {
    mocks.rows = [{ asset_id: A, source_asset_id: SRC }];
    expect(await getEditedSources([A, B])).toEqual({ [A]: SRC });
    expect(mocks.calls).toContainEqual(["from", "image_edits"]);
    expect(mocks.calls).toContainEqual(["select", "asset_id, source_asset_id"]);
    expect(mocks.calls).toContainEqual(["in", "asset_id", `${A},${B}`]);
  });

  test("sin ediciones visibles (un jugador no ve la tabla) es un objeto vacío", async () => {
    expect(await getEditedSources([A])).toEqual({});
  });

  test("sin ids, o con ids que no son UUID, no consulta nada", async () => {
    expect(await getEditedSources([])).toEqual({});
    expect(await getEditedSources(["no-es-uuid"])).toEqual({});
    expect(mocks.calls).toEqual([]);
  });

  test("repetidos se consultan una sola vez", async () => {
    await getEditedSources([A, A]);
    expect(mocks.calls).toContainEqual(["in", "asset_id", A]);
  });
});
