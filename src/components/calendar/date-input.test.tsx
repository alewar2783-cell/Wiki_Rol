import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { exampleCalendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import { DateInput } from "./date-input";

const calendar = { ...exampleCalendar, id: "c1", isDefault: true, moons: [] };
const render = (day: number | null, precision: "year" | "month" | "day" = "day") =>
  renderToStaticMarkup(
    <DateInput calendar={calendar} value={{ day, precision }} onChange={() => {}} />,
  );

describe("DateInput", () => {
  test("ofrece las eras, incluida la anterior", () => {
    const html = render(null);
    expect(html).toContain("Antes del Cataclismo");
    expect(html).toContain("Era de Hierro");
  });

  test("muestra la fecha guardada", () => {
    const html = render(41);
    expect(html).toContain('value="1"');
    expect(html).toContain('value="12"');
    expect(html).toContain('<option value="1" selected="">Brumal</option>');
  });

  test("sin mes no se puede escribir el día", () => {
    const day = new RegExp(`<input[^>]*disabled=""[^>]*aria-label="${es.calendar.date.day}"`);
    expect(render(0, "year")).toMatch(day);
    expect(render(41)).not.toMatch(day);
  });
});
