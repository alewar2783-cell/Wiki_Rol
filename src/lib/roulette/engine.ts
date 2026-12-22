// Motor de sorteo. Funciones puras: reciben el estado y devuelven uno nuevo, sin tocar nada de fuera.
// El azar (rng) y la hora (now) entran como parámetros para poder probarlo todo.

import {
  DRAFT_MAX,
  DRAFT_MIN,
  HISTORY_LIMIT,
  PITY_EVERY_MAX,
  SACRIFICE_MAX,
  SACRIFICE_MIN,
} from "./config";
import { DEFAULT_ODDS, type ExtraTableId, type OddsConfig } from "./odds";
import {
  RANKS,
  type Catalog,
  type DrawKind,
  type HistoryEntry,
  type Outcome,
  type Rank,
  type RankTable,
  type Result,
  type Rng,
  type SessionState,
  type Skill,
} from "./types";

const TOP_INDEX = RANKS.length - 1;

export function createInitialState(): SessionState {
  return { version: 1, pity: 0, out: {}, history: [] };
}

export function rankIndex(rank: Rank): number {
  return RANKS.indexOf(rank);
}

/** Qué tabla usará la próxima tirada automática. */
export function nextDrawKind(
  state: SessionState,
  odds: OddsConfig = DEFAULT_ODDS,
): "normal" | "pity" {
  return state.pity >= odds.pityEvery - 1 ? "pity" : "normal";
}

/**
 * Opciones de una tirada. Sin nada, se usan las probabilidades de siempre y la tabla automática.
 * Con `table`, la tirada usa esa tabla extra; suma al contador de la Pity solo si esa tabla lo tiene activado.
 */
export type DrawOptions = { odds?: OddsConfig; table?: ExtraTableId | null };

type RollPlan = {
  kind: Exclude<DrawKind, "sacrifice">;
  table: RankTable;
  tableName?: string;
  countsForPity?: boolean;
};

function planRoll(state: SessionState, options: DrawOptions): RollPlan {
  const odds = options.odds ?? DEFAULT_ODDS;
  if (options.table) {
    return {
      kind: "extra",
      table: odds.tables[options.table],
      tableName: odds.names[options.table],
      countsForPity: odds.countsForPity[options.table],
    };
  }
  const kind = nextDrawKind(state, odds);
  return { kind, table: odds.tables[kind] };
}

export function isAvailable(state: SessionState, skillId: string): boolean {
  return !(skillId in state.out);
}

/** Habilidades disponibles agrupadas por rango. `exclude` deja fuera ids concretos solo para este cálculo. */
function availableByRank(
  catalog: Catalog,
  state: SessionState,
  exclude?: ReadonlySet<string>,
): Record<Rank, Skill[]> {
  const groups = Object.fromEntries(RANKS.map((rank) => [rank, [] as Skill[]])) as Record<
    Rank,
    Skill[]
  >;
  for (const skill of catalog) {
    if (!isAvailable(state, skill.id)) continue;
    if (exclude?.has(skill.id)) continue;
    groups[skill.rank].push(skill);
  }
  return groups;
}

export type RankSummary = { rank: Rank; total: number; available: number };

/** Cuántas habilidades tiene cada rango y cuántas quedan en la bolsa. */
export function poolSummary(catalog: Catalog, state: SessionState): RankSummary[] {
  const groups = availableByRank(catalog, state);
  return RANKS.map((rank) => ({
    rank,
    total: catalog.filter((skill) => skill.rank === rank).length,
    available: groups[rank].length,
  }));
}

function tableRanks(table: RankTable): Rank[] {
  return RANKS.filter((rank) => (table[rank] ?? 0) > 0);
}

/** Paso 1: elige un rango según los pesos de la tabla. */
export function pickRank(table: RankTable, rng: Rng): Rank {
  const ranks = tableRanks(table);
  const total = ranks.reduce((sum, rank) => sum + (table[rank] ?? 0), 0);
  let roll = rng() * total;
  for (const rank of ranks) {
    roll -= table[rank] ?? 0;
    if (roll < 0) return rank;
  }
  // Solo se llega aquí por redondeo (rng muy cerca de 1) o con una tabla vacía.
  return ranks[ranks.length - 1] ?? "F";
}

/**
 * Fallback: de los rangos candidatos que tienen habilidades, el más cercano al sorteado.
 * En empate de distancia gana el inferior, o el superior si `preferUpper`.
 */
function nearestRank(
  rolled: Rank,
  candidates: readonly Rank[],
  groups: Record<Rank, Skill[]>,
  preferUpper: boolean,
): Rank | null {
  const from = rankIndex(rolled);
  let best: Rank | null = null;
  let bestDistance = Infinity;
  for (const rank of candidates) {
    if (groups[rank].length === 0) continue;
    const index = rankIndex(rank);
    const distance = Math.abs(index - from);
    const winsTie = distance === bestDistance && (preferUpper ? index > from : index < from);
    if (distance < bestDistance || winsTie) {
      best = rank;
      bestDistance = distance;
    }
  }
  return best;
}

