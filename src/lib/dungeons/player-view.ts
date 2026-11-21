import { DEFAULT_CELL, MAX_CELL, MIN_CELL } from "@/components/dungeons/zoom-bar";
import { stackOffsets } from "./token-view";
import type { PlayerToken } from "./player-types";

// Cuentas puras de la vista de jugadores (mazmorras, etapa 3): el zoom «ajustar» a un contenedor y dónde cae
// cada ficha. Sin React ni DOM: se prueban solas. Los topes de zoom son los del editor (`zoom-bar.tsx`) para que el
// jugador y el GM vean casillas del mismo orden de tamaño.

/** En pantalla completa (una TV) las casillas pueden crecer más que en el editor. */
export const FULLSCREEN_MAX_CELL = 96;

export type FitLimits = { min?: number; max?: number };

const isPositive = (n: number): boolean => Number.isFinite(n) && n > 0;

/**
 * El lado de casilla (en píxeles, entero) con el que el piso entero cabe en un contenedor de `containerW × containerH`,
 * llevado a [`min`, `max`] (por defecto los del zoom del editor). Si ni con el mínimo cabe, gana el mínimo: el plano
 * se desplaza en vez de volverse ilegible. Con medidas que no sirven (contenedor aún sin medir, piso vacío) da el
 * tamaño por defecto del editor.
 */
export function fitCell(
  containerW: number,
  containerH: number,
  cols: number,
  rows: number,
  limits: FitLimits = {},
): number {
  const min = limits.min ?? MIN_CELL;
  const max = Math.max(min, limits.max ?? MAX_CELL);
  const clamp = (value: number) => Math.min(max, Math.max(min, value));
  if (![containerW, containerH, cols, rows].every(isPositive)) return clamp(DEFAULT_CELL);
  return clamp(Math.floor(Math.min(containerW / cols, containerH / rows)));
}

/** Tamaño en píxeles del plano de `cols × rows` casillas de lado `cell`. */
export function gridPixels(cols: number, rows: number, cell: number): { w: number; h: number } {
  return { w: cols * cell, h: rows * cell };
}

/** ¿Los jugadores ven la casilla (col, row)? Fuera del piso, no. `visible` es el texto 0/1 de `PlayerDungeon`. */
export function isCellVisible(visible: string, cols: number, col: number, row: number): boolean {
  if (!Number.isInteger(col) || !Number.isInteger(row) || col < 0 || row < 0 || col >= cols) {
    return false;
  }
  return visible[row * cols + col] === "1";
}

export type TokenPlacement = {
  token: PlayerToken;
  /** Esquina de arriba a la izquierda de su casilla, en píxeles del plano. */
  x: number;
  y: number;
  /** Centro de la ficha, en píxeles del plano (ya corrido si comparte casilla con otra). */
  cx: number;
  cy: number;
};

/** Dónde cae una ficha sola en su casilla (sin apilar con otras). */
export function tokenCell(
  token: Pick<PlayerToken, "col" | "row">,
  cell: number,
): { x: number; y: number; cx: number; cy: number } {
  return {
    x: token.col * cell,
    y: token.row * cell,
    cx: (token.col + 0.5) * cell,
    cy: (token.row + 0.5) * cell,
  };
}

/**
 * Las fichas con su lugar en el plano, en un orden estable (por id) para que el apilado no salte de un dibujo al
 * siguiente. Dos o más fichas en la misma casilla se corren entre sí (la misma regla que la pantalla «Dirigir»).
 */
export function tokenPlacements(
  tokens: readonly PlayerToken[],
  cell: number,
): TokenPlacement[] {
  const ordered = [...tokens].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const shifts = stackOffsets(ordered);
  return ordered.map((token) => {
    const at = tokenCell(token, cell);
    const shift = shifts[token.id] ?? { dx: 0, dy: 0 };
    return { token, ...at, cx: at.cx + shift.dx * cell, cy: at.cy + shift.dy * cell };
  });
}
