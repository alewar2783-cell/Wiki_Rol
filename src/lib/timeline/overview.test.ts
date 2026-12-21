import { describe, expect, it } from "vitest";
import { isGlobalLine, mergeCampaigns, orderTimelines, parallelRows } from "./overview";
import type { Timeline, TimelineEvent } from "./types";

const event = (id: string, playthroughId: string | null = null): TimelineEvent => ({
  id,
  laneId: "carril",
  title: id,
  summary: "",
  startDay: 1,
  endDay: null,
  precision: "day",
  page: null,
  playthroughId,
  playthroughName: null,
});
const campaign = { id: "c", name: "Campaña", startDay: 0, playthroughs: [] };
const line = (id: string, events: TimelineEvent[]): Timeline => ({
  timeline: { id, name: id, description: "", calendarId: "cal", position: "a0" },
  lanes: [],
  events,
  campaigns: [campaign],
});

describe("la línea Global", () => {
  it("es la que se llama «Global» o como el mundo", () => {
    expect(isGlobalLine(" GLOBAL ", "Eldoria")).toBe(true);
    expect(isGlobalLine("eldoria", "Eldoria")).toBe(true);
    expect(isGlobalLine("Historia", "Eldoria")).toBe(false);
    expect(isGlobalLine("", "")).toBe(false);
  });

  it("va arriba y las demás conservan su orden", () => {
    const lines = [{ name: "Reino" }, { name: "Gremio" }, { name: "Global" }];
    expect(orderTimelines(lines, "Mundo").map((one) => one.name)).toEqual([
      "Global",
      "Reino",
      "Gremio",
    ]);
  });
});

describe("todas en paralelo", () => {
  const lines = [line("a", [event("uno"), event("dos", "p1")]), line("b", [event("tres")])];

  it("cada línea es un carril y sus eventos caen en él", () => {
    const { lanes, events } = parallelRows(lines, new Set(), [campaign], { kind: "all" });
    expect(lanes.map((one) => one.id)).toEqual(["a", "b"]);
    expect(events.map((one) => [one.id, one.laneId])).toEqual([
      ["uno", "a"],
      ["dos", "a"],
      ["tres", "b"],
    ]);
  });

  it("esconder una línea quita sus eventos sin cambiar el color de las otras", () => {
    const all = parallelRows(lines, new Set(), [], { kind: "all" });
    const some = parallelRows(lines, new Set(["a"]), [], { kind: "all" });
    expect(some.events.map((one) => one.id)).toEqual(["tres"]);
    expect(some.lanes[0]!.color).toBe(all.lanes[1]!.color);
  });

  it("el filtro de partidas vale para todas", () => {
    const { events } = parallelRows(lines, new Set(), [], { kind: "common" });
    expect(events.map((one) => one.id)).toEqual(["uno", "tres"]);
  });

  it("las campañas no se repiten", () => {
    expect(mergeCampaigns(lines)).toEqual([campaign]);
  });
});
