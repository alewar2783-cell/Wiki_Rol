import { describe, expect, it, vi } from "vitest";
import type { CombatAbility } from "../ability";
import type { CombatEvent } from "../events";
import { runFight } from "../system";
import { lyra, ogro } from "../test-fixtures";
import type { Combatant } from "../types";
import type { Scored, TurnAction } from "./ai";
import type { AttackContext } from "./attack";

// Acá se le fuerza la acción a los que tienen habilidades (y no se concentran solos), para probar la pelea.
let wrongTarget = false;
vi.mock("./ai-abilities", async (importOriginal) => {
  const original = await importOriginal<typeof import("./ai-abilities")>();
  return {
    ...original,
    chooseConcentration: () => null,
    chooseAction: (ctx: AttackContext, self: Combatant): Scored<TurnAction> => {
      const ability = self.abilities.find((a) => a.enabled);
      const enemy = ctx.combatants.find(
        (c) =>
          ctx.status[c.id] === "active" && (wrongTarget ? c.id === self.id : c.side !== self.side),
      );
      if (!ability || !enemy) return original.chooseAction(ctx, self);
      const choice: TurnAction = { kind: "ability", abilityId: ability.id, target: enemy.id };
      return { choice, options: [{ option: choice, score: 0, note: "" }] };
    },
  };
});

const { rolleandou } = await import("./fight");

const ofType = <T extends CombatEvent["type"]>(events: CombatEvent[], type: T) =>
  events.filter((e): e is Extract<CombatEvent, { type: T }> => e.type === type);

/** Sangra 5 por turno, sin daño propio: pega sin defensa porque el ogro tiene Reacción 2. */
const wound: CombatAbility = {
  id: "herida",
  name: "Herida",
  manaCost: 0,
  usesLeft: null,
  enabled: true,
  combat: {
    type: "attack",
    target: "enemy",
    attack: "melee",
    damageMult: "0",
    critBonus: 0,
    concentration: null,
    onHit: [
      {
        chance: 100,
        pick: "random",
        options: [{ label: "Sangrado", modifiers: [], damagePerTurn: "5", then: [] }],
      },
    ],
  },
};

const fixedStats = { dmg: "6", f: "", precision: "", dmgD: "", dmgM: "" };
const hunter: Combatant = {
  ...lyra,
  stats: { ...fixedStats, v: "20" },
  attacks: ["melee"],
  abilities: [wound],
};
const prey = (hp: number): Combatant => ({
  ...ogro,
  stats: { ...fixedStats, v: "1" },
  hp,
  hpMax: 40,
});

describe("el sangrado en una pelea", () => {
  it("si lo deja fuera al empezar su turno, no actúa y la pelea termina ahí", () => {
    const result = runFight(rolleandou, { seed: 1, combatants: [hunter, prey(3)] });
    const { events } = result;
    const ogroTurn = events.findIndex((e) => e.type === "turn" && e.combatant === "ogro");
    expect(ogroTurn).toBeGreaterThan(0);
    const after = events.slice(ogroTurn).map((e) => e.type);
    expect(after).toEqual(["turn", "damage", "down", "end"]);
    expect(ofType(events, "damage").at(-1)).toMatchObject({
      target: "ogro",
      from: "ogro",
      cause: "bleed",
      amount: 5,
      hpAfter: 0,
    });
    expect(result.end).toMatchObject({ reason: "victory", winnerSide: 0, round: 1 });
    expect(ofType(events, "think").filter((e) => e.who === "ogro")).toEqual([]);
  });

  it("si queda en pie, sigue sangrando y actúa", () => {
    const result = runFight(rolleandou, { seed: 1, combatants: [hunter, prey(40)] });
    const bleeds = ofType(result.events, "damage").filter((e) => e.cause === "bleed");
    expect(bleeds.length).toBeGreaterThan(1);
    expect(result.end.reason).toBe("victory");
  });

  it("el original no se toca: el maná y los usos se descuentan de la copia", () => {
    const costly: Combatant = {
      ...hunter,
      mana: 20,
      manaMax: 20,
      abilities: [{ ...wound, manaCost: 5, usesLeft: 2 }],
    };
    const result = runFight(rolleandou, { seed: 1, combatants: [costly, prey(40)] });
    const used = ofType(result.events, "ability");
    expect(used.map((e) => [e.manaAfter, e.usesLeft])).toEqual([
      [15, 1],
      [10, 0],
    ]);
    expect(costly.mana).toBe(20);
    expect(costly.abilities[0]?.usesLeft).toBe(2);
    const final = result.final.find((c) => c.id === "lyra") as Combatant;
    expect(final.mana).toBe(10);
  });

  it("una habilidad contra un objetivo que no le corresponde no se usa", () => {
    wrongTarget = true;
    try {
      const result = runFight(rolleandou, {
        seed: 1,
        combatants: [hunter, prey(40)],
        maxRounds: 3,
      });
      expect(ofType(result.events, "ability")).toEqual([]);
    } finally {
      wrongTarget = false;
    }
  });

  it("una habilidad que pide concentración no se usa sin estar concentrado", () => {
    const needsFocus: CombatAbility = {
      ...wound,
      combat: {
        ...(wound.combat as Extract<CombatAbility["combat"], { type: "attack" }>),
        concentration: { chance: 100 },
      },
    };
    const result = runFight(rolleandou, {
      seed: 1,
      combatants: [{ ...hunter, abilities: [needsFocus] }, prey(40)],
      maxRounds: 3,
    });
    expect(ofType(result.events, "ability")).toEqual([]);
  });
});
