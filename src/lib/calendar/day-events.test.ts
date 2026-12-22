import { describe, expect, it } from "vitest";
import { type Calendar, exampleCalendar } from "@/engines/calendar";
import type { Timeline, TimelineEvent } from "@/lib/timeline/types";
import { calendarEvents, eventsBetween } from "./day-events";

const calendar: Calendar = { ...exampleCalendar, id: "c1", isDefault: true, moons: [] };
const event = (id: string, change: Partial<TimelineEvent> = {}): TimelineEvent => ({
  id,
  laneId: null,
  title: id,
  summary: "",
  startDay: 40,
  endDay: null,
  precision: "day",
  page: null,
  playthroughId: null,
  playthroughName: null,
  ...change,
});
const line = (calendarId: string, events: TimelineEvent[]): Timeline => ({
  timeline: { id: "t1", name: "Una", description: "", calendarId, position: "a0" },
  lanes: [],
  events,
  campaigns: [
    {
      id: "k1",
      name: "Cenizas",
      startDay: 10,
      playthroughs: [
        { id: "p1", name: "Mesa A", currentDay: 50 },
        { id: "p2", name: "Mesa B", currentDay: null },
      ],
    },
  ],
});

describe("calendarEvents", () => {
  it("ordena por fecha, separa lo que no tiene día exacto y marca lo oculto", () => {
    const { events } = calendarEvents(
      [
        line("c1", [
          event("b", { startDay: 45, endDay: 47 }),
          event("a", { visibility: "gm" }),
          event("mes", { precision: "month" }),
        ]),
      ],
      [calendar],
      { kind: "all" },
    );
    expect(events.map((one) => [one.id, one.from, one.to, one.loose, one.hidden])).toEqual([
      ["mes", 30, 59, true, false],
      ["a", 40, 40, false, true],
      ["b", 45, 47, false, false],
    ]);
    expect(eventsBetween(events, 46, 46).map((one) => one.id)).toEqual(["mes", "b"]);
    expect(eventsBetween(events, 60, 90)).toEqual([]);
  });

  it("el «hoy» sale una vez aunque venga en varias líneas, y solo si tiene fecha", () => {
    const { todays } = calendarEvents([line("c1", []), line("c1", [])], [calendar], {
      kind: "all",
    });
    expect(todays).toEqual([{ id: "today:p1", name: "Mesa A", day: 50 }]);
  });

  it("con una partida elegida quedan sus eventos y los comunes", () => {
    const own = [
      event("comun"),
      event("a", { playthroughId: "p1" }),
      event("b", { playthroughId: "p2" }),
    ];
    const { events } = calendarEvents([line("c1", own)], [calendar], {
      kind: "playthrough",
      id: "p1",
    });
    expect(events.map((one) => one.id)).toEqual(["comun", "a"]);
  });

  it("una línea cuyo calendario no llegó no se puede fechar", () => {
    expect(
      calendarEvents([line("otro", [event("a")])], [calendar], { kind: "all" }).events,
    ).toEqual([]);
  });
});
