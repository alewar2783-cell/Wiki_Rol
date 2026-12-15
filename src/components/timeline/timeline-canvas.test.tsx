import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type Calendar, exampleCalendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import type { Lane, TimelineEvent } from "@/lib/timeline/types";
import { TimelineCanvas } from "./timeline-canvas";

const calendar: Calendar = { ...exampleCalendar, id: "c1", isDefault: true, moons: [] };
const lanes: Lane[] = [
  { id: "l1", name: "Reino Norte", color: "rojo", position: "a0" },
  { id: "l2", name: "Imperio", color: "azul", position: "a1" },
];
const event = (id: string, laneId: string | null, startDay: number): TimelineEvent => ({
  id,
  laneId,
  title: `Evento ${id}`,
  summary: "",
  startDay,
  endDay: null,
  precision: "day",
  page: null,
  playthroughId: null,
  playthroughName: null,
});
const render = (events: TimelineEvent[], daysPerPixel = 1) =>
  renderToStaticMarkup(
    <TimelineCanvas
      calendar={calendar}
      lanes={lanes}
      events={events}
      scale={{ fromDay: -100, daysPerPixel }}
      width={600}
      onSelect={() => {}}
      onZoomCluster={() => {}}
    />,
  );

describe("TimelineCanvas", () => {
  it("dibuja un carril por fila y «General» para los sin carril", () => {
    const html = render([event("a", "l1", 0), event("b", null, 50)]);
    expect(html.match(/data-lane=/g)).toHaveLength(3);
    for (const name of ["Reino Norte", "Imperio", es.timeline.screen.general]) {
      expect(html).toContain(name);
    }
    expect(html).toContain("Evento a");
    expect(html).toContain("Evento b");
    expect(html).toContain("Era de Hierro");
  });

  it("sin eventos sueltos no hay carril «General»", () => {
    const html = render([event("a", "l1", 0)]);
    expect(html.match(/data-lane=/g)).toHaveLength(2);
    expect(html).not.toContain(es.timeline.screen.general);
  });

  it("sin carriles no pone ningún nombre de carril", () => {
    const html = renderToStaticMarkup(
      <TimelineCanvas
        calendar={calendar}
        lanes={[]}
        events={[event("a", null, 0)]}
        scale={{ fromDay: -100, daysPerPixel: 1 }}
        width={600}
        onSelect={() => {}}
        onZoomCluster={() => {}}
      />,
    );
    expect(html).not.toContain(es.timeline.screen.general);
  });

  it("agrupa lo que no entra", () => {
    const events = ["a", "b", "c", "d", "e", "f"].map((id) => event(id, "l1", 0));
    expect(render(events, 10)).toContain(es.timeline.screen.cluster(4));
    expect(es.timeline.screen.cluster(3)).toBe("3 eventos");
  });
});
