import { beforeEach, describe, expect, test, vi } from "vitest";
import { getCalendars } from "./calendars";

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({ rpc: mocks.rpc }),
}));

beforeEach(() => {
  vi.restoreAllMocks();
  mocks.rpc.mockReset();
});

describe("getCalendars", () => {
  test("sin calendarios devuelve una lista vacía", async () => {
    mocks.rpc.mockResolvedValue({ data: [], error: null });
    expect(await getCalendars("w1")).toEqual([]);
    expect(mocks.rpc).toHaveBeenCalledWith("get_calendars", { p_world_id: "w1" });
  });

  test("si la lectura falla devuelve null y lo registra", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "boom" } });
    expect(await getCalendars("w2", "p1")).toBeNull();
    expect(log).toHaveBeenCalled();
  });
});
