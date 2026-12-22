import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { type Calendar, exampleCalendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import type { Lane, TimelineEvent } from "@/lib/timeline/types";
import { TimelineCanvas } from "./timeline-canvas";

vi.mock("next/navigation", () => ({ useParams: () => ({ worldSlug: "m" }) }));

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
  it("une cada evento al eje, con el color de su carril, y dibuja las eras", () => {
    const html = render([event("a", "l1", 0), event("b", null, 150)]);
    expect(html.match(/data-event="1"/g)).toHaveLength(2);
    expect(html).toContain("Evento a");
    expect(html).toContain("Evento b");
    expect(html).toContain("background-color:#d9483b");
    expect(html).toContain("Era de Hierro");
  });

  it("agrupa lo que no entra", () => {
    const events = ["a", "b", "c", "d", "e", "f"].map((id) => event(id, "l1", 0));
    expect(render(events)).toContain(es.timeline.screen.cluster(3));
    expect(es.timeline.screen.cluster(3)).toBe("3 eventos");
  });

  it("un grupo de una sola partida lleva su nombre", () => {
    const events = ["a", "b", "c", "d", "e"].map((id) => ({
      ...event(id, null, 0),
      playthroughId: "p1",
      playthroughName: "Mesa A",
    }));
    expect(render(events)).toContain("Mesa A · 2 eventos");
  });

  it("marca lo que solo ve el GM; a un jugador el dato no le llega y no hay ninguna marca", () => {
    const secret = render([{ ...event("a", null, 0), visibility: "gm" }]);
    expect(secret).toContain(es.timeline.screen.gmOnly);
    expect(render([event("a", null, 0)])).not.toContain(es.timeline.screen.gmOnly);
  });
});
