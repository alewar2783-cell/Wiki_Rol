import {
  ATTACK_STATS,
  type BasicAttackKind,
  type Combatant,
  type StatKey,
} from "@/engines/combat/types";
import { type Beast, calculate } from "./calc";
import type { GroupItem, Library } from "./types";

// De criatura del bestiario a combatiente del Simulador. El motor tira dados de 2 a 1000 caras: un 1 va como número
// fijo y un 0 deja vacío ese dado (sin ese ataque).

export type BeastCombatant = Omit<Combatant, "id" | "side">;

export const dieNotation = (faces: number) => (faces <= 0 ? "" : faces === 1 ? "1" : `1d${faces}`);

const STATS = ["v", "precision", "f", "dmg", "dmgD", "dmgM"] as const satisfies StatKey[];
const ATTACKS: BasicAttackKind[] = ["melee", "unarmed", "ranged", "magic"];
/** El largo de nombre que aceptan las peleas guardadas, con lugar para el número de copia. */
const NAME_ROOM = 90;

export function toCombatant(beast: Beast): BeastCombatant {
  const stats = Object.fromEntries(
    STATS.map((key) => [key, dieNotation(beast.stats[key].value)]),
  ) as Record<StatKey, string>;
  return {
    name: beast.name.slice(0, NAME_ROOM).trim(),
    stats,
    vars: {},
    hp: beast.stats.hp.value,
    hpMax: beast.stats.hp.value,
    mana: beast.stats.mana.value,
    manaMax: beast.stats.mana.value,
    attacks: ATTACKS.filter((kind) => {
      const { speed, damage } = ATTACK_STATS[kind];
      return stats[speed] !== "" && stats[damage] !== "";
    }),
    abilities: beast.abilities.flatMap(({ id, name, combat, manaCost, uses }) =>
      combat ? [{ id, name, manaCost, usesLeft: uses, enabled: true, combat }] : [],
    ),
    personality: "balanced",
    farOrReady: false,
    canSurrender: true,
  };
}

/** Lo que el Simulador no usa porque es solo texto: habilidades y piezas con una regla especial. */
export const ignoredInFight = (lib: Library, items: readonly GroupItem[]): string[] => [
  ...new Set(
    items.flatMap(({ recipe }) => {
      const beast = calculate(lib, recipe);
      if (!beast) return [];
      return [
        ...beast.abilities.filter((one) => !one.combat).map((one) => one.name),
        ...beast.rules.map((rule) => rule.from),
      ];
    }),
  ),
];

/** Las copias que entran, numeradas («Goblin 1», «Goblin 2»), también si dos renglones se llaman igual. */
export function copiesOf(
  lib: Library,
  items: readonly GroupItem[],
): { name: string; hp: number }[] {
  const beasts = items.flatMap(({ recipe, count }) => {
    const beast = calculate(lib, recipe);
    return beast ? [{ beast, count }] : [];
  });
  const total = new Map<string, number>();
  for (const { beast, count } of beasts) {
    total.set(beast.name, (total.get(beast.name) ?? 0) + count);
  }
  const used = new Map<string, number>();
  return beasts.flatMap(({ beast, count }) =>
    Array.from({ length: count }, () => {
      const n = (used.get(beast.name) ?? 0) + 1;
      used.set(beast.name, n);
      return {
        name: total.get(beast.name)! > 1 ? `${beast.name} ${n}` : beast.name,
        hp: beast.stats.hp.value,
      };
    }),
  );
}
