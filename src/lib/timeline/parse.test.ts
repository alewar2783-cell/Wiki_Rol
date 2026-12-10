import { describe, expect, test } from "vitest";
import { parseTimeline, parseTimelines } from "./parse";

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
    const raw = { timeline: line, lanes: [lane], events: [event] };
    expect(parseTimeline(raw)).toEqual(raw);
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
    expect(parsed).toEqual({ timeline: line, lanes: [lane], events: [event] });
  });

  test("sin línea válida no hay nada", () => {
    expect(parseTimeline(null)).toBeNull();
    expect(parseTimeline({ lanes: [], events: [] })).toBeNull();
    expect(parseTimeline({ timeline: { ...line, id: 1 }, lanes: [], events: [] })).toBeNull();
  });
});
