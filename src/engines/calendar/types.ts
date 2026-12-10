// Calendarios (TL-01, TL-02, TL-09). Lógica pura: sin React, sin Supabase.
// Las fechas se guardan como número de día; el calendario dice cómo se leen.

export const MAX_MONTHS = 40;
export const MAX_MONTH_DAYS = 200;
export const MIN_WEEKDAYS = 2;
export const MAX_WEEKDAYS = 20;
/** Años de ±un millón: así los números de día no salen de los enteros seguros. */
export const MAX_YEAR = 1_000_000;

export const moonColors = ["plata", "rojo", "azul", "verde", "violeta", "dorado"] as const;
export type MoonColor = (typeof moonColors)[number];

/** En orden, desde la luna nueva. */
export const phaseNames = [
  "nueva",
  "creciente",
  "cuarto creciente",
  "gibosa creciente",
  "llena",
  "gibosa menguante",
  "cuarto menguante",
  "menguante",
] as const;
export type PhaseName = (typeof phaseNames)[number];

export type Month = { name: string; days: number };
/** `startYear`: el año interno en que empieza. */
export type Era = { name: string; abbr: string; startYear: number };

export type CalendarConfig = {
  months: Month[];
  weekdays: string[];
  /** `continuous` sigue de largo; en `monthly` cada mes arranca en el primer día. */
  weekStyle: "continuous" | "monthly";
  eras: Era[];
  /** La era que cuenta hacia atrás: el año interno 0 es su año 1. */
  beforeEra: { name: string; abbr: string } | null;
};

export type Moon = {
  id: string;
  name: string;
  cycleDays: number;
  offsetDays: number;
  color: MoonColor;
  secret: boolean;
};

export type Calendar = {
  id: string;
  name: string;
  /** El número de día del primer día del año interno 1. */
  epochDay: number;
  isDefault: boolean;
  config: CalendarConfig;
  moons: Moon[];
};

/** `year` es el año interno; `month` cuenta desde 0 y `day` desde 1. */
export type CalendarDate = { year: number; month: number; day: number };
export type Precision = "year" | "month" | "day";
