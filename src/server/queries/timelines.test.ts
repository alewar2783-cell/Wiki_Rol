import { beforeEach, describe, expect, test, vi } from "vitest";
import { getTimeline, listTimelines } from "./timelines";

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({ rpc: mocks.rpc }),
}));

const id = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.restoreAllMocks();
  mocks.rpc.mockReset();
});

describe("lectura de líneas de tiempo", () => {
  test("pide con «ver como»", async () => {
    mocks.rpc.mockResolvedValue({ data: [], error: null });
    expect(await listTimelines("w1")).toEqual([]);
    expect(mocks.rpc).toHaveBeenCalledWith("list_timelines", { p_world_id: "w1" });
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    expect(await getTimeline(id, "p1")).toBeNull();
    expect(mocks.rpc).toHaveBeenCalledWith("get_timeline", {
      p_timeline_id: id,
      p_as_participation: "p1",
    });
  });

  test("un error no parece una lista vacía", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "boom" } });
    expect(await listTimelines("w2")).toBeNull();
    expect(await getTimeline(id)).toBeNull();
    expect(log).toHaveBeenCalledTimes(2);
  });

  test("un id que no es un uuid no llega a la base", async () => {
    expect(await getTimeline("x")).toBeNull();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
