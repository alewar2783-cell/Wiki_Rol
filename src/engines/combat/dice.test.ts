import { describe, expect, it } from "vitest";
import { diceMax, rollStat } from "./dice";
import { createRng } from "./rng";

describe("diceMax", () => {
  it("el máximo posible de cada notación", () => {
    expect(diceMax("1d20", {})).toBe(20);
    expect(diceMax("1d20 + 3", {})).toBe(23);
    expect(diceMax("4d6kh3", {})).toBe(18);
    expect(diceMax("2d20kl1", {})).toBe(20);
    expect(diceMax("1d20 + @mod", { mod: 2 })).toBe(22);
    expect(diceMax("", {})).toBe(0);
    expect(diceMax("3", {})).toBe(3);
  });

  it("inválida o con variable desconocida → 0", () => {
    expect(diceMax("1d1", {})).toBe(0);
    expect(diceMax("1d20 + @nada", {})).toBe(0);
  });
});

describe("rollStat", () => {
  it("misma semilla, mismas tiradas; distinta semilla, distinta secuencia", () => {
    expect(rollStat("3d6", {}, createRng(7))).toEqual(rollStat("3d6", {}, createRng(7)));
    const totals = new Set(
      [1, 2, 3, 4, 5, 6, 7, 8].map((s) => rollStat("3d6", {}, createRng(s)).total),
    );
    expect(totals.size).toBeGreaterThan(1);
  });

  it("vacía o inválida → 0 y «—»", () => {
    expect(rollStat("", {}, createRng(1))).toEqual({ notation: "", total: 0, detail: "—" });
    expect(rollStat("1d1", {}, createRng(1))).toEqual({ notation: "1d1", total: 0, detail: "—" });
  });

  it("usa las variables y describe los dados", () => {
    const roll = rollStat("1d6 + @mod", { mod: 4 }, createRng(1));
    expect(roll.total).toBeGreaterThanOrEqual(5);
    expect(roll.total).toBeLessThanOrEqual(10);
    expect(roll.detail).toContain("1d6");
  });

  it("un número solo es válido y no tira dados", () => {
    expect(rollStat("3", {}, createRng(1)).total).toBe(3);
  });
});
