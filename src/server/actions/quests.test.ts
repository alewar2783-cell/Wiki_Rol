import { beforeEach, describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import {
  deleteQuest,
  deleteQuestLink,
  loadQuestEventEditor,
  loadQuestLibrary,
  moveQuest,
  saveQuest,
  saveQuestLink,
  setQuestStatus,
} from "./quests";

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
  loadEventEditor: vi.fn(),
  getQuestLibrary: vi.fn(),
  getQuestPageTitles: vi.fn(),
}));
const calls: Call[] = [];
const rpcs: [string, unknown][] = [];

vi.mock("@/server/queries/view-as", () => ({ getViewAs: mocks.getViewAs }));
vi.mock("./timelines", () => ({ loadEventEditor: mocks.loadEventEditor }));
vi.mock("@/server/queries/quests", () => ({
  getQuestLibrary: mocks.getQuestLibrary,
  getQuestPageTitles: mocks.getQuestPageTitles,
}));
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
        is: filter,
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
const errors = es.quests.errors;

const quest = {
  worldSlug,
  id: null,
  campaignId: other,
  title: "Rescate",
  pageId: null,
  requirements: "",
  rewards: "",
  suggestedStartDay: null,
  suggestedEndDay: null,
  expansionId: null,
};
const status = { worldSlug, playthroughId: other, questId: id, status: "active" as const };

const editor = {
  timelines: [],
  calendars: [],
  lanes: {},
  groups: {},
  expansions: [],
  campaigns: [
    {
      id: "k",
      name: "K",
      startDay: 1,
      playthroughs: [{ id: other, name: "Mesa A", currentDay: 9 }],
    },
  ],
};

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
  mocks.loadEventEditor.mockResolvedValue({ ok: true, data: editor });
  mocks.getQuestPageTitles.mockResolvedValue({ pg: "El herrero" });
});

describe("quién puede", () => {
  const all = [
    () => saveQuest(quest),
    () => deleteQuest({ worldSlug, id }),
    () => moveQuest({ worldSlug, id, direction: "up" }),
    () => saveQuestLink({ worldSlug, fromQuestId: id, toQuestId: other, kind: "unlocks" }),
    () => deleteQuestLink({ worldSlug, id }),
    () => setQuestStatus(status),
  ];

  test.each(all.map((run, at) => [at, run] as const))("un jugador no (%i)", async (_at, run) => {
    mocks.getWorldContext.mockResolvedValue({ id: "world-id", myRole: "player" });
    expect(await run()).toEqual(failure(errors.onlyGm));
    expect(writes()).toEqual([]);
    expect(rpcs).toEqual([]);
  });

  test.each(all.map((run, at) => [at, run] as const))("sin mundo no (%i)", async (_at, run) => {
    mocks.getWorldContext.mockResolvedValue(null);
    expect(await run()).toEqual(failure(errors.onlyGm));
  });

  test.each(all.map((run, at) => [at, run] as const))("«ver como» no (%i)", async (_at, run) => {
    mocks.getViewAs.mockResolvedValue({ participationId: "x" });
    expect(await run()).toEqual(failure(es.quests.errors.viewAs));
    expect(writes()).toEqual([]);
    expect(rpcs).toEqual([]);
  });
});

