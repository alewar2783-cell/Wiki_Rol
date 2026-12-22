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
/** Un punto del eje, en píxeles. */
export type Point = { id: string; x: number };
/** Una etiqueta unida al eje en `x`; `center` es donde se dibuja (cerca del borde se corre para que entre). */
export type Pill = Point & { center: number; size: number };
/** Una pastilla puesta en su fila; con varios `ids` es un grupo, que va de `x` a `to`. */
export type Placed = {
  ids: string[];
  row: number;
  x: number;
  center: number;
  size: number;
  to: number;
};
