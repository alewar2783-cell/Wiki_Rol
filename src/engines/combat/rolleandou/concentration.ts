import type { CombatAbility } from "../ability";
import { chance } from "../rng";
import type { Combatant } from "../types";
import { type AttackContext, bestAttack, emit, getCombatant, performAttack } from "./attack";

// Concentración: una habilidad que la pide solo se usa concentrado. Concentrarse es gratis, deja un
// ataque libre al enemigo que elija su bando y, mientras dura, el daño recibido sube y se puede perder.

/** Daño recibido por un ataque mientras se está concentrado. */
export const CONCENTRATION_DAMAGE = 1.2;
/** Probabilidad de perder la concentración al recibir un ataque que pega. */
export const LOSE_ON_HIT = 0.8;
/** Probabilidad de perderla al recibir un ataque que no pega. */
export const LOSE_ON_MISS = 0.4;

/**
 * Intenta concentrarse para usar `ability`. Si sale, queda concentrado y el combatiente que elige
 * `chooseInterrupter` (null = nadie puede) le da su mejor ataque básico, con las cuatro defensas.
 */
export function concentrate(
  ctx: AttackContext,
  who: Combatant,
  ability: CombatAbility,
  chooseInterrupter: (ctx: AttackContext, who: Combatant) => string | null,
): boolean {
  const { concentration } = ability.combat;
  if (!concentration) return false;
  // Ya concentrado: no se vuelve a tirar ni a interrumpir
  if (ctx.concentrating[who.id]) return false;
  const success = chance(concentration.chance / 100, ctx.rng);
  emit(ctx, {
    type: "concentrate",
    round: ctx.round,
    who: who.id,
    ability: ability.name,
    chance: concentration.chance,
    success,
  });
  if (!success) return false;
  ctx.concentrating[who.id] = true;
  const interrupter = chooseInterrupter(ctx, who);
  const kind = interrupter === null ? null : bestAttack(getCombatant(ctx, interrupter));
  if (interrupter !== null && kind !== null) {
    performAttack(ctx, interrupter, who.id, kind, { source: "interrupt" });
  }
  return true;
}

/** Un ataque recibido por alguien concentrado: puede perder la concentración (más si el ataque le pegó). */
export function concentrationCheck(ctx: AttackContext, victim: Combatant, hit: boolean): void {
  if (!ctx.concentrating[victim.id]) return;
  const probability = hit ? LOSE_ON_HIT : LOSE_ON_MISS;
  const lost = chance(probability, ctx.rng);
  if (lost) delete ctx.concentrating[victim.id];
  emit(ctx, {
    type: "concentration-check",
    round: ctx.round,
    who: victim.id,
    hit,
    chance: Math.round(probability * 100),
    lost,
  });
}
