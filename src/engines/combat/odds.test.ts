import { describe, expect, it } from "vitest";
import { compare, defenseOutlook, distributionOf, expected } from "./odds";
import { createRng } from "./rng";
import { lyra, ogro } from "./test-fixtures";

const rng = createRng(1);

describe("distributionOf", () => {
  it("1d6 es exacta y suma 1", () => {
    const d6 = distributionOf("1d6", {}, createRng(1));
    expect(d6.exact).toBe(true);
    expect(d6.probs.reduce((a, b) => a + b)).toBeCloseTo(1);
  });

  it("2d6 va de 2 a 12", () => {
    expect(distributionOf("2d6", {}, rng).values).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it("kh/kl, sumas, restas, variables y negativos", () => {
    const kh = distributionOf("4d6kh3", {}, rng);
    expect(kh.exact).toBe(true);
    expect(kh.values[0]).toBe(3);
    expect(kh.values.at(-1)).toBe(18);
    expect(expected(distributionOf("2d20kl1", {}, rng), (v) => v)).toBeCloseTo(7.175);
    expect(distributionOf("1d4 + @mod - 1", { mod: 3 }, rng).values).toEqual([3, 4, 5, 6]);
    expect(distributionOf("-1d2", {}, rng).values).toEqual([-2, -1]);
  });

  it("vacía o inválida → siempre 0", () => {
    expect(distributionOf("", {}, rng)).toEqual({ values: [0], probs: [1], exact: true });
    expect(distributionOf("1d1", {}, rng).values).toEqual([0]);
    expect(distributionOf("1d6 + @nada", {}, rng).values).toEqual([0]);
  });

  it("dados enormes → estimada y rápida", () => {
    const t0 = performance.now();
    const big = distributionOf("100d1000", {}, createRng(3));
    expect(big.exact).toBe(false);
    expect(performance.now() - t0).toBeLessThan(500);
    expect(big.probs.reduce((a, b) => a + b)).toBeCloseTo(1);
  });

  it("fórmulas que no son sumas, o kh enorme, se estiman", () => {
    expect(distributionOf("max(1d6, 1d6)", {}, createRng(2)).exact).toBe(false);
    expect(distributionOf("1d6 * 2", {}, createRng(2)).exact).toBe(false);
    expect(distributionOf("20d20kh10", {}, createRng(2)).exact).toBe(false);
    expect(distributionOf("100d6", {}, createRng(2)).exact).toBe(false);
    expect(distributionOf("1d1000 + 1d1000", {}, createRng(2)).exact).toBe(false);
  });
});

describe("compare y expected", () => {
  it("empate de 1d20 contra 1d20 es 5 %", () => {
    const a = distributionOf("1d20", {}, rng);
    const r = compare(a, distributionOf("1d20", {}, rng));
    expect(r.tie).toBeCloseTo(0.05);
    expect(r.win + r.tie + r.lose).toBeCloseTo(1);
  });

  it("solo el 2 le gana a 1", () => {
    const r = compare(distributionOf("1d2", {}, rng), distributionOf("1", {}, rng));
    expect(r.win).toBeCloseTo(0.5);
  });

  it("valor esperado", () => {
    expect(expected(distributionOf("1d6", {}, rng), (v) => v)).toBeCloseTo(3.5);
  });
});

describe("defenseOutlook", () => {
  it("Lyra rápida contra un Ogro lento: esquivar casi siempre evita", () => {
    const outlook = defenseOutlook(ogro, "melee", lyra, createRng(5));
    expect(outlook).toHaveLength(4);
    const taken = (d: string) => outlook.find((o) => o.defense === d)!.expectedTaken;
    expect(taken("dodge")).toBeLessThan(taken("block"));
  });

  it("contraatacar come el golpe entero y devuelve daño", () => {
    const counter = defenseOutlook(ogro, "melee", lyra, rng).find((o) => o.defense === "counter")!;
    expect(counter.expectedTaken).toBeCloseTo(16.5);
    expect(counter.expectedDealt).toBeCloseTo(5.5); // el mejor ataque de Lyra: 1d10 del arco
    expect(counter.worstLikelyTaken).toBeGreaterThanOrEqual(counter.expectedTaken);
  });

  it("desviar: nunca más de dos golpes enteros, y puede devolver daño", () => {
    const d = defenseOutlook(ogro, "melee", lyra, rng).find((o) => o.defense === "deflect")!;
    expect(d.expectedTaken).toBeLessThan(33);
    expect(d.expectedDealt).toBeGreaterThan(0);
  });

  it("defensor sin ataques y con stats vacías no devuelve daño", () => {
    const manso = { ...lyra, attacks: [], stats: { ...lyra.stats, v: "", dmg: "", f: "" } };
    const out = defenseOutlook(ogro, "melee", manso, rng);
    expect(out.every((o) => o.expectedDealt === 0)).toBe(true);
  });

  it("stats enormes se estiman (exact false) sin romperse", () => {
    const titan = { ...ogro, stats: { ...ogro.stats, dmg: "100d1000", v: "100d1000" } };
    const out = defenseOutlook(titan, "melee", lyra, createRng(9));
    expect(out.every((o) => !o.exact)).toBe(true);
    expect(out.every((o) => Number.isFinite(o.expectedTaken))).toBe(true);
  });
});
