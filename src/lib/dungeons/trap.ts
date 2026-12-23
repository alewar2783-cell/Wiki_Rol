import { parseFormula, variablesOf } from "@/engines/formula/parse";
import type { Pin } from "./types";

// Trampas con tirada (etapa 2): un total que hay que alcanzar y los dados del daño. Solo las ve y las tira el GM.

/** `target` nulo = no se tira. `checkDice` vacío = 1d20. `damageDice` vacío = no hace daño. */
export type Trap = { target: number | null; checkDice: string; damageDice: string };

export const DEFAULT_CHECK_DICE = "1d20";
export const MAX_TRAP_DICE = 60;
export const MAX_TRAP_TARGET = 999;

export const NO_TRAP: Trap = { target: null, checkDice: "", damageDice: "" };

/** Dados que se pueden tirar tal cual. Vacío también vale; una variable (@fuerza) no: la trampa no tiene ficha. */
export function validTrapDice(text: string): boolean {
  if (text.trim() === "") return true;
  const read = parseFormula(text, { dice: true });
  return read.ok && variablesOf(read.value).length === 0;
}

/** Si el pin es una trampa con algo para tirar. */
export const canRollTrap = (pin: Pick<Pin, "kind" | "trap">) =>
  pin.kind === "trap" && (pin.trap.target !== null || pin.trap.damageDice !== "");
