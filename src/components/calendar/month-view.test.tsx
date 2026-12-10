import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type Calendar, exampleCalendar } from "@/engines/calendar";
import { MonthView } from "./month-view";

const calendar: Calendar = {
  id: "c1",
  name: "Prueba",
  epochDay: 0,
  isDefault: true,
  config: {
    ...exampleCalendar.config,
    months: [
      { name: "Albor", days: 30 },
      { name: "Brumal", days: 28 },
    ],
  },
  moons: exampleCalendar.moons.map((moon, index) => ({ ...moon, id: `m${index}` })),
};

const render = (value: Calendar, selectedDay: number | null = null) =>
  renderToStaticMarkup(
    <MonthView calendar={value} year={1} month={1} selectedDay={selectedDay} onSelect={() => {}} />,
  );

const count = (html: string, pattern: RegExp) => html.match(pattern)?.length ?? 0;

describe("MonthView", () => {
  it("dibuja los 28 días de Brumal", () => {
    expect(count(render(calendar), /data-day="/g)).toBe(28);
  });

  it("con semana de 7 sale una grilla con sus encabezados", () => {
    const html = render(calendar);
    expect(html).toContain('data-view="grid"');
    expect(html).toContain("repeat(7,");
    for (const name of calendar.config.weekdays) expect(html).toContain(name);
  });

  it("con semana de 10 días o sin semana sale una lista", () => {
    const ten = Array.from({ length: 10 }, (_, index) => `Día ${index}`);
    for (const weekdays of [ten, []]) {
      const html = render({ ...calendar, config: { ...calendar.config, weekdays } });
      expect(html).toContain('data-view="list"');
      expect(html).not.toContain('data-view="grid"');
      expect(count(html, /data-day="/g)).toBe(28);
    }
  });

  it("cada día lleva un <title> por luna recibida", () => {
    const html = render(calendar);
    expect(count(html, /<title>Selene: [^<]+<\/title>/g)).toBe(28);
    expect(count(html, /<title>Ira: [^<]+<\/title>/g)).toBe(28);
    const one = render({ ...calendar, moons: calendar.moons.slice(0, 1) });
    expect(count(one, /<title>/g)).toBe(28);
  });

  it("marca el día elegido", () => {
    // Brumal empieza el día 30
    expect(count(render(calendar, 30), /aria-pressed="true"/g)).toBe(1);
  });
});
