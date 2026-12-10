import { type Calendar, type CalendarConfig, type CalendarDate, MAX_YEAR } from "./types";

// Número de día ↔ fecha. Sin años bisiestos (T-01): todos los años duran lo mismo.

type Source = Pick<Calendar, "epochDay" | "config">;

/** Resto siempre positivo: los días anteriores al arranque son negativos. */
export function mod(value: number, divisor: number): number {
  return ((value % divisor) + divisor) % divisor;
}

export function yearLength(config: CalendarConfig): number {
  return config.months.reduce((sum, month) => sum + month.days, 0);
}

export function toDate(calendar: Source, day: number): CalendarDate {
  const { months } = calendar.config;
  const length = yearLength(calendar.config);
  const offset = day - calendar.epochDay;
  let rest = mod(offset, length);
  let month = 0;
  while (rest >= (months[month]?.days ?? Infinity)) {
    rest -= months[month]?.days ?? 0;
    month++;
  }
  return { year: Math.floor(offset / length) + 1, month, day: rest + 1 };
}

/** El año se recorta a ±MAX_YEAR. */
export function toDay(calendar: Source, date: CalendarDate): number {
  const year = Math.min(MAX_YEAR, Math.max(-MAX_YEAR, date.year));
  const before = calendar.config.months
    .slice(0, date.month)
    .reduce((sum, month) => sum + month.days, 0);
  return calendar.epochDay + (year - 1) * yearLength(calendar.config) + before + date.day - 1;
}

/** El índice del día de la semana, o null si el calendario no tiene semana. */
export function weekdayOf(calendar: Source, day: number): number | null {
  const { weekdays, weekStyle } = calendar.config;
  if (weekdays.length === 0) return null;
  const position =
    weekStyle === "monthly" ? toDate(calendar, day).day - 1 : day - calendar.epochDay;
  return mod(position, weekdays.length);
}
