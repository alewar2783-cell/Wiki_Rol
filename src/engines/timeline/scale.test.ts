import { describe, expect, it } from "vitest";
import { MAX_YEAR, toDay, yearLength, type Calendar } from "@/engines/calendar";
import {
  dayToX,
  eventSpan,
  fitScale,
  MAX_DAYS_PER_PIXEL,
  MIN_DAYS_PER_PIXEL,
  xToDay,
  zoomAt,
} from ".";

const cal: Pick<Calendar, "epochDay" | "config"> = {
  epochDay: 0,
  config: {
    months: [
      { name: "Albor", days: 30 },
      { name: "Brumal", days: 28 },
    ],
    weekdays: [],
    weekStyle: "continuous",
    eras: [{ name: "Era de Hierro", abbr: "E.H.", startYear: 1 }],
    beforeEra: { name: "Antes del Cataclismo", abbr: "A.C." },
  },
};

describe("eventSpan", () => {
  it("con precisión de año o mes ocupa todo el año o el mes", () => {
    expect(eventSpan(cal, { startDay: 0, endDay: null, precision: "year" })).toEqual({
      from: 0,
      to: 57,
    });
    expect(eventSpan(cal, { startDay: 41, endDay: null, precision: "month" })).toEqual({
      from: 30,
      to: 57,
    });
    expect(eventSpan(cal, { startDay: 41, endDay: 60, precision: "month" })).toEqual({
      from: 30,
      to: 87,
    });
  });

  it("con precisión de día usa los días tal cual, también negativos", () => {
    expect(eventSpan(cal, { startDay: -3, endDay: null, precision: "day" })).toEqual({
      from: -3,
      to: -3,
    });
    expect(eventSpan(cal, { startDay: -3, endDay: 5, precision: "day" })).toEqual({
      from: -3,
      to: 5,
    });
    expect(eventSpan(cal, { startDay: -1, endDay: null, precision: "year" })).toEqual({
      from: -58,
      to: -1,
    });
  });

  it("un día calculado con meses de 30 sigue dando un tramo válido con meses de 28", () => {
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
    const startDay = toDay(longer, { year: 3, month: 1, day: 30 });
    const span = eventSpan(cal, { startDay, endDay: null, precision: "month" });
    expect(span.from).toBeLessThanOrEqual(startDay);
    expect(span.to).toBeGreaterThanOrEqual(startDay);
  });

  it("no se sale de los años del calendario", () => {
    const length = yearLength(cal.config);
    const last = toDay(cal, { year: MAX_YEAR, month: 0, day: 1 }) + length - 1;
    expect(eventSpan(cal, { startDay: 1e12, endDay: null, precision: "year" })).toEqual({
      from: last - length + 1,
      to: last,
    });
    const first = toDay(cal, { year: -MAX_YEAR, month: 0, day: 1 });
    expect(eventSpan(cal, { startDay: -1e12, endDay: null, precision: "day" })).toEqual({
      from: first,
      to: first,
    });
  });
});

describe("dayToX y xToDay", () => {
  it.each([
    { fromDay: 0, daysPerPixel: 1 / 80 },
    { fromDay: -1234.567, daysPerPixel: 3.7 },
    { fromDay: 99.9, daysPerPixel: 4000 },
    { fromDay: -5e7, daysPerPixel: 1 / 3 },
  ])("van y vuelven (%o)", (s) => {
    for (const d of [-100_000, -58, -1, 0, 1, 57, 12_345]) {
      expect(xToDay(s, dayToX(s, d))).toBe(d);
    }
  });

  it("un píxel dentro de un día da ese día", () => {
    const s = { fromDay: 0, daysPerPixel: 1 / 80 };
    expect(xToDay(s, 79)).toBe(0);
    expect(xToDay(s, 81)).toBe(1);
    expect(xToDay(s, -1)).toBe(-1);
  });
});

describe("zoomAt", () => {
  it("deja fijo el día bajo el cursor", () => {
    const s = { fromDay: -40, daysPerPixel: 2 };
    for (const factor of [0.5, 1.25, 3]) {
      const z = zoomAt(s, 300, factor);
      expect(z.daysPerPixel).toBeCloseTo(2 * factor);
      expect(dayToX(z, 560)).toBeCloseTo(300);
    }
  });

  it("respeta los límites", () => {
    const s = { fromDay: 0, daysPerPixel: 1 };
    expect(zoomAt(s, 100, 1e-9).daysPerPixel).toBe(MIN_DAYS_PER_PIXEL);
    expect(zoomAt(s, 100, 1e9).daysPerPixel).toBe(MAX_DAYS_PER_PIXEL);
    expect(dayToX(zoomAt(s, 100, 1e9), 100)).toBeCloseTo(100);
  });
});

describe("fitScale", () => {
  it("sin tramos muestra un año desde el día 0", () => {
    expect(fitScale([], 800)).toEqual({ fromDay: 0, daysPerPixel: 365 / 800 });
    expect(fitScale([], 800, 58)).toEqual({ fromDay: 0, daysPerPixel: 58 / 800 });
  });

  it.each([800, 1, 0])("con un solo día da una escala finita (ancho %i)", (width) => {
    const s = fitScale([{ id: "a", from: 5, to: 5 }], width);
    expect(Number.isFinite(s.daysPerPixel)).toBe(true);
    expect(Number.isFinite(s.fromDay)).toBe(true);
    expect(s.daysPerPixel).toBeGreaterThan(0);
  });

  it("deja todos los tramos a la vista, centrados", () => {
    const s = fitScale(
      [
        { id: "a", from: -500, to: -400 },
        { id: "b", from: 900, to: 999 },
      ],
      800,
    );
    expect(dayToX(s, -500)).toBeCloseTo(40);
    expect(dayToX(s, 1000)).toBeCloseTo(760);
  });
});
