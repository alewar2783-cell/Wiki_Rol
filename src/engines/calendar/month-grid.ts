import { toDay, weekdayOf } from "./convert";
import type { Calendar } from "./types";

/** Las casillas de un mes: cuántas vacías van antes y cada día con su número de día. */
export function monthGrid(
  calendar: Pick<Calendar, "epochDay" | "config">,
  year: number,
  month: number,
): { leading: number; days: { day: number; dayOfMonth: number }[] } {
  const length = calendar.config.months[month]?.days ?? 0;
  if (length === 0) return { leading: 0, days: [] };
  const first = toDay(calendar, { year, month, day: 1 });
  return {
    leading: weekdayOf(calendar, first) ?? 0,
    days: Array.from({ length }, (_, index) => ({ day: first + index, dayOfMonth: index + 1 })),
  };
}
