import { describe, expect, it } from "vitest";
import { exampleCalendar, validateCalendar, type CalendarConfig } from ".";

const base = exampleCalendar.config;
const errors = (changes: Partial<CalendarConfig>) => validateCalendar({ ...base, ...changes });
const month = { name: "Albor", days: 30 };
const era = (startYear: number) => ({ name: "Era", abbr: "E.", startYear });

describe("validateCalendar", () => {
  it("acepta el ejemplo y las configuraciones en el límite", () => {
    expect(validateCalendar(base)).toEqual([]);
    expect(errors({ months: Array(40).fill({ name: "M", days: 200 }) })).toEqual([]);
    expect(errors({ weekdays: [], eras: [], beforeEra: null })).toEqual([]);
    expect(errors({ weekdays: Array(20).fill("d") })).toEqual([]);
  });

  it.each<[string, Partial<CalendarConfig>]>([
    ["0 meses", { months: [] }],
    ["41 meses", { months: Array(41).fill(month) }],
    ["mes de 0 días", { months: [{ name: "Albor", days: 0 }] }],
    ["mes de 201 días", { months: [{ name: "Albor", days: 201 }] }],
    ["mes con días partidos", { months: [{ name: "Albor", days: 1.5 }] }],
    ["mes sin nombre", { months: [{ name: " ", days: 3 }] }],
    ["1 solo día de semana", { weekdays: ["a"] }],
    ["21 días de semana", { weekdays: Array(21).fill("d") }],
    ["día de semana sin nombre", { weekdays: ["a", ""] }],
    ["eras desordenadas", { eras: [era(1), era(50), era(20)] }],
    ["primera era que no empieza en 1", { eras: [era(2)] }],
    ["era fuera del límite", { eras: [era(1), era(1_000_001)] }],
    ["era sin abreviatura", { eras: [{ name: "Era", abbr: "", startYear: 1 }] }],
    ["era anterior sin nombre", { beforeEra: { name: "", abbr: "A." } }],
  ])("marca un error: %s", (_, changes) => {
    expect(errors(changes)).toHaveLength(1);
  });
});

describe("exampleCalendar", () => {
  it("trae 12 meses de 30 días, semana de 7 y una luna secreta", () => {
    expect(base.months).toHaveLength(12);
    expect(base.months.every((item) => item.days === 30)).toBe(true);
    expect(base.weekdays).toHaveLength(7);
    expect(base.weekStyle).toBe("continuous");
    expect(exampleCalendar.moons.map((moon) => [moon.name, moon.cycleDays, moon.secret])).toEqual([
      ["Selene", 29, false],
      ["Ira", 41, true],
    ]);
  });
});
