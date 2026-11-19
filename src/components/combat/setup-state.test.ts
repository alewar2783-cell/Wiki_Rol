import { describe, expect, it } from "vitest";
import { MAX_COMBATANTS, MAX_SIDES } from "@/engines/combat/rolleandou/fight";
import {
  addCombatants,
  addSide,
  type CombatantTemplate,
  flattenSetup,
  initialSetup,
  withPersonality,
} from "./setup-state";

const ogre: CombatantTemplate = {
  name: "Ogro",
  stats: { v: "1d6", precision: "", f: "1d8", dmg: "1d10", dmgD: "", dmgM: "" },
  vars: {},
  hp: 30,
  hpMax: 30,
  mana: 0,
  manaMax: 0,
  attacks: ["melee"],
  personality: "balanced",
  farOrReady: false,
  canSurrender: true,
};

const counter = () => {
  let n = 0;
  return () => `id-${++n}`;
};

describe("armado de bandos", () => {
  it("empieza con Bando 1 y Bando 2", () => {
    const state = initialSetup(counter());
    expect(state.sides.map((s) => s.name)).toEqual(["Bando 1", "Bando 2"]);
  });

  it("agregar 3 de un modelo da tres combatientes numerados, con id distinto", () => {
    const newId = counter();
    const state = initialSetup(newId);
    const next = addCombatants(state, state.sides[0]?.id ?? "", ogre, 3, newId);
    const added = next.sides[0]?.combatants ?? [];
    expect(added.map((c) => c.name)).toEqual(["Ogro 1", "Ogro 2", "Ogro 3"]);
    expect(new Set(added.map((c) => c.id)).size).toBe(3);
  });

  it("uno solo conserva el nombre sin número", () => {
    const newId = counter();
    const state = initialSetup(newId);
    const next = addCombatants(state, state.sides[0]?.id ?? "", ogre, 1, newId);
    expect(next.sides[0]?.combatants[0]?.name).toBe("Ogro");
  });

  it("el séptimo bando no se puede agregar", () => {
    const newId = counter();
    let state = initialSetup(newId);
    for (let i = 0; i < MAX_SIDES + 4; i++) state = addSide(state, newId);
    expect(state.sides).toHaveLength(MAX_SIDES);
  });

  it("la lista para el motor lleva el índice del bando en side", () => {
    const newId = counter();
    let state = initialSetup(newId);
    state = addCombatants(state, state.sides[0]?.id ?? "", ogre, 1, newId);
    state = addCombatants(state, state.sides[1]?.id ?? "", { ...ogre, name: "Elfa" }, 2, newId);
    expect(flattenSetup(state).map((c) => [c.name, c.side])).toEqual([
      ["Ogro", 0],
      ["Elfa 1", 1],
      ["Elfa 2", 1],
    ]);
  });

  it("no pasa del tope de combatientes", () => {
    const newId = counter();
    const state = initialSetup(newId);
    const next = addCombatants(state, state.sides[0]?.id ?? "", ogre, 100, newId);
    expect(flattenSetup(next)).toHaveLength(MAX_COMBATANTS);
  });

  it("Berserker apaga «Puede rendirse»", () => {
    const base = { ...ogre, id: "x", side: 0 };
    expect(withPersonality(base, "berserker").canSurrender).toBe(false);
    expect(withPersonality(base, "cautious").canSurrender).toBe(true);
  });
});
