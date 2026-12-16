import { describe, expect, test } from "vitest";
import {
  parseDiary,
  parseQuestLinks,
  parseQuests,
  parseQuestStates,
  questInputSchema,
} from "./parse";

const a = "11111111-1111-4111-8111-111111111111";
const b = "22222222-2222-4222-8222-222222222222";
const c = "33333333-3333-4333-8333-333333333333";

const row = {
  id: a,
  campaign_id: b,
  title: "Rescate",
  page_id: null,
  requirements: "",
  rewards: "",
  suggested_start_day: null,
  suggested_end_day: null,
  expansion_id: null,
  position: "a0",
};

describe("parseQuests", () => {
  test("pasa de columnas a campos", () => {
    expect(
      parseQuests([{ ...row, page_id: c, suggested_start_day: 5, suggested_end_day: 9 }]),
    ).toEqual([
      {
        id: a,
        campaignId: b,
        title: "Rescate",
        pageId: c,
        requirements: "",
        rewards: "",
        suggestedStartDay: 5,
        suggestedEndDay: 9,
        expansionId: null,
        position: "a0",
      },
    ]);
  });
  test("tolera claves faltantes y filas rotas", () => {
    const short: Record<string, unknown> = { ...row };
    delete short.page_id;
    delete short.suggested_start_day;
    expect(parseQuests([short, { id: "no" }, null, 3])).toHaveLength(1);
    expect(parseQuests(undefined)).toEqual([]);
    expect(parseQuests("x")).toEqual([]);
  });
});

describe("parseQuestLinks y parseQuestStates", () => {
  test("enlaces", () => {
    const link = { id: a, from_quest_id: b, to_quest_id: c, kind: "requires" };
    expect(parseQuestLinks([link, { ...link, kind: "otra" }])).toEqual([
      { id: a, fromQuestId: b, toQuestId: c, kind: "requires" },
    ]);
  });
  test("estados", () => {
    const st = { playthrough_id: a, quest_id: b, status: "active", timeline_event_id: null };
    expect(
      parseQuestStates([st, { ...st, status: "rara" }, { ...st, timeline_event_id: c }]),
    ).toEqual([
      { playthroughId: a, questId: b, status: "active", timelineEventId: null },
      { playthroughId: a, questId: b, status: "active", timelineEventId: c },
    ]);
  });
  test("sin datos", () => {
    expect(parseQuestLinks(null)).toEqual([]);
    expect(parseQuestStates(undefined)).toEqual([]);
  });
});

describe("parseDiary", () => {
  const quest = {
    id: b,
    title: "Rescate",
    status: "active",
    requirements: "r",
    rewards: "p",
    page: null,
    links: [{ kind: "requires", otherId: c, otherTitle: "Otra", direction: "in" }],
  };
  const diary = [
    { playthroughId: a, playthroughName: "Mesa", campaignName: "Camp", quests: [quest] },
  ];

  test("lee el diario", () => {
    expect(parseDiary(diary)).toEqual(diary);
  });
  test("no deja pasar fechas sugeridas aunque lleguen", () => {
    const sneaky = { ...quest, suggestedStartDay: 12345, suggested_end_day: 67890 };
    const out = JSON.stringify(parseDiary([{ ...diary[0], quests: [sneaky] }]));
    expect(out).not.toContain("12345");
    expect(out).not.toContain("67890");
    expect(out.toLowerCase()).not.toContain("suggested");
  });
  test("tolera claves faltantes", () => {
    const sparse: Record<string, unknown> = { ...quest };
    delete sparse.links;
    delete sparse.page;
    delete sparse.requirements;
    expect(parseDiary([{ ...diary[0], quests: [sparse] }])).toEqual([
      {
        ...diary[0],
        quests: [{ ...sparse, requirements: "", rewards: "p", page: null, links: [] }],
      },
    ]);
  });
  test("la página oculta no conserva id ni título", () => {
    const hidden = { hidden: true, id: c, title: "Secreto" };
    const out = parseDiary([{ ...diary[0], quests: [{ ...quest, page: hidden }] }]);
    expect(out[0]?.quests[0]?.page).toEqual({ hidden: true });
  });
  test("una página visible llega con id, título e ícono", () => {
    const out = parseDiary([
      { ...diary[0], quests: [{ ...quest, page: { id: c, title: "T", icon: null } }] },
    ]);
    expect(out[0]?.quests[0]?.page).toEqual({ id: c, title: "T", icon: null });
  });
  test("descarta misiones ocultas o descartadas y las rotas, y las partidas que quedan vacías", () => {
    const out = parseDiary([
      {
        ...diary[0],
        quests: [
          quest,
          { ...quest, status: "hidden" },
          { ...quest, status: "discarded" },
          { x: 1 },
        ],
      },
      { ...diary[0], playthroughId: c, quests: [{ ...quest, status: "hidden" }] },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]?.quests).toHaveLength(1);
  });
  test("no es una lista", () => {
    expect(parseDiary(null)).toEqual([]);
    expect(parseDiary({})).toEqual([]);
  });
});

describe("questInputSchema", () => {
  const input = {
    campaignId: a,
    title: "  Rescate ",
    pageId: null,
    requirements: "",
    rewards: "",
    suggestedStartDay: null,
    suggestedEndDay: null,
    expansionId: null,
  };
  test("recorta el título", () => {
    expect(questInputSchema.parse(input).title).toBe("Rescate");
  });
  test.each([
    ["sin título", { title: "   " }],
    ["título largo", { title: "x".repeat(121) }],
    ["requisitos largos", { requirements: "x".repeat(1001) }],
    ["premios largos", { rewards: "x".repeat(1001) }],
    ["fin sin inicio", { suggestedEndDay: 4 }],
    ["fin antes del inicio", { suggestedStartDay: 5, suggestedEndDay: 4 }],
    ["día fraccionario", { suggestedStartDay: 1.5 }],
    ["día enorme", { suggestedStartDay: 10_000_000_000_000 }],
    ["campaña mal", { campaignId: "x" }],
  ])("rechaza %s", (_name, patch) => {
    expect(questInputSchema.safeParse({ ...input, ...patch }).success).toBe(false);
  });
  test("acepta una ventana y el mismo día", () => {
    expect(
      questInputSchema.safeParse({ ...input, suggestedStartDay: 5, suggestedEndDay: 5 }).success,
    ).toBe(true);
  });
});
