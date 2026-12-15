import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import {
  deleteEvent,
  deleteLane,
  copyEvent,
  deleteTimeline,
  loadEventEditor,
  makeEventCommon,
  moveLane,
  moveTimeline,
  saveEvent,
  saveEventInPlaythroughs,
  saveLane,
  saveTimeline,
  setCampaignStart,
  setEventsVisibility,
  setPlaythroughToday,
} from "./timelines";

type Call = {
  table: string;
  op: "select" | "insert" | "update" | "delete";
  payload?: unknown;
  filters: [string, unknown][];
  single: boolean;
};

const mocks = vi.hoisted(() => ({
  getViewAs: vi.fn(),
  getWorldContext: vi.fn(),
  run: vi.fn(),
  rpc: vi.fn(),
  getTimeline: vi.fn(),
  listTimelines: vi.fn(),
  getCalendars: vi.fn(),
}));
const calls: Call[] = [];
const rpcs: [string, unknown][] = [];

vi.mock("@/server/queries/timelines", () => ({
  listTimelines: mocks.listTimelines,
  getTimeline: mocks.getTimeline,
}));
vi.mock("@/server/queries/calendars", () => ({ getCalendars: mocks.getCalendars }));
vi.mock("@/server/queries/expansions", () => ({ getExpansions: async () => [] }));
vi.mock("@/server/queries/pages", () => ({ getAudienceOptions: async () => "grupos" }));

vi.mock("@/server/queries/view-as", () => ({ getViewAs: mocks.getViewAs }));
vi.mock("@/server/queries/worlds", () => ({ getWorldContext: mocks.getWorldContext }));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({
    rpc: (name: string, args: unknown) => {
      rpcs.push([name, args]);
      return Promise.resolve(mocks.rpc(name, args));
    },
    from: (table: string) => {
      const call: Call = { table, op: "select", filters: [], single: false };
      const write = (op: Call["op"], payload?: unknown) => {
        call.op = op;
        call.payload = payload;
        return query;
      };
      const filter = (column: string, value: unknown) => {
        call.filters.push([column, value]);
        return query;
      };
      const query = {
        select: () => query,
        order: () => query,
        insert: (payload: unknown) => write("insert", payload),
        update: (payload: unknown) => write("update", payload),
        delete: () => write("delete"),
        eq: filter,
        in: filter,
        maybeSingle: () => {
          call.single = true;
          return query;
        },
        then: (resolve: (value: unknown) => unknown) => {
          calls.push(call);
          return Promise.resolve(mocks.run(call)).then(resolve);
        },
      };
      return query;
    },
  }),
}));

const worldSlug = "eldoria";
const id = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const third = "33333333-3333-4333-8333-333333333333";
const failure = (error: string) => ({ ok: false, error });
const errors = es.timeline.errors;

const line = {
  worldSlug,
  id: null,
  calendarId: other,
  name: "Historia",
  description: "",
  visibility: "all" as const,
  visibleTo: [],
};
const lane = { worldSlug, id: null, timelineId: other, name: "Norte", color: "azul" as const };
const event = {
  worldSlug,
  id: null,
  timelineId: other,
  laneId: null,
  title: "Fundación",
  summary: "",
  pageId: null,
  startDay: 10,
  endDay: null,
  precision: "day" as const,
  expansionId: null,
  visibility: "gm" as const,
  visibleTo: [],
};

/** Todo existe y toda escritura cambia una fila. */
const found = (call: Call) => {
  if (call.single) return { data: { id }, error: null };
  const wanted = call.filters.find(([column]) => column === "id")?.[1];
  const ids = Array.isArray(wanted) ? wanted : [id];
  return { data: ids.map((one) => ({ id: one })), error: null };
};
const writes = () => calls.filter((call) => call.op !== "select");

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  rpcs.length = 0;
  mocks.rpc.mockReturnValue({ data: null, error: null });
  mocks.getViewAs.mockResolvedValue(null);
  mocks.getWorldContext.mockResolvedValue({ id: "world-id", myRole: "gm" });
  mocks.run.mockImplementation(found);
});

