import type { AbilityCombat } from "@/engines/combat/ability";
import { ROLLEANDOU_DEFAULT_MAP } from "@/lib/combat/stat-map";
import { MINI_NAME_MAX } from "@/lib/sheets/minis";
import { type Beast, calculate } from "./calc";
import { dieNotation } from "./combatant";
import type { BeastStat, GroupItem, Library } from "./types";

// De criatura del bestiario a mini-ficha de una partida: los valores ya calculados del molde «Criatura» (place_beasts).

/** Un valor de campo de ficha, como lo guarda la base. */
type FieldValue = { text: string } | { notation: string } | { current: number; max: number };

export type PlacedBeast = {
  name: string;
  hp: number;
  fields: Record<string, FieldValue>;
  abilities: {
    name: string;
    patch: {
      description: string;
      costs: { kind: "resource"; key: string; amount: number }[];
      usesMax: number | null;
    };
    combat: AbilityCombat | null;
  }[];
};

const DICE = ["v", "precision", "f", "dmg", "dmgD", "dmgM"] as const satisfies BeastStat[];
/** Lugar para el número de copia: «Goblin 20». */
const NAME_ROOM = MINI_NAME_MAX - 4;

function placed(beast: Beast, name: string): PlacedBeast {
  const { hp, mana } = beast.stats;
  const fields: PlacedBeast["fields"] = {
    especie: { text: beast.species.name },
    vida: { current: hp.value, max: hp.value },
    mana: { current: mana.value, max: mana.value },
    pelea: { text: beast.fights },
    reglas: { text: beast.rules.map((rule) => `${rule.from}: ${rule.text}`).join("\n") },
    botin: { text: beast.loot },
  };
  for (const stat of DICE) {
    fields[ROLLEANDOU_DEFAULT_MAP[stat]] = { notation: dieNotation(beast.stats[stat].value) };
  }
  return {
    name,
    hp: hp.value,
    fields,
    abilities: beast.abilities.map((one) => ({
      name: one.name,
      patch: {
        description: one.text,
        costs: one.manaCost > 0 ? [{ kind: "resource", key: "mana", amount: one.manaCost }] : [],
        usesMax: one.uses,
      },
      combat: one.combat,
    })),
  };
}

/** Las que entran, una por copia. Si se repite un nombre, van numeradas: «Goblin 1», «Goblin 2». */
export function placedBeasts(lib: Library, items: readonly GroupItem[]): PlacedBeast[] {
  const all = items.flatMap(({ recipe, count }) => {
    const beast = calculate(lib, recipe);
    if (!beast) return [];
    const name = beast.name.slice(0, NAME_ROOM).trim();
    return Array.from({ length: count }, () => ({ beast, name }));
  });
  const total = new Map<string, number>();
  for (const { name } of all) total.set(name, (total.get(name) ?? 0) + 1);
  const used = new Map<string, number>();
  return all.map(({ beast, name }) => {
    if (total.get(name) === 1) return placed(beast, name);
    const n = (used.get(name) ?? 0) + 1;
    used.set(name, n);
    return placed(beast, `${name} ${n}`);
  });
}
