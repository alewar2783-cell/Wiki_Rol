import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type Calendar, exampleCalendar, formatDate } from "@/engines/calendar";
import { es } from "@/i18n/es";
import type { PageTimelineEvent } from "@/lib/timeline/types";
import { PagePlaythroughEvents } from "./page-playthrough-events";

const calendar: Calendar = { ...exampleCalendar, id: "c1", isDefault: true, moons: [] };
const other: Calendar = {
  ...exampleCalendar,
  id: "c2",
  isDefault: false,
  moons: [],
  epochDay: exampleCalendar.epochDay + 1000,
};

const event = (over: Partial<PageTimelineEvent>): PageTimelineEvent => ({
  id: "e1",
  timelineId: "t1",
  calendarId: "c1",
  title: "El rey cae",
  summary: "",
  startDay: 400,
  endDay: null,
  precision: "day",
  playthroughId: "pt1",
  playthroughName: "Mesa A",
  ...over,
});

const view = (events: PageTimelineEvent[], asGm = false, calendars = [calendar, other]) =>
  renderToStaticMarkup(
    <PagePlaythroughEvents worldSlug="mundo" events={events} calendars={calendars} asGm={asGm} />,
  );

describe("PagePlaythroughEvents", () => {
  it("sin eventos no dibuja nada", () => {
    expect(view([])).toBe("");
  });

  it("el jugador ve «En tu partida…» con el título enlazado a la línea", () => {
    const html = view([event({})]);
    expect(html).toContain(es.timeline.page.player);
    expect(html).toContain("El rey cae");
    expect(html).toContain('href="/w/mundo/linea?linea=t1"');
  });

  it("el GM ve una sección por partida con su nombre", () => {
    const html = view(
      [
        event({}),
        event({ id: "e2", title: "Otro", playthroughId: "pt2", playthroughName: "Mesa B" }),
      ],
      true,
    );
    expect(html).toContain(es.timeline.page.gm("Mesa A"));
    expect(html).toContain(es.timeline.page.gm("Mesa B"));
    expect(html).not.toContain(es.timeline.page.player);
  });

  it("la fecha usa el calendario de la línea de cada evento", () => {
    const html = view([event({}), event({ id: "e2", calendarId: "c2", title: "Segundo" })]);
    expect(html).toContain(formatDate(calendar, 400, "day"));
    expect(html).toContain(formatDate(other, 400, "day"));
    expect(formatDate(calendar, 400, "day")).not.toBe(formatDate(other, 400, "day"));
  });

  it("si falta el calendario, muestra el evento sin fecha", () => {
    const html = view([event({ calendarId: "nope" })]);
    expect(html).toContain("El rey cae");
  });
});