describe("guardar", () => {
  test("una línea nueva va al final y en este mundo", async () => {
    mocks.run.mockImplementation((call: Call) =>
      call.table === "timelines" && call.op === "select"
        ? { data: [{ position: "a0" }], error: null }
        : found(call),
    );
    expect(await saveTimeline(line)).toEqual({ ok: true, id: expect.any(String) });
    expect(writes()[0]).toMatchObject({
      table: "timelines",
      op: "insert",
      payload: { world_id: "world-id", calendar_id: other, name: "Historia", position: "a1" },
    });
  });

  test("cambiar un evento no lo mueve de línea", async () => {
    expect(await saveEvent({ ...event, id })).toEqual({ ok: true, id });
    const [update] = writes();
    expect(update?.op).toBe("update");
    expect(update?.payload).not.toHaveProperty("timeline_id");
    expect(update?.filters).toEqual([
      ["id", id],
      ["world_id", "world-id"],
      ["timeline_id", other],
    ]);
  });

  test("sin pageId el enlace queda como estaba", async () => {
    expect(await saveEvent({ ...event, pageId: undefined, id })).toEqual({ ok: true, id });
    expect(writes()[0]?.payload).not.toHaveProperty("page_id");
    expect(calls.map((call) => call.table)).not.toContain("pages");
  });

  test("un evento nuevo sin pageId nace sin página", async () => {
    expect(await saveEvent({ ...event, pageId: undefined })).toEqual({
      ok: true,
      id: expect.any(String),
    });
    expect(writes()[0]?.payload).not.toHaveProperty("page_id");
  });

  test("con pageId nulo se quita el enlace", async () => {
    expect(await saveEvent({ ...event, id })).toEqual({ ok: true, id });
    expect(writes()[0]?.payload).toMatchObject({ page_id: null });
    expect(calls.map((call) => call.table)).not.toContain("pages");
  });

  test("un carril nuevo", async () => {
    mocks.run.mockImplementation((call: Call) =>
      call.table === "timeline_lanes" && call.op === "select"
        ? { data: [], error: null }
        : found(call),
    );
    expect(await saveLane(lane)).toEqual({ ok: true, id: expect.any(String) });
    expect(writes()[0]?.payload).toMatchObject({
      timeline_id: other,
      color: "azul",
      position: "a0",
    });
  });

  test.each([
    ["calendars", () => saveTimeline(line)],
    ["timelines", () => saveLane(lane)],
    ["timelines", () => saveEvent(event)],
    ["timeline_lanes", () => saveEvent({ ...event, laneId: third })],
    ["pages", () => saveEvent({ ...event, pageId: third })],
    ["expansions", () => saveEvent({ ...event, expansionId: third })],
  ])("con un id de otro mundo en %s no escribe", async (table, act) => {
    mocks.run.mockImplementation((call: Call) =>
      call.table === table && call.single ? { data: null, error: null } : found(call),
    );
    expect(await act()).toEqual(failure(errors.notFound));
    expect(writes()).toEqual([]);
    expect(calls.find((call) => call.table === table)?.filters).toContainEqual([
      "world_id",
      "world-id",
    ]);
  });

  test.each([
    ["42501", "", errors.onlyGm],
    ["23503", "", errors.missing],
    ["23514", "check", errors.invalid],
    ["23514", "Una línea de tiempo tiene como máximo 2000 eventos", errors.eventLimit],
    ["23514", "Una línea de tiempo tiene como máximo 30 carriles", errors.laneLimit],
    ["23514", "Un mundo tiene como máximo 20 líneas de tiempo", errors.timelineLimit],
    ["XX000", "", errors.generic],
  ])("traduce el error %s %s", async (code, message, error) => {
    mocks.run.mockImplementation((call: Call) =>
      call.op === "insert" ? { data: null, error: { code, message } } : found(call),
    );
    expect(await saveEvent(event)).toEqual(failure(error));
  });

  test("si Zod falla no llama a la base", async () => {
    expect(await saveEvent({ ...event, endDay: 9 })).toEqual(failure(errors.endBeforeStart));
    expect(await saveEvent({ ...event, title: "  " })).toEqual(failure(errors.invalid));
    expect(await saveTimeline({ ...line, name: "" })).toEqual(failure(errors.invalid));
    expect(await saveLane({ ...lane, color: "rosa" as "azul" })).toEqual(failure(errors.invalid));
    expect(calls).toEqual([]);
  });
});

