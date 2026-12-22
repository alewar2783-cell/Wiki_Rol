import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { type Calendar, exampleCalendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import type { Timeline } from "@/lib/timeline/types";
import { ParallelTimelines } from "./parallel-timelines";
import { TimelineMenuList } from "./timeline-menu";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, refresh: () => {} }) }));
vi.mock("@/server/actions/timelines", () => ({}));
vi.mock("@/server/actions/requests", () => ({}));
vi.mock("@/server/actions/search", () => ({ searchWorld: async () => [] }));

const calendar: Calendar = { ...exampleCalendar, id: "c1", isDefault: true, moons: [] };
const info = (id: string, name: string) => ({
  id,
  name,
  description: "",
  calendarId: "c1",
  position: "a0",
});
const timelines = [info("t1", "Gremio"), info("t2", "Global")];
const lines: Timeline[] = timelines.map((timeline) => ({
  timeline,
  lanes: [],
  events: [],
  campaigns: [],
}));

describe("el menú de líneas", () => {
  const html = renderToStaticMarkup(
    <TimelineMenuList worldSlug="m" worldName="Mundo" timelines={timelines} currentId="t1" />,
  );

  it("pone la Global arriba y enlaza cada línea y la vista en paralelo", () => {
    expect(html.indexOf("Global")).toBeLessThan(html.indexOf("Gremio"));
    expect(html).toContain('href="/w/m/linea?linea=t2"');
    expect(html).toContain('href="/w/m/linea?vista=todas"');
    expect(html).toContain(es.timeline.lines.seeAll);
  });
});

describe("todas en paralelo", () => {
  it("tiene un filtro por línea, con la Global primero, y nada para editar", () => {
    const html = renderToStaticMarkup(
      <ParallelTimelines
        worldSlug="m"
        worldName="Mundo"
        timelines={timelines}
        lines={lines}
        calendars={[calendar]}
      />,
    );
    const chips = html.slice(html.indexOf(`aria-label="${es.timeline.lines.show}"`));
    expect(chips.indexOf("Global")).toBeLessThan(chips.indexOf("Gremio"));
    expect(html).not.toContain(es.timeline.scope.filter);
    expect(html).not.toContain(es.timeline.edit.newEvent);
    expect(html).not.toContain(es.timeline.lines.newLine);
  });
});
