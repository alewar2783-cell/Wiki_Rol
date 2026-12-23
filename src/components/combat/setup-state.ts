import type { CombatAbility } from "@/engines/combat/ability";
import { MAX_COMBATANTS, MAX_SIDES } from "@/engines/combat/rolleandou/fight";
import {
  ATTACK_STATS,
  type BasicAttackKind,
  type Combatant,
  type Personality,
  type StatKey,
} from "@/engines/combat/types";
import { parseFormula } from "@/engines/formula/parse";
import { esCombat } from "@/i18n/combat";

// El armado de la pelea: los bandos y quién va en cada uno. Todo son funciones puras sobre el estado.

export type SetupSide = { id: string; name: string; combatants: Combatant[] };
export type SetupState = { sides: SetupSide[] };

/** Un combatiente listo para agregar al armado: todavía sin id ni bando. */
export type CombatantTemplate = Omit<Combatant, "id" | "side">;

export const STAT_KEYS: StatKey[] = ["v", "precision", "f", "dmg", "dmgD", "dmgM"];
export const ATTACK_KINDS: BasicAttackKind[] = ["melee", "unarmed", "ranged", "magic"];
export const PERSONALITIES: Personality[] = ["cautious", "balanced", "reckless", "berserker"];

export function initialSetup(newId: () => string): SetupState {
  return {
    sides: [1, 2].map((n) => ({ id: newId(), name: `Bando ${n}`, combatants: [] })),
  };
}

export function countCombatants(state: SetupState): number {
  return state.sides.reduce((sum, side) => sum + side.combatants.length, 0);
}

export function canAddSide(state: SetupState): boolean {
  return state.sides.length < MAX_SIDES;
}

/** Agrega un bando vacío (hasta MAX_SIDES); si ya no entran más, devuelve el mismo estado. */
export function addSide(state: SetupState, newId: () => string): SetupState {
  if (!canAddSide(state)) return state;
  // El primer «Bando N» libre (si se quitó uno del medio, no repite nombre)
  const used = new Set(state.sides.map((side) => side.name));
  let n = 1;
  while (used.has(`Bando ${n}`)) n++;
  return { sides: [...state.sides, { id: newId(), name: `Bando ${n}`, combatants: [] }] };
}

export function removeSide(state: SetupState, sideId: string): SetupState {
  return { sides: state.sides.filter((side) => side.id !== sideId) };
}

export function renameSide(state: SetupState, sideId: string, name: string): SetupState {
  return { sides: state.sides.map((s) => (s.id === sideId ? { ...s, name } : s)) };
}

/**
 * Agrega `count` copias del modelo al bando. Los nombres son únicos en todo el armado (el registro de la
 * pelea identifica por nombre): una sola copia conserva el nombre si está libre; si no, y con varias,
 * cada una toma el primer «Nombre N» libre (un segundo lote de «Ogro» da «Ogro 4» a «Ogro 6»).
 * No pasa del tope de combatientes: agrega las que entran.
 */
export function addCombatants(
  state: SetupState,
  sideId: string,
  template: CombatantTemplate,
  count: number,
  newId: () => string,
): SetupState {
  const room = Math.max(0, MAX_COMBATANTS - countCombatants(state));
  const copies = Math.min(Math.max(1, Math.floor(count)), room);
  const base = template.name.trim();
  const used = new Set(state.sides.flatMap((side) => side.combatants.map((c) => c.name)));
  let next = 1;
  const freeName = (numbered: boolean): string => {
    if (!numbered && !used.has(base)) return base;
    while (used.has(`${base} ${next}`)) next++;
    return `${base} ${next}`;
  };
  const added: Combatant[] = Array.from({ length: copies }, () => {
    const name = freeName(count > 1);
    used.add(name);
    return {
      ...template,
      stats: { ...template.stats },
      vars: { ...template.vars },
      attacks: [...template.attacks],
      abilities: structuredClone(template.abilities),
      name,
      id: newId(),
      side: 0,
    };
  });
  return {
    sides: state.sides.map((s) =>
      s.id === sideId ? { ...s, combatants: [...s.combatants, ...added] } : s,
    ),
  };
}

/**
 * Las criaturas que llegan del bestiario, en un bando enemigo: el que ya se llama así, uno vacío (el último) o uno nuevo.
 * `replace` empieza un armado de cero. Las que no entran quedan afuera (MAX_COMBATANTS).
 */
export function receiveCreatures(
  state: SetupState,
  arrival: { replace: boolean; sideName: string; entries: Arrival[] },
  newId: () => string,
): SetupState {
  let next = arrival.replace ? initialSetup(newId) : state;
  let side =
    next.sides.find((one) => one.name === arrival.sideName) ??
    next.sides.findLast((one) => one.combatants.length === 0);
  if (!side) {
    next = addSide(next, newId);
    side = next.sides.at(-1);
  }
  if (!side) return next;
  const { id } = side;
  if (side.combatants.length === 0) next = renameSide(next, id, arrival.sideName);
  for (const { template, count } of arrival.entries) {
    next = addCombatants(next, id, template, count, newId);
  }
  return next;
}
export type Arrival = { template: CombatantTemplate; count: number };

