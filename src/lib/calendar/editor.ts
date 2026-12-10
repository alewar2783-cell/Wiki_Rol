import {
  type Calendar,
  type CalendarConfig,
  eraOf,
  toDate,
  toDay,
  MAX_YEAR,
  type MoonColor,
  validateCalendar,
  yearFromEra,
} from "@/engines/calendar";
import { es } from "@/i18n/es";
import type { DateValue } from "@/lib/infobox/schema";

// Lo que la pantalla y el editor de calendarios calculan sin React: el borrador del formulario y los límites al navegar.

type Source = Pick<Calendar, "name" | "epochDay" | "config"> & {
  moons: Omit<Calendar["moons"][number], "id">[];
};

/** Los números se guardan como texto: así se puede escribir «-» o dejar un campo vacío sin que se llene solo. */
export type Draft = {
  name: string;
  epochDay: string;
  months: { name: string; days: string }[];
  weekdays: string[];
  weekStyle: CalendarConfig["weekStyle"];
  /** `startsAt`: en qué año de la era anterior empieza; en la primera no se usa. */
  eras: { name: string; abbr: string; startsAt: string }[];
  beforeEra: CalendarConfig["beforeEra"];
  moons: {
    name: string;
    cycleDays: string;
    offsetDays: string;
    color: MoonColor;
    secret: boolean;
  }[];
};

const toNumber = (text: string) => (text.trim() === "" ? Number.NaN : Number(text));

export function draftFrom({ name, epochDay, config, moons }: Source): Draft {
  return {
    name,
    epochDay: String(epochDay),
    months: config.months.map((month) => ({ name: month.name, days: String(month.days) })),
    weekdays: [...config.weekdays],
    weekStyle: config.weekStyle,
    eras: config.eras.map((era, index) => ({
      name: era.name,
      abbr: era.abbr,
      startsAt: String(era.startYear - (config.eras[index - 1]?.startYear ?? 1) + 1),
    })),
    beforeEra: config.beforeEra ? { ...config.beforeEra } : null,
    moons: moons.map((moon) => ({
      name: moon.name,
      cycleDays: String(moon.cycleDays),
      offsetDays: String(moon.offsetDays),
      color: moon.color,
      secret: moon.secret,
    })),
  };
}

export function toInput(draft: Draft): Source {
  let start = 1;
  const eras = draft.eras.map(({ name, abbr, startsAt }, index) => {
    if (index > 0) start += toNumber(startsAt) - 1;
    return { name, abbr, startYear: start };
  });
  return {
    name: draft.name,
    epochDay: toNumber(draft.epochDay),
    config: {
      months: draft.months.map((month) => ({ name: month.name, days: toNumber(month.days) })),
      weekdays: draft.weekdays,
      weekStyle: draft.weekStyle,
      eras,
      // sin eras no puede haber una «anterior»
      beforeEra: eras.length > 0 ? draft.beforeEra : null,
    },
    moons: draft.moons.map((moon) => ({
      name: moon.name,
      cycleDays: toNumber(moon.cycleDays),
      offsetDays: toNumber(moon.offsetDays),
      color: moon.color,
      secret: moon.secret,
    })),
  };
}

/** Quita una era sin mover de año a las que quedan (cada `startsAt` es relativo a la anterior). */
export function removeEra(eras: Draft["eras"], index: number): Draft["eras"] {
  // al quitar la primera, la que pasa a depender de otra base es la tercera
  const merged = Math.max(index, 1);
  const next = eras[merged + 1];
  const sum = toNumber(eras[merged]?.startsAt ?? "") + toNumber(next?.startsAt ?? "") - 1;
  return eras
    .map((era, at) =>
      at === merged + 1 && Number.isFinite(sum) ? { ...era, startsAt: String(sum) } : era,
    )
    .filter((_, at) => at !== index);
}

const badName = (name: string) => name.trim().length < 1 || name.trim().length > 60;
/** El mismo tope que exige la base para los números de día. */
const badDay = (day: number) => !Number.isInteger(day) || Math.abs(day) > 1_000_000_000_000;

