import { rolleandou } from "@/engines/combat/rolleandou/fight";
import { type FightResult, runFight } from "@/engines/combat/system";
import type { Combatant } from "@/engines/combat/types";

// «Comparar»: la misma cantidad de peleas de dos variantes, con las mismas semillas, y sus promedios.
// La corrida va por tandas para no congelar la pantalla y se puede cancelar.

export const RUN_OPTIONS = [100, 500, 1000] as const;
export const MAX_RUNS = 1000;
/** Cuánto trabaja seguida una tanda antes de devolverle el control al navegador. */
const BATCH_MS = 16;

export type Tally = {
  runs: number;
  noWinner: number;
  rounds: number;
  /** Los tres van por índice de bando. */
  wins: number[];
  damage: number[];
  mana: number[];
};

export const emptyTally = (): Tally => ({
  runs: 0,
  noWinner: 0,
  rounds: 0,
  wins: [],
  damage: [],
  mana: [],
});

/** La semilla de la pelea número `index`: sale solo de la semilla base, así que se puede repetir. */
export function seedFor(base: number, index: number): number {
  return (base + Math.imul(index, 0x9e3779b1)) >>> 0;
}

/** Suma al recuento el resultado de una pelea (cambia `tally`). */
export function addResult(tally: Tally, combatants: Combatant[], result: FightResult): void {
  tally.runs += 1;
  tally.rounds += result.rounds;
  const after = new Map(result.final.map((c) => [c.id, c]));
  for (const before of combatants) {
    const end = after.get(before.id) ?? before;
    const side = before.side;
    tally.wins[side] ??= 0;
    tally.damage[side] =
      (tally.damage[side] ?? 0) + Math.max(0, Math.max(0, before.hp) - Math.max(0, end.hp));
    tally.mana[side] = (tally.mana[side] ?? 0) + Math.max(0, before.mana - end.mana);
  }
  const winner = result.end.winnerSide;
  if (winner === null) tally.noWinner += 1;
  else tally.wins[winner] = (tally.wins[winner] ?? 0) + 1;
}

export type Averages = {
  noWinnerPct: number;
  rounds: number;
  winPct: number[];
  damage: number[];
  mana: number[];
};

/** Porcentajes y promedios por pelea (todo 0 si todavía no corrió ninguna). */
export function averages(tally: Tally): Averages {
  const per = (value: number) => (tally.runs === 0 ? 0 : value / tally.runs);
  return {
    noWinnerPct: per(tally.noWinner) * 100,
    rounds: per(tally.rounds),
    winPct: Array.from(tally.wins, (n) => per(n ?? 0) * 100),
    damage: Array.from(tally.damage, (n) => per(n ?? 0)),
    mana: Array.from(tally.mana, (n) => per(n ?? 0)),
  };
}

type ComparisonConfig = {
  variants: [Combatant[], Combatant[]];
  seed: number;
  /** Peleas por variante (con tope en `MAX_RUNS`). */
  total: number;
  onProgress?: (done: number, total: number) => void;
  isCancelled?: () => boolean;
  /** Para los tests: cómo devolver el control y qué reloj usar. */
  pause?: () => Promise<void>;
  now?: () => number;
};

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Corre las dos variantes; null si se canceló. */
export async function runComparison({
  variants,
  seed,
  total,
  onProgress,
  isCancelled = () => false,
  pause = nextTask,
  now = () => performance.now(),
}: ComparisonConfig): Promise<[Tally, Tally] | null> {
  const count = Math.min(MAX_RUNS, Math.max(1, Math.floor(total) || 1));
  const tallies: [Tally, Tally] = [emptyTally(), emptyTally()];
  let done = 0;
  while (done < count) {
    await pause();
    if (isCancelled()) return null;
    const start = now();
    do {
      for (const v of [0, 1] as const) {
        const combatants = variants[v];
        const result = runFight(rolleandou, { combatants, seed: seedFor(seed, done) });
        addResult(tallies[v], combatants, result);
      }
      done += 1;
    } while (done < count && now() - start < BATCH_MS);
    onProgress?.(done, count);
  }
  return isCancelled() ? null : tallies;
}
