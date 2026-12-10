import { describe, expect, it } from "vitest";
import { MAX_YEAR, monthGrid, toDate, toDay, weekdayOf, yearLength, type Calendar } from ".";

const cal: Pick<Calendar, "epochDay" | "config"> = {
  epochDay: 0,
  config: {
    months: [
      { name: "Albor", days: 30 },
      { name: "Brumal", days: 28 },
    ],
    weekdays: ["a", "b", "c"],
    weekStyle: "continuous",
    eras: [{ name: "Era de Hierro", abbr: "E.H.", startYear: 1 }],
    beforeEra: { name: "Antes del Cataclismo", abbr: "A.C." },
  },
};
const monthly = { ...cal, config: { ...cal.config, weekStyle: "monthly" as const } };

describe("toDate y toDay", () => {
  it("suma los días de los meses", () => {
    expect(yearLength(cal.config)).toBe(58);
  });

  it("convierte el día de arranque, el anterior y el año siguiente", () => {
    expect(toDate(cal, 0)).toEqual({ year: 1, month: 0, day: 1 });
    expect(toDate(cal, -1)).toEqual({ year: 0, month: 1, day: 28 });
    expect(toDate(cal, 58)).toEqual({ year: 2, month: 0, day: 1 });
    expect(toDate(cal, 30)).toEqual({ year: 1, month: 1, day: 1 });
  });

  it.each([0, 123])("va y vuelve sin perder días (arranque %i)", (epochDay) => {
    const shifted = { ...cal, epochDay };
    for (let day = -5000; day <= 5000; day++) {
      expect(toDay(shifted, toDate(shifted, day))).toBe(day);
    }
  });

  it("no deja salir los años del límite", () => {
    expect(toDate(cal, toDay(cal, { year: 5e9, month: 0, day: 1 })).year).toBe(MAX_YEAR);
    expect(toDate(cal, toDay(cal, { year: -5e9, month: 0, day: 1 })).year).toBe(-MAX_YEAR);
  });

  it("un día guardado con meses de 30 sigue siendo una fecha válida con meses más cortos", () => {
    const longer = {
      ...cal,
      config: {
        ...cal.config,
        months: [
          { name: "Albor", days: 30 },
          { name: "Brumal", days: 30 },
        ],
      },
    };
    const day = toDay(longer, { year: 3, month: 1, day: 30 });
    const date = toDate(cal, day);
    expect(date.day).toBeGreaterThanOrEqual(1);
    expect(date.day).toBeLessThanOrEqual(cal.config.months[date.month]!.days);
    expect(toDay(cal, date)).toBe(day);
  });
});

describe("weekdayOf", () => {
  it("continua: sigue de largo, también antes del arranque", () => {
    expect(weekdayOf(cal, 0)).toBe(0);
    expect(weekdayOf(cal, -1)).toBe(2);
    expect(weekdayOf(cal, 30)).toBe(0);
    expect(weekdayOf({ ...cal, epochDay: 5 }, 5)).toBe(0);
  });

  it("mensual: cada mes arranca en el primer día", () => {
    expect(weekdayOf(monthly, 0)).toBe(0);
    expect(weekdayOf(monthly, 30)).toBe(0);
    expect(weekdayOf(monthly, 58)).toBe(0);
    expect(weekdayOf(monthly, 31)).toBe(1);
    expect(weekdayOf(monthly, -28)).toBe(0);
  });

  it("sin días de semana no hay día", () => {
    expect(weekdayOf({ ...cal, config: { ...cal.config, weekdays: [] } }, 3)).toBeNull();
  });
});

describe("monthGrid", () => {
  it("devuelve los días del mes y las casillas vacías previas", () => {
    const grid = monthGrid(cal, 1, 1);
    expect(grid.leading).toBe(0);
    expect(grid.days).toHaveLength(28);
    expect(grid.days[0]).toEqual({ day: 30, dayOfMonth: 1 });
    expect(grid.days[27]).toEqual({ day: 57, dayOfMonth: 28 });
    // Año 2, Albor: el día 58 cae en el segundo día de la semana
    expect(monthGrid(cal, 2, 0).leading).toBe(1);
    expect(monthGrid(monthly, 2, 0).leading).toBe(0);
  });

  it("sin semana no hay casillas vacías y un mes que no existe no tiene días", () => {
    const plain = { ...cal, config: { ...cal.config, weekdays: [] } };
    expect(monthGrid(plain, 2, 0).leading).toBe(0);
    expect(monthGrid(cal, 1, 9)).toEqual({ leading: 0, days: [] });
  });
});
