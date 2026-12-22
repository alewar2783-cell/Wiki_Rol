import { bestAttack, calculate } from "./calc";
import type { GroupItem, Library, Party } from "./types";

// La etiqueta de dificultad: una estimación rápida de cuánta vida pierde el grupo hasta ganar (1 = toda). No corre
// peleas: es una fórmula ajustada a 202 casos medidos con el motor de combate y la base de fábrica (acierta el nivel en
// 9 de cada 10 y nunca le erra por más de uno; `difficulty.test.ts` cuida que siga ordenando igual). No mira habilidades ni reglas especiales; para eso está «Probar 10 peleas».

export const DIFFICULTIES = ["easy", "even", "hard", "deadly"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** Ser muy lento cuesta caro (casi todo le pega sin defensa); ser rapidísimo suma poco más que ser rápido. */
const speedShare = (v: number) => 1 / (1 + (4.2 / Math.max(0.5, v)) ** 1.96);

export function lossOf(lib: Library, items: readonly GroupItem[], party: Party): number {
  let sum = 0;
  for (const { recipe, count } of items) {
    const beast = calculate(lib, recipe);
    if (!beast) continue;
    sum +=
      count *
      1.11 *
      (beast.stats.hp.value / Math.max(1, party.hp)) ** 0.86 *
      (bestAttack(beast) / Math.max(1, party.dmg)) ** 0.48 *
      speedShare(beast.stats.v.value);
  }
  return sum / Math.max(1, party.count);
}

export function difficultyOf(lib: Library, items: readonly GroupItem[], party: Party): Difficulty {
  return levelOf(lossOf(lib, items, party));
}

export function levelOf(lost: number): Difficulty {
  if (lost < 0.36) return "easy";
  if (lost < 0.65) return "even";
  return lost < 1 ? "hard" : "deadly";
}
