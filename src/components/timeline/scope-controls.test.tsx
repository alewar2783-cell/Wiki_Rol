import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { type Calendar, exampleCalendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import type { CampaignScope, TimelineEvent } from "@/lib/timeline/types";
import { canMark, MarkPanel, ScopeFilterSelect, validFilter } from "./scope-controls";
import { TimelineCanvas } from "./timeline-canvas";
import { TimelineList } from "./timeline-list";

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/server/actions/timelines", () => ({}));

const text = es.timeline.scope;
const calendar: Calendar = { ...exampleCalendar, id: "c1", isDefault: true, moons: [] };
const campaigns: CampaignScope[] = [
  {
    id: "k1",
    name: "Cenizas",
    startDay: 100,
    playthroughs: [
      { id: "p1", name: "Mesa A", currentDay: 120 },
      { id: "p2", name: "Mesa B", currentDay: 150 },
    ],
  },
  {
    id: "k2",
    name: "Brasas",
    startDay: null,
    playthroughs: [{ id: "p3", name: "Mesa C", currentDay: null }],
  },
];
const event = (id: string, playthroughId: string | null, name: string | null): TimelineEvent => ({
  id,
  laneId: null,
  title: `Evento ${id}`,
  summary: "",
  startDay: 130,
  endDay: null,
  precision: "day",
  page: null,
  playthroughId,
  playthroughName: name,
});

describe("el filtro y las marcas", () => {
  it("el filtro ofrece todo, lo común, cada campaña y cada partida", () => {
    const html = renderToStaticMarkup(
      <ScopeFilterSelect campaigns={campaigns} filter={{ kind: "all" }} onFilter={() => {}} />,
    );
    for (const label of [
      text.all,
      text.common,
      text.campaign("Cenizas"),
      text.playthrough("Mesa B", "Cenizas"),
    ]) {
      expect(html).toContain(label);
    }
  });

  it("sin campañas no hay nada que mostrar", () => {
    expect(canMark([])).toEqual({ start: false, today: false });
    expect(canMark([{ ...campaigns[1]!, playthroughs: [] }])).toEqual({
      start: true,
      today: false,
    });
    const html = renderToStaticMarkup(
      <>
        <ScopeFilterSelect campaigns={[]} filter={{ kind: "all" }} onFilter={() => {}} />
        <MarkPanel
          kind="start"
          worldSlug="m"
          calendar={calendar}
          campaigns={[]}
          onDone={() => {}}
        />
      </>,
    );
    expect(html).toBe("");
  });

  it("mover el «hoy» deja elegir la partida", () => {
    const html = renderToStaticMarkup(
      <MarkPanel
        kind="today"
        worldSlug="m"
        calendar={calendar}
        campaigns={campaigns}
        onDone={() => {}}
      />,
    );
    expect(html).toContain(text.moveToday);
    expect(html).toContain("Mesa B (Cenizas)");
  });

  it("un filtro que ya no existe vuelve a «Todo»", () => {
    expect(validFilter({ kind: "campaign", id: "nada" }, campaigns)).toEqual({ kind: "all" });
    expect(validFilter({ kind: "playthrough", id: "p2" }, campaigns)).toEqual({
      kind: "playthrough",
      id: "p2",
    });
  });
});

describe("marcas en el dibujo y la lista", () => {
  const marks = (filter: Parameters<typeof import("@/lib/timeline/partidas").scopeMarks>[1]) =>
    import("@/lib/timeline/partidas").then((one) => one.scopeMarks(campaigns, filter));

  it("una banderita por campaña con inicio y un hoy por partida con fecha, con su nombre", async () => {
    const html = renderToStaticMarkup(
      <TimelineCanvas
        calendar={calendar}
        lanes={[]}
        events={[]}
        scale={{ fromDay: 0, daysPerPixel: 0.5 }}
        width={600}
        marks={await marks({ kind: "all" })}
        onSelect={() => {}}
        onZoomCluster={() => {}}
      />,
    );
    expect(html.match(/data-mark="start"/g)).toHaveLength(1);
    expect(html.match(/data-mark="today"/g)).toHaveLength(2);
    expect(html).toContain(text.startFlag("Cenizas"));
    expect(html).toContain(text.today("Mesa A"));
    expect(html).toContain(text.today("Mesa B"));
    expect(html).not.toContain("Brasas");
  });

  it("con el filtro de una partida, solo su hoy", async () => {
    const html = renderToStaticMarkup(
      <TimelineCanvas
        calendar={calendar}
        lanes={[]}
        events={[]}
        scale={{ fromDay: 0, daysPerPixel: 0.5 }}
        width={600}
        marks={await marks({ kind: "playthrough", id: "p2" })}
        onSelect={() => {}}
        onZoomCluster={() => {}}
      />,
    );
    expect(html).toContain(text.today("Mesa B"));
    expect(html).not.toContain(text.today("Mesa A"));
  });

  it("la lista pone las marcas como filas en su lugar por fecha y etiqueta los eventos de partida", async () => {
    const html = renderToStaticMarkup(
      <TimelineList
        calendar={calendar}
        lanes={[]}
        events={[event("a", null, null), event("b", "p1", "Mesa A")]}
        marks={await marks({ kind: "all" })}
        onSelect={() => {}}
      />,
    );
    expect(html.match(/data-mark=/g)).toHaveLength(3);
    expect(html).toContain(text.tag("Mesa A"));
    expect(html.indexOf(text.startFlag("Cenizas"))).toBeLessThan(html.indexOf("Evento a"));
    expect(html.indexOf("Evento a")).toBeLessThan(html.indexOf(text.today("Mesa B")));
  });

  it("dos marcas del mismo día escriben su nombre en filas distintas", () => {
    const html = renderToStaticMarkup(
      <TimelineCanvas
        calendar={calendar}
        lanes={[]}
        events={[]}
        scale={{ fromDay: 0, daysPerPixel: 0.5 }}
        width={600}
        marks={[
          { key: "start:k1", kind: "start", day: 100, name: "Cenizas" },
          { key: "today:p1", kind: "today", day: 100, name: "Mesa A" },
        ]}
        onSelect={() => {}}
        onZoomCluster={() => {}}
      />,
    );
    const tops = [...html.matchAll(/data-mark="[^>]*top:(\d+)px/g)].map((one) => Number(one[1]));
    expect(tops).toHaveLength(2);
    expect(Math.abs(tops[0]! - tops[1]!)).toBeGreaterThanOrEqual(24);
  });
});
