import { z } from "zod";

// El ancho en píxeles de las columnas que el jugador cambió a mano en la tabla de objetos. Se
// recuerda en cada dispositivo; lo guardado puede venir roto o ser de una versión vieja.

export type ColumnWidths = Record<string, number>;

export const MIN_COLUMN = 56;
export const MAX_COLUMN = 640;

const stored = z.record(z.string().max(40), z.number().min(MIN_COLUMN).max(MAX_COLUMN));

export function columnsStorageKey(sheetId: string): string {
  return `wiki-sheet-columns:${sheetId}`;
}

export function readColumns(raw: string | null): ColumnWidths {
  if (!raw) return {};
  try {
    const parsed = stored.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

/** Cambia el ancho de una columna, dentro de los límites; nulo vuelve al ancho de siempre. */
export function setColumn(
  widths: ColumnWidths,
  column: string,
  width: number | null,
): ColumnWidths {
  const rest = Object.fromEntries(Object.entries(widths).filter(([key]) => key !== column));
  if (width === null) return rest;
  return { ...rest, [column]: Math.round(Math.min(MAX_COLUMN, Math.max(MIN_COLUMN, width))) };
}
