import { MAX_TOKEN_LABEL } from "./limits";
import type { RosterEntry } from "./play-types";
import { nextFreeCell, tokenColor, type Token } from "./tokens";
import type { Rect } from "./types";

// Cuentas puras de las fichas de jugadores en la pantalla «Dirigir»: iniciales, cómo se apilan dos fichas en una
// casilla, qué dice el panel de cada jugador y a quiénes falta poner. Sin React: se prueban solas.

/** Las iniciales de una ficha: la primera letra de las dos primeras palabras, en mayúscula (por caracteres, no por unidades). */
export function tokenInitials(label: string): string {
  const words = label.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  const letters = words.map((word) => Array.from(word)[0]?.toLocaleUpperCase("es") ?? "");
  return letters.join("") || "?";
}

/** El texto de la ficha de un jugador: su nombre, recortado al máximo sin partir un carácter de dos unidades. */
export function tokenLabel(name: string): string {
  let label = "";
  for (const char of name.trim()) {
    if (label.length + char.length > MAX_TOKEN_LABEL) break;
    label += char;
  }
  return label;
}

type Cell = { col: number; row: number };

/** La casilla de un punto del plano (en píxeles), o `null` si cae fuera del piso. */
export function cellAtPoint(
  px: number,
  py: number,
  cell: number,
  cols: number,
  rows: number,
): Cell | null {
  const col = Math.floor(px / cell);
  const row = Math.floor(py / cell);
  if (!Number.isFinite(col) || !Number.isFinite(row)) return null;
  return col >= 0 && col < cols && row >= 0 && row < rows ? { col, row } : null;
}

/** Adónde va una ficha soltada en un punto: `null` si cae fuera del piso o en la casilla donde ya estaba. */
export function dropCell(
  px: number,
  py: number,
  cell: number,
  cols: number,
  rows: number,
  from: Cell,
): Cell | null {
  const at = cellAtPoint(px, py, cell, cols, rows);
  return at && (at.col !== from.col || at.row !== from.row) ? at : null;
}

/** Las fichas de un piso, en un orden estable (por id): así el apilado no salta de un dibujo al siguiente. */
export function tokensOnFloor(tokens: Record<string, Token>, floorId: string): Token[] {
  return Object.values(tokens)
    .filter((token) => token.floorId === floorId)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/**
 * Cuánto se corre cada ficha apilada en una casilla, en décimas de casilla (enteras para no arrastrar decimales):
 * la primera no se corre y las siguientes se reparten alrededor, sin salirse de la casilla.
 */
const STACK_TENTHS: readonly (readonly [number, number])[] = [
  [0, 0],
  [2, 2],
  [-2, -2],
  [2, -2],
  [-2, 2],
];

/**
 * Cuánto correr cada ficha (en fracciones de casilla) para que dos o más en la misma
 * casilla se vean todas. `tokens` son las de UN piso, ya en orden estable; la primera de cada casilla queda donde está.
 */
export function stackOffsets(
  tokens: readonly Pick<Token, "id" | "col" | "row">[],
): Record<string, { dx: number; dy: number }> {
  const seen = new Map<string, number>();
  const offsets: Record<string, { dx: number; dy: number }> = {};
  for (const token of tokens) {
    const key = `${token.col},${token.row}`;
    const level = seen.get(key) ?? 0;
    seen.set(key, level + 1);
    const [dx, dy] = STACK_TENTHS[level % STACK_TENTHS.length] ?? [0, 0];
    offsets[token.id] = { dx: dx / 10, dy: dy / 10 };
  }
  return offsets;
}

/** Dónde está la ficha de un jugador: en el piso que se mira, en otro piso de la mazmorra o sin ficha. */
export type PlayerRow = {
  /** `null` solo en una ficha suelta (sin participación). */
  participationId: string | null;
  name: string;
  color: string;
  token: Token | null;
  /**
   * `inactive`: ficha de una participación que ya no está en la lista (jugador inactivo); `loose`: ficha sin
   * jugador. Las dos solo se pueden quitar.
   */
  place: "here" | "other" | "none" | "inactive" | "loose";
  /** El nombre del otro piso (vacío si ya no existe). */
  floorName: string;
};

const ORPHAN_COLOR = "var(--wiki-text-muted)";

/**
 * Las filas del panel «Jugadores»: una por participación, con el color de su orden en la lista (estable al entrar
 * alguien, puede cambiar si alguien sale). Después, las fichas que no son de nadie de la lista, para poder quitarlas.
 */
export function playerRows(
  roster: readonly RosterEntry[],
  tokens: Record<string, Token>,
  floorId: string,
  floors: readonly { id: string; name: string }[],
): PlayerRow[] {
  const byParticipation = new Map<string, Token>();
  for (const token of Object.values(tokens)) {
    if (token.participationId) byParticipation.set(token.participationId, token);
  }
  const listed = new Set(roster.map((entry) => entry.participationId));
  const rows: PlayerRow[] = roster.map((entry, index) => {
    const token = byParticipation.get(entry.participationId) ?? null;
    return {
      participationId: entry.participationId,
      name: entry.name,
      color: tokenColor(index),
      token,
      place: !token ? "none" : token.floorId === floorId ? "here" : "other",
      floorName:
        token && token.floorId !== floorId
          ? (floors.find((f) => f.id === token.floorId)?.name ?? "")
          : "",
    };
  });
  // Fichas de quien no está en la lista (participación inactiva) o sin jugador: sin esto no se podrían quitar
  const orphans = Object.values(tokens)
    .filter((token) => token.participationId === null || !listed.has(token.participationId))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const token of orphans) {
    rows.push({
      participationId: token.participationId,
      name: token.label,
      color: ORPHAN_COLOR,
      token,
      place: token.participationId === null ? "loose" : "inactive",
      floorName: "",
    });
  }
  return rows;
}

export type Placement = { participationId: string; name: string; col: number; row: number };

/**
 * «Poner a todos»: una casilla para cada jugador que todavía no tiene ficha (en ningún piso), cerca de `near` (o de
 * la primera sala), sin pisar las fichas de este piso ni entre sí. `full`: el piso no tenía lugar para todos.
 * `tokens` son las de toda la mazmorra: de ahí se sabe quién ya tiene ficha y qué casillas de ESTE piso están ocupadas.
 */
export function placeMissing(
  roster: readonly RosterEntry[],
  tokens: readonly Token[],
  floorId: string,
  rooms: readonly Rect[],
  cols: number,
  rows: number,
  near: Rect | null,
): { placements: Placement[]; full: boolean } {
  const has = new Set(tokens.map((token) => token.participationId));
  const taken = tokens
    .filter((token) => token.floorId === floorId)
    .map((t) => ({ col: t.col, row: t.row }));
  const placements: Placement[] = [];
  let full = false;
  for (const entry of roster) {
    if (has.has(entry.participationId)) continue;
    const at = nextFreeCell(taken, rooms, cols, rows, near);
    if (!at) {
      full = true;
      break;
    }
    taken.push(at);
    placements.push({ participationId: entry.participationId, name: entry.name, ...at });
  }
  return { placements, full };
}
