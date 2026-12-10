import { beforeEach, describe, expect, test, vi } from "vitest";
import { exampleCalendar } from "@/engines/calendar";
import { calendarFields, getCalendarFinder, getCalendars } from "./calendars";

const exampleId = "00000000-0000-0000-0000-000000000001";
const brokenId = "00000000-0000-0000-0000-000000000002";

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

describe("getCalendarFinder", () => {
  const valid = { ...exampleCalendar, id: exampleId, isDefault: true, moons: [] };

  test("distingue un calendario borrado de uno que no valida", async () => {
    mocks.rpc.mockResolvedValue({ data: [valid, { id: brokenId, config: 1 }], error: null });
    const find = await getCalendarFinder("w3");
    expect(find(exampleId)?.id).toBe(exampleId);
    expect(find(brokenId)).toBeUndefined();
    expect(find("otro")).toBeNull();
    expect(await getCalendars("w3")).toHaveLength(1);
  });

  test("si la lectura falla ninguno está disponible", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "boom" } });
    expect((await getCalendarFinder("w4"))(exampleId)).toBeUndefined();
  });

  test("lo que reciben la infobox y la tabla", async () => {
    mocks.rpc.mockResolvedValue({ data: [{ id: brokenId }], error: null });
    const find = await getCalendarFinder("w5");
    expect(calendarFields("text", {}, find)).toEqual({ calendar: null });
    expect(calendarFields("date", { calendar_id: brokenId }, find)).toEqual({
      calendar: null,
      calendarError: true,
    });
    expect(calendarFields("date", { calendar_id: "otro" }, find)).toEqual({ calendar: null });
  });
});
