import { describe, expect, it, vi } from "vitest";
import type { CombatAbility } from "../ability";
import type { CombatEvent } from "../events";
import { sequenceRng } from "../test-fixtures";
import type { Combatant, Defense } from "../types";
import type { Scored } from "./ai";

// Se fuerza la defensa (y la respuesta al empate) para probar a dónde van los efectos en cada resultado.
const forced: { defense: Defense; tie: "improvised" | "weakBlock" } = {
  defense: "dodge",
  tie: "weakBlock",
};
vi.mock("./ai", async (importOriginal) => {
  const original = await importOriginal<typeof import("./ai")>();
  return {
    ...original,
    chooseDefense: (
      _d: Combatant,
      _a: Combatant,
      _k: unknown,
      allowed: Defense[],
    ): Scored<Defense> => ({
      choice: allowed.includes(forced.defense) ? forced.defense : (allowed[0] as Defense),
      options: [],
    }),
    chooseTieResponse: (): Scored<"improvised" | "weakBlock"> => ({
      choice: forced.tie,
      options: [],
    }),
  };
});

const { castAbility } = await import("./abilities");
const { createContext, getCombatant } = await import("./attack");

const fixed = (id: string, side: number, v: string, dmg: string): Combatant => ({
  id,
  name: id,
  side,
  stats: { v, dmg, f: "", precision: "", dmgD: "", dmgM: "" },
  vars: {},
  hp: 100,
  hpMax: 100,
  mana: 0,
  manaMax: 0,
  attacks: ["melee"],
  abilities: [],
  personality: "balanced",
  farOrReady: false,
  canSurrender: false,
});

const mark: CombatAbility = {
  id: "marca",
  name: "Marca",
  manaCost: 0,
  usesLeft: null,
  enabled: true,
  combat: {
    type: "attack",
    target: "enemy",
    attack: "melee",
    damageMult: "1",
    critBonus: 0,
    concentration: null,
    onHit: [
      {
        chance: 100,
        pick: "random",
        options: [
          {
            label: "Marca",
            modifiers: [{ stat: "v", op: "flat", value: "-1", appliesTo: "both", turns: null }],
            damagePerTurn: null,
            then: [],
          },
        ],
      },
    ],
  },
};

/** El atacante tira V 10 y daño 10 siempre; el defensor, lo que se pida. */
function run(
  defense: Defense,
  v: string,
  dmg: string,
  tie: "improvised" | "weakBlock" = "weakBlock",
) {
  forced.defense = defense;
  forced.tie = tie;
  const attacker = { ...fixed("a", 0, "10", "10"), abilities: [mark] };
  const ctx = createContext([attacker, fixed("b", 1, v, dmg)], sequenceRng([0.5]));
  ctx.round = 1;
  castAbility(ctx, getCombatant(ctx, "a"), mark, "b", () => 0);
  const rolls = ctx.events.filter((e) => e.type === "effect-roll");
  const of = <T extends CombatEvent["type"]>(type: T) =>
    ctx.events.filter((e): e is Extract<CombatEvent, { type: T }> => e.type === type);
  return { ctx, rolls, of, effects: ctx.effects.b ?? [] };
}

describe("a dónde van los efectos según cada resultado", () => {
  it("Desviar expuesto: los recibe quien queda expuesto (una vez; el ataque extra es básico)", () => {
    const r = run("deflect", "5", "5");
    expect(r.of("defense")[0]).toMatchObject({ defense: "deflect", result: "exposed" });
    expect(r.of("exposed")).toHaveLength(1);
    expect(r.rolls).toHaveLength(1);
    expect(r.effects).toHaveLength(1);
  });

  it("Desviar parcial contra el defensor: los recibe", () => {
    const r = run("deflect", "5", "20");
    expect(r.of("defense")[0]).toMatchObject({ result: "partial", partialTo: "defender" });
    expect(r.rolls).toHaveLength(1);
    expect(r.effects).toHaveLength(1);
  });

  it("Desviar parcial contra el atacante: no hay efectos", () => {
    const r = run("deflect", "20", "10");
    expect(r.of("defense")[0]).toMatchObject({ result: "partial", partialTo: "attacker" });
    expect(r.rolls).toEqual([]);
    expect(r.effects).toEqual([]);
  });

  it("Desviar evitado: no hay efectos", () => {
    const r = run("deflect", "20", "20");
    expect(r.of("defense")[0]).toMatchObject({ result: "avoided" });
    expect(r.rolls).toEqual([]);
  });

  it("forcejeo: los efectos entran una sola vez, aunque haya varias vueltas", () => {
    const r = run("deflect", "10", "10");
    expect(r.of("defense")[0]).toMatchObject({ result: "loop" });
    expect(r.of("loop-round").length).toBeGreaterThan(1);
    expect(r.rolls).toHaveLength(1);
    expect(r.effects).toHaveLength(1);
  });

  it("empate al Esquivar con bloqueo débil: los recibe", () => {
    const r = run("dodge", "10", "4", "weakBlock");
    expect(r.of("tie-response")[0]).toMatchObject({ response: "weakBlock" });
    expect(r.rolls).toHaveLength(1);
    expect(r.effects).toHaveLength(1);
  });

  it("empate al Esquivar con ataque improvisado: los recibe una vez (el improvisado es básico)", () => {
    const r = run("dodge", "10", "4", "improvised");
    expect(r.of("tie-response")[0]).toMatchObject({ response: "improvised" });
    expect(r.of("attack").map((e) => [e.source, e.ability])).toEqual([
      ["turn", "Marca"],
      ["improvised", undefined],
    ]);
    expect(r.rolls).toHaveLength(1);
    expect(r.effects).toHaveLength(1);
    expect(getCombatant(r.ctx, "a").mods).toBeUndefined();
  });

  it("Bloquear parcial: los recibe", () => {
    const r = run("block", "10", "4");
    expect(r.of("defense")[0]).toMatchObject({ defense: "block", result: "reduced" });
    expect(r.rolls).toHaveLength(1);
  });

  it("Contraatacar: los recibe y el contraataque no lleva habilidad", () => {
    const r = run("counter", "10", "4");
    expect(r.of("attack").every((e, i) => (i === 0 ? e.ability === "Marca" : !e.ability))).toBe(
      true,
    );
    expect(r.rolls).toHaveLength(1);
    expect(r.effects).toHaveLength(1);
  });
});
