import { z } from "zod";

// Turnos de una mazmorra (etapa 2): cuántos pasaron, cuánta luz queda y cada cuánto se tira por un encuentro. Es por
// partida y solo del GM. Pasar el turno lo hace la base (`dungeon_advance_turn`); acá está la forma de los datos.

export const MAX_ENCOUNTERS_TEXT = 2000;

export type DungeonClock = {
  turn: number;
  /** Turnos de luz que quedan; `null` = no se cuenta. */
  lightLeft: number | null;
  /** Cada cuántos turnos se tira; 0 = nunca. */
  encounterEvery: number;
  /** Hay encuentro cuando este dado saca un 1. */
  encounterDie: number;
  /** Encuentros posibles, uno por renglón. */
  encounters: string;
  /** Lo que salió en el último turno; `null` = no tocaba tirar. */
  lastRoll: number | null;
  lastEncounter: string | null;
};

/** El contador de una mazmorra donde todavía no pasó ningún turno (sin fila en la base). */
export const NEW_CLOCK: DungeonClock = {
  turn: 0,
  lightLeft: null,
  encounterEvery: 0,
  encounterDie: 6,
  encounters: "",
  lastRoll: null,
  lastEncounter: null,
};

const count = (min: number, max: number) => z.number().int().min(min).max(max);

export const clockInput = z.object({
  turn: count(0, 9999),
  lightLeft: count(0, 999).nullable(),
  encounterEvery: count(0, 99),
  encounterDie: count(1, 100),
  encounters: z.string().trim().max(MAX_ENCOUNTERS_TEXT),
});
export type ClockInput = z.infer<typeof clockInput>;

/** Un número escrito en un campo: vacío = `empty`; lo que no es un entero = `NaN` (el esquema lo rechaza). */
export function readCount<T>(text: string, empty: T): number | T {
  const clean = text.trim();
  if (clean === "") return empty;
  return /^\d+$/.test(clean) ? Number(clean) : Number.NaN;
}
