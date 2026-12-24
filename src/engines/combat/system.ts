import type { ActiveEffect } from "./rolleandou/effects";
import type { CombatantStatus, CombatEvent } from "./events";
import type { Combatant } from "./types";

// El contrato de un sistema de combate (hoy solo Rolleandou) y cómo se corre una pelea completa.

/** Una pelea que ya venía empezada: no se vuelve a tirar la iniciativa. */
export type Resume = {
  round: number;
  /** El orden de siempre, con lo que sacó cada uno. */
  order: { id: string; init: number }[];
  /** Quiénes faltan actuar en esta ronda, en orden: el primero es el del turno. */
  pending: string[];
  effects: Record<string, ActiveEffect[]>;
};

export type FightConfig = {
  combatants: Combatant[];
  seed: number;
  maxRounds?: number;
  resume?: Resume;
};

export type FightResult = {
  events: CombatEvent[];
  end: Extract<CombatEvent, { type: "end" }>;
  rounds: number;
  /** Copias de los combatientes tal como terminaron. */
  final: Combatant[];
  status: Record<string, CombatantStatus>;
  /** Los efectos que seguían activos al terminar. */
  effects: Record<string, ActiveEffect[]>;
};

/** Cómo está cada uno en un momento de la pelea (copias). */
export type FightState = Pick<FightResult, "final" | "status" | "effects">;

export interface Fight {
  readonly done: boolean;
  /** Resuelve una acción (un turno con todas sus reacciones) y devuelve sus eventos. */
  next(): CombatEvent[];
  /** Cómo van ahora, sin seguir la pelea. */
  state(): FightState;
  /** El resultado; si la pelea no terminó, la corre hasta el final. */
  result(): FightResult;
}

export interface CombatSystem {
  id: "rolleandou";
  createFight(config: FightConfig): Fight;
}

/** Corre una pelea entera. */
export function runFight(system: CombatSystem, config: FightConfig): FightResult {
  return system.createFight(config).result();
}