/** Todo lo que impide guardar, listo para mostrar. */
export function draftErrors(draft: Draft): string[] {
  const input = toInput(draft);
  const messages = es.calendar.editor.errors;
  const errors = validateCalendar(input.config);
  if (badName(input.name)) errors.push(messages.name);
  if (badDay(input.epochDay)) errors.push(messages.epochDay);
  if (input.moons.some((moon) => badName(moon.name))) errors.push(messages.moonName);
  if (
    input.moons.some(
      ({ cycleDays }) => !Number.isInteger(cycleDays) || cycleDays < 2 || cycleDays > 1000,
    )
  ) {
    errors.push(messages.cycleDays);
  }
  if (input.moons.some((moon) => badDay(moon.offsetDays))) errors.push(messages.offsetDays);
  return errors;
}

/** ¿Cambia cómo se leen las fechas ya guardadas por culpa de los meses? Renombrarlos no cuenta. */
export function monthsChanged(saved: CalendarConfig, draft: Draft): boolean {
  return (
    saved.months.length !== draft.months.length ||
    saved.months.some((month, index) => month.days !== toNumber(draft.months[index]?.days ?? ""))
  );
}

const clampYear = (year: number) => Math.min(MAX_YEAR, Math.max(-MAX_YEAR, year));

/** El mes anterior (-1) o siguiente (1), o null si se saldría de ±MAX_YEAR. */
export function shiftMonth(
  months: number,
  year: number,
  month: number,
  step: 1 | -1,
): { year: number; month: number } | null {
  const next = month + step;
  const result =
    next < 0
      ? { year: year - 1, month: months - 1 }
      : next >= months
        ? { year: year + 1, month: 0 }
        : { year, month: next };
  return Math.abs(result.year) > MAX_YEAR ? null : result;
}

/** La era y el año con los que se abre «Ir a fecha», dentro de lo que el campo acepta. */
export function jumpYear(config: CalendarConfig, year: number): { era: number; year: string } {
  const { number, index } = eraOf(config, year);
  return { era: index, year: String(clampYear(number)) };
}

/** «Ir a fecha»: el año escrito es el de la era elegida (-1, la anterior). Null si no es un entero. */
export function dateFromInput(
  config: CalendarConfig,
  era: number,
  year: string,
  month: number,
): { year: number; month: number } | null {
  const number = toNumber(year);
  if (!Number.isInteger(number)) return null;
  return {
    year: clampYear(yearFromEra(config, era, number)),
    month: Math.min(config.months.length - 1, Math.max(0, month)),
  };
}

/** Los campos del editor de una fecha. `month` cuenta desde 0; vacío = sin completar. */
export type DateDraft = { era: number; year: string; month: string; day: string };

export function dateDraft(
  calendar: Pick<Calendar, "epochDay" | "config">,
  value: DateValue,
): DateDraft {
  if (value.day === null) {
    // lo más probable es que una fecha nueva sea de la era en curso
    return { era: Math.max(0, calendar.config.eras.length - 1), year: "", month: "", day: "" };
  }
  const date = toDate(calendar, value.day);
  const { number, index } = eraOf(calendar.config, date.year);
  return {
    era: index,
    year: String(number),
    month: value.precision === "year" ? "" : String(date.month),
    day: value.precision === "day" ? String(date.day) : "",
  };
}

/** El valor a guardar: la precisión sale de lo completado. Undefined si hay un número a medias. */
export function dateValue(
  calendar: Pick<Calendar, "epochDay" | "config">,
  draft: DateDraft,
): DateValue | undefined {
  if (draft.year.trim() === "") return { day: null, precision: "year" };
  const at = dateFromInput(calendar.config, draft.era, draft.year, Number(draft.month));
  if (!at) return undefined;
  if (draft.month === "") {
    return { day: toDay(calendar, { year: at.year, month: 0, day: 1 }), precision: "year" };
  }
  const first = toDay(calendar, { ...at, day: 1 });
  if (draft.day.trim() === "") return { day: first, precision: "month" };
  const day = Number(draft.day);
  if (!Number.isInteger(day)) return undefined;
  // toDay no recorta: un día de más caería en el mes siguiente
  const length = calendar.config.months[at.month]?.days ?? 1;
  return { day: first + Math.min(length, Math.max(1, day)) - 1, precision: "day" };
}
