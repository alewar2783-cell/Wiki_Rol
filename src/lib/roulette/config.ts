import type { Rank, RankTable } from "./types";

/** Cada cuántas tiradas toca la tabla Pity. */
export const PITY_EVERY = 5;
/** Límites al editar cada cuántas tiradas toca la Pity. */
export const PITY_EVERY_MIN = 2;
export const PITY_EVERY_MAX = 20;

/** Tiradas 1 a 4: solo F a B. */
export const NORMAL_TABLE: RankTable = { F: 40, E: 28, D: 18, C: 10, B: 4 };

/** Tirada 5: sin F ni E, y se abren A, S y SS. */
export const PITY_TABLE: RankTable = { D: 35, C: 28, B: 20, A: 11, S: 5, SS: 1 };

export const SACRIFICE_MIN = 2;
export const SACRIFICE_MAX = 3;

/**
 * Sacrificio: pesos para [piso, piso+1, piso+2], según cuántas habilidades se sacrifican.
 * El piso es un rango por encima del más bajo sacrificado.
 */
export const SACRIFICE_STEP_WEIGHTS: Record<number, readonly number[]> = {
  2: [70, 25, 5],
  3: [50, 35, 15],
};

export const HISTORY_LIMIT = 200;

export const RANK_INFO: Record<Rank, { level: number; rarity: string }> = {
  F: { level: 1, rarity: "Común" },
  E: { level: 2, rarity: "Poco común" },
  D: { level: 3, rarity: "Rara" },
  C: { level: 4, rarity: "Épica" },
  B: { level: 5, rarity: "Legendaria" },
  A: { level: 6, rarity: "Heroica" },
  S: { level: 7, rarity: "Mítica" },
  SS: { level: 8, rarity: "Divina" },
};

/** Modo de cartas: cuántas candidatas se pueden repartir para elegir una. */
export const DRAFT_MIN = 1;
export const DRAFT_MAX = 5;
export const DRAFT_DEFAULT = 3;