describe("saveQuest", () => {
  test("una misión nueva va al final de su campaña y en este mundo", async () => {
    mocks.run.mockImplementation((call: Call) =>
      call.table === "quests" && call.op === "select"
        ? { data: [{ position: "a0" }], error: null }
        : found(call),
    );
    expect(await saveQuest(quest)).toEqual({ ok: true, id: expect.any(String) });
    expect(writes()[0]).toMatchObject({
      table: "quests",
      op: "insert",
      payload: { world_id: "world-id", campaign_id: other, title: "Rescate", position: "a1" },
    });
  });

  test("cambiar una misión no la mueve de campaña", async () => {
    expect(await saveQuest({ ...quest, id })).toEqual({ ok: true, id });
    const [update] = writes();
    expect(update?.op).toBe("update");
    expect(update?.payload).not.toHaveProperty("campaign_id");
    expect(update?.filters).toEqual([
      ["id", id],
      ["world_id", "world-id"],
      ["campaign_id", other],
    ]);
  });

  test("sin pageId el enlace queda como estaba y no se busca la página", async () => {
    expect(await saveQuest({ ...quest, id, pageId: undefined })).toEqual({ ok: true, id });
    expect(writes()[0]?.payload).not.toHaveProperty("page_id");
    expect(calls.map((call) => call.table)).not.toContain("pages");
  });

  test("comprueba que la campaña, la página y la expansión sean de este mundo", async () => {
    await saveQuest({ ...quest, id, pageId: third, expansionId: third });
    const checks = calls.filter((call) => call.op === "select");
    expect(checks.map((call) => call.table)).toEqual(["campaigns", "pages", "expansions"]);
    for (const check of checks) expect(check.filters).toContainEqual(["world_id", "world-id"]);
  });

  test("la página se busca solo por id y mundo: la base no deja pedir pages.deleted_at", async () => {
    await saveQuest({ ...quest, id, pageId: third });
    const page = calls.find((call) => call.table === "pages");
    expect(page?.filters).toContainEqual(["world_id", "world-id"]);
    expect(page?.filters.map(([column]) => column)).not.toContain("deleted_at");
  });

  test("algo que no es de este mundo falla sin escribir", async () => {
    mocks.run.mockReturnValue({ data: null, error: null });
    expect(await saveQuest({ ...quest, id })).toEqual(failure(errors.notFound));
    expect(writes()).toEqual([]);
  });

  test("ids y datos inválidos no llegan a la base", async () => {
    expect(await saveQuest({ ...quest, title: " " })).toEqual(failure(errors.invalid));
    expect(await saveQuest({ ...quest, campaignId: "x" })).toEqual(failure(errors.invalid));
    expect(await saveQuest({ ...quest, id: "x" })).toEqual(failure(errors.invalid));
    expect(await saveQuest({ ...quest, suggestedEndDay: 3 })).toEqual(
      failure(errors.endNeedsStart),
    );
    expect(await saveQuest({ ...quest, requirements: "x".repeat(1001) })).toEqual(
      failure(errors.invalid),
    );
    expect(calls).toEqual([]);
  });

  test("el fin anterior al inicio tiene su mensaje", async () => {
    expect(await saveQuest({ ...quest, suggestedStartDay: 5, suggestedEndDay: 4 })).toEqual(
      failure(errors.endBeforeStart),
    );
  });

  test("una misión que ya no existe", async () => {
    mocks.run.mockImplementation((call: Call) =>
      call.op === "update" ? { data: [], error: null } : found(call),
    );
    expect(await saveQuest({ ...quest, id })).toEqual(failure(errors.notFound));
  });

  test("el límite de 200 misiones", async () => {
    mocks.run.mockImplementation((call: Call) =>
      call.op === "insert"
        ? {
            data: null,
            error: { code: "23514", message: "Una campaña tiene como máximo 200 misiones" },
          }
        : { data: [], error: null },
    );
    expect(await saveQuest(quest)).toEqual(failure(errors.questLimit));
  });
});

describe("deleteQuest y deleteQuestLink", () => {
  test("borran en este mundo", async () => {
    expect(await deleteQuest({ worldSlug, id })).toEqual({ ok: true });
    expect(await deleteQuestLink({ worldSlug, id })).toEqual({ ok: true });
    expect(writes().map((call) => [call.table, call.op, call.filters])).toEqual([
      [
        "quests",
        "delete",
        [
          ["id", id],
          ["world_id", "world-id"],
        ],
      ],
      [
        "quest_links",
        "delete",
        [
          ["id", id],
          ["world_id", "world-id"],
        ],
      ],
    ]);
  });
  test("lo que ya no existe", async () => {
    mocks.run.mockReturnValue({ data: [], error: null });
    expect(await deleteQuest({ worldSlug, id })).toEqual(failure(errors.notFound));
  });
  test("ids inválidos", async () => {
    expect(await deleteQuest({ worldSlug, id: "x" })).toEqual(failure(errors.invalid));
    expect(await deleteQuestLink({ worldSlug, id: "x" })).toEqual(failure(errors.invalid));
    expect(calls).toEqual([]);
  });
});

describe("moveQuest", () => {
  const lineup = (call: Call) => {
    if (call.single) return { data: { campaign_id: other }, error: null };
    if (call.op === "select")
      return {
        data: [
          { id: other, position: "a0" },
          { id, position: "a1" },
        ],
        error: null,
      };
    return found(call);
  };
  test("sube una misión entre sus vecinas de la campaña", async () => {
    mocks.run.mockImplementation(lineup);
    expect(await moveQuest({ worldSlug, id, direction: "up" })).toEqual({ ok: true });
    expect(writes()).toHaveLength(1);
    expect(writes()[0]).toMatchObject({ table: "quests", payload: { position: "Zz" } });
    const siblings = calls.find((call) => call.op === "select" && !call.single);
    expect(siblings?.filters).toContainEqual(["campaign_id", other]);
  });
  test("en el borde no cambia nada", async () => {
    mocks.run.mockImplementation(lineup);
    expect(await moveQuest({ worldSlug, id, direction: "down" })).toEqual({ ok: true });
    expect(writes()).toEqual([]);
  });
  test("una misión que no existe", async () => {
    mocks.run.mockReturnValue({ data: null, error: null });
    expect(await moveQuest({ worldSlug, id, direction: "up" })).toEqual(failure(errors.notFound));
  });
  test("dirección inválida", async () => {
    expect(await moveQuest({ worldSlug, id, direction: "left" as "up" })).toEqual(
      failure(errors.invalid),
    );
  });
});

