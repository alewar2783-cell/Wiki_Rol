// Línea de tiempo (TL-03 a TL-07). Lógica pura sobre días de calendario: sin React, sin Supabase.

/** El zoom va de 80 px por día a 4000 días por píxel. */
export const MIN_DAYS_PER_PIXEL = 1 / 80;
export const MAX_DAYS_PER_PIXEL = 4000;

/** `fromDay` es el día (puede tener decimales) que cae en x = 0. */
export type Scale = { fromDay: number; daysPerPixel: number };
/** Días inclusive. */
export type Span = { id: string; from: number; to: number };
export type Tick = { day: number; x: number; label: string; major: boolean };
export type EraBand = { x: number; width: number; label: string };
export type Placed =
  | { kind: "event"; id: string; row: number; x: number; width: number }
  | {
      kind: "cluster";
      ids: string[];
      row: number;
      x: number;
      width: number;
      from: number;
      to: number;
    };
