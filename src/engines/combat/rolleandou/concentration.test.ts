import { describe, expect, it } from "vitest";
import type { CombatAbility } from "../ability";
import type { CombatEvent } from "../events";
import { sequenceRng } from "../test-fixtures";
import type { Combatant } from "../types";
import { castAbility, readyNow } from "./abilities";
import {
  type AttackContext,
  applyDamage,
  createContext,
  getCombatant,
  performAttack,
} from "./attack";
import {
  CONCENTRATION_DAMAGE,
  concentrate,
  concentrationCheck,
  LOSE_ON_HIT,
  LOSE_ON_MISS,
} from "./concentration";

function fixed(id: string, side: number, v: string, extra: Partial<Combatant> = {}): Combatant {
  return {
    id,
    name: id,
    side,
    stats: { v, dmg: "10", f: "", precision: "", dmgD: "", dmgM: "" },
    vars: {},
    hp: 100,
    hpMax: 100,
    mana: 20,
    manaMax: 20,
    attacks: ["melee"],
    abilities: [],
    personality: "balanced",
    farOrReady: false,
    canSurrender: false,
    ...extra,
  };
}

const spell = (chance: number | null = 50): CombatAbility => ({
  id: "hab",
  name: "Rayo",
  manaCost: 5,
  usesLeft: null,
  enabled: true,
  combat: {
    type: "attack",
    target: "enemy",
    attack: "melee",
    damageMult: "1",
    critBonus: 0,
    concentration: chance === null ? null : { chance },
    onHit: [],
  },
});

// "a" es quien se concentra (V 1: cualquier ataque de "b", V 100, le pega sin defensa)
function setup(rng: number[], a: Partial<Combatant> = {}) {
  const ctx = createContext(
    [fixed("a", 0, "1", { abilities: [spell()], ...a }), fixed("b", 1, "100")],
    sequenceRng(rng),
  );
  ctx.round = 1;
  return ctx;
}
const ofType = <T extends CombatEvent["type"]>(ctx: AttackContext, type: T) =>
  ctx.events.filter((e): e is Extract<CombatEvent, { type: T }> => e.type === type);
const toB = () => "b";

describe("concentrate", () => {
  it("si falla no queda concentrado ni lo interrumpen", () => {
    const ctx = setup([0.9]);
    const a = getCombatant(ctx, "a");
    expect(concentrate(ctx, a, spell(50), toB)).toBe(false);
    expect(ctx.concentrating).toEqual({});
    expect(ctx.events.map((e) => e.type)).toEqual(["concentrate"]);
    expect(ofType(ctx, "concentrate")[0]).toMatchObject({ who: "a", chance: 50, success: false });
  });

  it("si sale queda concentrado y el elegido le da su mejor ataque básico (interrupt)", () => {
    const ctx = setup([0.1, 0.5, 0.9]);
    const a = getCombatant(ctx, "a");
    expect(concentrate(ctx, a, spell(50), toB)).toBe(true);
    expect(ofType(ctx, "concentrate")[0]).toMatchObject({ success: true });
    expect(ofType(ctx, "attack")[0]).toMatchObject({
      attacker: "b",
      target: "a",
      source: "interrupt",
      depth: 0,
    });
    // el golpe le pega a quien está concentrado: +20 % (10 → 12) y un chequeo (0,9 ≥ 0,8: la mantiene)
    expect(ofType(ctx, "damage")[0]).toMatchObject({ target: "a", amount: 12 });
    expect(ofType(ctx, "concentration-check")[0]).toMatchObject({ hit: true, lost: false });
    expect(ctx.concentrating).toEqual({ a: true });
  });

  it("sin interruptor (nadie puede o sin ataques) queda concentrado sin ataque", () => {
    const ctx = setup([0.1]);
    const a = getCombatant(ctx, "a");
    expect(concentrate(ctx, a, spell(50), () => null)).toBe(true);
    expect(ofType(ctx, "attack")).toHaveLength(0);
    expect(ctx.concentrating).toEqual({ a: true });

    const none = createContext(
      [fixed("a", 0, "1"), fixed("b", 1, "100", { attacks: [] })],
      sequenceRng([0.1]),
    );
    expect(concentrate(none, getCombatant(none, "a"), spell(50), toB)).toBe(true);
    expect(ofType(none, "attack")).toHaveLength(0);
  });

  it("si ya está concentrado no vuelve a tirar ni lo interrumpen otra vez", () => {
    const ctx = setup([0.1]);
    ctx.concentrating.a = true;
    expect(concentrate(ctx, getCombatant(ctx, "a"), spell(50), toB)).toBe(false);
    expect(ctx.events).toEqual([]);
  });

  it("una habilidad sin concentración no se concentra y no gasta azar", () => {
    const ctx = setup([0.1]);
    expect(concentrate(ctx, getCombatant(ctx, "a"), spell(null), toB)).toBe(false);
    expect(ctx.events).toEqual([]);
  });
});

