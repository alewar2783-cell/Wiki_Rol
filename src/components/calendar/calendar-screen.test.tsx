import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type Calendar, exampleCalendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import { CalendarScreen } from "./calendar-screen";

const base: Calendar = {
  ...exampleCalendar,
  id: "c1",
  isDefault: false,
  moons: [],
};

describe("CalendarScreen", () => {
  it("arranca en el predeterminado, en el primer mes del año 1", () => {
    const calendars = [base, { ...base, id: "c2", name: "El bueno", isDefault: true }];
    const html = renderToStaticMarkup(<CalendarScreen calendars={calendars} />);
    expect(html).toMatch(/<option value="c2" selected="">El bueno<\/option>/);
    expect(html).toContain("Albor · 1 E.H.");
    expect(html).toContain(es.calendar.screen.goTo);
  });
});
