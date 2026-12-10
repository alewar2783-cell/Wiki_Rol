import {
  type Calendar,
  MAX_YEAR,
  type Precision,
  toDate,
  toDay,
  yearLength,
} from "@/engines/calendar";
import { MAX_DAYS_PER_PIXEL, MIN_DAYS_PER_PIXEL, type Scale, type Span } from "./types";

type Source = Pick<Calendar, "epochDay" | "config">;

/** El primer y el último día que el calendario sabe leer (años de ±MAX_YEAR). */
export function dayRange(calendar: Source): { min: number; max: number } {
  const min = toDay(calendar, { year: -MAX_YEAR, month: 0, day: 1 });
  return { min, max: min + (2 * MAX_YEAR + 1) * yearLength(calendar.config) - 1 };
}

/** Los días que ocupa un evento: con precisión de año o mes, todo el año o el mes. */
export function eventSpan(
  calendar: Source,
  event: { startDay: number; endDay: number | null; precision: Precision },
): { from: number; to: number } {
  const { min, max } = dayRange(calendar);
  const clamp = (day: number) => Math.min(max, Math.max(min, day));
  const from = clamp(event.startDay);
  const to = clamp(event.endDay ?? event.startDay);
  if (event.precision === "day") return { from, to };

  const first = toDate(calendar, from);
  const last = toDate(calendar, to);
  const byYear = event.precision === "year";
  const lastMonth = byYear ? calendar.config.months.length - 1 : last.month;
  return {
    from: toDay(calendar, { year: first.year, month: byYear ? 0 : first.month, day: 1 }),
    to: toDay(calendar, {
      year: last.year,
      month: lastMonth,
      day: calendar.config.months[lastMonth]?.days ?? 1,
    }),
  };
}

export function dayToX(s: Scale, day: number): number {
  return (day - s.fromDay) / s.daysPerPixel;
}

/** El día entero que cae bajo x. */
export function xToDay(s: Scale, x: number): number {
  const day = s.fromDay + x * s.daysPerPixel;
  // El redondeo de la ida y vuelta no tiene que caer en el día anterior
  const near = Math.round(day);
  return Math.abs(day - near) < 1e-5 ? near : Math.floor(day);
}

const clampZoom = (daysPerPixel: number) =>
  Math.min(MAX_DAYS_PER_PIXEL, Math.max(MIN_DAYS_PER_PIXEL, daysPerPixel));

/** `factor` multiplica los días por píxel: menor que 1 acerca, mayor que 1 aleja. */
export function zoomAt(s: Scale, x: number, factor: number): Scale {
  const daysPerPixel = clampZoom(s.daysPerPixel * factor);
  return { fromDay: s.fromDay + x * (s.daysPerPixel - daysPerPixel), daysPerPixel };
}

/** La escala que muestra todos los tramos, con un 5 % de margen a cada lado. */
export function fitScale(spans: Span[], width: number, yearDays = 365): Scale {
  const pixels = Math.max(1, width);
  if (spans.length === 0) return { fromDay: 0, daysPerPixel: clampZoom(yearDays / pixels) };
  const from = spans.reduce((min, span) => Math.min(min, span.from), Infinity);
  const end = spans.reduce((max, span) => Math.max(max, span.to + 1), -Infinity);
  const daysPerPixel = clampZoom((end - from) / (pixels * 0.9));
  return { fromDay: (from + end) / 2 - (pixels / 2) * daysPerPixel, daysPerPixel };
}
