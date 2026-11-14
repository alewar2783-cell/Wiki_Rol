import { beforeEach, describe, expect, test, vi } from "vitest";
import { getGraph } from "./graph";

const mocks = vi.hoisted(() => ({
  rpc: { data: null as unknown, error: null as unknown },
  calls: [] as { name: string; args: Record<string, unknown> }[],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({
    rpc: async (name: string, args: Record<string, unknown>) => {
      mocks.calls.push({ name, args });
      return mocks.rpc;
    },
  }),
}));

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const WORLD = ID(1);
const PAGE = ID(2);
const COLLECTION = ID(3);
const PARTICIPATION = ID(4);

const validRaw = {
  nodes: [{ id: PAGE, title: "Eldoria", icon: null, kind: "page", collection_id: null, degree: 0 }],
  edges: [],
  collections: [],
  truncated: false,
  trimmed: false,
  total_nodes: 1,
};

const baseParams = { collectionIds: [], focus: null, hops: 1 as const, orphans: false };

beforeEach(() => {
  mocks.calls = [];
  mocks.rpc = { data: validRaw, error: null };
});

describe("getGraph", () => {
  test("con foco y saltos manda el centro y los saltos a la RPC", async () => {
    await getGraph(WORLD, { ...baseParams, focus: PAGE, hops: 2 });
    expect(mocks.calls).toHaveLength(1);
    expect(mocks.calls[0]?.name).toBe("get_graph");
    expect(mocks.calls[0]?.args).toMatchObject({
      p_world_id: WORLD,
      p_center_page_id: PAGE,
      p_hops: 2,
    });
  });

  test("sin foco ni colecciones no manda centro ni filtro", async () => {
    await getGraph(WORLD, baseParams);
    const args = mocks.calls[0]?.args ?? {};
    expect(args.p_center_page_id).toBeUndefined();
    expect(args.p_collection_ids).toBeUndefined();
    expect(args.p_include_orphans).toBe(false);
  });

  test("con colecciones y huérfanas las manda", async () => {
    await getGraph(WORLD, { ...baseParams, collectionIds: [COLLECTION], orphans: true });
    expect(mocks.calls[0]?.args).toMatchObject({
      p_collection_ids: [COLLECTION],
      p_include_orphans: true,
    });
  });

  test("sin viewAs no manda p_as_participation", async () => {
    await getGraph(WORLD, baseParams);
    expect(mocks.calls[0]?.args).not.toHaveProperty("p_as_participation");
  });

  test("con viewAs manda p_as_participation", async () => {
    await getGraph(WORLD, baseParams, PARTICIPATION);
    expect(mocks.calls[0]?.args).toMatchObject({ p_as_participation: PARTICIPATION });
  });

  test("devuelve los datos ya convertidos a camelCase", async () => {
    const data = await getGraph(WORLD, baseParams);
    expect(data?.nodes[0]).toMatchObject({ id: PAGE, title: "Eldoria", collectionId: null });
    expect(data?.totalNodes).toBe(1);
  });

  test("una respuesta con forma inválida da null", async () => {
    mocks.rpc = { data: { nope: true }, error: null };
    expect(await getGraph(WORLD, baseParams)).toBeNull();
  });

  test("un error de la RPC da null", async () => {
    mocks.rpc = { data: null, error: { message: "boom" } };
    expect(await getGraph(WORLD, baseParams)).toBeNull();
  });
});