describe("daño y chequeo mientras se está concentrado", () => {
  it("multiplica antes del único redondeo: 8,5 × 1,2 = 10 (no 11) y no toca el sangrado", () => {
    expect(CONCENTRATION_DAMAGE).toBe(1.2);
    const ctx = setup([0.5]);
    const a = getCombatant(ctx, "a");
    ctx.concentrating.a = true;
    applyDamage(ctx, a, 8.5, "b", "hit");
    expect(ofType(ctx, "damage")[0]?.amount).toBe(10);
    applyDamage(ctx, a, 10, "b", "bleed");
    expect(ofType(ctx, "damage")[1]?.amount).toBe(10);
    // sin concentración no hay multiplicador
    const calm = setup([0.5]);
    applyDamage(calm, getCombatant(calm, "a"), 8.5, "b", "hit");
    expect(ofType(calm, "damage")[0]?.amount).toBe(9);
  });

  it("al recibir un ataque que pega pierde la concentración con 80 %", () => {
    expect(LOSE_ON_HIT).toBe(0.8);
    const lose = setup([0.5, 0.79]);
    lose.concentrating.a = true;
    performAttack(lose, "b", "a", "melee");
    expect(ofType(lose, "concentration-check")).toEqual([
      { type: "concentration-check", round: 1, who: "a", hit: true, chance: 80, lost: true },
    ]);
    expect(lose.concentrating).toEqual({});

    const keep = setup([0.5, 0.8]);
    keep.concentrating.a = true;
    performAttack(keep, "b", "a", "melee");
    expect(ofType(keep, "concentration-check")[0]).toMatchObject({ lost: false });
    expect(keep.concentrating).toEqual({ a: true });
  });

  it("un golpe que pega con daño 0 cuenta como que pega", () => {
    const ctx = setup([0.5, 0.79]);
    getCombatant(ctx, "b").stats.dmg = "0";
    ctx.concentrating.a = true;
    performAttack(ctx, "b", "a", "melee");
    expect(ofType(ctx, "damage")).toHaveLength(0);
    expect(ofType(ctx, "concentration-check")[0]).toMatchObject({ hit: true, chance: 80 });
  });

  it("un bloqueo que deja el daño en 0 cuenta como que pega (80 %)", () => {
    // V 100 supera la Reacción de "a": lejos o preparado, solo puede Bloquear; su DJ (10) tapa el golpe (0)
    const ctx = setup([0.5, 0.5], { farOrReady: true });
    getCombatant(ctx, "b").stats.dmg = "0";
    ctx.concentrating.a = true;
    performAttack(ctx, "b", "a", "melee");
    expect(ofType(ctx, "defense")[0]).toMatchObject({ defense: "block", result: "blocked" });
    expect(ofType(ctx, "damage")).toHaveLength(0);
    expect(ofType(ctx, "concentration-check")).toEqual([
      { type: "concentration-check", round: 1, who: "a", hit: true, chance: 80, lost: true },
    ]);
  });

  it("si alguien se interpone, el chequeo es de quien se interpone y no del cubierto", () => {
    const ctx = createContext(
      [fixed("a", 0, "1", { hp: 5, hpMax: 100 }), fixed("c", 0, "1000"), fixed("b", 1, "100")],
      sequenceRng([0.5]),
    );
    ctx.round = 1;
    ctx.concentrating = { a: true, c: true };
    performAttack(ctx, "b", "a", "melee");
    expect(ofType(ctx, "interpose")[0]).toMatchObject({ interposer: "c", reached: true });
    expect(ofType(ctx, "concentration-check").map((e) => e.who)).toEqual(["c"]);
  });

  it("un contraataque anidado contra un atacante concentrado tiene su propio chequeo", () => {
    // "a" es rápido y fuerte: contraataca o desvía al golpe lento de "b", que está concentrado
    const ctx = createContext(
      [
        fixed("a", 0, "100", {
          stats: { v: "100", dmg: "50", f: "", precision: "", dmgD: "50", dmgM: "" },
        }),
        fixed("b", 1, "1"),
      ],
      sequenceRng([0.5]),
    );
    ctx.round = 1;
    ctx.concentrating = { b: true };
    performAttack(ctx, "b", "a", "melee");
    const counters = ofType(ctx, "attack").filter((e) => e.attacker === "a" && e.target === "b");
    expect(counters.length).toBeGreaterThan(0);
    expect(ofType(ctx, "concentration-check").map((e) => e.who)).toEqual(["b"]);
  });

  it("si el ataque no le pega, 40 %", () => {
    expect(LOSE_ON_MISS).toBe(0.4);
    const lose = setup([0.39]);
    lose.concentrating.a = true;
    concentrationCheck(lose, getCombatant(lose, "a"), false);
    expect(ofType(lose, "concentration-check")[0]).toMatchObject({
      hit: false,
      chance: 40,
      lost: true,
    });
    expect(lose.concentrating).toEqual({});

    const keep = setup([0.4]);
    keep.concentrating.a = true;
    concentrationCheck(keep, getCombatant(keep, "a"), false);
    expect(keep.concentrating).toEqual({ a: true });
  });

  it("sin concentrados no hay chequeo ni azar nuevo", () => {
    const ctx = setup([0.5]);
    concentrationCheck(ctx, getCombatant(ctx, "a"), true);
    expect(ctx.events).toEqual([]);
  });

  it("quien cae fuera de combate deja de estar concentrado y no hace chequeo", () => {
    const ctx = setup([0.5]);
    getCombatant(ctx, "a").hp = 5;
    ctx.concentrating.a = true;
    performAttack(ctx, "b", "a", "melee");
    expect(ctx.status.a).toBe("down");
    expect(ctx.concentrating).toEqual({});
    expect(ofType(ctx, "concentration-check")).toHaveLength(0);
  });
});

describe("habilidades que piden concentración", () => {
  it("solo están listas concentrado, y usarlas termina la concentración", () => {
    const ctx = setup([0.5]);
    const a = getCombatant(ctx, "a");
    expect(readyNow(ctx, a, spell(50))).toBe(false);
    expect(readyNow(ctx, a, spell(null))).toBe(true);
    ctx.concentrating.a = true;
    expect(readyNow(ctx, a, spell(50))).toBe(true);
    castAbility(ctx, a, spell(50), "b", () => 0);
    expect(ctx.concentrating).toEqual({});
    expect(readyNow(ctx, a, spell(50))).toBe(false);
  });

  it("usar una habilidad sin concentración no la termina", () => {
    const ctx = setup([0.5]);
    ctx.concentrating.a = true;
    castAbility(ctx, getCombatant(ctx, "a"), spell(null), "b", () => 0);
    expect(ctx.concentrating).toEqual({ a: true });
  });
});
