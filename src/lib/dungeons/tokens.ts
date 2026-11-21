import type { Rect } from "./types";

// Fichas de jugadores en una mazmorra (mazmorras 2b): tipo, color y dónde poner una ficha nueva. Funciones
// puras, sin React: se prueban solas.

/** Una ficha en el piso de una mazmorra. `participationId` nulo = ficha suelta (sin jugador). */
export type Token = {
  id: string;
  participationId: string | null;
  label: string;
  floorId: string;
  col: number;
  row: number;
};

/** Los 8 colores de las fichas: variables del tema (se adaptan a cada tema y quedan estables por orden). */
export const TOKEN_COLORS = [
  "var(--wiki-link)",
  "var(--wiki-success)",
  "var(--wiki-danger)",
  "var(--vis-private)",
  "var(--vis-unknown)",
  "var(--wiki-accent)",
  "var(--wiki-link-missing)",
  "var(--wiki-text-muted)",
] as const;

/** El color de la ficha número `index` (según su orden en la lista de jugadores); da la vuelta tras el octavo. */
export function tokenColor(index: number): string {
  const n = Number.isFinite(index) ? Math.trunc(index) : 0;
  return (
    TOKEN_COLORS[((n % TOKEN_COLORS.length) + TOKEN_COLORS.length) % TOKEN_COLORS.length] ?? ""
  );
}

/** Lleva una casilla al interior del piso (las fracciones se redondean hacia abajo). */
export function clampToFloor(
  col: number,
  row: number,
  cols: number,
  rows: number,
): { col: number; row: number } {
  const clamp = (n: number, size: number): number =>
    Math.max(0, Math.min(Math.floor(Number.isFinite(n) ? n : 0), size - 1));
  return { col: clamp(col, cols), row: clamp(row, rows) };
}

type Cell = { col: number; row: number };

/**
 * Dónde poner una ficha nueva sin pisar otra. `tokens` son las fichas DE ESE PISO. Busca, fila por fila, la
 * primera casilla libre de la sala `near` (la sala del grupo) o, sin ella, de la primera sala; sin salas, desde
 * (0,0). Si esa zona está llena, sigue por el resto del piso. `null` si el piso entero está ocupado.
 */
export function nextFreeCell(
  tokens: readonly { col: number; row: number }[],
  rooms: readonly Rect[],
  cols: number,
  rows: number,
  near?: Rect | null,
): Cell | null {
  if (cols < 1 || rows < 1) return null;
  const taken = new Set(tokens.map((token) => `${token.col},${token.row}`));
  const firstFree = (area: Rect): Cell | null => {
    const c1 = Math.min(area.x + area.w, cols);
    const r1 = Math.min(area.y + area.h, rows);
    for (let row = Math.max(area.y, 0); row < r1; row++) {
      for (let col = Math.max(area.x, 0); col < c1; col++) {
        if (!taken.has(`${col},${row}`)) return { col, row };
      }
    }
    return null;
  };
  const preferred = near ?? rooms[0];
  return (preferred ? firstFree(preferred) : null) ?? firstFree({ x: 0, y: 0, w: cols, h: rows });
}
