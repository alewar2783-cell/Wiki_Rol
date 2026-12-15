import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { type Calendar, exampleCalendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import type { Column, Entry } from "@/lib/collections/table";
import { pageHref } from "@/lib/page-path";
import { CollectionTimeline, dateColumnOf, timelineEvents } from "./collection-timeline";

vi.mock("@/server/actions/requests", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/server/actions/timelines", () => ({}));

const calendar: Calendar = { ...exampleCalendar, id: "c1", isDefault: true, moons: [] };

const column = (id: string, over: Partial<Column> = {}): Column => ({
  id,
  key: id,
  label: id,
  type: "date",
  options: [],
  relation: { collectionId: null, multiple: false },
  position: "a0",
  calendar,
  visibility: null,
  visibleTo: [],
  ...over,
});
const entry = (id: string, cells: Entry["cells"] = {}): Entry => ({
  id,
  title: `Entrada ${id}`,
  icon: null,
  knownByActive: true,
  visibility: null,
  cells,
  cellVisibility: {},
});
const dated = entry("a", { nace: { day: 41, precision: "month" } });
const undated = entry("b", { nace: { day: null, precision: "year" } });
const render = (columns: Column[], entries: Entry[]) =>
  renderToStaticMarkup(
    <CollectionTimeline
      worldSlug="mundo"
      columns={columns}
      entries={entries}
      total={2}
      dateColumn=""
      onDateColumn={() => {}}
    />,
  );

describe("CollectionTimeline", () => {
  it("cada entrada con fecha es un evento de un solo carril, con su enlace", () => {
    expect(timelineEvents([dated, undated, entry("c")], "nace")).toEqual([
      {
        id: "a",
        laneId: null,
        title: "Entrada a",
        summary: "",
        startDay: 41,
        endDay: null,
        precision: "month",
        page: { id: "a", title: "Entrada a", icon: null },
        playthroughId: null,
        playthroughName: null,
      },
    ]);
  });

  it("usa la columna elegida, o la primera de fecha si no está", () => {
    const columns = [column("n", { type: "text", calendar: null }), column("x"), column("y")];
    expect(dateColumnOf(columns, "y")?.id).toBe("y");
    expect(dateColumnOf(columns, "borrada")?.id).toBe("x");
    expect(dateColumnOf([columns[0]!], "")).toBeUndefined();
  });

  it("lista aparte las entradas sin fecha, con su enlace", () => {
    const html = render([column("nace")], [dated, undated]);
    expect(html).toContain(es.collections.undated(1));
    expect(html).toContain("Entrada b");
    expect(html).toContain(`href="${pageHref("mundo", "b", "Entrada b")}"`);
    expect(html).not.toContain("Entrada a");
  });

  it("sin columnas «Fecha» avisa", () => {
    const html = render([column("n", { type: "text", calendar: null })], [entry("a")]);
    expect(html).toContain(es.collections.noDateColumn);
  });

  it("si el calendario fue borrado o no se pudo leer, lo dice", () => {
    expect(render([column("nace", { calendar: null })], [dated])).toContain(
      es.calendar.date.deleted,
    );
    expect(render([column("nace", { calendar: null, calendarError: true })], [dated])).toContain(
      es.calendar.date.unavailable,
    );
  });

  it("si la búsqueda no deja ninguna, no habla de fechas", () => {
    const html = render([column("nace")], []);
    expect(html).toContain(es.collections.noMatches);
    expect(html).not.toContain(es.collections.noDated);
  });

  it("sin ninguna fecha cargada lo dice", () => {
    expect(render([column("nace")], [undated])).toContain(es.collections.noDated);
  });
});
