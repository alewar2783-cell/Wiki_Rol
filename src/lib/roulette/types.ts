// Tipos del motor de sorteo. TS puro: nada de React ni de almacenamiento.

export const RANKS = ["F", "E", "D", "C", "B", "A", "S", "SS"] as const;
export type Rank = (typeof RANKS)[number];

/** Una habilidad del catálogo. Es un dato estático: la disponibilidad vive en SessionState. */
export type Skill = {
  id: string;
  name: string;
  rank: Rank;
  actionType: string;
  cost: string;
  cooldown: string;
  range: string;
  duration: string;
  tags: string[];
  requirements: string;
  description: string;
  effect: string;
  /** Campos libres: la tarjeta muestra todos los que haya. */
  extra?: Record<string, string>;
  gmNotes?: string;
};

export type Catalog = readonly Skill[];

/** Pesos por rango. No hace falta que sumen 100. */
export type RankTable = Partial<Record<Rank, number>>;

/** "extra" = tirada con una tabla extra elegida a mano. */
export type DrawKind = "normal" | "pity" | "extra" | "sacrifice";

/** Por qué una habilidad está fuera de la bolsa. */
export type OutReason = "drawn" | "manual";
export type OutEntry = { reason: OutReason; at: number };

export type HistoryEntry = {
  id: string;
  at: number;
  kind: DrawKind;
  skillId: string;
  rank: Rank;
  /** Rango que eligió la tabla; distinto de `rank` cuando hubo fallback. */
  rolledRank: Rank;
  /** Solo en sacrificios: las habilidades que volvieron a la bolsa. */
  sacrificedIds?: string[];
  /** Solo en tiradas extra: nombre de la tabla en el momento de tirar. */
  tableName?: string;
};

export type SessionState = {
  version: 1;
  /** Tiradas hechas desde la última tirada Pity (0 a PITY_EVERY - 1). */
  pity: number;
  /** Habilidades fuera de la bolsa, por id. */
  out: Record<string, OutEntry>;
  /** La más reciente primero. */
  history: HistoryEntry[];
};

/** Resultado de una tirada: todo lo que necesita un modo visual para representarla. */
export type Outcome = {
  entryId: string;
  kind: DrawKind;
  skill: Skill;
  rank: Rank;
  rolledRank: Rank;
  /** Rangos que podían salir en esta tirada (para atenuar el resto en los modos visuales). */
  eligibleRanks: Rank[];
  /** Nombres de las habilidades disponibles del rango final, incluida la ganadora (para rellenar ruletas). */
  rankPool: Skill[];
  /** Solo en tiradas extra: nombre de la tabla usada. */
  tableName?: string;
  /** Solo en tiradas extra: si suma al contador de la Pity. */
  countsForPity?: boolean;
};

export type GachaError =
  | { code: "pool-empty" }
  | { code: "sacrifice-count"; min: number; max: number }
  | { code: "sacrifice-not-in-play"; skillId: string }
  | { code: "sacrifice-no-target" };

export type Result<T, E = GachaError> = { ok: true; value: T } | { ok: false; error: E };

/** Devuelve un número en [0, 1). */
export type Rng = () => number;
