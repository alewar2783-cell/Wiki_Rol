import { describe, expect, it } from "vitest";
import { ALL_DEFENSES, ATTACK_STATS, defenseDamageStat, type Combatant } from "../types";
import {
  blockDamage,
  blockDamageExact,
  counterGoesFirst,
  deflect,
  deflectExact,
  dodge,
  exceedsReaction,
} from "./defenses";

describe("defensas de Rolleandou", () => {
  it("Reacción: solo supera si es estrictamente mayor", () => {
    expect(exceedsReaction(81, 40)).toBe(true);
    expect(exceedsReaction(80, 40)).toBe(false);
  });

  it("Esquivar", () => {
    expect(dodge(20, 15)).toBe("avoided");
    expect(dodge(15, 20)).toBe("hit");
    expect(dodge(18, 18)).toBe("tie");
  });

  it("Bloquear", () => {
    expect(blockDamage(20, 10)).toBe(0);
    expect(blockDamage(10, 20)).toBe(9);
    expect(blockDamage(15, 15)).toBe(2);
    expect(blockDamage(10 / 2, 20)).toBe(13);
  });

  it("Desviar", () => {
    expect(deflect({ vDef: 10, dDef: 5, vAtk: 20, dAtk: 30 })).toEqual({ kind: "exposed" });
    expect(deflect({ vDef: 30, dDef: 40, vAtk: 20, dAtk: 30 })).toEqual({ kind: "avoided" });
    expect(deflect({ vDef: 20, dDef: 10, vAtk: 20, dAtk: 10 })).toEqual({ kind: "loop" });
    expect(deflect({ vDef: 20, dDef: 10, vAtk: 30, dAtk: 10 })).toEqual({
      kind: "partial",
      to: "defender",
      damage: 3,
      stat: "v",
    });
    expect(deflect({ vDef: 20, dDef: 10, vAtk: 20, dAtk: 30 })).toEqual({
      kind: "partial",
      to: "defender",
      damage: 20,
      stat: "d",
    });
    expect(deflect({ vDef: 30, dDef: 10, vAtk: 20, dAtk: 10 })).toEqual({
      kind: "partial",
      to: "attacker",
      damage: 3,
      stat: "v",
    });
    // gana V y pierde daño: cuenta la que perdió (daño): 20 / 30 × 30
    expect(deflect({ vDef: 30, dDef: 10, vAtk: 20, dAtk: 30 })).toEqual({
      kind: "partial",
      to: "defender",
      damage: 20,
      stat: "d",
    });
    // gana el daño y empata V: el parcial es para el atacante, sobre DJ
    expect(deflect({ vDef: 20, dDef: 30, vAtk: 20, dAtk: 10 })).toEqual({
      kind: "partial",
      to: "attacker",
      damage: 20,
      stat: "d",
    });
    // dos tiradas en 0 en la stat que cuenta: parcial 0
    expect(deflect({ vDef: 0, dDef: 5, vAtk: 0, dAtk: 5 })).toEqual({ kind: "loop" });
    expect(deflect({ vDef: 0, dDef: 0, vAtk: 0, dAtk: 5 })).toEqual({
      kind: "partial",
      to: "defender",
      damage: 5,
      stat: "d",
    });
    expect(deflect({ vDef: 0, dDef: 0, vAtk: 5, dAtk: 0 })).toEqual({
      kind: "partial",
      to: "defender",
      damage: 0,
      stat: "v",
    });
  });

  it("Contraatacar primero con 1,7 veces la V", () => {
    expect(counterGoesFirst(17, 10)).toBe(true);
    expect(counterGoesFirst(16, 10)).toBe(false);
  });
});

describe("tipos del combate", () => {
  const base = { attacks: ["unarmed"] } as Combatant;

  it("tiene las cuatro defensas y las stats de cada ataque", () => {
    expect(ALL_DEFENSES).toEqual(["dodge", "block", "deflect", "counter"]);
    expect(ATTACK_STATS.ranged).toEqual({ speed: "precision", damage: "dmgD" });
  });

  it("defiende con DMG si tiene arma y con F si no", () => {
    expect(defenseDamageStat({ ...base, attacks: ["melee", "ranged"] })).toBe("dmg");
    expect(defenseDamageStat(base)).toBe("f");
  });
});

describe("variantes sin redondear (el redondeo lo hace applyDamage)", () => {
  it("Bloquear", () => {
    expect(blockDamageExact(10, 20)).toBeCloseTo(8.5);
    expect(blockDamage(10, 20)).toBe(9);
    expect(blockDamageExact(15, 15)).toBeCloseTo(2.25);
    expect(blockDamageExact(30, 20)).toBe(0);
  });

  it("Desviar: el daño parcial queda con decimales; lo demás es igual", () => {
    const partial = { vDef: 20, dDef: 10, vAtk: 30, dAtk: 10 };
    const exact = deflectExact(partial);
    expect(exact.kind === "partial" && exact.damage).toBeCloseTo(10 / 3);
    expect(deflect(partial)).toMatchObject({ kind: "partial", damage: 3 });
    expect(deflectExact({ vDef: 20, dDef: 10, vAtk: 20, dAtk: 10 })).toEqual({ kind: "loop" });
  });
});
