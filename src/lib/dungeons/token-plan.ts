import { roomAt } from "./geometry";
import type { RosterEntry } from "./play-types";
import { isNewTokenId } from "./play-view";
import { nextFreeCell, type Token } from "./tokens";
import type { Rect } from "./types";

// Las decisiones de las fichas de «Dirigir», sin React: qué pasa al tocar una casilla con un jugador elegido, qué
// hace «Poner» y qué cambia al mover una ficha (su casilla nueva y la sala que revela). Las ejecuta `use-token-run`.

export type TokenPlan =
  | { kind: "add"; entry: RosterEntry; col: number; row: number }
  | { kind: "move"; tokenId: string; col: number; row: number; reveal: boolean }
  /** No hay casilla libre en el piso. */
  | { kind: "full" };

const ofPlayer = (tokens: readonly Token[], participationId: string) =>
  tokens.find((token) => token.participationId === participationId);

/**
 * Un toque en una casilla con un jugador elegido: pone su ficha ahí o, si ya tiene una (en cualquier piso de la
 * mazmorra), la mueve. `null` si el jugador no está en la lista de la partida o su ficha todavía no tiene id real.
 */
export function planPlace(
  participationId: string,
  col: number,
  row: number,
  roster: readonly RosterEntry[],
  tokens: readonly Token[],
  revealOnEnter: boolean,
): TokenPlan | null {
  const existing = ofPlayer(tokens, participationId);
  if (existing) {
    return isNewTokenId(existing.id)
      ? null
      : { kind: "move", tokenId: existing.id, col, row, reveal: revealOnEnter };
  }
  const entry = roster.find((one) => one.participationId === participationId);
  return entry ? { kind: "add", entry, col, row } : null;
}

/**
 * «Poner»: la ficha del jugador en la primera casilla libre de este piso, cerca del grupo (`near`) o de la primera
 * sala. Si ya tenía una en otro piso, la trae sin revelar nada (traerla no es «entrar» a una sala).
 */
export function planPut(
  participationId: string,
  roster: readonly RosterEntry[],
  tokens: readonly Token[],
  floorId: string,
  rooms: readonly Rect[],
  cols: number,
  rows: number,
  near: Rect | null,
): TokenPlan | null {
  const existing = ofPlayer(tokens, participationId);
  const entry = roster.find((one) => one.participationId === participationId);
  if (existing ? isNewTokenId(existing.id) : !entry) return null;
  // Sin contar la propia (si estaba en este piso, su casilla se libera al moverse)
  const taken = tokens.filter((token) => token.floorId === floorId && token !== existing);
  const at = nextFreeCell(taken, rooms, cols, rows, near);
  if (!at) return { kind: "full" };
  if (existing) return { kind: "move", tokenId: existing.id, ...at, reveal: false };
  return entry ? { kind: "add", entry, ...at } : null;
}

/**
 * Qué cambia al mover una ficha a una casilla de este piso: la ficha en su lugar nuevo y, con `reveal`, la sala que
 * contiene esa casilla (la base la revela y la marca visitada). `null` si ya estaba ahí.
 */
export function moveEffect(
  token: Token,
  floorId: string,
  col: number,
  row: number,
  rooms: readonly (Rect & { id: string })[],
  reveal: boolean,
): { value: Token; revealRoomId: string | null } | null {
  if (token.floorId === floorId && token.col === col && token.row === row) return null;
  const room = reveal ? rooms[roomAt([...rooms], col, row)] : undefined;
  return { value: { ...token, floorId, col, row }, revealRoomId: room?.id ?? null };
}
