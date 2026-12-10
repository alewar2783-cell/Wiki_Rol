import { describe, expect, test, vi } from "vitest";
import { exampleCalendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import { getRequestReview } from "./requests";

const calendarId = "00000000-0000-0000-0000-000000000001";
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({ rpc: mocks.rpc, from: mocks.from }),
}));

const property = (id: string, value: unknown) => ({
  id,
  label: id,
  value,
  known: false,
  revealable: true,
});

describe("getRequestReview", () => {
  test("si no se leen las propiedades, la fecha figura como no disponible", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.rpc.mockResolvedValue({
      data: {
        request: {},
        properties: [property("nace", { day: 41, precision: "day" })],
      },
      error: null,
    });
    const failed = { data: null, error: { code: "XX000", message: "boom" } };
    mocks.from.mockReturnValue({ select: () => ({ in: async () => failed }) });

    const result = await getRequestReview("r2");
    expect(result?.properties[0]?.value).toBe(es.calendar.date.unavailable);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  test("una fecha llega como texto y no como null", async () => {
    const calendar = { ...exampleCalendar, id: calendarId, isDefault: true, moons: [] };
    const review = {
      request: {},
      blocks: [],
      properties: [
        property("nace", { day: 41, precision: "day" }),
        property("vacia", { day: null, precision: "year" }),
        property("texto", { text: "hola" }),
      ],
    };
    mocks.rpc.mockImplementation(async (name: string) => ({
      data: name === "get_calendars" ? [calendar] : review,
      error: null,
    }));
    const rows = ["nace", "vacia"].map((id) => ({
      id,
      world_id: "w1",
      type: "date",
      config: { calendar_id: calendarId },
    }));
    mocks.from.mockReturnValue({ select: () => ({ in: async () => ({ data: rows }) }) });

    const result = await getRequestReview("r1");
    expect(result?.properties.map((one) => one.value)).toEqual([
      "12 de Brumal de 1 E.H.",
      null,
      "hola",
    ]);
  });
});
