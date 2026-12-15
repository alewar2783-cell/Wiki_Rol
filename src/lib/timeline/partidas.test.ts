import { describe, expect, test } from "vitest";
import {
  copyTargets,
  filterEvents,
  mustChoosePlaythrough,
  playthroughChoices,
  scopeMarks,
} from "./partidas";
import type { CampaignScope, TimelineEvent } from "./types";

const campaigns: CampaignScope[] = [
  {
    id: "c1",
    name: "Cenizas",
    startDay: 100,
    playthroughs: [
      { id: "p1", name: "Mesa A", currentDay: 120 },
      { id: "p2", name: "Mesa B", currentDay: null },
    ],
  },
  {
    id: "c2",
    name: "Brasas",
    startDay: 500,
    playthroughs: [{ id: "p3", name: "Mesa C", currentDay: null }],
  },
  {
    id: "c3",
    name: "Sin inicio",
    startDay: null,
    playthroughs: [{ id: "p4", name: "D", currentDay: null }],
  },
];

const ev = (id: string, playthroughId: string | null) =>
  ({ id, playthroughId, playthroughName: null }) as TimelineEvent;
const events = [ev("e0", null), ev("e1", "p1"), ev("e2", "p2"), ev("e3", "p3")];
const ids = (list: TimelineEvent[]) => list.map((one) => one.id);

describe("playthroughChoices", () => {
  test("sin campañas o sin inicio no hay opciones", () => {
    expect(playthroughChoices(1000, [])).toEqual([]);
    expect(playthroughChoices(1000, [campaigns[2]!])).toEqual([]);
    expect(mustChoosePlaythrough(1000, [])).toBe(false);
  });

  test("el inicio igual al día cuenta; uno posterior no", () => {
    expect(playthroughChoices(100, campaigns).map((one) => one.id)).toEqual(["p1", "p2"]);
    expect(playthroughChoices(99, campaigns)).toEqual([]);
    expect(mustChoosePlaythrough(100, campaigns)).toBe(true);
    expect(mustChoosePlaythrough(99, campaigns)).toBe(false);
  });

  test("dos campañas empezadas", () => {
    expect(playthroughChoices(600, campaigns)).toEqual([
      { id: "p1", name: "Mesa A", campaignName: "Cenizas" },
      { id: "p2", name: "Mesa B", campaignName: "Cenizas" },
      { id: "p3", name: "Mesa C", campaignName: "Brasas" },
    ]);
  });
});

describe("filterEvents", () => {
  test("todo", () => {
    expect(filterEvents(events, campaigns, { kind: "all" })).toEqual(events);
  });
  test("solo la historia común", () => {
    expect(ids(filterEvents(events, campaigns, { kind: "common" }))).toEqual(["e0"]);
  });
  test("una campaña incluye los comunes", () => {
    expect(ids(filterEvents(events, campaigns, { kind: "campaign", id: "c1" }))).toEqual([
      "e0",
      "e1",
      "e2",
    ]);
    expect(ids(filterEvents(events, campaigns, { kind: "campaign", id: "nada" }))).toEqual(["e0"]);
  });
  test("una partida incluye los comunes", () => {
    expect(ids(filterEvents(events, campaigns, { kind: "playthrough", id: "p3" }))).toEqual([
      "e0",
      "e3",
    ]);
  });
});

describe("scopeMarks", () => {
  const keys = (filter: Parameters<typeof scopeMarks>[1]) =>
    scopeMarks(campaigns, filter).map((mark) => mark.key);

  test("sin filtro, un inicio por campaña que lo tiene y un hoy por partida que lo tiene", () => {
    expect(keys({ kind: "all" })).toEqual(["start:c1", "today:p1", "start:c2"]);
  });
  test("una campaña sin partidas igual muestra su inicio", () => {
    const lone: CampaignScope[] = [{ id: "c9", name: "Sola", startDay: 7, playthroughs: [] }];
    expect(scopeMarks(lone, { kind: "all" }).map((mark) => mark.day)).toEqual([7]);
  });
  test("con «Historia común» no hay marcas", () => {
    expect(keys({ kind: "common" })).toEqual([]);
  });
  test("con una campaña, su inicio y el hoy de sus partidas", () => {
    expect(keys({ kind: "campaign", id: "c1" })).toEqual(["start:c1", "today:p1"]);
  });
  test("con una partida, solo su hoy y el inicio de su campaña", () => {
    expect(keys({ kind: "playthrough", id: "p1" })).toEqual(["start:c1", "today:p1"]);
    expect(keys({ kind: "playthrough", id: "p2" })).toEqual(["start:c1"]);
  });
});

describe("copyTargets", () => {
  const at = (id: string, playthroughId: string | null, copyGroup: string | null) =>
    ({ id, playthroughId, playthroughName: null, copyGroup }) as TimelineEvent;

  test("todas las partidas menos la del evento", () => {
    const names = copyTargets(campaigns, at("e1", "p1", null), []).map((one) => one.id);
    expect(names).toEqual(["p2", "p3", "p4"]);
  });

  test("un evento común se puede copiar a cualquiera", () => {
    expect(copyTargets(campaigns, at("e0", null, null), [])).toHaveLength(4);
  });

  test("no ofrece las partidas que ya tienen una copia del mismo grupo", () => {
    const all = [at("e1", "p1", "g"), at("e2", "p2", "g"), at("e3", "p3", "otro")];
    const names = copyTargets(campaigns, all[0]!, all).map((one) => one.id);
    expect(names).toEqual(["p3", "p4"]);
  });
});
