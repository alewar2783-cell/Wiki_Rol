import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { type Calendar, exampleCalendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import { AddToTimelineView } from "./add-from-page";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/server/actions/timelines", () => ({}));
vi.mock("@/server/actions/search", () => ({ searchWorld: vi.fn(async () => []) }));

const text = es.timeline.fromPage;
const calendar: Calendar = { ...exampleCalendar, id: "c1", isDefault: true, moons: [] };
const data = {
  timelines: [
    {
      id: "t1",
      name: "Historia general",
      description: "",
      calendarId: "c1",
      position: "a0",
      visibility: "all" as const,
      visibleTo: [],
    },
  ],
  calendars: [calendar],
  lanes: { t1: [{ id: "l1", name: "Reino Norte", color: "rojo" as const, position: "a0" }] },
  groups: { campaigns: [], playthroughs: [], characters: [], participations: [] },
  expansions: [],
  campaigns: [],
};

const view = (state: Parameters<typeof AddToTimelineView>[0]["state"]) =>
  renderToStaticMarkup(
    <AddToTimelineView
      worldSlug="mundo"
      pageId="p1"
      pageTitle="Fundación de Varn"
      state={state}
      onOpen={() => {}}
      onClose={() => {}}
    />,
  );

describe("AddToTimeline", () => {
  it("cerrado es solo el botón", () => {
    const html = view({ status: "closed" });
    expect(html).toContain(text.add);
    expect(html).not.toContain(es.timeline.edit.newEvent);
  });

  it("mientras carga, el botón no se puede volver a tocar", () => {
    const html = view({ status: "loading" });
    expect(html).toContain('disabled=""');
    expect(html).toContain(es.panel.loading);
  });

  it("sin líneas, ofrece ir a crear una", () => {
    const html = view({ status: "ready", data: { ...data, timelines: [] } });
    expect(html).toContain(es.timeline.screen.noTimelines);
    expect(html).toContain('href="/w/mundo/linea"');
    expect(html).toContain(text.goCreate);
    expect(html).not.toContain(es.timeline.edit.newEvent);
  });

  it("con líneas, abre el formulario con el título y la página puestos", () => {
    const html = view({ status: "ready", data });
    expect(html).toContain(es.timeline.edit.newEvent);
    expect(html).toContain('value="Fundación de Varn"');
    expect(html).toContain(es.timeline.edit.linkedPage("Fundación de Varn"));
    expect(html).toContain("Reino Norte");
  });

  it("sin fecha todavía no pregunta la partida, aunque haya campañas", () => {
    const campaigns = [
      {
        id: "c1",
        name: "Cenizas",
        startDay: 0,
        playthroughs: [{ id: "p1", name: "Mesa A", currentDay: null }],
      },
    ];
    const html = view({ status: "ready", data: { ...data, campaigns } });
    expect(html).not.toContain(es.timeline.partida.question);
  });

  it("si falta el calendario de la línea, lo dice y deja cerrar", () => {
    const html = view({ status: "ready", data: { ...data, calendars: [] } });
    expect(html).toContain(es.timeline.screen.loadError);
    expect(html).toContain(es.timeline.screen.close);
    expect(html).not.toContain(es.timeline.edit.newEvent);
  });

  it("si no se pudo leer, lo dice y deja reintentar", () => {
    const html = view({ status: "error", message: "No anduvo" });
    expect(html).toContain("No anduvo");
    expect(html).toContain(text.add);
    expect(html).not.toContain('disabled=""');
  });
});
