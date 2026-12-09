import { describe, expect, it } from "vitest";
import { rolleandou } from "@/engines/combat/rolleandou/fight";
import type { CombatEvent } from "@/engines/combat/events";
import type { Combatant } from "@/engines/combat/types";
import { createStepper, liveState, newSeed } from "./run-state";

const fighter = (id: string, side: number, hp: number, dmg = "1d6"): Combatant => ({
  id,
  name: id,
  side,
  stats: { v: "1d6", precision: "", f: "1d6", dmg, dmgD: "", dmgM: "" },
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

const duel = [fighter("a", 0, 40, "2d6"), fighter("b", 1, 10)];

describe("liveState", () => {
  it("sin eventos deja el HP del armado y a todos activos", () => {
    const s = liveState(duel, []);
    expect(s.hp).toEqual({ a: 40, b: 10 });
    expect(s.status).toEqual({ a: "active", b: "active" });
  });

  it("toma el HP del daño y el estado de caída, huida y rendición", () => {
    const events = [
      { type: "start", round: 0, order: [], down: ["c"] },
      {
        type: "damage",
        round: 1,
        target: "a",
        from: "b",
        amount: 5,
        cause: "hit",
        hpBefore: 40,
        hpAfter: 35,
      },
      { type: "down", round: 1, combatant: "b" },
      { type: "flee", round: 2, combatant: "a", success: false, pursuer: "b" },
      { type: "surrender", round: 2, combatant: "c" },
    ] as unknown as CombatEvent[];
    const s = liveState([...duel, fighter("c", 1, 0)], events);
    expect(s.hp.a).toBe(35);
    expect(s.status).toEqual({ a: "active", b: "down", c: "surrendered" });
    const fled = liveState(duel, [
      { type: "flee", round: 1, combatant: "a", success: true, pursuer: null },
    ] as unknown as CombatEvent[]);
    expect(fled.status.a).toBe("fled");
  });

  it("coincide con el resultado final del motor", () => {
    const result = rolleandou.createFight({ combatants: duel, seed: 7 }).result();
    const s = liveState(duel, result.events);
    for (const c of result.final) {
      expect(s.hp[c.id]).toBe(c.hp);
      expect(s.status[c.id]).toBe(result.status[c.id]);
    }
  });
});

describe("paso a paso", () => {
  it("cada once suma eventos hasta terminar y después no cambia nada", () => {
    const stepper = createStepper(rolleandou.createFight({ combatants: duel, seed: 7 }));
    let state = { events: [] as CombatEvent[], done: false };
    let guard = 0;
    while (!state.done && guard++ < 500) {
      const before = state.events.length;
      state = stepper.once();
      expect(state.events.length).toBeGreaterThan(before);
    }
    expect(state.done).toBe(true);
    expect(stepper.once()).toEqual(state);
    const whole = rolleandou.createFight({ combatants: duel, seed: 7 }).result();
    expect(state.events).toEqual(whole.events);
  });

  it("toEnd da los mismos eventos que correr la pelea entera, aunque se llame dos veces", () => {
    const whole = rolleandou.createFight({ combatants: duel, seed: 7 }).result();
    const stepper = createStepper(rolleandou.createFight({ combatants: duel, seed: 7 }));
    stepper.once();
    const state = stepper.toEnd();
    expect(state.done).toBe(true);
    expect(state.events).toEqual(whole.events);
    // Una segunda invocación (como la que hace StrictMode con un updater) no pierde ni repite eventos
    expect(stepper.toEnd().events).toEqual(whole.events);
  });

  it("una pelea decidida al arrancar (un bando entero a 0 HP) termina en el primer once", () => {
    const stepper = createStepper(
      rolleandou.createFight({ combatants: [fighter("a", 0, 10), fighter("b", 1, 0)], seed: 7 }),
    );
    const state = stepper.once();
    expect(state.done).toBe(true);
    const types = state.events.map((e) => e.type);
    expect(types).toContain("start");
    expect(types).toContain("end");
  });
});

describe("newSeed", () => {
  it("devuelve un entero sin signo de 32 bits", () => {
    const n = newSeed();
    expect(Number.isInteger(n)).toBe(true);
    expect(n).toBeGreaterThanOrEqual(0);
    expect(n).toBeLessThan(2 ** 32);
  });
});