describe("saveQuestLink", () => {
  const link = { worldSlug, fromQuestId: id, toQuestId: other, kind: "requires" as const };
  test("crea el enlace entre dos misiones de este mundo", async () => {
    expect(await saveQuestLink(link)).toEqual({ ok: true, id: expect.any(String) });
    expect(calls.filter((call) => call.op === "select").map((call) => call.table)).toEqual([
      "quests",
      "quests",
    ]);
    expect(writes()[0]).toMatchObject({
      table: "quest_links",
      op: "insert",
      payload: { world_id: "world-id", from_quest_id: id, to_quest_id: other, kind: "requires" },
    });
  });
  test("una misión no se enlaza consigo misma", async () => {
    expect(await saveQuestLink({ ...link, toQuestId: id })).toEqual(failure(errors.invalid));
    expect(calls).toEqual([]);
  });
  test("tipo o ids inválidos", async () => {
    expect(await saveQuestLink({ ...link, kind: "otra" as "requires" })).toEqual(
      failure(errors.invalid),
    );
    expect(await saveQuestLink({ ...link, fromQuestId: "x" })).toEqual(failure(errors.invalid));
  });
  test("una misión de otro mundo", async () => {
    mocks.run.mockReturnValue({ data: null, error: null });
    expect(await saveQuestLink(link)).toEqual(failure(errors.notFound));
    expect(writes()).toEqual([]);
  });
  test("repetido y límite", async () => {
    mocks.run.mockImplementation((call: Call) =>
      call.op === "insert" ? { data: null, error: { code: "23505", message: "dup" } } : found(call),
    );
    expect(await saveQuestLink(link)).toEqual(failure(errors.duplicateLink));
    mocks.run.mockImplementation((call: Call) =>
      call.op === "insert"
        ? {
            data: null,
            error: {
              code: "23514",
              message: "Una campaña tiene como máximo 400 enlaces entre misiones",
            },
          }
        : found(call),
    );
    expect(await saveQuestLink(link)).toEqual(failure(errors.linkLimit));
    mocks.run.mockImplementation((call: Call) =>
      call.op === "insert"
        ? {
            data: null,
            error: {
              code: "23514",
              message: "Las dos misiones de un enlace tienen que ser de la misma campaña",
            },
          }
        : found(call),
    );
    expect(await saveQuestLink(link)).toEqual(failure(errors.invalid));
  });
});

describe("setQuestStatus", () => {
  test("llama a set_quest_status sin evento si no hay", async () => {
    expect(await setQuestStatus(status)).toEqual({ ok: true });
    expect(rpcs).toEqual([
      ["set_quest_status", { p_playthrough_id: other, p_quest_id: id, p_status: "active" }],
    ]);
  });
  test("con evento lo manda, y comprueba que sea de este mundo", async () => {
    expect(await setQuestStatus({ ...status, eventId: third })).toEqual({ ok: true });
    expect(rpcs[0]?.[1]).toMatchObject({ p_event_id: third });
    expect(calls.map((call) => call.table)).toContain("timeline_events");
  });
  test("un evento nulo es como no mandarlo", async () => {
    await setQuestStatus({ ...status, eventId: null });
    expect(rpcs[0]?.[1]).not.toHaveProperty("p_event_id");
  });
  test("comprueba la partida y la misión en este mundo antes de llamar", async () => {
    mocks.run.mockReturnValue({ data: null, error: null });
    expect(await setQuestStatus(status)).toEqual(failure(errors.notFound));
    expect(rpcs).toEqual([]);
  });
  test("estado fuera de la lista o ids mal", async () => {
    expect(await setQuestStatus({ ...status, status: "otro" as "active" })).toEqual(
      failure(errors.invalid),
    );
    expect(await setQuestStatus({ ...status, questId: "x" })).toEqual(failure(errors.invalid));
    expect(await setQuestStatus({ ...status, playthroughId: "x" })).toEqual(
      failure(errors.invalid),
    );
    expect(await setQuestStatus({ ...status, eventId: "x" })).toEqual(failure(errors.invalid));
    expect(rpcs).toEqual([]);
  });
  test("traduce los errores de la base", async () => {
    const fails = (code: string) =>
      mocks.rpc.mockReturnValue({ data: null, error: { code, message: "m" } });
    fails("42501");
    expect(await setQuestStatus(status)).toEqual(failure(errors.onlyGm));
    fails("22023");
    expect(await setQuestStatus(status)).toEqual(failure(errors.invalid));
    fails("P0002");
    expect(await setQuestStatus(status)).toEqual(failure(errors.notFound));
    fails("23514");
    expect(await setQuestStatus(status)).toEqual(failure(errors.invalid));
    fails("XX000");
    expect(await setQuestStatus(status)).toEqual(failure(errors.generic));
  });
});

