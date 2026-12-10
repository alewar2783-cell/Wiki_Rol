import { describe, expect, test } from "vitest";
import { exampleCalendar, MAX_YEAR, toDay } from "@/engines/calendar";
import { calendarInputSchema } from "./parse";
import {
  dateFromInput,
  draftErrors,
  draftFrom,
  jumpYear,
  removeEra,
  monthsChanged,
  datesShift,
  shiftMonth,
  toInput,
  dateDraft,
  dateValue,
  commitDate,
  readYearFilter,
  yearFilter,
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
    expect(datesShift(source, draft)).toBe(false);
    expect(datesShift(source, { ...draft, epochDay: "7" })).toBe(true);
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

describe("la fecha de una ficha", () => {
  const calendar = { epochDay: exampleCalendar.epochDay, config: exampleCalendar.config };
  const draft = { era: 0, year: "1", month: "1", day: "12" };

  test("va y vuelve entre el valor y los campos", () => {
    const value = { day: 41, precision: "day" as const };
    expect(dateDraft(calendar, value)).toEqual(draft);
    expect(dateValue(calendar, draft)).toEqual(value);
  });

  test("la precisión sale de lo completado", () => {
    expect(dateValue(calendar, { ...draft, day: "" })).toEqual({ day: 30, precision: "month" });
    expect(dateValue(calendar, { ...draft, month: "" })).toEqual({ day: 0, precision: "year" });
    expect(dateValue(calendar, { ...draft, year: "" })).toEqual({ day: null, precision: "year" });
    expect(dateDraft(calendar, { day: 30, precision: "month" })).toEqual({ ...draft, day: "" });
    expect(dateDraft(calendar, { day: 0, precision: "year" })).toEqual({
      ...draft,
      month: "",
      day: "",
    });
    // sin fecha arranca en la última era
    expect(dateDraft(calendar, { day: null, precision: "day" })).toEqual({
      era: 0,
      year: "",
      month: "",
      day: "",
    });
  });

  test("cuenta hacia atrás en la era anterior", () => {
    const value = dateValue(calendar, { era: -1, year: "1", month: "0", day: "1" });
    expect(value).toEqual({ day: -360, precision: "day" });
    expect(dateDraft(calendar, value!)).toEqual({ era: -1, year: "1", month: "0", day: "1" });
  });

  test("recorta el día y el año; un número a medias no guarda nada", () => {
    expect(dateValue(calendar, { ...draft, day: "99" })).toEqual({ day: 59, precision: "day" });
    expect(dateValue(calendar, { ...draft, day: "-3" })).toEqual({ day: 30, precision: "day" });
    expect(dateValue(calendar, { ...draft, month: "40" })?.day).toBe(11 * 30 + 11);
    expect(dateValue(calendar, { ...draft, year: "9e9", month: "" })?.day).toBe(
      (MAX_YEAR - 1) * 360,
    );
    expect(dateValue(calendar, { ...draft, year: "1.5" })).toBeUndefined();
    expect(dateValue(calendar, { ...draft, day: "1.5" })).toBeUndefined();
  });
});

describe("commitDate", () => {
  const calendar = exampleCalendar;
  const stored = { day: 41, precision: "day" } as const;
  const draft = dateDraft(calendar, stored);

  test("un número a medias no se guarda ni borra lo guardado", () => {
    const written = { ...draft, year: "" };
    expect(commitDate(calendar, written, stored, stored, true)).toEqual({
      draft: written,
      sent: stored,
      save: null,
    });
  });

  test("sin cambios no guarda", () => {
    expect(commitDate(calendar, draft, stored, stored, false).save).toBeNull();
  });

  test("lo enviado que no llegó a guardarse se puede reintentar", () => {
    const written = { ...draft, day: "13" };
    const first = commitDate(calendar, written, stored, stored, false);
    expect(first.save).toEqual({ day: 42, precision: "day" });
    // la base no confirmó: lo guardado sigue igual
    expect(commitDate(calendar, written, first.sent, stored, false).save).toEqual(first.save);
  });

  test("volver al valor guardado mientras hay otro en camino también guarda", () => {
    const sent = { day: 42, precision: "day" } as const;
    expect(commitDate(calendar, draft, sent, stored, false).save).toEqual(stored);
  });

  test("vaciar el año borra la fecha", () => {
    expect(commitDate(calendar, { ...draft, year: "" }, stored, stored, false).save).toEqual({
      day: null,
      precision: "year",
    });
  });
});

describe("filtro de fechas de la tabla", () => {
  const calendar = exampleCalendar;

  test("arma el filtro con el primer día del año de esa era", () => {
    const day = toDay(calendar, { year: 3, month: 0, day: 1 });
    const input = { op: "<", era: 0, year: "3" } as const;
    expect(yearFilter(calendar, input)).toBe(`<${day}`);
    expect(readYearFilter(calendar, `<${day}`)).toEqual(input);
  });

  test("sin año (o con algo raro) no filtra", () => {
    expect(yearFilter(calendar, { op: ">=", era: 0, year: "" })).toBe("");
    expect(readYearFilter(calendar, "")).toBeNull();
    expect(readYearFilter(calendar, "hola")).toBeNull();
  });
});
