import { roundHalfUp } from "../rng";

// Reglas de las cuatro defensas de Rolleandou. Todo recibe números ya tirados
// (el crítico ya viene aplicado al daño del atacante).

export const CRIT_BASE = 0.01;
export const BLOCK_SHARE = 0.85;
export const BLOCK_TIE_SHARE = 0.15;
export const COUNTER_FIRST_FACTOR = 1.7;

/** La velocidad del ataque supera la Reacción (2 × V máxima del defensor): pega sin defensa. */
export function exceedsReaction(attackSpeed: number, defenderVMax: number): boolean {
  return attackSpeed > 2 * defenderVMax;
}

/** Esquivar: V contra V. */
export function dodge(vDef: number, vAtk: number): "avoided" | "hit" | "tie" {
  if (vDef > vAtk) return "avoided";
  if (vDef < vAtk) return "hit";
  return "tie";
}

/** Bloquear: daño que entra sin redondear (nunca menos de 0); `applyDamage` redondea una sola vez. */
export function blockDamageExact(dDef: number, dAtk: number): number {
  if (dDef > dAtk) return 0;
  if (dDef === dAtk) return BLOCK_TIE_SHARE * dAtk;
  return BLOCK_SHARE * (dAtk - dDef);
}

/** Bloquear: daño que entra (redondeado una sola vez, nunca menos de 0). */
export function blockDamage(dDef: number, dAtk: number): number {
  return roundHalfUp(blockDamageExact(dDef, dAtk));
}

export type DeflectResult =
  | { kind: "exposed" }
  | { kind: "avoided" }
  | { kind: "loop" }
  | { kind: "partial"; to: "defender" | "attacker"; damage: number; stat: "v" | "d" };

type DeflectInput = { vDef: number; dDef: number; vAtk: number; dAtk: number };

/** Desviar con el daño parcial sin redondear (el redondeo lo hace `applyDamage`). */
export function deflectExact(r: DeflectInput): DeflectResult {
  const v = Math.sign(r.vDef - r.vAtk); // 1 gana el defensor, -1 pierde, 0 empata
  const d = Math.sign(r.dDef - r.dAtk);
  if (v < 0 && d < 0) return { kind: "exposed" };
  if (v > 0 && d > 0) return { kind: "avoided" };
  if (v === 0 && d === 0) return { kind: "loop" };

  // Cuenta la stat que perdió el defensor; si no perdió ninguna, la que no empató (la ganó).
  const stat: "v" | "d" = v < 0 ? "v" : d < 0 ? "d" : v !== 0 ? "v" : "d";
  const result = stat === "v" ? v : d;
  const a = stat === "v" ? r.vDef : r.dDef;
  const b = stat === "v" ? r.vAtk : r.dAtk;
  const biggest = Math.max(a, b);
  const to = result < 0 ? "defender" : "attacker";
  const base = to === "defender" ? r.dAtk : r.dDef;
  const share = biggest === 0 ? 0 : Math.abs(a - b) / biggest;
  return { kind: "partial", to, damage: Math.min(base, share * base), stat };
}

/** Desviar: V y daño contra V y daño (daño parcial redondeado). */
export function deflect(r: DeflectInput): DeflectResult {
  const result = deflectExact(r);
  return result.kind === "partial" ? { ...result, damage: roundHalfUp(result.damage) } : result;
}

/** Contraatacar: ataca primero si su V es al menos 1,7 veces la del ataque. */
export function counterGoesFirst(vCounter: number, vAtk: number): boolean {
  return vCounter >= COUNTER_FIRST_FACTOR * vAtk;
}
