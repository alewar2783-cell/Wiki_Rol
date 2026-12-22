import { bestAttack, calculate } from "./calc";
import type { GroupItem, Library, Party } from "./types";

// La etiqueta de dificultad: qué parte de la vida del grupo se pierde hasta ganar. Es una guía rápida, no el Simulador:
// no mira habilidades ni velocidad.

export const DIFFICULTIES = ["easy", "even", "hard", "deadly"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export function difficultyOf(lib: Library, items: readonly GroupItem[], party: Party): Difficulty {
  let hp = 0;
  let hit = 0;
  for (const { recipe, count } of items) {
    const beast = calculate(lib, recipe);
    if (!beast) continue;
    const aim = Math.min(1, Math.max(0.35, beast.stats.precision.value / 18));
    hp += beast.stats.hp.value * count;
    hit += count * (bestAttack(beast) / 2) * aim;
  }
  const turns = hp / Math.max(1, (party.count * party.dmg) / 2);
  const lost = (turns * hit) / Math.max(1, party.count * party.hp);
  if (lost < 0.12) return "easy";
  if (lost < 0.4) return "even";
  return lost < 0.95 ? "hard" : "deadly";
}