describe("borrar", () => {
  test.each([
    ["timelines", deleteTimeline],
    ["timeline_lanes", deleteLane],
    ["timeline_events", deleteEvent],
  ])("borra de %s solo dentro del mundo", async (table, act) => {
    expect(await act({ worldSlug, id })).toEqual({ ok: true });
    expect(calls).toMatchObject([
      {
        table,
        op: "delete",
        filters: [
          ["id", id],
          ["world_id", "world-id"],
        ],
      },
    ]);
  });

  test("si no borró nada no dice que salió bien", async () => {
    mocks.run.mockReturnValue({ data: [], error: null });
    expect(await deleteEvent({ worldSlug, id })).toEqual(failure(errors.notFound));
  });
});

describe("ordenar", () => {
  const list = [
    { id: other, position: "a0" },
    { id, position: "a1" },
  ];
  const withList = (rows: typeof list) => (call: Call) => {
    if (call.single) return { data: { timeline_id: third }, error: null };
    return call.op === "select" ? { data: rows, error: null } : found(call);
  };

  test("subir toma una clave antes del vecino", async () => {
    for (const act of [moveTimeline, moveLane]) {
      calls.length = 0;
      mocks.run.mockImplementation(withList(list));
      expect(await act({ worldSlug, id, direction: "up" })).toEqual({ ok: true });
      expect(writes()).toMatchObject([{ op: "update", payload: { position: "Zz" } }]);
    }
    // el último recorrido es moveLane: solo ordena entre los carriles de su línea
    const siblings = calls.find((call) => call.op === "select" && !call.single);
    expect(siblings?.filters).toContainEqual(["timeline_id", third]);
  });

  test("en el borde no hace nada", async () => {
    mocks.run.mockImplementation(withList(list));
    expect(await moveLane({ worldSlug, id, direction: "down" })).toEqual({ ok: true });
    expect(writes()).toEqual([]);
  });

  test("con claves repetidas las renumera", async () => {
    mocks.run.mockImplementation(
      withList([
        { id: other, position: "a0" },
        { id: third, position: "a0" },
        { id, position: "a0" },
      ]),
    );
    expect(await moveTimeline({ worldSlug, id, direction: "up" })).toEqual({ ok: true });
    expect(writes().map((call) => [call.filters[0]?.[1], call.payload])).toEqual([
      [other, { position: "a0" }],
      [id, { position: "a1" }],
      [third, { position: "a2" }],
    ]);
  });

  test("uno que no es de este mundo", async () => {
    mocks.run.mockReturnValue({ data: null, error: null });
    expect(await moveLane({ worldSlug, id, direction: "up" })).toEqual(failure(errors.notFound));
    mocks.run.mockReturnValue({ data: [], error: null });
    expect(await moveTimeline({ worldSlug, id, direction: "up" })).toEqual(
      failure(errors.notFound),
    );
  });
});

