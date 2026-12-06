import type { ActiveEffect } from "./rolleandou/effects";
import type { CombatantStatus, CombatEvent } from "./events";
import type { Combatant } from "./types";

// El contrato de un sistema de combate (hoy solo Rolleandou) y cómo se corre una pelea completa.

export type FightConfig = { combatants: Combatant[]; seed: number; maxRounds?: number };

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

export interface Fight {
  readonly done: boolean;
  /** Resuelve una acción (un turno con todas sus reacciones) y devuelve sus eventos. */
  next(): CombatEvent[];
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
