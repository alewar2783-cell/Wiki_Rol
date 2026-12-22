import { describe, expect, it } from "vitest";
import { MAX_YEAR, toDate, toDay, type Calendar } from "@/engines/calendar";
import { dayToX, eraBands, ticks, type Scale } from ".";

type Source = Pick<Calendar, "epochDay" | "config">;

const cal: Source = {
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
const plain: Source = { ...cal, config: { ...cal.config, beforeEra: null, eras: [] } };

/** Solo las marcas en pantalla (con 70 px de margen). */
const visible = (calendar: Source, s: Scale, width: number) =>
  ticks(calendar, s, width).filter((tick) => tick.x >= -70 && tick.x <= width + 70);
const labels = (calendar: Source, s: Scale, width = 800) =>
  visible(calendar, s, width).map((tick) => tick.label);

describe("ticks", () => {
  it("al máximo acercamiento marca cada día", () => {
    const list = visible(cal, { fromDay: 29, daysPerPixel: 1 / 80 }, 400);
    expect(list.map((t) => t.day)).toEqual([29, 30, 31, 32, 33, 34]);
    expect(list.map((t) => t.label).slice(0, 3)).toEqual([
      "30 de Albor",
      "Brumal de 1 E.H.",
      "2 de Brumal",
    ]);
    expect(list[1]).toMatchObject({ major: true, x: 80 });
  });

  it("a 20 px por día salta días para no encimar las marcas", () => {
    const list = visible(cal, { fromDay: 0, daysPerPixel: 1 / 20 }, 800);
    expect(list.map((t) => t.day).slice(0, 8)).toEqual([0, 4, 8, 12, 16, 20, 24, 30]);
    expect(list[1]!.label).toBe("5 de Albor");
  });

  it("después marca meses, y después años", () => {
    expect(labels(cal, { fromDay: 0, daysPerPixel: 0.3 }, 200)).toEqual([
      "1 E.H.",
      "Brumal",
      "2 E.H.",
    ]);
    // Brumal mide menos de 70 px: se queda sin marca
    expect(labels(cal, { fromDay: 0, daysPerPixel: 0.42 }, 200)).toEqual(["1 E.H.", "2 E.H."]);
    expect(labels(cal, { fromDay: 0, daysPerPixel: 0.8 }, 200)).toEqual([
      "1 E.H.",
      "2 E.H.",
      "3 E.H.",
      "4 E.H.",
    ]);
  });

  it("muy alejado marca miles de años", () => {
    const list = ticks(cal, { fromDay: 0, daysPerPixel: 4000 }, 800);
    expect(list.map((t) => t.label)).toContain("10000 E.H.");
    expect(list.map((t) => t.label)).toContain("20000 E.H.");
  });

  it("antes de la era 1 las marcas también son números redondos", () => {
    const list = visible(cal, { fromDay: -58 * 29, daysPerPixel: 6 }, 400);
    expect(list.map((t) => t.label)).toEqual([
      "30 A.C.",
      "20 A.C.",
      "10 A.C.",
      "10 E.H.",
      "20 E.H.",
    ]);
    expect(labels(cal, { fromDay: -58 * 150, daysPerPixel: 58 }, 200)).toContain("100 A.C.");
  });

  it("los años van de a 1, 2, 5, 10, 20… y se destaca la decena siguiente", () => {
    const step = (daysPerPixel: number) => {
      const list = ticks(plain, { fromDay: 0, daysPerPixel }, 800);
      return Math.round(((list[1]!.x - list[0]!.x) * daysPerPixel) / 58);
    };
    expect([1, 2, 5, 10, 20, 50].map((pixels) => step((58 * pixels) / 75))).toEqual([
      1, 2, 5, 10, 20, 50,
    ]);
    const major = ticks(cal, { fromDay: 0, daysPerPixel: (58 * 20) / 75 }, 800).filter(
      (one) => one.major,
    );
    expect(major.map((one) => one.label)).toContain("100 E.H.");
    expect(major.map((one) => one.label)).not.toContain("20 E.H.");
  });

  it("sin era anterior sigue con años negativos", () => {
    expect(labels(plain, { fromDay: -58 * 25, daysPerPixel: 6 }, 300)).toEqual([
      "-30",
      "-20",
      "-10",
      "0",
      "10",
    ]);
  });

  it("al saltear días marca el primero de un mes corto si entra, sin depender del scroll", () => {
    const feast: Source = {
      ...cal,
      config: {
        ...cal.config,
        months: [
          { name: "Largo", days: 40 },
          { name: "Fiesta", days: 1 },
          { name: "Otro", days: 40 },
        ],
      },
    };
    const list = ticks(feast, { fromDay: 36, daysPerPixel: 1 / 20 }, 200);
    expect(list.map((t) => t.day)).toEqual(expect.arrayContaining([36, 40, 45]));
    expect(list.map((t) => t.day)).not.toContain(41);
    expect(list.map((t) => t.label)).toContain("Fiesta de 1 E.H.");
    const days = (fromDay: number) =>
      ticks(feast, { fromDay, daysPerPixel: 1 / 20 }, 200).map((t) => t.day);
    for (const fromDay of [38, 50, 52, 82]) {
      const other = days(fromDay);
      const common = (d: number) => d >= other[0]! && d <= list.at(-1)!.day;
      expect(other.filter(common)).toEqual(list.map((t) => t.day).filter(common));
    }
  });

  it("cubre una pantalla a cada lado, como el apilado", () => {
    const s = { fromDay: 0, daysPerPixel: 1 };
    const xs = ticks(cal, s, 800).map((t) => t.x);
    expect(Math.min(...xs)).toBe(-696);
    expect(Math.max(...xs)).toBe(1566);
    expect(eraBands(cal, s, 800)).toEqual([
      { x: -800, width: 800, label: "Antes del Cataclismo" },
      { x: 0, width: 1600, label: "Era de Hierro" },
    ]);
  });

  it("nunca pasa de 3 * width/70 + 1 marcas ni las encima", () => {
    const calendars: Source[] = [
      cal,
      plain,
      { ...cal, config: { ...cal.config, months: [{ name: "Único", days: 1 }] } },
      {
        ...cal,
        config: {
          ...cal.config,
          months: [
            { name: "Largo", days: 200 },
            { name: "Fiesta", days: 1 },
          ],
        },
      },
    ];
    for (const calendar of calendars) {
      for (let daysPerPixel = 1 / 80; daysPerPixel <= 4000; daysPerPixel *= 1.17) {
        for (const fromDay of [-100_000, -7, 0, 12_345]) {
          const s = { fromDay, daysPerPixel };
          const list = ticks(calendar, s, 800);
          expect(list.length).toBeLessThanOrEqual((3 * 800) / 70 + 1);
          list.forEach((tick, i) => {
            expect(tick.x).toBe(dayToX(s, tick.day));
            if (i > 0) expect(tick.x - list[i - 1]!.x).toBeGreaterThanOrEqual(70 - 1e-6);
          });
        }
      }
    }
  });

  it("no marca fuera de los años del calendario", () => {
    const end = toDay(cal, { year: MAX_YEAR, month: 0, day: 1 });
    const list = ticks(cal, { fromDay: end, daysPerPixel: 4000 }, 800);
    expect(list.every((t) => toDate(cal, t.day).year <= MAX_YEAR)).toBe(true);
    expect(ticks(cal, { fromDay: 1e12, daysPerPixel: 1 }, 800)).toEqual([]);
  });

  it("con meses de 28 un día calculado con 30 sigue dando marcas", () => {
    expect(ticks(cal, { fromDay: 59.5, daysPerPixel: 1 / 80 }, 300).length).toBeGreaterThan(0);
  });
});

describe("eraBands", () => {
  const eras: Source = {
    ...cal,
    config: {
      ...cal.config,
      eras: [
        { name: "Era de Hierro", abbr: "E.H.", startYear: 1 },
        { name: "Era de Bronce", abbr: "E.B.", startYear: 11 },
      ],
    },
  };

  it("da una franja por era, recortada a la pantalla", () => {
    const bands = eraBands(eras, { fromDay: -580, daysPerPixel: 2 }, 1000);
    expect(bands).toEqual([
      { x: -1000, width: 1290, label: "Antes del Cataclismo" },
      { x: 290, width: 290, label: "Era de Hierro" },
      { x: 580, width: 1420, label: "Era de Bronce" },
    ]);
  });

  it("sin era anterior la primera era sigue hacia atrás", () => {
    const only = { ...eras, config: { ...eras.config, beforeEra: null } };
    expect(eraBands(only, { fromDay: -580, daysPerPixel: 2 }, 100)).toEqual([
      { x: -100, width: 300, label: "Era de Hierro" },
    ]);
  });

  it("sin eras solo queda la anterior, o nada", () => {
    const before = { ...cal, config: { ...cal.config, eras: [] } };
    expect(eraBands(before, { fromDay: -100, daysPerPixel: 1 }, 800)).toEqual([
      { x: -800, width: 900, label: "Antes del Cataclismo" },
    ]);
    expect(eraBands(plain, { fromDay: -100, daysPerPixel: 1 }, 800)).toEqual([]);
  });
});
