import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import { addColumn } from "./collections";

const calendarId = "00000000-0000-0000-0000-000000000001";
const mocks = vi.hoisted(() => ({ insert: vi.fn(), calendar: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({
    from: () => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        order: () => chain,
        limit: async () => ({ data: [] }),
        maybeSingle: async () => ({ data: mocks.calendar() }),
        insert: mocks.insert,
        then: (resolve: (value: unknown) => void) => resolve({ data: [] }),
      };
      return chain;
    },
  }),
}));

const input = { worldId: "w1", collectionId: "c1", label: "Nace", type: "date" };

beforeEach(() => {
  mocks.insert.mockReset().mockResolvedValue({ error: null });
  mocks.calendar.mockReset().mockReturnValue({ id: calendarId });
});

describe("addColumn de fecha", () => {
  test("guarda el calendario elegido", async () => {
    expect(await addColumn({ ...input, calendarId })).toEqual({ error: null });
    expect(mocks.insert).toHaveBeenCalledWith(
      expect.objectContaining({ type: "date", config: { calendar_id: calendarId } }),
    );
  });

  test("sin un calendario del mundo no crea nada", async () => {
    mocks.calendar.mockReturnValue(null);
    const notFound = { error: es.calendar.errors.notFound };
    expect(await addColumn({ ...input, calendarId })).toEqual(notFound);
    expect(await addColumn(input)).toEqual(notFound);
    expect(mocks.insert).not.toHaveBeenCalled();
  });
});
