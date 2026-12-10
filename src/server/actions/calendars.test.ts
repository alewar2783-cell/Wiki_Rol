import { beforeEach, describe, expect, test, vi } from "vitest";
import { exampleCalendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import { deleteCalendar, saveCalendar, setDefaultCalendar } from "./calendars";

const mocks = vi.hoisted(() => ({
  getViewAs: vi.fn(),
  getWorldContext: vi.fn(),
  rpc: vi.fn(),
  deleted: vi.fn(),
  found: vi.fn(),
  filters: [] as string[][],
}));

vi.mock("@/server/queries/view-as", () => ({ getViewAs: mocks.getViewAs }));
vi.mock("@/server/queries/worlds", () => ({ getWorldContext: mocks.getWorldContext }));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({
    rpc: mocks.rpc,
    from: (table: string) => {
      let deleting = false;
      const query = {
        delete: () => {
          deleting = true;
          return query;
        },
        eq: (column: string, value: string) => {
          mocks.filters.push([table, column, value]);
          return query;
        },
        // al borrar, select() cierra la consulta; al buscar, la abre y la cierra maybeSingle()
        select: () => (deleting ? mocks.deleted() : query),
        maybeSingle: () => mocks.found(),
      };
      return query;
    },
  }),
}));

const worldSlug = "eldoria";
const id = "11111111-1111-4111-8111-111111111111";
const input = { worldSlug, id: null, ...exampleCalendar };
const failure = (error: string) => ({ ok: false, error });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.filters.length = 0;
  mocks.getViewAs.mockResolvedValue(null);
  mocks.getWorldContext.mockResolvedValue({ id: "world-id", myRole: "gm" });
  mocks.rpc.mockResolvedValue({ data: id, error: null });
  mocks.deleted.mockResolvedValue({ data: [{ id }], error: null });
  mocks.found.mockResolvedValue({ data: { id }, error: null });
});

describe("saveCalendar", () => {
  test("manda el calendario entero y devuelve su id", async () => {
    expect(await saveCalendar(input)).toEqual({ ok: true, id });
    expect(mocks.rpc).toHaveBeenCalledWith("save_calendar", {
      p_world_id: "world-id",
      p_id: null,
      p_name: exampleCalendar.name,
      p_epoch_day: exampleCalendar.epochDay,
      p_config: exampleCalendar.config,
      p_moons: exampleCalendar.moons,
    });
  });

  test("traduce los errores de la base", async () => {
    for (const [code, error] of [
      ["42501", es.calendar.errors.onlyGm],
      ["23503", es.calendar.errors.inUse],
      ["23514", es.calendar.errors.invalid],
      ["22023", es.calendar.errors.notFound],
      ["XX000", es.calendar.errors.generic],
    ] as const) {
      mocks.rpc.mockResolvedValueOnce({ data: null, error: { code } });
      expect(await saveCalendar(input)).toEqual(failure(error));
    }
  });

  test("si Zod falla no llama a la base", async () => {
    expect(await saveCalendar({ ...input, name: "" })).toEqual(failure(es.calendar.errors.invalid));
    expect(await saveCalendar({ ...input, id: "x" })).toEqual(failure(es.calendar.errors.invalid));
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("un mundo que no existe", async () => {
    mocks.getWorldContext.mockResolvedValue(null);
    expect(await saveCalendar(input)).toEqual(failure(es.calendar.errors.onlyGm));
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe("deleteCalendar", () => {
  test("borra solo dentro del mundo", async () => {
    expect(await deleteCalendar({ worldSlug, id })).toEqual({ ok: true });
    expect(mocks.filters).toEqual([
      ["calendars", "id", id],
      ["calendars", "world_id", "world-id"],
    ]);
  });

  test("uno en uso", async () => {
    mocks.deleted.mockResolvedValue({ data: null, error: { code: "23503" } });
    expect(await deleteCalendar({ worldSlug, id })).toEqual(failure(es.calendar.errors.inUse));
  });

  test("si no borró nada no dice que salió bien", async () => {
    mocks.deleted.mockResolvedValue({ data: [], error: null });
    expect(await deleteCalendar({ worldSlug, id })).toEqual(failure(es.calendar.errors.notFound));
    mocks.getWorldContext.mockResolvedValue({ id: "world-id", myRole: "player" });
    expect(await deleteCalendar({ worldSlug, id })).toEqual(failure(es.calendar.errors.onlyGm));
  });

  test("un id que no es un uuid", async () => {
    expect((await deleteCalendar({ worldSlug, id: "x" })).ok).toBe(false);
    expect(mocks.filters).toEqual([]);
  });
});

describe("setDefaultCalendar", () => {
  test("pide el cambio a la base", async () => {
    expect(await setDefaultCalendar({ worldSlug, id })).toEqual({ ok: true });
    expect(mocks.rpc).toHaveBeenCalledWith("set_default_calendar", { p_id: id });
  });

  test("un calendario que no es de este mundo", async () => {
    mocks.found.mockResolvedValue({ data: null, error: null });
    expect(await setDefaultCalendar({ worldSlug, id })).toEqual(
      failure(es.calendar.errors.notFound),
    );
    expect(mocks.filters).toEqual([
      ["calendars", "id", id],
      ["calendars", "world_id", "world-id"],
    ]);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  test("traduce el error y valida antes", async () => {
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: "42501" } });
    expect(await setDefaultCalendar({ worldSlug, id })).toEqual(failure(es.calendar.errors.onlyGm));
    mocks.rpc.mockClear();
    expect((await setDefaultCalendar({ worldSlug, id: "x" })).ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe("«Ver como…»", () => {
  test("es solo para mirar", async () => {
    mocks.getViewAs.mockResolvedValue({ id: "p", label: "Lyra" });
    for (const result of [
      await saveCalendar(input),
      await deleteCalendar({ worldSlug, id }),
      await setDefaultCalendar({ worldSlug, id }),
    ]) {
      expect(result).toEqual(failure(es.dice.errors.viewAs));
    }
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.filters).toEqual([]);
  });
});