describe("setEventsVisibility", () => {
  const input = { worldSlug, ids: [id, other], visibility: "all" as const, visibleTo: [] };

  test("cambia todos los marcados", async () => {
    expect(await setEventsVisibility(input)).toEqual({ ok: true });
    expect(writes()).toMatchObject([
      {
        table: "timeline_events",
        payload: { visibility: "all", visible_to: [] },
        filters: [
          ["world_id", "world-id"],
          ["id", [id, other]],
        ],
      },
    ]);
  });

  test("si alguno no es de este mundo no cambia ninguno", async () => {
    mocks.run.mockReturnValue({ data: [{ id }], error: null });
    expect(await setEventsVisibility(input)).toEqual(failure(errors.notFound));
    expect(writes()).toEqual([]);
  });

  test("muchos van en tandas", async () => {
    const ids = Array.from(
      { length: 250 },
      (_, n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    );
    expect(await setEventsVisibility({ ...input, ids })).toEqual({ ok: true });
    expect(writes()).toHaveLength(3);
  });

  test("ninguno marcado", async () => {
    expect(await setEventsVisibility({ ...input, ids: [] })).toEqual(failure(errors.invalid));
    expect(calls).toEqual([]);
  });
});

const everyAction = () => [
  saveTimeline(line),
  deleteTimeline({ worldSlug, id }),
  moveTimeline({ worldSlug, id, direction: "up" }),
  saveLane(lane),
  moveLane({ worldSlug, id, direction: "up" }),
  deleteLane({ worldSlug, id }),
  saveEvent(event),
  deleteEvent({ worldSlug, id }),
  setEventsVisibility({ worldSlug, ids: [id], visibility: "all", visibleTo: [] }),
  setCampaignStart({ worldSlug, campaignId: id, day: 3 }),
  setPlaythroughToday({ worldSlug, playthroughId: id, day: 3 }),
  copyEvent({ worldSlug, id, playthroughIds: [other] }),
  saveEventInPlaythroughs({ ...event, playthroughIds: [id, other] }),
  makeEventCommon({ worldSlug, id }),
];

describe("partidas", () => {
  const forEvent = { ...event, playthroughIds: [id, other] };

  test("marca el inicio y el «hoy» dentro del mundo, o los quita con día nulo", async () => {
    expect(await setCampaignStart({ worldSlug, campaignId: id, day: 40 })).toEqual({ ok: true });
    expect(await setPlaythroughToday({ worldSlug, playthroughId: other, day: null })).toEqual({
      ok: true,
    });
    expect(rpcs).toEqual([
      ["set_campaign_start", { p_campaign_id: id, p_day: 40 }],
      ["set_playthrough_today", { p_playthrough_id: other, p_day: null }],
    ]);
    expect(calls.map((call) => [call.table, call.filters])).toEqual([
      [
        "campaigns",
        [
          ["id", id],
          ["world_id", "world-id"],
        ],
      ],
      [
        "playthroughs",
        [
          ["id", other],
          ["world_id", "world-id"],
        ],
      ],
    ]);
  });

  test("un día que no es entero no llega a la base", async () => {
    expect(await setCampaignStart({ worldSlug, campaignId: id, day: 1.5 })).toEqual(
      failure(errors.invalid),
    );
    expect(await setPlaythroughToday({ worldSlug, playthroughId: id, day: 2e12 })).toEqual(
      failure(errors.invalid),
    );
    expect(calls).toEqual([]);
    expect(rpcs).toEqual([]);
  });

  test("una campaña o partida de otro mundo no escribe", async () => {
    mocks.run.mockReturnValue({ data: null, error: null });
    expect(await setCampaignStart({ worldSlug, campaignId: id, day: 1 })).toEqual(
      failure(errors.notFound),
    );
    expect(rpcs).toEqual([]);
  });

  test("traduce el error de la base", async () => {
    mocks.rpc.mockReturnValue({ data: null, error: { code: "42501" } });
    expect(await setCampaignStart({ worldSlug, campaignId: id, day: 1 })).toEqual(
      failure(errors.onlyGm),
    );
  });

  test("saveEvent: sin playthroughId lo conserva, con nulo lo vuelve común, con un id lo valida", async () => {
    await saveEvent({ ...event, id });
    expect(writes()[0]?.payload).not.toHaveProperty("playthrough_id");
    expect(calls.map((call) => call.table)).not.toContain("playthroughs");

    calls.length = 0;
    await saveEvent({ ...event, id, playthroughId: null });
    expect(writes()[0]?.payload).toMatchObject({ playthrough_id: null });
    expect(calls.map((call) => call.table)).not.toContain("playthroughs");

    calls.length = 0;
    await saveEvent({ ...event, id, playthroughId: third });
    expect(writes()[0]?.payload).toMatchObject({ playthrough_id: third });
    expect(calls.find((call) => call.table === "playthroughs")?.filters).toEqual([
      ["id", third],
      ["world_id", "world-id"],
    ]);
  });

  test("saveEvent: una partida de otro mundo no escribe", async () => {
    mocks.run.mockImplementation((call: Call) =>
      call.table === "playthroughs" ? { data: null, error: null } : found(call),
    );
    expect(await saveEvent({ ...event, playthroughId: third })).toEqual(failure(errors.notFound));
    expect(writes()).toEqual([]);
  });

  test("copyEvent copia a las partidas elegidas", async () => {
    mocks.run.mockImplementation((call: Call) =>
      call.table === "playthroughs"
        ? { data: [{ id: other }, { id: third }], error: null }
        : found(call),
    );
    expect(await copyEvent({ worldSlug, id, playthroughIds: [other, third] })).toEqual({
      ok: true,
    });
    expect(rpcs).toEqual([
      ["copy_event_to_playthroughs", { p_event_id: id, p_playthrough_ids: [other, third] }],
    ]);
  });

  test("copyEvent con ids repetidos, vacíos o de otro mundo no llega a copiar", async () => {
    expect(await copyEvent({ worldSlug, id, playthroughIds: [other, other] })).toEqual(
      failure(errors.invalid),
    );
    expect(await copyEvent({ worldSlug, id, playthroughIds: [] })).toEqual(failure(errors.invalid));
    mocks.run.mockImplementation((call: Call) =>
      call.table === "playthroughs" ? { data: [{ id: other }], error: null } : found(call),
    );
    expect(await copyEvent({ worldSlug, id, playthroughIds: [other, third] })).toEqual(
      failure(errors.notFound),
    );
    expect(rpcs).toEqual([]);
  });

  test("saveEventInPlaythroughs: crea en la primera y copia a las demás", async () => {
    mocks.run.mockImplementation((call: Call) =>
      call.table === "playthroughs"
        ? { data: [{ id }, { id: other }, { id: third }], error: null }
        : found(call),
    );
    expect(await saveEventInPlaythroughs({ ...event, playthroughIds: [id, other, third] })).toEqual(
      { ok: true, id: expect.any(String) },
    );
    const insert = writes()[0];
    expect(insert).toMatchObject({
      table: "timeline_events",
      op: "insert",
      payload: { world_id: "world-id", playthrough_id: id },
    });
    expect(rpcs).toEqual([
      [
        "copy_event_to_playthroughs",
        { p_event_id: (insert?.payload as { id: string }).id, p_playthrough_ids: [other, third] },
      ],
    ]);
    expect(writes()).toHaveLength(1);
  });

  test("saveEventInPlaythroughs: si la copia falla, borra el evento creado y dice por qué", async () => {
    mocks.run.mockImplementation((call: Call) =>
      call.table === "playthroughs" ? { data: [{ id }, { id: other }], error: null } : found(call),
    );
    mocks.rpc.mockReturnValue({
      data: null,
      error: { code: "23514", message: "Una línea de tiempo tiene como máximo 2000 eventos" },
    });
    expect(await saveEventInPlaythroughs({ ...event, playthroughIds: [id, other] })).toEqual(
      failure(errors.eventLimit),
    );
    const [insert, cleanup] = writes();
    expect(cleanup).toMatchObject({
      table: "timeline_events",
      op: "delete",
      filters: [
        ["id", (insert?.payload as { id: string }).id],
        ["world_id", "world-id"],
      ],
    });
  });

  test("saveEventInPlaythroughs: pide de 2 a 20 partidas distintas", async () => {
    const many = Array.from(
      { length: 21 },
      (_, n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    );
    for (const playthroughIds of [[id], [id, id], many, []]) {
      expect(await saveEventInPlaythroughs({ ...event, playthroughIds })).toEqual(
        failure(errors.invalid),
      );
    }
    expect(
      await saveEventInPlaythroughs({ ...event, endDay: 1, playthroughIds: [id, other] }),
    ).toEqual(failure(errors.endBeforeStart));
    expect(calls).toEqual([]);
    expect(rpcs).toEqual([]);
  });

  test("saveEventInPlaythroughs: una partida de otro mundo no crea nada", async () => {
    mocks.run.mockImplementation((call: Call) =>
      call.table === "playthroughs" ? { data: [{ id }], error: null } : found(call),
    );
    expect(await saveEventInPlaythroughs(forEvent)).toEqual(failure(errors.notFound));
    expect(writes()).toEqual([]);
  });

  test("makeEventCommon dice cuántas copias quedan", async () => {
    mocks.rpc.mockReturnValue({ data: 2, error: null });
    expect(await makeEventCommon({ worldSlug, id })).toEqual({ ok: true, others: 2 });
    expect(rpcs).toEqual([["make_event_common", { p_event_id: id }]]);
    mocks.rpc.mockReturnValue({ data: null, error: { code: "22023" } });
    expect(await makeEventCommon({ worldSlug, id })).toEqual(failure(errors.invalid));
    expect(await makeEventCommon({ worldSlug, id: "x" })).toEqual(failure(errors.invalid));
  });
});

describe("quién puede", () => {
  test("«Ver como…» es solo para mirar", async () => {
    mocks.getViewAs.mockResolvedValue({ id: "p", label: "Lyra" });
    for (const result of await Promise.all(everyAction())) {
      expect(result).toEqual(failure(es.dice.errors.viewAs));
    }
    expect(calls).toEqual([]);
  });

  test("un jugador o un mundo que no existe", async () => {
    for (const world of [null, { id: "world-id", myRole: "player" }]) {
      mocks.getWorldContext.mockResolvedValue(world);
      for (const result of await Promise.all(everyAction())) {
        expect(result).toEqual(failure(errors.onlyGm));
      }
    }
    expect(calls).toEqual([]);
  });
});

describe("lo que necesita el formulario desde una página", () => {
  beforeEach(() => {
    mocks.listTimelines.mockResolvedValue([{ id: other }]);
    mocks.getCalendars.mockResolvedValue([{ id: third }]);
    mocks.getTimeline.mockResolvedValue({ campaigns: [] });
  });

  test("las campañas con su inicio y su «hoy» vienen de get_timeline, no de la tabla", async () => {
    const campaigns = [{ id, name: "Cenizas", startDay: 10, playthroughs: [] }];
    mocks.getTimeline.mockResolvedValue({ campaigns });
    mocks.run.mockReturnValue({ data: [], error: null });
    const result = await loadEventEditor(worldSlug);
    expect(result).toMatchObject({ ok: true, data: { campaigns } });
    expect(mocks.getTimeline).toHaveBeenCalledWith(other);
    expect(calls.map((call) => call.table)).toEqual(["timeline_lanes"]);
  });

  test("sin líneas no hay campañas que leer", async () => {
    mocks.listTimelines.mockResolvedValue([]);
    mocks.run.mockReturnValue({ data: [], error: null });
    expect(await loadEventEditor(worldSlug)).toMatchObject({ ok: true, data: { campaigns: [] } });
    expect(mocks.getTimeline).not.toHaveBeenCalled();
  });

  test("si la línea no se pudo leer, no hay formulario", async () => {
    mocks.getTimeline.mockResolvedValue(null);
    mocks.run.mockReturnValue({ data: [], error: null });
    expect(await loadEventEditor(worldSlug)).toEqual(failure(es.timeline.screen.loadError));
  });

  test("líneas, calendarios y los carriles agrupados por línea", async () => {
    const row = { id, name: "Norte", color: "azul", position: "a0" };
    mocks.run.mockReturnValue({ data: [{ ...row, timeline_id: other }], error: null });
    expect(await loadEventEditor(worldSlug)).toEqual({
      ok: true,
      data: {
        timelines: [{ id: other }],
        calendars: [{ id: third }],
        lanes: { [other]: [row] },
        groups: "grupos",
        expansions: [],
        campaigns: [],
      },
    });
    expect(calls[0]).toMatchObject({
      table: "timeline_lanes",
      filters: [["world_id", "world-id"]],
    });
  });

  test("si algo no se puede leer, no se muestra un formulario a medias", async () => {
    mocks.run.mockReturnValue({ data: null, error: { code: "XX000" } });
    expect(await loadEventEditor(worldSlug)).toEqual(failure(es.timeline.screen.loadError));
    mocks.run.mockReturnValue({ data: [], error: null });
    mocks.listTimelines.mockResolvedValue(null);
    expect(await loadEventEditor(worldSlug)).toEqual(failure(es.timeline.screen.loadError));
  });

  test("solo el GM y sin «Ver como…»", async () => {
    mocks.getViewAs.mockResolvedValue({ id: "p", label: "Lyra" });
    expect(await loadEventEditor(worldSlug)).toEqual(failure(es.dice.errors.viewAs));
    mocks.getViewAs.mockResolvedValue(null);
    mocks.getWorldContext.mockResolvedValue({ id: "world-id", myRole: "player" });
    expect(await loadEventEditor(worldSlug)).toEqual(failure(errors.onlyGm));
    expect(mocks.listTimelines).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });
});
