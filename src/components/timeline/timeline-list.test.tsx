import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { type Calendar, exampleCalendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import type { Lane, TimelineEvent } from "@/lib/timeline/types";
import { EventDetail } from "./event-detail";
import { TimelineList } from "./timeline-list";

// el detalle trae el formulario de pedir información (F11b), que llama al servidor
// y las acciones de partidas (F11c)
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/server/actions/timelines", () => ({}));
vi.mock("@/server/actions/requests", () => ({}));

const calendar: Calendar = {
  ...exampleCalendar,
  id: "c1",
  isDefault: true,
  moons: [],
  config: {
    ...exampleCalendar.config,
    eras: [
      { name: "Era de Hierro", abbr: "E.H.", startYear: 1 },
      { name: "Era de Plata", abbr: "E.P.", startYear: 10 },
    ],
  },
};
const lanes: Lane[] = [{ id: "l1", name: "Reino Norte", color: "rojo", position: "a0" }];
const event = (id: string, title: string, startDay: number, more?: Partial<TimelineEvent>) => ({
  id,
  laneId: null,
  title,
  summary: "",
  startDay,
  endDay: null,
  precision: "day" as const,
  page: null,
  playthroughId: null,
  playthroughName: null,
  ...more,
});
const events = [
  event("3", "Edicto", 4000),
  event("1", "Cataclismo", -10),
  event("2", "Fundación", 5, { laneId: "l1" }),
];

describe("TimelineList", () => {
  it("ordena por fecha y separa por era, incluida la anterior a la primera", () => {
    const html = renderToStaticMarkup(
      <TimelineList calendar={calendar} lanes={lanes} events={events} onSelect={() => {}} />,
    );
    const order = [
      "Antes del Cataclismo",
      ">Cataclismo<",
      "Era de Hierro",
      "Fundación",
      "Era de Plata",
      "Edicto",
    ].map((part) => html.indexOf(part));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html).toContain("6 de Albor de 1 E.H.");
    expect(html).toContain(es.timeline.screen.general);
    expect(html).not.toContain('type="checkbox"');
  });

  it("con onToggle deja marcar y refleja lo marcado", () => {
    const html = renderToStaticMarkup(
      <TimelineList
        calendar={calendar}
        lanes={lanes}
        events={events}
        onSelect={() => {}}
        selected={new Set(["2"])}
        onToggle={() => {}}
      />,
    );
    expect(html.match(/type="checkbox"/g)).toHaveLength(3);
    expect(html.match(/checked=""/g)).toHaveLength(1);
  });
});

describe("EventDetail", () => {
  const render = (more: Partial<TimelineEvent>) =>
    renderToStaticMarkup(
      <EventDetail
        calendar={calendar}
        lanes={lanes}
        event={event("1", "Caída de Varn", 0, more)}
        worldSlug="mundo"
        onClose={() => {}}
      />,
    );

  it("enlaza la página con la vista previa de menciones", () => {
    const id = "abcd1234-0000-4000-8000-00000000abcd";
    const html = render({ summary: "Ardió la ciudad", page: { id, title: "Varn", icon: null } });
    expect(html).toMatch(new RegExp(`<a [^>]*data-mention-id="${id}"`));
    expect(html).toContain('href="/w/mundo/p/varn-0000abcd"');
    expect(html).toContain("Ardió la ciudad");
    expect(html).toContain("1 de Albor de 1 E.H.");
  });

  it("de una página oculta muestra «???» sin id", () => {
    const html = render({ page: { hidden: true } });
    expect(html).toContain("???");
    expect(html).not.toContain("data-mention-id");
    expect(html).not.toContain("href=");
  });
});