function pickFrom<T>(items: readonly T[], rng: Rng): T {
  // El llamador garantiza que la lista no está vacía.
  return items[Math.min(items.length - 1, Math.floor(rng() * items.length))] as T;
}

function makeEntryId(now: number, rng: Rng): string {
  return `${now.toString(36)}-${Math.floor(rng() * 0xffffff).toString(36)}`;
}

function pushHistory(history: HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  return [entry, ...history].slice(0, HISTORY_LIMIT);
}

export type DrawResult = { state: SessionState; outcome: Outcome };

/** Sortea una habilidad con la tabla del plan, sin tocar el estado. `exclude` deja ids fuera de este sorteo. */
function rollOne(
  catalog: Catalog,
  state: SessionState,
  plan: RollPlan,
  exclude: ReadonlySet<string>,
  rng: Rng,
  now: number,
): Outcome | null {
  const { kind, table } = plan;
  const eligibleRanks = tableRanks(table);
  const groups = availableByRank(catalog, state, exclude);

  const rolledRank = pickRank(table, rng);
  // Primero se busca dentro de los rangos de la tabla; si están todos agotados, en cualquier rango.
  const rank =
    nearestRank(rolledRank, eligibleRanks, groups, false) ??
    nearestRank(rolledRank, RANKS, groups, false);
  if (rank === null) return null;

  const rankPool = groups[rank];
  const skill = pickFrom(rankPool, rng);
  return {
    entryId: makeEntryId(now, rng),
    kind,
    skill,
    rank,
    rolledRank,
    eligibleRanks,
    rankPool,
    ...(plan.tableName === undefined ? {} : { tableName: plan.tableName }),
    ...(plan.countsForPity === undefined ? {} : { countsForPity: plan.countsForPity }),
  };
}

/**
 * Saca de la bolsa la habilidad de un sorteo ya hecho y avanza el contador de la Pity
 * (las tiradas extra, solo si su tabla cuenta para la Pity).
 * Si esa habilidad ya no está disponible, el estado queda igual.
 */
export function commitOption(state: SessionState, option: Outcome, now: number): SessionState {
  if (option.kind === "sacrifice" || !isAvailable(state, option.skill.id)) return state;
  const entry: HistoryEntry = {
    id: option.entryId,
    at: now,
    kind: option.kind,
    skillId: option.skill.id,
    rank: option.rank,
    rolledRank: option.rolledRank,
    ...(option.tableName === undefined ? {} : { tableName: option.tableName }),
  };
  const counts =
    option.kind === "normal" || (option.kind === "extra" && option.countsForPity === true);
  // Con tope: si la Pity ya estaba pendiente, una extra que cuenta no la "gasta"; sigue esperando.
  const pity =
    option.kind === "pity" ? 0 : counts ? Math.min(state.pity + 1, PITY_EVERY_MAX - 1) : state.pity;
  return {
    ...state,
    pity,
    out: { ...state.out, [option.skill.id]: { reason: "drawn", at: now } },
    history: pushHistory(state.history, entry),
  };
}

/** Tirada normal o Pity según el contador de pity, o con la tabla extra pedida. */
export function draw(
  catalog: Catalog,
  state: SessionState,
  rng: Rng,
  now: number,
  options: DrawOptions = {},
): Result<DrawResult> {
  const outcome = rollOne(catalog, state, planRoll(state, options), new Set(), rng, now);
  if (outcome === null) return { ok: false, error: { code: "pool-empty" } };
  return { ok: true, value: { state: commitOption(state, outcome, now), outcome } };
}

/**
 * Sortea hasta `count` candidatas distintas para elegir una. Todas usan la tabla de la próxima tirada
 * y ninguna sale de la bolsa: eso lo hace `commitOption` con la elegida. Si la bolsa no alcanza, vienen menos.
 */
export function drawOptions(
  catalog: Catalog,
  state: SessionState,
  count: number,
  rng: Rng,
  now: number,
  options: DrawOptions = {},
): Result<Outcome[]> {
  const plan = planRoll(state, options);
  const wanted = Math.min(Math.max(Math.trunc(count), DRAFT_MIN), DRAFT_MAX);
  const taken = new Set<string>();
  const candidates: Outcome[] = [];
  while (candidates.length < wanted) {
    const option = rollOne(catalog, state, plan, taken, rng, now);
    if (option === null) break;
    taken.add(option.skill.id);
    candidates.push(option);
  }
  if (candidates.length === 0) return { ok: false, error: { code: "pool-empty" } };
  return { ok: true, value: candidates };
}

/** Rango mínimo asegurado al sacrificar estas habilidades: uno por encima del más bajo (tope SS). */
export function sacrificeFloor(skills: readonly Skill[]): Rank | null {
  if (skills.length === 0) return null;
  const lowest = Math.min(...skills.map((skill) => rankIndex(skill.rank)));
  return RANKS[Math.min(lowest + 1, TOP_INDEX)] ?? null;
}

