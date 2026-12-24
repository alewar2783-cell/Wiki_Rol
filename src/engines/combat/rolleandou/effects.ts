import { evaluate } from "../../formula/evaluate";
import { parseFormula } from "../../formula/parse";
import type { CombatStatMod, EffectBody, EffectRoll } from "../ability";
import { chance, roundHalfUp } from "../rng";
import type { Combatant, StatAdjust, StatKey } from "../types";
import { type AttackContext, applyDamage, emit, getCombatant, isActive } from "./attack";

// Efectos con duración: cambios a las stats y sangrados que viven unos turnos del afectado.
// Los valores se calculan al aplicar, con las variables de quien usó la habilidad.

export type ActiveEffect = {
  key: string;
  name: string;
  modifiers: {
    stat: StatKey;
    op: "flat" | "percent";
    value: number;
    appliesTo: "roll" | "max" | "both";
  }[];
  /** El sangrado por turno, ya calculado al aplicar (un número en texto); null si no sangra. */
  damagePerTurn: string | null;
  /** Turnos propios que le quedan; null = hasta el final de la pelea. */
  turnsLeft: number | null;
};

/** Calcula una fórmula con las variables de `source`; una variable ausente o un error valen 0. */
export function valueOf(ctx: AttackContext, source: Combatant, formula: string): number {
  const parsed = parseFormula(formula, { dice: true });
  if (!parsed.ok) return 0;
  const result = evaluate(parsed.value, {
    variable: (name) => source.vars[name] ?? 0,
    dice: (term) => {
      let total = 0;
      for (let i = 0; i < term.count; i++) total += Math.floor(ctx.rng() * term.sides) + 1;
      return total;
    },
  });
  return result.ok && typeof result.value === "number" ? result.value : 0;
}

const emptyAdjust = (): StatAdjust => ({
  rollFlat: 0,
  rollPct: 0,
  maxFlat: 0,
  maxPct: 0,
  bothFlat: 0,
  bothPct: 0,
});

/** Recalcula `Combatant.mods` sumando todos sus efectos activos (sin entradas vacías). */
export function recomputeMods(ctx: AttackContext, targetId: string): void {
  const target = getCombatant(ctx, targetId);
  const mods: Partial<Record<StatKey, StatAdjust>> = {};
  for (const effect of ctx.effects[targetId] ?? []) {
    for (const m of effect.modifiers) {
      const adjust = (mods[m.stat] ??= emptyAdjust());
      const field = `${m.appliesTo}${m.op === "flat" ? "Flat" : "Pct"}` as keyof StatAdjust;
      adjust[field] += m.value;
    }
  }
  if (Object.keys(mods).length === 0) delete target.mods;
  else target.mods = mods;
}

/**
 * Aplica un efecto. `key` identifica la fuente (`abilityId/ruta`): la misma clave renueva en vez de apilar.
 * Los modificadores de distinta duración se guardan como efectos separados (`key@turns`).
 * El sangrado dura `turns` (null = hasta el final); en un cuerpo partido va con el grupo sin duración.
 */
export function applyEffect(
  ctx: AttackContext,
  targetId: string,
  source: Combatant,
  key: string,
  name: string,
  body: EffectBody,
  turns: number | null = null,
): void {
  // Quien ya cayó no recibe efectos (por ejemplo, el que cayó con ese mismo golpe)
  if (!isActive(ctx, getCombatant(ctx, targetId))) return;
  const bleeds = body.damagePerTurn !== null;
  if (body.modifiers.length === 0 && !bleeds) return;

  const groups = new Map<number | null, CombatStatMod[]>();
  for (const m of body.modifiers) groups.set(m.turns, [...(groups.get(m.turns) ?? []), m]);
  if (groups.size === 0) groups.set(null, []);
  // En un cuerpo partido el sangrado necesita su propio grupo sin duración si no lo tiene
  if (bleeds && groups.size > 1 && !groups.has(null)) groups.set(null, []);
  const split = groups.size > 1;
  const damage = bleeds
    ? String(Math.max(0, roundHalfUp(valueOf(ctx, source, body.damagePerTurn as string))))
    : null;

  const list = (ctx.effects[targetId] ??= []);
  for (const [groupTurns, mods] of groups) {
    const carriesBleed = bleeds && (!split || groupTurns === null);
    const effect: ActiveEffect = {
      key: split ? `${key}@${groupTurns}` : key,
      name,
      modifiers: mods.map((m) => ({
        stat: m.stat,
        op: m.op,
        value: valueOf(ctx, source, m.value),
        appliesTo: m.appliesTo,
      })),
      damagePerTurn: carriesBleed ? damage : null,
      turnsLeft: groupTurns ?? (carriesBleed ? turns : null),
    };
    const at = list.findIndex((e) => e.key === effect.key);
    if (at >= 0) list[at] = effect;
    else list.push(effect);
    emit(ctx, {
      type: "effect-start",
      round: ctx.round,
      target: targetId,
      name,
      turns: effect.turnsLeft,
      modifiers: effect.modifiers,
      damagePerTurn: effect.damagePerTurn,
      renewed: at >= 0,
    });
  }
  recomputeMods(ctx, targetId);
}

