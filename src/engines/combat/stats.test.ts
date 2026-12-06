import { describe, expect, it } from "vitest";
import { diceMax, rollStat } from "./dice";
import { distributionOf, expected } from "./odds";
import { createRng } from "./rng";
import { rolleandou } from "./rolleandou/fight";
import { distOf, maxOf, rollOf } from "./stats";
import { runFight } from "./system";
import { lyra, sequenceRng } from "./test-fixtures";
import type { Combatant, StatAdjust } from "./types";

const NONE: StatAdjust = {
  rollFlat: 0,
  rollPct: 0,
  maxFlat: 0,
  maxPct: 0,
  bothFlat: 0,
  bothPct: 0,
};

/** Un combatiente con la V pedida y, si se indica, un ajuste sobre ella. */
const withV = (v: string, adjust?: Partial<StatAdjust>, vars = {}): Combatant => ({
  ...lyra,
  vars,
  stats: { ...lyra.stats, v },
  ...(adjust && { mods: { v: { ...NONE, ...adjust } } }),
});

/** El azar que hace salir esa cara en un dado de esas caras. */
const face = (value: number, sides: number) => sequenceRng([(value - 0.5) / sides]);

describe("sin ajustes", () => {
  const plain = withV("2d6 + @mod", undefined, { mod: 3 });
  const otherStat: Combatant = { ...plain, mods: { dmg: { ...NONE, bothFlat: 5 } } };

  it.each([plain, otherStat])("tira, topa y distribuye igual que la notación sola", (c) => {
    const a = createRng(5);
    const b = createRng(5);
    expect(rollOf(c, "v", a)).toEqual(rollStat("2d6 + @mod", c.vars, b));
    expect(a()).toBe(b());
    expect(maxOf(c, "v")).toBe(diceMax("2d6 + @mod", c.vars));
    expect(distOf(c, "v", a)).toEqual(distributionOf("2d6 + @mod", c.vars, b));
  });

  it("el consumo de azar tampoco cambia cuando la distribución se estima", () => {
    const a = createRng(5);
    const b = createRng(5);
    expect(distOf(withV("2d6 * 2"), "v", a)).toEqual(distributionOf("2d6 * 2", {}, b));
    expect(a()).toBe(b());
  });
});

describe("ajustes a la tirada (Batido de velocidad)", () => {
  const batido = withV("1d20", { rollPct: 25 });

  it("sube la tirada y redondea con el 0,5 hacia arriba", () => {
    expect(rollOf(batido, "v", face(10, 20))).toEqual({
      notation: "1d20",
      total: 13,
      detail: "1d20 [10] = 10 → 13 (con ajustes)",
    });
  });

  it("usa las variables de la ficha", () => {
    expect(rollOf(withV("1d4 + @mod", { rollFlat: 1 }, { mod: 3 }), "v", face(2, 4)).total).toBe(6);
  });

  it("no toca el máximo (la Reacción)", () => {
    expect(maxOf(batido, "v")).toBe(20);
    expect(maxOf(withV("1d20", { rollFlat: 7 }), "v")).toBe(20);
  });

  it("suma los porcentajes, después los fijos, y redondea una sola vez", () => {
    const c = withV("50", { rollPct: 10, bothPct: 5, rollFlat: 1, bothFlat: 2 });
    // 50 × 1,15 = 57,5; + 3 = 60,5 → 61
    expect(rollOf(c, "v", createRng(1)).total).toBe(61);
  });
});

describe("ajustes a los dos (debuff)", () => {
  const debuff = withV("1d20", { bothFlat: -4 });

  it("baja el máximo y la tirada nunca queda por debajo de 0", () => {
    expect(maxOf(debuff, "v")).toBe(16);
    expect(rollOf(debuff, "v", face(2, 20)).total).toBe(0);
    expect(maxOf(withV("1d4", { bothFlat: -9 }), "v")).toBe(0);
  });

  it("el porcentaje a los dos mueve tirada y máximo", () => {
    const broken = withV("1d20", { bothPct: -25 });
    expect(maxOf(broken, "v")).toBe(15);
    expect(rollOf(broken, "v", face(20, 20)).total).toBe(15);
  });
});