describe("loadQuestEventEditor", () => {
  test("sin evento previo trae solo el editor", async () => {
    expect(await loadQuestEventEditor({ worldSlug })).toEqual({
      ok: true,
      data: { editor, existing: null },
    });
    expect(calls).toEqual([]);
  });
  test("con evento previo lo trae listo para actualizar, con su página y su partida", async () => {
    mocks.run.mockReturnValue({
      data: {
        id: third,
        timeline_id: "t1",
        lane_id: null,
        title: "Rescate",
        summary: "",
        page_id: "pg",
        start_day: 9,
        end_day: null,
        precision: "day",
        expansion_id: null,
        visibility: "gm",
        visible_to: [],
        playthrough_id: other,
      },
      error: null,
    });
    const result = await loadQuestEventEditor({ worldSlug, eventId: third });
    expect(result).toMatchObject({
      ok: true,
      data: {
        existing: {
          id: third,
          timelineId: "t1",
          pageTitle: "El herrero",
          playthroughId: other,
          playthroughName: "Mesa A",
          startDay: 9,
        },
      },
    });
    expect(calls[0]?.filters).toContainEqual(["world_id", "world-id"]);
  });
  test("si el evento se borró, propone uno nuevo", async () => {
    mocks.run.mockReturnValue({ data: null, error: null });
    expect(await loadQuestEventEditor({ worldSlug, eventId: third })).toMatchObject({
      ok: true,
      data: { existing: null },
    });
  });
  test("un jugador o «ver como» no, y los ids mal tampoco", async () => {
    mocks.getWorldContext.mockResolvedValue({ id: "world-id", myRole: "player" });
    expect(await loadQuestEventEditor({ worldSlug })).toEqual(failure(errors.onlyGm));
    mocks.getWorldContext.mockResolvedValue({ id: "world-id", myRole: "gm" });
    mocks.getViewAs.mockResolvedValue({ participationId: "x" });
    expect(await loadQuestEventEditor({ worldSlug })).toEqual(failure(es.quests.errors.viewAs));
    mocks.getViewAs.mockResolvedValue(null);
    expect(await loadQuestEventEditor({ worldSlug, eventId: "x" })).toEqual(
      failure(errors.invalid),
    );
    expect(mocks.loadEventEditor).not.toHaveBeenCalled();
  });
  test("si falla la lectura del editor, lo dice", async () => {
    mocks.loadEventEditor.mockResolvedValue({ ok: false, error: "mal" });
    expect(await loadQuestEventEditor({ worldSlug })).toEqual(failure("mal"));
  });
});

describe("loadQuestLibrary", () => {
  const library = {
    quests: [{ id, pageId: "pg" }],
    links: [],
    states: [],
    playthroughs: [],
  };
  test("trae la biblioteca con los títulos de sus páginas", async () => {
    mocks.getQuestLibrary.mockResolvedValue(library);
    expect(await loadQuestLibrary({ worldSlug, campaignId: other })).toEqual({
      ok: true,
      data: { library, pageTitles: { pg: "El herrero" } },
    });
    expect(mocks.getQuestLibrary).toHaveBeenCalledWith("world-id", other);
  });
  test("un jugador no la recibe", async () => {
    mocks.getWorldContext.mockResolvedValue({ id: "world-id", myRole: "player" });
    expect(await loadQuestLibrary({ worldSlug, campaignId: other })).toEqual(
      failure(errors.onlyGm),
    );
    expect(mocks.getQuestLibrary).not.toHaveBeenCalled();
  });
  test("campaña inexistente o lectura rota", async () => {
    mocks.getQuestLibrary.mockResolvedValue(null);
    expect(await loadQuestLibrary({ worldSlug, campaignId: other })).toEqual(
      failure(es.quests.predefined.loadError),
    );
    expect(await loadQuestLibrary({ worldSlug, campaignId: "x" })).toEqual(failure(errors.invalid));
  });
});
