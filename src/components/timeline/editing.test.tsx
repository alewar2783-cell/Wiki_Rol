import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { type Calendar, exampleCalendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import type { TimelineEvent, TimelineInfo } from "@/lib/timeline/types";
import { BulkVisibility } from "./bulk-visibility";
import { EventDetail } from "./event-detail";
import { EventForm } from "./event-form";
import { TimelineSettings } from "./timeline-settings";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/server/actions/timelines", () => ({}));
vi.mock("@/server/actions/requests", () => ({}));
vi.mock("@/server/actions/search", () => ({ searchWorld: vi.fn(async () => []) }));

const text = es.timeline.edit;
const calendar: Calendar = { ...exampleCalendar, id: "c1", isDefault: true, moons: [] };
const line: TimelineInfo = {
  id: "t1",
  name: "Historia general",
  description: "",
  calendarId: "c1",
  position: "a0",
  visibility: "all",
  visibleTo: [],
};
const lanes = [
  { id: "l1", name: "Reino Norte", color: "rojo" as const, position: "a0" },
  { id: "l2", name: "Imperio", color: "azul" as const, position: "a1" },
];
const groups = { campaigns: [], playthroughs: [], characters: [], participations: [] };

const form = (props: Partial<Parameters<typeof EventForm>[0]> = {}) =>
  renderToStaticMarkup(
    <EventForm
      worldSlug="mundo"
      timelines={[line]}
      calendars={[calendar]}
      lanes={{ t1: lanes }}
      groups={groups}
      expansions={[]}
      initial={{ timelineId: "t1" }}
      onDone={() => {}}
      {...props}
    />,
  );

describe("EventForm", () => {
  it("un evento nuevo nace oculto, sin avisos, sin borrar y sin enviar con Enter", () => {
    const html = form();
    expect(html).toContain(text.newEvent);
    expect(html).toContain("Reino Norte");
    expect(html).toContain(`checked=""/>${es.visibility.hidden}`);
    expect(html).not.toContain("<form");
    expect(html).not.toContain(text.hiddenLine);
    expect(html).not.toContain(text.deleteEvent);
    expect(html).not.toContain(`>${text.expansion}<`);
    // una sola línea: no hay nada que elegir
    expect(html).not.toContain(`>${text.timeline}<`);
  });

  it("al editar muestra lo guardado y deja borrar", () => {
    const html = form({
      initial: { id: "e1", timelineId: "t1", title: "Coronación", pageId: "p1", pageTitle: "Ana" },
      expansions: [{ id: "x1", name: "Sombras", icon: null }],
    });
    expect(html).toContain(text.editEvent);
    expect(html).toContain('value="Coronación"');
    expect(html).toContain(text.linkedPage("Ana"));
    expect(html).toContain(text.clearPage);
    expect(html).toContain(text.deleteEvent);
    expect(html).toContain("Sombras");
  });

  it("avisa al revelar un evento en una línea oculta", () => {
    const hidden = { timelines: [{ ...line, visibility: "gm" as const }] };
    expect(form(hidden)).not.toContain(text.hiddenLine);
    expect(form({ ...hidden, initial: { timelineId: "t1", visibility: "all" } })).toContain(
      text.hiddenLine,
    );
  });

  it("con varias líneas, un evento nuevo deja elegirla", () => {
    const html = form({ timelines: [line, { ...line, id: "t2", name: "Otra" }] });
    expect(html).toContain(`>${text.timeline}<`);
    expect(html).toContain("Otra");
  });
});

describe("TimelineSettings", () => {
  const settings = (current: Parameters<typeof TimelineSettings>[0]["current"]) =>
    renderToStaticMarkup(
      <TimelineSettings
        worldSlug="mundo"
        timelines={current ? [current.timeline] : []}
        calendars={[calendar]}
        groups={groups}
        current={current}
      />,
    );

  it("sin líneas solo ofrece crear", () => {
    const html = settings(null);
    expect(html).toContain(text.createTimeline);
    expect(html).not.toContain(text.deleteTimeline);
    expect(html).not.toContain(text.addLane);
  });

  it("de una línea muestra sus datos, quién la ve y sus carriles en orden", () => {
    const html = settings({ timeline: line, lanes });
    expect(html).toContain('value="Historia general"');
    expect(html).toContain(text.inheritTimeline);
    expect(html).toContain(text.deleteTimeline);
    expect(html).toContain(text.laneName("Imperio"));
    expect(html).toContain(text.addLane);
    // el primero no sube y el último no baja
    expect(html).toMatch(/aria-label="Subir «Reino Norte»"[^>]*disabled=""/);
    expect(html).toMatch(/aria-label="Bajar «Imperio»"[^>]*disabled=""/);
    expect(html).not.toContain("<form");
  });
});

describe("edición desde la pantalla", () => {
  it("la barra de marcados dice cuántos hay y arranca sin revelar nada", () => {
    const html = renderToStaticMarkup(
      <BulkVisibility
        worldSlug="mundo"
        ids={["a", "b"]}
        groups={groups}
        lineVisibility="gm"
        onClear={() => {}}
      />,
    );
    expect(html).toContain(text.marked(2));
    expect(html).toContain(text.applyVisibility);
    expect(html).not.toContain(text.hiddenLine);
  });

  it("el detalle solo ofrece editar si se puede", () => {
    const event = {
      id: "e1",
      laneId: null,
      title: "Cataclismo",
      summary: "",
      startDay: 1,
      endDay: null,
      precision: "day" as const,
      page: null,
      playthroughId: null,
      playthroughName: null,
    };
    const detail = (onEdit?: () => void) =>
      renderToStaticMarkup(
        <EventDetail
          calendar={calendar}
          lanes={[]}
          event={event}
          worldSlug="mundo"
          onClose={() => {}}
          onEdit={onEdit}
        />,
      );
    expect(detail()).not.toContain(`>${text.edit}<`);
    expect(detail(() => {})).toContain(`>${text.edit}<`);
  });

  it("ofrece pedir información solo ante un «???» y a quien puede pedir", () => {
    const detail = (page: TimelineEvent["page"], journalEntries?: []) =>
      renderToStaticMarkup(
        <EventDetail
          calendar={calendar}
          lanes={[]}
          event={{
            id: "e1",
            laneId: null,
            title: "Cataclismo",
            summary: "",
            startDay: 1,
            endDay: null,
            precision: "day",
            page,
            playthroughId: null,
            playthroughName: null,
          }}
          worldSlug="mundo"
          onClose={() => {}}
          journalEntries={journalEntries}
        />,
      );
    expect(detail({ hidden: true }, [])).toContain(es.requests.ask);
    expect(detail({ hidden: true })).not.toContain(es.requests.ask);
    expect(detail(null, [])).not.toContain(es.requests.ask);
    expect(detail({ id: "p1", title: "Reino", icon: null }, [])).not.toContain(es.requests.ask);
  });
});
