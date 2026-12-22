import { MAX_COMBATANTS, validateFight } from "@/engines/combat/rolleandou/fight";
import type { Combatant } from "@/engines/combat/types";
import type { Tally } from "@/lib/combat/compare";
import { calculate } from "./calc";
import { dieNotation, toCombatant } from "./combatant";
import type { Difficulty } from "./difficulty";
import type { GroupItem, Library, Party } from "./types";

// «Probar 10 peleas»: el grupo de la etiqueta de dificultad contra las criaturas, con el motor de verdad. Las peleas
// corren en `trial-worker.ts`, fuera de la pantalla, porque una sola puede tardar casi un segundo.

export const TRIAL_FIGHTS = 10;
/** Si no llega a las diez en este tiempo, se muestra lo que haya. */
export const TRIAL_MS = 12_000;

export type TrialRequest = { combatants: Combatant[]; seed: number; total: number };

/** Un personaje cualquiera: sin habilidades y con números parejos. */
const hero = (index: number, party: Party): Combatant => ({
  id: `party-${index}`,
  side: 0,
  name: `${index + 1}`,
  stats: {
    v: "1d10",
    precision: "1d10",
    f: "1d4",
    dmg: dieNotation(Math.min(1000, party.dmg)),
    dmgD: "",
    dmgM: "",
  },
  vars: {},
  hp: party.hp,
  hpMax: party.hp,
  mana: 0,
  manaMax: 0,
  attacks: ["melee", "unarmed"],
  abilities: [],
  personality: "balanced",
  farOrReady: false,
  canSurrender: true,
});

/** Los dos bandos, o null si esa pelea no se puede correr (demasiados, o alguien sin forma de atacar). */
export function trialCombatants(
  lib: Library,
  items: readonly GroupItem[],
  party: Party,
): Combatant[] | null {
  const total = items.reduce((sum, one) => sum + one.count, 0) + party.count;
  if (total > MAX_COMBATANTS) return null;
  const beasts = items.flatMap(({ recipe, count }, row) => {
    const beast = calculate(lib, recipe);
    if (!beast) return [];
    return Array.from({ length: count }, (_, copy) => ({
      ...toCombatant(beast),
      id: `beast-${row}-${copy}`,
      side: 1,
    }));
  });
  const all = [...Array.from({ length: party.count }, (_, index) => hero(index, party)), ...beasts];
  return beasts.length > 0 && validateFight(all) === null ? all : null;
}

export type TrialResult = { runs: number; wins: number; lostPct: number };

/** La etiqueta según lo que pasó de verdad, con la misma escala que la estimación (`levelOf`). */
export function measuredLevel({ runs, wins, lostPct }: TrialResult): Difficulty {
  const share = wins / Math.max(1, runs);
  if (share < 0.4) return "deadly";
  if (share < 0.9 || lostPct >= 65) return "hard";
  return lostPct >= 36 ? "even" : "easy";
}

export function trialResult(tally: Tally, party: Party): TrialResult {
  const life = Math.max(1, tally.runs * party.count * party.hp);
  return {
    runs: tally.runs,
    wins: tally.wins[0] ?? 0,
    lostPct: Math.min(100, Math.round(((tally.damage[0] ?? 0) / life) * 100)),
  };
}
