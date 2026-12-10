import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { exampleCalendar, toDay } from "@/engines/calendar";
import { es } from "@/i18n/es";
import { DateFilter } from "./date-filter";

const calendar = { ...exampleCalendar, id: "c1", isDefault: true, moons: [] };

describe("DateFilter", () => {
  test("muestra el filtro guardado: antes de, era y año", () => {
    const value = `<${toDay(calendar, { year: 3, month: 0, day: 1 })}`;
    const html = renderToStaticMarkup(
      <DateFilter calendar={calendar} label="Nace" value={value} onChange={() => {}} />,
    );
    expect(html).toContain(`<option value="&lt;" selected="">${es.calendar.date.before}</option>`);
    expect(html).toContain(es.calendar.date.from);
    expect(html).toContain("Era de Hierro");
    expect(html).toContain('value="3"');
  });
});
