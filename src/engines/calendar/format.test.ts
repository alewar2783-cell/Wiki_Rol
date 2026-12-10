import { describe, expect, it } from "vitest";
import { eraOf, formatDate, yearFromEra, type Calendar, type CalendarConfig } from ".";

const config: CalendarConfig = {
  months: [
    { name: "Albor", days: 30 },
    { name: "Brumal", days: 28 },
  ],
  weekdays: ["a", "b", "c"],
  weekStyle: "continuous",
  eras: [{ name: "Era de Hierro", abbr: "E.H.", startYear: 1 }],
  beforeEra: { name: "Antes del Cataclismo", abbr: "A.C." },
};
const calendar = (
  changes: Partial<CalendarConfig> = {},
): Pick<Calendar, "epochDay" | "config"> => ({
  epochDay: 0,
  config: { ...config, ...changes },
});

describe("formatDate", () => {
  it("escribe día, mes o año según la precisión", () => {
    expect(formatDate(calendar(), 41, "day")).toBe("12 de Brumal de 1 E.H.");
    expect(formatDate(calendar(), 41, "month")).toBe("Brumal de 1 E.H.");
    expect(formatDate(calendar(), 41, "year")).toBe("1 E.H.");
  });

  it("cuenta hacia atrás en la era anterior", () => {
    expect(formatDate(calendar(), -1, "year")).toBe("1 A.C.");
    expect(formatDate(calendar(), -1, "day")).toBe("28 de Brumal de 1 A.C.");
  });

  it("sin eras muestra el año tal cual", () => {
    expect(formatDate(calendar({ eras: [], beforeEra: null }), -1, "year")).toBe("0");
  });

  it("con eras y sin anterior usa la primera era", () => {
    expect(formatDate(calendar({ beforeEra: null }), -1, "year")).toBe("0 E.H.");
  });
});

describe("eraOf y yearFromEra", () => {
  const two = {
    ...config,
    eras: [...config.eras, { name: "Era de Plata", abbr: "E.P.", startYear: 1203 }],
  };

  it("cada era vuelve a contar desde 1", () => {
    expect(eraOf(two, 1202)).toMatchObject({ number: 1202, index: 0 });
    expect(eraOf(two, 1203)).toMatchObject({ number: 1, index: 1, era: two.eras[1] });
    expect(eraOf(two, 0)).toMatchObject({ number: 1, index: -1, era: two.beforeEra });
  });

  it.each([
    ["con anterior", two],
    ["sin anterior", { ...two, beforeEra: null }],
    ["sin eras", { ...two, eras: [], beforeEra: null }],
  ])("yearFromEra deshace eraOf (%s)", (_, current) => {
    for (const year of [-30, -1, 0, 1, 2, 1202, 1203, 1204, 5000]) {
      const { index, number } = eraOf(current, year);
      expect(yearFromEra(current, index, number)).toBe(year);
    }
  });
});
