import { describe, expect, test } from "vitest";
import { filterEvents, mustChoosePlaythrough, playthroughChoices } from "./partidas";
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
  { id: "c2", name: "Brasas", startDay: 500, playthroughs: [{ id: "p3", name: "Mesa C", currentDay: null }] },
  { id: "c3", name: "Sin inicio", startDay: null, playthroughs: [{ id: "p4", name: "D", currentDay: null }] },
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
