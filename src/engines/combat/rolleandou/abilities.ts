import type { CombatAbility } from "../ability";
import { ATTACK_STATS, type Combatant } from "../types";
import { type AttackContext, activeCombatants, emit, performAbilityAttack } from "./attack";
import { applyEffect, type ChoosePart } from "./effects";

// Usar una habilidad de combate: gasta maná y usos de la copia y la resuelve como un ataque o una mejora.

export type { ChoosePart };

const hasStat = (who: Combatant, stat: keyof Combatant["stats"]): boolean =>
  who.stats[stat].trim() !== "";

/** A quiénes se puede apuntar: enemigos en pie, o uno mismo y sus aliados en pie. */
export function targetsOf(ctx: AttackContext, who: Combatant, ability: CombatAbility): Combatant[] {
  const { combat } = ability;
  if (combat.type === "attack") return activeCombatants(ctx).filter((c) => c.side !== who.side);
  if (combat.target === "self") return activeCombatants(ctx).filter((c) => c.id === who.id);
  return activeCombatants(ctx).filter((c) => c.side === who.side);
}

/** Las habilidades que puede usar ahora: prendidas, con maná, usos, las stats de su ataque y a quién apuntar. La concentración no cuenta. */
export function usableAbilities(ctx: AttackContext, who: Combatant): CombatAbility[] {
  return who.abilities.filter((a) => {
    if (!a.enabled || who.mana < a.manaCost) return false;
    if (a.usesLeft !== null && a.usesLeft <= 0) return false;
    if (a.combat.type === "attack") {
      const stats = ATTACK_STATS[a.combat.attack];
      if (!hasStat(who, stats.speed) || !hasStat(who, stats.damage)) return false;
    }
    return targetsOf(ctx, who, a).length > 0;
  });
}

/** ¿Se puede usar ya? Una habilidad que pide concentración solo sirve mientras quien la usa está concentrado. */
export function readyNow(ctx: AttackContext, who: Combatant, ability: CombatAbility): boolean {
  return !ability.combat.concentration || ctx.concentrating[who.id] === true;
}

/** Usa la habilidad (se llama castAbility para no chocar con el hook de React `useAbility`): descuenta maná y usos de la copia (nunca del original) y la resuelve. */
export function castAbility(
  ctx: AttackContext,
  who: Combatant,
  ability: CombatAbility,
  targetId: string,
  choosePart: ChoosePart,
): void {
  const mine = who.abilities.find((a) => a.id === ability.id) ?? ability;
  const manaBefore = who.mana;
  who.mana = Math.max(0, manaBefore - ability.manaCost);
  if (mine.usesLeft !== null) mine.usesLeft = Math.max(0, mine.usesLeft - 1);
  emit(ctx, {
    type: "ability",
    round: ctx.round,
    who: who.id,
    abilityId: ability.id,
    name: ability.name,
    target: targetId,
    manaCost: ability.manaCost,
    manaBefore,
    manaAfter: who.mana,
    usesLeft: mine.usesLeft,
  });

  const { combat } = ability;
  // Usar la habilidad que pedía concentración la termina
  if (combat.concentration) delete ctx.concentrating[who.id];
  if (combat.type === "buff") {
    applyEffect(ctx, targetId, who, ability.id, ability.name, {
      modifiers: combat.modifiers,
      damagePerTurn: null,
    });
    return;
  }
  performAbilityAttack(ctx, who.id, targetId, combat.attack, {
    id: ability.id,
    name: ability.name,
    damageMult: combat.damageMult,
    critBonus: combat.critBonus,
    onHit: combat.onHit,
    choosePart,
  });
}
