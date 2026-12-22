// Probabilidades editables: las tablas de tirada, cada cuántas tiradas toca la Pity y los pesos de la Forja.
// TS puro. Los valores predeterminados son los de config.ts, así que sin cambios todo se comporta como antes.
import {
  NORMAL_TABLE,
  PITY_EVERY,
  PITY_EVERY_MAX,
  PITY_EVERY_MIN,
  PITY_TABLE,
  SACRIFICE_MAX,
  SACRIFICE_MIN,
  SACRIFICE_STEP_WEIGHTS,
} from "./config";
import { RANKS, type RankTable } from "./types";

export const TABLE_IDS = ["normal", "pity", "extra1", "extra2"] as const;
export type TableId = (typeof TABLE_IDS)[number];

/** Tablas que el máster elige a mano antes de tirar. */
export const EXTRA_TABLE_IDS = ["extra1", "extra2"] as const;
export type ExtraTableId = (typeof EXTRA_TABLE_IDS)[number];

/** Qué tabla usa la próxima tirada: la automática (normal y Pity cada N) o una extra. */
export type TableChoice = "auto" | ExtraTableId;

/** Cuántos pasos de rango puede subir la Forja (piso, piso+1, piso+2). */
export const SACRIFICE_STEPS = 3;
/** Tope de cada peso, para que nadie escriba un número absurdo por error. */
export const WEIGHT_MAX = 100000;
export const TABLE_NAME_MAX = 30;

export type OddsConfig = {
  tables: Record<TableId, RankTable>;
  /** Nombres de las tablas extra (se ven en el selector y en el historial). */
  names: Record<ExtraTableId, string>;
  /** Si la tirada con esa tabla suma al contador de la Pity, como una tirada normal. */
  countsForPity: Record<ExtraTableId, boolean>;
  /** Cada cuántas tiradas automáticas toca la Pity. */
  pityEvery: number;
  /** Pesos de la Forja por cantidad sacrificada: [piso, piso+1, piso+2]. */
  sacrificeWeights: Record<number, readonly number[]>;
};

export const DEFAULT_ODDS: OddsConfig = {
  tables: {
    normal: NORMAL_TABLE,
    pity: PITY_TABLE,
    // Arrancan como copia de las de siempre, para tener algo que editar.
    extra1: NORMAL_TABLE,
    extra2: PITY_TABLE,
  },
  names: { extra1: "Extra 1", extra2: "Extra 2" },
  countsForPity: { extra1: true, extra2: false },
  pityEvery: PITY_EVERY,
  sacrificeWeights: SACRIFICE_STEP_WEIGHTS,
};

function isWeight(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= WEIGHT_MAX;
}

/** Una tabla vale si todos sus pesos son números entre 0 y el tope y al menos un rango puede salir. */
export function isValidTable(table: RankTable): boolean {
  const weights = Object.values(table);
  return weights.every(isWeight) && weights.some((weight) => weight > 0);
}

/** Los pesos de la Forja valen si son 3 números entre 0 y el tope y al menos uno es mayor que 0. */
export function isValidSteps(weights: readonly number[]): boolean {
  return (
    weights.length === SACRIFICE_STEPS &&
    weights.every(isWeight) &&
    weights.some((weight) => weight > 0)
  );
}

export function isValidPityEvery(value: number): boolean {
  return Number.isInteger(value) && value >= PITY_EVERY_MIN && value <= PITY_EVERY_MAX;
}

export function isValidOdds(odds: OddsConfig): boolean {
  return (
    TABLE_IDS.every((id) => isValidTable(odds.tables[id])) &&
    isValidPityEvery(odds.pityEvery) &&
    sacrificeCounts().every((count) => isValidSteps(odds.sacrificeWeights[count] ?? []))
  );
}

/** Cantidades que se pueden sacrificar (2 y 3). */
export function sacrificeCounts(): number[] {
  return Array.from(
    { length: SACRIFICE_MAX - SACRIFICE_MIN + 1 },
    (_, index) => SACRIFICE_MIN + index,
  );
}

function parseTable(raw: unknown): RankTable | null {
  if (typeof raw !== "object" || raw === null) return null;
  const source = raw as Record<string, unknown>; // se comprueba rango por rango
  const table: RankTable = {};
  for (const rank of RANKS) {
    const weight = source[rank];
    if (weight === undefined || weight === 0) continue;
    if (!isWeight(weight)) return null;
    table[rank] = weight;
  }
  return isValidTable(table) ? table : null;
}

/** Lee una configuración guardada. Lo que no tenga la forma esperada vuelve al valor predeterminado, campo a campo. */
export function parseOdds(raw: unknown): OddsConfig {
  if (typeof raw !== "object" || raw === null) return DEFAULT_ODDS;
  const source = raw as Partial<Record<keyof OddsConfig, unknown>>; // cada campo se comprueba debajo

  const rawTables = (
    typeof source.tables === "object" && source.tables !== null ? source.tables : {}
  ) as Record<string, unknown>;
  const tables = Object.fromEntries(
    TABLE_IDS.map((id) => [id, parseTable(rawTables[id]) ?? DEFAULT_ODDS.tables[id]]),
  ) as Record<TableId, RankTable>;

  const rawNames = (
    typeof source.names === "object" && source.names !== null ? source.names : {}
  ) as Record<string, unknown>;
  const names = Object.fromEntries(
    EXTRA_TABLE_IDS.map((id) => {
      const name = rawNames[id];
      const clean = typeof name === "string" ? name.trim().slice(0, TABLE_NAME_MAX) : "";
      return [id, clean === "" ? DEFAULT_ODDS.names[id] : clean];
    }),
  ) as Record<ExtraTableId, string>;

  const rawCounts = (
    typeof source.countsForPity === "object" && source.countsForPity !== null
      ? source.countsForPity
      : {}
  ) as Record<string, unknown>;
  const countsForPity = Object.fromEntries(
    EXTRA_TABLE_IDS.map((id) => {
      const value = rawCounts[id];
      return [id, typeof value === "boolean" ? value : DEFAULT_ODDS.countsForPity[id]];
    }),
  ) as Record<ExtraTableId, boolean>;

  const pityEvery =
    typeof source.pityEvery === "number" && isValidPityEvery(source.pityEvery)
      ? source.pityEvery
      : DEFAULT_ODDS.pityEvery;

  const rawSteps = (
    typeof source.sacrificeWeights === "object" && source.sacrificeWeights !== null
      ? source.sacrificeWeights
      : {}
  ) as Record<string, unknown>;
  const sacrificeWeights: Record<number, readonly number[]> = {};
  for (const count of sacrificeCounts()) {
    const steps = rawSteps[String(count)];
    sacrificeWeights[count] =
      Array.isArray(steps) && isValidSteps(steps)
        ? (steps as number[])
        : (DEFAULT_ODDS.sacrificeWeights[count] ?? []);
  }

  return { tables, names, countsForPity, pityEvery, sacrificeWeights };
}

/** Porcentaje de cada peso sobre el total, con un decimal. Con total 0 todo da 0. */
export function percents(weights: readonly number[]): number[] {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map((weight) => (total > 0 ? Math.round((weight / total) * 1000) / 10 : 0));
}
