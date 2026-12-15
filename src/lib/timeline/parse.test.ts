import { describe, expect, test } from "vitest";
import { parsePageEvents, parseTimeline, parseTimelines } from "./parse";

const id = "00000000-0000-0000-0000-000000000001";
const other = "00000000-0000-0000-0000-000000000002";
const line = { id, name: "Historia", description: "", calendarId: other, position: "a0" };
const lane = { id, name: "Norte", color: "azul", position: "a0" };
const event = {
  id,
  laneId: null,
  title: "Fundación",
  summary: "",
  startDay: -40,
  endDay: null,
  precision: "year",
  page: { id: other, title: "Varn", icon: null },
  playthroughId: null,
  playthroughName: null,
};

describe("parseTimelines", () => {
  test("lee las líneas, con y sin los campos del GM", () => {
    const gm = { ...line, id: other, visibility: "custom", visibleTo: [id] };
    expect(parseTimelines([line, gm])).toEqual([line, gm]);
  });

  test("descarta la basura", () => {
    expect(parseTimelines(null)).toEqual([]);
    expect(parseTimelines({})).toEqual([]);
    expect(parseTimelines([1, { ...line, name: 3 }, line])).toEqual([line]);
  });
});

describe("parseTimeline", () => {
  test("una línea válida", () => {
    const raw = { timeline: line, lanes: [lane], events: [event], campaigns: [] };
    expect(parseTimeline(raw)).toEqual(raw);
  });

  test("lee las partidas, los grupos de copias y las campañas", () => {
    const campaign = {
      id,
      name: "Cenizas",
      startDay: 100,
      playthroughs: [
        { id: other, name: "Mesa A", currentDay: null },
        { id, name: "Mesa B", currentDay: 120 },
      ],
    };
    const mine = { ...event, playthroughId: other, playthroughName: "Mesa A", copyGroup: id };
    const parsed = parseTimeline({
      timeline: line,
      lanes: [],
      events: [mine],
      campaigns: [campaign, 3],
    });
    expect(parsed?.events).toEqual([mine]);
    expect(parsed?.campaigns).toEqual([campaign]);
  });

  test("una respuesta anterior a las partidas no rompe: eventos comunes y sin campañas", () => {
    const { playthroughId: _a, playthroughName: _b, ...old } = event;
    const parsed = parseTimeline({ timeline: line, lanes: [], events: [old] });
    expect(parsed?.events).toEqual([event]);
    expect(parsed?.campaigns).toEqual([]);
  });

  test("una página oculta no conserva ni id ni título", () => {
    const hidden = { ...event, page: { hidden: true, id: other, title: "Secreto" } };
    const parsed = parseTimeline({ timeline: line, lanes: [], events: [hidden] });
    expect(parsed?.events[0]?.page).toEqual({ hidden: true });
  });

  test("lo inválido queda fuera", () => {
    const parsed = parseTimeline({
      timeline: line,
      lanes: [{ ...lane, color: "rosa" }, lane, null],
      events: [
        { ...event, startDay: 1.5 },
        { ...event, precision: "hour" },
        { ...event, page: 3 },
        event,
      ],
    });
    expect(parsed).toEqual({ timeline: line, lanes: [lane], events: [event], campaigns: [] });
  });

  test("sin línea válida no hay nada", () => {
    expect(parseTimeline(null)).toBeNull();
    expect(parseTimeline({ lanes: [], events: [] })).toBeNull();
    expect(parseTimeline({ timeline: { ...line, id: 1 }, lanes: [], events: [] })).toBeNull();
  });
});

describe("parsePageEvents", () => {
  const one = {
    id,
    timelineId: other,
    calendarId: other,
    title: "Fundación",
    summary: "",
    startDay: 5,
    endDay: null,
    precision: "day",
    playthroughId: other,
    playthroughName: "Mesa A",
  };

  test("lee los eventos y descarta lo inválido", () => {
    expect(parsePageEvents([one, { ...one, playthroughId: null }, 3])).toEqual([one]);
    expect(parsePageEvents(null)).toEqual([]);
  });
});
