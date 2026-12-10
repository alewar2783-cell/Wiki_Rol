import { describe, expect, test } from "vitest";
import { exampleCalendar, MAX_YEAR } from "@/engines/calendar";
import { calendarInputSchema } from "./parse";
import {
  dateFromInput,
  draftErrors,
  draftFrom,
  jumpYear,
  removeEra,
  monthsChanged,
  shiftMonth,
  toInput,
} from "./editor";

const config = {
  ...exampleCalendar.config,
  eras: [
    { name: "Uno", abbr: "U", startYear: 1 },
    { name: "Dos", abbr: "D", startYear: 501 },
    { name: "Tres", abbr: "T", startYear: 701 },
  ],
};
const source = { ...exampleCalendar, config };

describe("borrador del editor", () => {
  test("ida y vuelta sin cambios", () => {
    expect(toInput(draftFrom(source))).toEqual(source);
    expect(calendarInputSchema.safeParse(toInput(draftFrom(source))).success).toBe(true);
    expect(draftErrors(draftFrom(source))).toEqual([]);
  });

  test("cada era dice en qué año de la anterior empieza", () => {
    const draft = draftFrom(source);
    expect(draft.eras.map((era) => era.startsAt)).toEqual(["1", "501", "201"]);
  });

  test("sin eras no queda era anterior", () => {
    const draft = { ...draftFrom(source), eras: [] };
    expect(toInput(draft).config.beforeEra).toBeNull();
    expect(draftErrors(draft)).toEqual([]);
  });

  test("lo que no se puede guardar da errores", () => {
    const draft = draftFrom(source);
    for (const broken of [
      { ...draft, name: " " },
      { ...draft, epochDay: "" },
      { ...draft, months: [] },
      { ...draft, moons: [{ ...draft.moons[0]!, cycleDays: "1" }] },
      { ...draft, moons: [{ ...draft.moons[0]!, name: "" }] },
      { ...draft, moons: [{ ...draft.moons[0]!, offsetDays: "1.5" }] },
    ]) {
      expect(draftErrors(broken)).not.toEqual([]);
    }
  });

  test("solo avisa si cambia cuántos días tienen los meses", () => {
    const draft = draftFrom(source);
    expect(monthsChanged(config, draft)).toBe(false);
    const renamed = draft.months.map((month) => ({ ...month, name: `${month.name}!` }));
    expect(monthsChanged(config, { ...draft, months: renamed })).toBe(false);
    expect(monthsChanged(config, { ...draft, months: draft.months.slice(1) })).toBe(true);
  });
});

describe("navegación", () => {
  test("pasa de año", () => {
    expect(shiftMonth(12, 1, 11, 1)).toEqual({ year: 2, month: 0 });
    expect(shiftMonth(12, 1, 0, -1)).toEqual({ year: 0, month: 11 });
  });

  test("no sale de ±MAX_YEAR", () => {
    expect(shiftMonth(12, MAX_YEAR, 11, 1)).toBeNull();
    expect(shiftMonth(12, -MAX_YEAR, 0, -1)).toBeNull();
  });

  test("«Ir a fecha» usa el año de la era y se recorta", () => {
    expect(dateFromInput(config, 1, "3", 2)).toEqual({ year: 503, month: 2 });
    expect(dateFromInput(config, -1, "5", 0)).toEqual({ year: -4, month: 0 });
    expect(dateFromInput(config, 0, "9999999999", 0)).toEqual({ year: MAX_YEAR, month: 0 });
    expect(dateFromInput(config, -1, "9999999999", 0)).toEqual({ year: -MAX_YEAR, month: 0 });
    expect(dateFromInput(config, 0, "", 0)).toBeNull();
    expect(dateFromInput(config, 0, "1.5", 0)).toBeNull();
    expect(dateFromInput(config, 0, "3", 99)).toEqual({ year: 3, month: 11 });
  });
});

describe("quitar una era", () => {
  const starts = (index: number) =>
    toInput({
      ...draftFrom(source),
      eras: removeEra(draftFrom(source).eras, index),
    }).config.eras.map((era) => era.startYear);

  test("las que quedan no se mueven de año", () => {
    expect(starts(1)).toEqual([1, 701]);
    expect(starts(2)).toEqual([1, 501]);
  });

  test("al quitar la primera, la segunda pasa al año 1 y las demás no se mueven", () => {
    expect(starts(0)).toEqual([1, 701]);
  });
});

test("el año con el que se abre «Ir a fecha» no pasa de MAX_YEAR", () => {
  expect(jumpYear(config, -MAX_YEAR)).toEqual({ era: -1, year: String(MAX_YEAR) });
  expect(jumpYear(config, 503)).toEqual({ era: 1, year: "3" });
});
