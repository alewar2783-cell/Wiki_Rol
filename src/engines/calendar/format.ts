import { toDate } from "./convert";
import type { Calendar, CalendarConfig, Era, Precision } from "./types";

// Eras y texto de las fechas: «12 de Brumal de 1203 E.H.».

/**
 * La era de un año interno y el número que ese año tiene en ella. `index` -1 es la era anterior.
 * Sin era anterior, los años 0 o menores usan la primera era y su número interno.
 */
export function eraOf(
  config: CalendarConfig,
  year: number,
): { era: Era | { name: string; abbr: string } | null; number: number; index: number } {
  if (year < 1 && config.beforeEra) {
    return { era: config.beforeEra, number: 1 - year, index: -1 };
  }
  const index = Math.max(
    0,
    config.eras.findLastIndex((era) => era.startYear <= year),
  );
  const era = config.eras[index] ?? null;
  return { era, number: year - (era?.startYear ?? 1) + 1, index };
}

/** La inversa de eraOf: el año interno del año `number` de la era `index`. */
export function yearFromEra(config: CalendarConfig, index: number, number: number): number {
  if (index < 0) return 1 - number;
  return (config.eras[index]?.startYear ?? 1) + number - 1;
}

export function formatDate(
  calendar: Pick<Calendar, "epochDay" | "config">,
  day: number,
  precision: Precision,
): string {
  const date = toDate(calendar, day);
  const { era, number } = eraOf(calendar.config, date.year);
  const year = era ? `${number} ${era.abbr}` : String(number);
  if (precision === "year") return year;
  const month = `${calendar.config.months[date.month]?.name} de ${year}`;
  return precision === "month" ? month : `${date.day} de ${month}`;
}
