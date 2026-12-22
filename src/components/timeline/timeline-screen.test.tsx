import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { type Calendar, exampleCalendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import type { Timeline } from "@/lib/timeline/types";
import { TimelineScreen } from "./timeline-screen";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, refresh: () => {} }) }));
vi.mock("@/server/actions/timelines", () => ({}));
vi.mock("@/server/actions/quests", () => ({}));
vi.mock("@/server/actions/requests", () => ({}));
vi.mock("@/server/actions/search", () => ({ searchWorld: async () => [] }));

const calendar: Calendar = { ...exampleCalendar, id: "c1", isDefault: true, moons: [] };
const line = {
  id: "t1",
  name: "Historia",
  description: "",
  calendarId: "c1",
  position: "a0",
  visibility: "all" as const,
  visibleTo: [],
};
const data: Timeline = { timeline: line, lanes: [], events: [], campaigns: [] };
const editing = {
  calendars: [calendar],
  groups: { campaigns: [], playthroughs: [], characters: [], participations: [] },
  expansions: [],
};

const render = (withEditing: boolean) =>
  renderToStaticMarkup(
    <TimelineScreen
      worldSlug="mundo"
      timelines={[line]}
      calendar={calendar}
      data={data}
      editing={withEditing ? editing : undefined}
    />,
  );

describe("las herramientas de la línea de tiempo", () => {
  it("el GM tiene «Añadir» y los ajustes", () => {
    const html = render(true);
    expect(html).toContain(`aria-label="${es.timeline.screen.add}"`);
    expect(html).toContain(`aria-label="${es.timeline.edit.settings}"`);
  });

  it("un jugador (o el GM «viendo como», que llega sin edición) no", () => {
    const html = render(false);
    expect(html).not.toContain(`aria-label="${es.timeline.screen.add}"`);
    expect(html).not.toContain(`aria-label="${es.timeline.edit.settings}"`);
    expect(html).toContain(`aria-label="${es.calendar.screen.goTo}"`);
  });
});