export function removeCombatant(state: SetupState, combatantId: string): SetupState {
  return {
    sides: state.sides.map((s) => ({
      ...s,
      combatants: s.combatants.filter((c) => c.id !== combatantId),
    })),
  };
}

export function updateCombatant(state: SetupState, updated: Combatant): SetupState {
  return {
    sides: state.sides.map((s) => ({
      ...s,
      combatants: s.combatants.map((c) => (c.id === updated.id ? updated : c)),
    })),
  };
}

/** La lista plana para el motor: `side` es la posición del bando en el armado. */
export function flattenSetup(state: SetupState): Combatant[] {
  return state.sides.flatMap((side, index) =>
    // (los ataques sin sus dados no llegan al motor)
    side.combatants.map((c) => ({ ...pruneAttacks(c), side: index })),
  );
}

/** Elegir una personalidad. Berserker pelea hasta el final: apaga «Puede rendirse». */
export function withPersonality(c: Combatant, personality: Personality): Combatant {
  return { ...c, personality, canSurrender: personality === "berserker" ? false : c.canSurrender };
}

/** El mensaje del motor si el texto no es una fórmula de dados válida; null si está bien. */
export function formulaError(text: string): string | null {
  const result = parseFormula(text, { dice: true });
  return result.ok ? null : result.error.message;
}

/** Una stat sin valor (vacía): no se puede tirar. */
export function isStatEmpty(text: string): boolean {
  return text.trim() === "";
}

/** Una stat que vale siempre 0 (lo que la ficha no trae entra así). */
export function isStatZero(text: string): boolean {
  return text.trim() === "0";
}

/** Ninguno de sus ataques puede hacer daño y no tiene habilidades: la pelea corre, pero no lastima a nadie. */
export function cannotHurt(c: Combatant): boolean {
  if (c.abilities.some((ability) => ability.enabled)) return false;
  return c.attacks.every((kind) => {
    const damage = c.stats[ATTACK_STATS[kind].damage];
    return isStatEmpty(damage) || isStatZero(damage);
  });
}

/** Los ataques básicos para los que el combatiente tiene sus dos dados (velocidad y daño). */
export function usableAttacks(stats: Record<StatKey, string>): BasicAttackKind[] {
  return ATTACK_KINDS.filter((kind) => missingStats(kind, stats).length === 0);
}

/** Quita los ataques básicos que ya no tienen sus dados (vacíos o con fórmula inválida). */
export function pruneAttacks(c: Combatant): Combatant {
  const attacks = c.attacks.filter((kind) => missingStats(kind, c.stats).length === 0);
  return attacks.length === c.attacks.length ? c : { ...c, attacks };
}

/** Las stats que le faltan a un ataque básico (vacías o con fórmula inválida). */
export function missingStats(kind: BasicAttackKind, stats: Record<StatKey, string>): StatKey[] {
  const { speed, damage } = ATTACK_STATS[kind];
  return [speed, damage].filter(
    (key) => isStatEmpty(stats[key]) || formulaError(stats[key]) !== null,
  );
}

/** El combatiente empieza sin vida: el motor lo deja fuera de combate. Solo es un aviso. */
export function startsDown(c: Combatant): boolean {
  return c.hp <= 0;
}

/** Un combatiente con el nombre vacío o en blanco no deja correr la pelea; null si todos tienen nombre. */
export function blankNameProblem(state: SetupState): string | null {
  const blank = state.sides.some((side) => side.combatants.some((c) => c.name.trim() === ""));
  return blank ? esCombat.setup.blankName : null;
}

/** Prende o apaga una habilidad del combatiente (solo la copia del armado). */
export function toggleAbility(c: Combatant, abilityId: string): Combatant {
  return {
    ...c,
    abilities: c.abilities.map((a) => (a.id === abilityId ? { ...a, enabled: !a.enabled } : a)),
  };
}

/** Suma una habilidad (copia propia, prendida). Si ya tiene una con ese id, no cambia nada. */
export function addAbility(c: Combatant, ability: CombatAbility): Combatant {
  if (c.abilities.some((a) => a.id === ability.id)) return c;
  return { ...c, abilities: [...c.abilities, { ...structuredClone(ability), enabled: true }] };
}

export function removeAbility(c: Combatant, abilityId: string): Combatant {
  return { ...c, abilities: c.abilities.filter((a) => a.id !== abilityId) };
}

/** Cambia el costo de maná o los usos (null = sin límite) de una habilidad del combatiente. */
export function updateAbility(
  c: Combatant,
  abilityId: string,
  patch: Partial<Pick<CombatAbility, "manaCost" | "usesLeft">>,
): Combatant {
  return {
    ...c,
    abilities: c.abilities.map((a) => (a.id === abilityId ? { ...a, ...patch } : a)),
  };
}

/** El tope de un número entero que se escribe a mano en el editor (más grande no tiene sentido en una pelea). */
export const MAX_WHOLE = 9999;

/** El entero >= 0 de un campo de texto (con tope en `MAX_WHOLE`), o null si está vacío o no es un entero. */
export function parseWhole(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  return Math.min(MAX_WHOLE, Number(trimmed));
}

/** Los avisos del catálogo y los de carga juntos, sin repetir. */
export function mergeWarnings(...lists: string[][]): string[] {
  return [...new Set(lists.flat())];
}