/**
 * Al empezar el turno de `who`: primero descuenta (con 0 termina el efecto, si no resta 1) y después
 * aplica el sangrado de los que quedan. «2 turnos» acompaña dos turnos propios y termina al empezar el tercero.
 */
export function startTurnEffects(ctx: AttackContext, who: Combatant): void {
  const effects = ctx.effects[who.id];
  if (!effects || effects.length === 0) return;
  const kept: ActiveEffect[] = [];
  for (const effect of effects) {
    if (effect.turnsLeft === 0) {
      emit(ctx, { type: "effect-end", round: ctx.round, target: who.id, name: effect.name });
      continue;
    }
    if (effect.turnsLeft !== null) effect.turnsLeft -= 1;
    kept.push(effect);
  }
  const ended = kept.length !== effects.length;
  ctx.effects[who.id] = kept;
  if (ended) recomputeMods(ctx, who.id);
  for (const effect of kept) {
    if (effect.damagePerTurn === null || !isActive(ctx, who)) continue;
    applyDamage(ctx, who, Number(effect.damagePerTurn), who.id, "bleed");
  }
}

/** Quién elige la opción de una tirada «la elige quien ataca»: devuelve el índice de la opción. */
export type ChoosePart = (roll: EffectRoll, attacker: Combatant, target: Combatant) => number;

/**
 * Las tiradas de efecto de un golpe: probabilidad, luego la opción (al azar o la elegida por quien ataca),
 * luego sus modificadores y sangrado, y por último sus tiradas encadenadas (`then`).
 * Con una sola opción no se elige: no gasta azar.
 */
export function applyOnHit(
  ctx: AttackContext,
  attacker: Combatant,
  targetId: string,
  ability: { id: string; name: string },
  rolls: EffectRoll[],
  choosePart: ChoosePart,
  path = "",
): void {
  rolls.forEach((roll, i) => {
    const target = getCombatant(ctx, targetId);
    if (!isActive(ctx, target)) return;
    const success = chance(roll.chance / 100, ctx.rng);
    let index = -1;
    if (success && roll.options.length > 0) {
      if (roll.options.length === 1) index = 0;
      else if (roll.pick === "attacker") {
        index = Math.min(
          Math.max(0, Math.trunc(choosePart(roll, attacker, target))),
          roll.options.length - 1,
        );
      } else index = Math.floor(ctx.rng() * roll.options.length);
    }
    const option = index >= 0 ? roll.options[index] : undefined;
    emit(ctx, {
      type: "effect-roll",
      round: ctx.round,
      attacker: attacker.id,
      target: targetId,
      name: ability.name,
      chance: roll.chance,
      success,
      picked: option?.label ?? null,
      byAttacker: roll.pick === "attacker" && roll.options.length > 1,
    });
    if (!option) return;
    const here = path ? `${path}/${i}.${index}` : `${i}.${index}`;
    applyEffect(ctx, targetId, attacker, `${ability.id}/${here}`, option.label, option);
    applyOnHit(ctx, attacker, targetId, ability, option.then, choosePart, here);
  });
}
