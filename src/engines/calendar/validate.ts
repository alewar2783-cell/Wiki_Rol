import {
  type CalendarConfig,
  MAX_MONTH_DAYS,
  MAX_MONTHS,
  MAX_WEEKDAYS,
  MAX_YEAR,
  MIN_WEEKDAYS,
} from "./types";

const blank = (text: string) => text.trim() === "";

/** Los errores de una configuración, listos para mostrar. Vacío si se puede guardar. */
export function validateCalendar(config: CalendarConfig): string[] {
  const { months, weekdays, eras, beforeEra } = config;
  const errors: string[] = [];

  if (months.length < 1 || months.length > MAX_MONTHS) {
    errors.push(`El calendario tiene que tener entre 1 y ${MAX_MONTHS} meses.`);
  }
  if (months.some((month) => blank(month.name))) {
    errors.push("Todos los meses necesitan un nombre.");
  }
  if (months.some(({ days }) => !Number.isInteger(days) || days < 1 || days > MAX_MONTH_DAYS)) {
    errors.push(`Cada mes tiene que tener entre 1 y ${MAX_MONTH_DAYS} días.`);
  }

  if (weekdays.length !== 0 && (weekdays.length < MIN_WEEKDAYS || weekdays.length > MAX_WEEKDAYS)) {
    errors.push(
      `La semana tiene que tener entre ${MIN_WEEKDAYS} y ${MAX_WEEKDAYS} días, o ninguno.`,
    );
  }
  if (weekdays.some(blank)) {
    errors.push("Todos los días de la semana necesitan un nombre.");
  }

  if (eras.some((era) => blank(era.name) || blank(era.abbr))) {
    errors.push("Todas las eras necesitan un nombre y una abreviatura.");
  }
  if (eras.length > 0 && eras[0]?.startYear !== 1) {
    errors.push("La primera era tiene que empezar en el año 1.");
  }
  if (eras.some((era, index) => index > 0 && era.startYear <= (eras[index - 1]?.startYear ?? 0))) {
    errors.push("Cada era tiene que empezar después de la anterior.");
  }
  if (eras.some(({ startYear }) => !Number.isInteger(startYear) || startYear > MAX_YEAR)) {
    errors.push(`Las eras tienen que empezar en un año entero, como mucho el ${MAX_YEAR}.`);
  }
  if (beforeEra && (blank(beforeEra.name) || blank(beforeEra.abbr))) {
    errors.push("La era anterior necesita un nombre y una abreviatura.");
  }

  return errors;
}
