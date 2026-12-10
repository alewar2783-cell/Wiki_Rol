import { describe, expect, test } from "vitest";
import { exampleCalendar } from "@/engines/calendar";
import { calendarConfigSchema, calendarInputSchema, parseCalendars } from "./parse";

const id = "11111111-1111-4111-8111-111111111111";
const moon = { name: "Selene", cycleDays: 29, offsetDays: 0, color: "plata", secret: false };
const input = {
  name: "Eldoria",
  epochDay: 0,
  config: exampleCalendar.config,
  moons: [moon],
};
const stored = { ...input, id, isDefault: true, moons: [{ ...moon, id }] };
const accepts = (change: Record<string, unknown>) =>
  calendarInputSchema.safeParse({ ...input, ...change }).success;

describe("calendarInputSchema", () => {
  test("acepta el calendario de ejemplo", () => {
    expect(calendarInputSchema.safeParse(exampleCalendar).success).toBe(true);
  });

  test("recorta el nombre y exige de 1 a 60 letras", () => {
    expect(calendarInputSchema.parse({ ...input, name: "  Eldoria " }).name).toBe("Eldoria");
    expect(accepts({ name: "   " })).toBe(false);
    expect(accepts({ name: "a".repeat(60) })).toBe(true);
    expect(accepts({ name: "a".repeat(61) })).toBe(false);
    expect(accepts({ moons: [{ ...moon, name: "" }] })).toBe(false);
    expect(accepts({ moons: [{ ...moon, name: "a".repeat(61) }] })).toBe(false);
  });

  test("el ciclo de una luna va de 2 a 1000 días", () => {
    for (const [cycleDays, ok] of [
      [1, false],
      [2, true],
      [1000, true],
      [1001, false],
      [2.5, false],
    ] as const) {
      expect(accepts({ moons: [{ ...moon, cycleDays }] })).toBe(ok);
    }
  });

  test("como mucho 6 lunas", () => {
    expect(accepts({ moons: Array(6).fill(moon) })).toBe(true);
    expect(accepts({ moons: Array(7).fill(moon) })).toBe(false);
  });

  test("el día de arranque y el desfase no pasan de ±1e12", () => {
    expect(accepts({ epochDay: -1e12, moons: [{ ...moon, offsetDays: 1e12 }] })).toBe(true);
    expect(accepts({ epochDay: 1e12 + 1 })).toBe(false);
    expect(accepts({ epochDay: -1e12 - 1 })).toBe(false);
    expect(accepts({ moons: [{ ...moon, offsetDays: 1e12 + 1 }] })).toBe(false);
    expect(accepts({ moons: [{ ...moon, offsetDays: -1e12 - 1 }] })).toBe(false);
  });

  test("un color fuera de la lista se rechaza", () => {
    expect(accepts({ moons: [{ ...moon, color: "rosa" }] })).toBe(false);
  });
});

describe("calendarConfigSchema", () => {
  test("rechaza lo que rechaza el motor", () => {
    expect(calendarConfigSchema.safeParse({ ...exampleCalendar.config, months: [] }).success).toBe(
      false,
    );
  });

  test("no admite una era anterior sin eras", () => {
    const config = { ...exampleCalendar.config, eras: [] };
    expect(calendarConfigSchema.safeParse(config).success).toBe(false);
    expect(calendarConfigSchema.safeParse({ ...config, beforeEra: null }).success).toBe(true);
  });
});

describe("parseCalendars", () => {
  test("conserva el válido y descarta el que no tiene meses", () => {
    const broken = { ...stored, config: { ...stored.config, months: [] } };
    expect(parseCalendars([broken, stored])).toEqual([stored]);
  });

  test("sin datos devuelve una lista vacía", () => {
    expect(parseCalendars(null)).toEqual([]);
    expect(parseCalendars({})).toEqual([]);
  });
});
