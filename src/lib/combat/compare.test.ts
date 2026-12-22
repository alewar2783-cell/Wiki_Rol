import { describe, expect, it } from "vitest";
import type { Combatant } from "@/engines/combat/types";
import { averages, emptyTally, MAX_RUNS, runComparison, seedFor } from "./compare";

const fighter = (id: string, side: number, hp: number): Combatant => ({
  id,
  name: id,
  side,
  stats: { v: "1d20", precision: "", f: "1d6", dmg: "1d8", dmgD: "", dmgM: "" },
  vars: {},
  hp,
  hpMax: hp,
  mana: 0,
  manaMax: 0,
  attacks: ["melee"],
  abilities: [],
  personality: "berserker",
  farOrReady: false,
  canSurrender: false,
});

const even = [fighter("a", 0, 30), fighter("b", 1, 30)];
const uneven = [fighter("a", 0, 200), fighter("b", 1, 5)];
const pause = async () => undefined;

describe("runComparison", { timeout: 30_000 }, () => {
  it("con la misma semilla da lo mismo, y distingue una variante de otra", async () => {
    const config = { variants: [even, uneven] as [Combatant[], Combatant[]], seed: 7, total: 12 };
    const first = await runComparison({ ...config, pause });
    const again = await runComparison({ ...config, pause });
    expect(first).toEqual(again);
    const [a, b] = (first ?? [emptyTally(), emptyTally()]).map(averages);
    expect(b?.winPct[0]).toBeGreaterThan(a?.winPct[0] ?? 100);
    expect(a?.rounds).toBeGreaterThan(0);
    expect(a?.damage[1]).toBeGreaterThan(0);
  });

  it("cada pelea cuenta una vez: victorias más sin ganador suman el total", async () => {
    const result = await runComparison({ variants: [even, even], seed: 1, total: 10, pause });
    const tally = result?.[0] ?? emptyTally();
    expect(tally.runs).toBe(10);
    expect((tally.wins[0] ?? 0) + (tally.wins[1] ?? 0) + tally.noWinner).toBe(10);
  });

  it("va por tandas, informa el avance y respeta el tope", async () => {
    let clock = 0;
    let pauses = 0;
    const seen: number[] = [];
    await runComparison({
      variants: [uneven, uneven],
      seed: 3,
      total: MAX_RUNS + 500,
      now: () => (clock += 100),
      pause: async () => void pauses++,
      onProgress: (done, total) => seen.push(done / total),
      isCancelled: () => pauses > 3,
    });
    expect(seen).toEqual([1, 2, 3].map((n) => n / MAX_RUNS));
  });

  it("cancelada devuelve null", async () => {
    const result = await runComparison({
      variants: [even, even],
      seed: 1,
      total: 10,
      pause,
      isCancelled: () => true,
    });
    expect(result).toBeNull();
  });

  it("sin peleas los promedios son 0, y las semillas son enteros de 32 bits", () => {
    expect(averages(emptyTally()).rounds).toBe(0);
    const seed = seedFor(0xffffffff, 999);
    expect(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff).toBe(true);
  });
});