describe("ajustes al máximo del dado", () => {
  it("el porcentaje cambia las caras de todos los dados", () => {
    const c = withV("1d20", { maxPct: 25 });
    expect(maxOf(c, "v")).toBe(25);
    expect(rollOf(c, "v", face(23, 25))).toEqual({
      notation: "1d20",
      total: 23,
      detail: "1d25 [23] = 23",
    });
    expect(maxOf(withV("2d10 + 1d4 + 2", { maxPct: 50 }), "v")).toBe(38);
  });

  it("el fijo se suma solo a las caras del primer dado", () => {
    expect(maxOf(withV("2d6 + 1d8", { maxFlat: 2 }), "v")).toBe(24);
    expect(maxOf(withV("1d20", { maxPct: 25, maxFlat: -5 }), "v")).toBe(20);
  });

  it("un dado nunca baja de 1 cara", () => {
    const c = withV("1d6 + 1d4", { maxFlat: -20, maxPct: -100 });
    expect(maxOf(c, "v")).toBe(2);
    expect(rollOf(c, "v", createRng(3)).total).toBe(2);
    expect(distOf(c, "v", createRng(3))).toEqual({ values: [2], probs: [1], exact: true });
  });

  it("un dado puede pasar de 1000 caras", () => {
    const c = withV("1d1000", { maxPct: 25 });
    expect(maxOf(c, "v")).toBe(1250);
    expect(rollOf(c, "v", face(1200, 1250)).total).toBe(1200);
  });

  it("alcanza dados dentro de signos, cuentas, funciones y kh", () => {
    expect(maxOf(withV("floor((4d6kh3) / 2) - -1d4", { maxPct: 50 }), "v")).toBe(19);
    expect(maxOf(withV("@mod + 3", { maxPct: 50, maxFlat: 4 }, { mod: 2 }), "v")).toBe(5);
  });
});

describe("distOf con ajustes", () => {
  it.each([
    ["1d20", { rollPct: 25 }],
    ["2d6 + 1d8", { maxPct: 50, bothFlat: -3, rollFlat: 1 }],
    ["1d6", { bothFlat: -4 }],
    ["floor(3d10 / 2)", { bothPct: 30 }],
  ])("coincide con la media de 10 000 tiradas de %s", (notation, adjust) => {
    const c = withV(notation, adjust);
    const rng = createRng(11);
    let sum = 0;
    for (let i = 0; i < 10_000; i++) sum += rollOf(c, "v", rng).total;
    const dist = distOf(c, "v", createRng(12));
    expect(dist.probs.reduce((a, b) => a + b)).toBeCloseTo(1);
    expect(Math.abs(expected(dist, (v) => v) - sum / 10_000)).toBeLessThan(0.3);
  });

  it("sigue exacta si la fórmula lo permite, y junta los valores que quedan iguales", () => {
    const dist = distOf(withV("1d6", { bothFlat: -4 }), "v", createRng(1));
    expect(dist.exact).toBe(true);
    expect(dist.values).toEqual([0, 1, 2]);
    expect(dist.probs[0]).toBeCloseTo(4 / 6);
  });

  it("se estima si la fórmula no es de sumas y restas", () => {
    expect(distOf(withV("1d6 * 2", { rollFlat: 1 }), "v", createRng(1)).exact).toBe(false);
  });
});

describe("stat que no se puede tirar", () => {
  const adjust = { rollFlat: 5, bothFlat: 5, maxFlat: 5, maxPct: 50 };

  it.each(["", "   ", "1d20 + @nada", "esto no", "1d6 / 0"])("«%s» vale 0 con ajustes", (v) => {
    const c = withV(v, adjust);
    expect(rollOf(c, "v", createRng(1))).toEqual({ notation: v, total: 0, detail: "—" });
    expect(maxOf(c, "v")).toBe(0);
    const dist = distOf(c, "v", createRng(1));
    expect(expected(dist, (x) => x)).toBeCloseTo(0);
    expect(dist.values).toEqual([0]);
  });
});

describe("la pelea usa las stats ajustadas", () => {
  const fixed = (id: string, side: number, v: string, adjust?: Partial<StatAdjust>): Combatant => ({
    ...withV(v, adjust),
    id,
    side,
    stats: { v, dmg: "6", f: "", precision: "", dmgD: "", dmgM: "" },
    attacks: ["melee"],
  });

  it("en la iniciativa, el ataque y la Reacción", () => {
    const quick = fixed("quick", 0, "10", { rollFlat: 20 });
    const hurt = fixed("hurt", 1, "20", { bothFlat: -6 });
    const { events } = runFight(rolleandou, { seed: 1, combatants: [hurt, quick] });
    const start = events.find((e) => e.type === "start");
    expect(start?.order.map((o) => [o.id, o.roll.total])).toEqual([
      ["quick", 30],
      ["hurt", 14],
    ]);
    expect(events.find((e) => e.type === "attack")?.speed.total).toBe(30);
    expect(events.find((e) => e.type === "reaction-exceeded")).toMatchObject({
      target: "hurt",
      attackSpeed: 30,
      reaction: 28,
    });
  });
});
