import { type Calendar, formatDate, toDate, toDay, yearLength } from "@/engines/calendar";
import { dayRange, dayToX } from "./scale";
import type { EraBand, Scale, Tick } from "./types";

// Las marcas del eje y las franjas de las eras.

type Source = Pick<Calendar, "epochDay" | "config">;
type Mark = { day: number; label: string; major: boolean };

/** La distancia mínima entre dos marcas, en píxeles. */
const MIN_GAP = 70;

/** Días (de a `step`) o, con `step` null, solo el primero de cada mes que mida lo suficiente. */
function monthMarks(
  calendar: Source,
  first: number,
  last: number,
  step: number | null,
  minDays: number,
): Mark[] {
  const marks: Mark[] = [];
  const end = toDate(calendar, last).year;
  for (let year = toDate(calendar, first).year; year <= end; year++) {
    calendar.config.months.forEach(({ name, days }, month) => {
      const start = toDay(calendar, { year, month, day: 1 });
      // Un mes más corto que la distancia entre marcas se queda sin marca
      if (days < (step ?? minDays)) return;
      const size = step ?? days;
      for (let offset = 0; offset + size <= days; offset += size) {
        const day = start + offset;
        if (day < first || day > last) continue;
        const major = offset === 0 && (step !== null || month === 0);
        let label = step === null ? name : `${offset + 1} de ${name}`;
        if (major) label = formatDate(calendar, day, step === null ? "year" : "month");
        marks.push({ day, label, major });
      }
    });
  }
  return marks;
}

/** Una marca cada `step` años, en números redondos también antes de la era 1. */
function yearMarks(calendar: Source, first: number, last: number, step: number): Mark[] {
  const marks: Mark[] = [];
  const from = toDate(calendar, first).year;
  const to = toDate(calendar, last).year;
  const add = (year: number, number: number) => {
    const day = toDay(calendar, { year, month: 0, day: 1 });
    if (day < first || day > last) return;
    marks.push({
      day,
      label: formatDate(calendar, day, "year"),
      major: number % (step * 10) === 0,
    });
  };

  let start = from;
  if (calendar.config.beforeEra) {
    // El año interno 0 es el 1 de la era anterior, que cuenta hacia atrás
    const lowest = Math.max(1, 1 - to);
    for (let n = Math.floor((1 - from) / step) * step; n >= lowest; n -= step) add(1 - n, n);
    start = Math.max(1, from);
  }
  for (let year = Math.ceil(start / step) * step; year <= to; year += step) add(year, year);
  return marks;
}

/** La unidad más fina que deje al menos 70 px entre marcas: días, meses o años de a 1, 10, 100… */
export function ticks(calendar: Source, s: Scale, width: number): Tick[] {
  const range = dayRange(calendar);
  const first = Math.max(range.min, Math.ceil(s.fromDay - MIN_GAP * s.daysPerPixel));
  const last = Math.min(range.max, Math.floor(s.fromDay + (width + MIN_GAP) * s.daysPerPixel));
  if (first > last) return [];

  const minDays = MIN_GAP * s.daysPerPixel - 1e-9;
  const step = Math.max(1, Math.ceil(minDays));
  const longest = Math.max(...calendar.config.months.map((month) => month.days));

  let marks: Mark[];
  // Se saltean días mientras entren al menos cuatro marcas en un mes
  if (step === 1 || step * 4 <= longest) {
    marks = monthMarks(calendar, first, last, step, minDays);
  } else if (longest >= minDays) {
    marks = monthMarks(calendar, first, last, null, minDays);
  } else {
    let years = 1;
    while (years * yearLength(calendar.config) < minDays) years *= 10;
    marks = yearMarks(calendar, first, last, years);
  }
  return marks.map((mark) => ({ ...mark, x: dayToX(s, mark.day) }));
}

/** Las franjas de fondo de las eras, recortadas a la pantalla. */
export function eraBands(calendar: Source, s: Scale, width: number): EraBand[] {
  const { eras, beforeEra } = calendar.config;
  const range = dayRange(calendar);
  const startOf = (year: number) => toDay(calendar, { year, month: 0, day: 1 });
  const list = eras.map((era, index) => ({
    label: era.name,
    from: index === 0 ? (beforeEra ? startOf(1) : range.min) : startOf(era.startYear),
    end: index + 1 < eras.length ? startOf(eras[index + 1]!.startYear) : range.max + 1,
  }));
  if (beforeEra) list.unshift({ label: beforeEra.name, from: range.min, end: startOf(1) });

  return list.flatMap(({ label, from, end }) => {
    const x = Math.max(0, dayToX(s, from));
    const right = Math.min(width, dayToX(s, end));
    return right > x ? [{ x, width: right - x, label }] : [];
  });
}
