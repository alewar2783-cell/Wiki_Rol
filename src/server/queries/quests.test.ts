import { beforeEach, describe, expect, test, vi } from "vitest";
import { getQuestDiary, getQuestLibrary } from "./quests";

type Call = { table: string; filters: [string, unknown][]; single: boolean };
const mocks = vi.hoisted(() => ({ run: vi.fn(), rpc: vi.fn() }));
const calls: Call[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({
    rpc: (name: string, args: unknown) => Promise.resolve(mocks.rpc(name, args)),
    from: (table: string) => {
      const call: Call = { table, filters: [], single: false };
      const filter = (column: string, value: unknown) => {
        call.filters.push([column, value]);
        return query;
      };
      const query = {
        select: () => query,
        order: () => query,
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

const world = "00000000-0000-4000-8000-0000000000aa";
const camp = "00000000-0000-4000-8000-0000000000bb";
const pt = "00000000-0000-4000-8000-0000000000cc";
const q1 = "00000000-0000-4000-8000-000000000001";
const q2 = "00000000-0000-4000-8000-000000000002";
const quest = (qid: string) => ({
  id: qid,
  campaign_id: camp,
  title: qid,
  page_id: null,
  requirements: "",
  rewards: "",
  suggested_start_day: null,
  suggested_end_day: null,
  expansion_id: null,
  position: "a0",
});

beforeEach(() => {
  calls.length = 0;
  mocks.rpc.mockReset();
  mocks.run.mockReset();
  mocks.run.mockImplementation((call: Call) => {
    switch (call.table) {
      case "campaigns":
        return { data: { id: camp }, error: null };
      case "quests":
        return { data: [quest(q1), quest(q2)], error: null };
      case "playthroughs":
        return { data: [{ id: pt, name: "Mesa" }], error: null };
      case "quest_links":
        return {
          data: [{ id: pt, from_quest_id: q1, to_quest_id: q2, kind: "unlocks" }],
          error: null,
        };
      default:
        return {
          data: [{ playthrough_id: pt, quest_id: q1, status: "active", timeline_event_id: null }],
          error: null,
        };
    }
  });
});

describe("getQuestLibrary", () => {
  test("lee las tablas de esa campaña de este mundo", async () => {
    const library = await getQuestLibrary(world, camp);
    expect(library?.quests.map((q) => q.id)).toEqual([q1, q2]);
    expect(library?.playthroughs).toEqual([{ id: pt, name: "Mesa" }]);
    expect(library?.states).toEqual([
      { playthroughId: pt, questId: q1, status: "active", timelineEventId: null },
    ]);
    expect(library?.links).toHaveLength(1);
    const first = calls.find((call) => call.table === "campaigns");
    expect(first?.filters).toEqual(
      expect.arrayContaining([
        ["world_id", world],
        ["id", camp],
      ]),
    );
    expect(calls.find((call) => call.table === "quests")?.filters).toContainEqual([
      "campaign_id",
      camp,
    ]);
    expect(calls.find((call) => call.table === "playthroughs")?.filters).toContainEqual([
      "campaign_id",
      camp,
    ]);
  });

  test("una campaña de otro mundo, en la papelera o mal escrita es null", async () => {
    mocks.run.mockImplementation((call: Call) =>
      call.table === "campaigns" ? { data: null, error: null } : { data: [], error: null },
    );
    expect(await getQuestLibrary(world, camp)).toBeNull();
    expect(await getQuestLibrary(world, "no-es-un-id")).toBeNull();
  });

  test("sin misiones ni partidas devuelve listas vacías", async () => {
    mocks.run.mockImplementation((call: Call) =>
      call.table === "campaigns" ? { data: { id: camp }, error: null } : { data: [], error: null },
    );
    expect(await getQuestLibrary(world, camp)).toEqual({
      quests: [],
      links: [],
      states: [],
      playthroughs: [],
    });
  });

  test("si una lectura falla, null (no es lo mismo que no tener misiones)", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.run.mockImplementation((call: Call) =>
      call.table === "quest_links"
        ? { data: null, error: { code: "XX000", message: "boom" } }
        : {
            data:
              call.table === "campaigns"
                ? { id: camp }
                : call.table === "quests"
                  ? [quest(q1)]
                  : [],
            error: null,
          },
    );
    expect(await getQuestLibrary(world, camp)).toBeNull();
    log.mockRestore();
  });

  test("los enlaces se piden por tandas de 100 misiones", async () => {
    const many = Array.from({ length: 250 }, (_, i) =>
      quest(`00000000-0000-4000-8000-${String(i).padStart(12, "0")}`),
    );
    mocks.run.mockImplementation((call: Call) =>
      call.table === "campaigns"
        ? { data: { id: camp }, error: null }
        : { data: call.table === "quests" ? many : [], error: null },
    );
    await getQuestLibrary(world, camp);
    expect(calls.filter((call) => call.table === "quest_links")).toHaveLength(3);
  });
});

describe("getQuestDiary", () => {
  const diary = [
    {
      playthroughId: pt,
      playthroughName: "Mesa",
      campaignName: "C",
      quests: [
        {
          id: q1,
          title: "T",
          status: "active",
          requirements: "",
          rewards: "",
          page: null,
          links: [],
        },
      ],
    },
  ];
  test("llama a get_quest_diary y valida", async () => {
    mocks.rpc.mockReturnValue({ data: diary, error: null });
    expect(await getQuestDiary(world)).toEqual(diary);
    expect(mocks.rpc).toHaveBeenCalledWith("get_quest_diary", { p_world_id: world });
  });
  test("con «ver como» manda la participación", async () => {
    mocks.rpc.mockReturnValue({ data: [], error: null });
    await getQuestDiary(world, "part");
    expect(mocks.rpc).toHaveBeenCalledWith("get_quest_diary", {
      p_world_id: world,
      p_as_participation: "part",
    });
  });
  test("si falla, null", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.rpc.mockReturnValue({ data: null, error: { code: "XX000", message: "boom" } });
    expect(await getQuestDiary(world)).toBeNull();
    log.mockRestore();
  });
});