/** Tabla de pesos del sacrificio: piso, piso+1 y piso+2 (lo que pase de SS se acumula en SS). */
export function sacrificeTable(
  floor: Rank,
  count: number,
  odds: OddsConfig = DEFAULT_ODDS,
): RankTable {
  const steps = odds.sacrificeWeights;
  const weights = steps[count] ?? steps[SACRIFICE_MIN] ?? [1];
  const table: RankTable = {};
  weights.forEach((weight, step) => {
    const rank = RANKS[Math.min(rankIndex(floor) + step, TOP_INDEX)];
    if (rank) table[rank] = (table[rank] ?? 0) + weight;
  });
  return table;
}

/**
 * Sacrificio: las habilidades elegidas vuelven a la bolsa y se hace una tirada asegurada de rango superior.
 * No avanza el pity, y las sacrificadas no pueden salir en esta misma tirada.
 */
export function sacrifice(
  catalog: Catalog,
  state: SessionState,
  skillIds: readonly string[],
  rng: Rng,
  now: number,
  odds: OddsConfig = DEFAULT_ODDS,
): Result<DrawResult> {
  const ids = [...new Set(skillIds)];
  if (ids.length < SACRIFICE_MIN || ids.length > SACRIFICE_MAX) {
    return {
      ok: false,
      error: { code: "sacrifice-count", min: SACRIFICE_MIN, max: SACRIFICE_MAX },
    };
  }
  const offered: Skill[] = [];
  for (const id of ids) {
    const skill = catalog.find((candidate) => candidate.id === id);
    if (!skill || isAvailable(state, id))
      return { ok: false, error: { code: "sacrifice-not-in-play", skillId: id } };
    offered.push(skill);
  }

  const floor = sacrificeFloor(offered);
  if (floor === null) return { ok: false, error: { code: "sacrifice-no-target" } };
  const eligibleRanks = RANKS.slice(rankIndex(floor));

  // 1) Vuelven a la bolsa.
  const out = { ...state.out };
  for (const id of ids) delete out[id];
  const returned: SessionState = { ...state, out };

  // 2) Tirada asegurada, sin contar las recién devueltas y sin bajar nunca del piso.
  const groups = availableByRank(catalog, returned, new Set(ids));
  const rolledRank = pickRank(sacrificeTable(floor, ids.length, odds), rng);
  const rank = nearestRank(rolledRank, eligibleRanks, groups, true);
  if (rank === null) return { ok: false, error: { code: "sacrifice-no-target" } };

  const rankPool = groups[rank];
  const skill = pickFrom(rankPool, rng);
  const entry: HistoryEntry = {
    id: makeEntryId(now, rng),
    at: now,
    kind: "sacrifice",
    skillId: skill.id,
    rank,
    rolledRank,
    sacrificedIds: ids,
  };

  return {
    ok: true,
    value: {
      state: {
        ...returned,
        out: { ...out, [skill.id]: { reason: "drawn", at: now } },
        history: pushHistory(state.history, entry),
      },
      outcome: {
        entryId: entry.id,
        kind: "sacrifice",
        skill,
        rank,
        rolledRank,
        eligibleRanks,
        rankPool,
      },
    },
  };
}

/** Devuelve habilidades concretas a la bolsa. */
export function restoreSkills(state: SessionState, skillIds: readonly string[]): SessionState {
  const out = { ...state.out };
  for (const id of skillIds) delete out[id];
  return { ...state, out };
}

/** Retira habilidades concretas de la bolsa, como si ya hubieran salido. */
export function disableSkills(
  state: SessionState,
  skillIds: readonly string[],
  now: number,
): SessionState {
  const out = { ...state.out };
  for (const id of skillIds) {
    if (!(id in out)) out[id] = { reason: "manual", at: now };
  }
  return { ...state, out };
}

/** Lee un estado guardado. Si no tiene la forma esperada, devuelve uno nuevo. */
export function parseState(raw: unknown): SessionState {
  if (typeof raw !== "object" || raw === null) return createInitialState();
  const candidate = raw as Partial<SessionState>; // se comprueba campo a campo justo debajo
  if (candidate.version !== 1 || typeof candidate.out !== "object" || candidate.out === null) {
    return createInitialState();
  }
  // Se acota al máximo editable: si se cambia "cada cuántas tiradas", el contador guardado no se pierde.
  const pity = Number.isInteger(candidate.pity)
    ? Math.min(Math.max(candidate.pity ?? 0, 0), PITY_EVERY_MAX - 1)
    : 0;
  return {
    version: 1,
    pity,
    out: candidate.out,
    history: Array.isArray(candidate.history) ? candidate.history : [],
  };
}

/** Rangos que pueden salir en la próxima tirada (para que los modos visuales atenúen el resto). */
export function nextEligibleRanks(state: SessionState, options: DrawOptions = {}): Rank[] {
  return tableRanks(planRoll(state, options).table);
}
