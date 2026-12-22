import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { countCombatants, initialSetup, receiveCreatures } from "@/components/combat/setup-state";
import { MAX_COMBATANTS } from "@/engines/combat/rolleandou/fight";
import { calculate } from "@/lib/bestiary/calc";
import { toCombatant } from "@/lib/bestiary/combatant";
import { factoryLibrary, recipeOf } from "@/lib/bestiary/test-library";
import { type Handoff, sendHandoff, takeHandoff } from "./handoff";

const lib = factoryLibrary();
const template = toCombatant(calculate(lib, recipeOf(lib, "esqueleto", ["gigante"]))!);
const handoff = (count: number, replace = false): Handoff => ({
  replace,
  sideName: "Enemigos",
  entries: [{ template, count }],
});
const store = new Map<string, string>();
let ids = 0;
const newId = () => `id${++ids}`;

beforeEach(() => {
  store.clear();
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("del bestiario al Simulador", () => {
  it("se toma una sola vez, y solo en su mundo", () => {
    expect(sendHandoff("a", handoff(2))).toBe(true);
    expect(takeHandoff("b")).toBeNull();
    expect(takeHandoff("a")).toMatchObject(handoff(2));
    expect(takeHandoff("a")).toBeNull();
  });

  it("lo viejo o roto se descarta", () => {
    vi.useFakeTimers();
    sendHandoff("a", handoff(1));
    vi.advanceTimersByTime(6 * 60_000);
    expect(takeHandoff("a")).toBeNull();
    store.set("wiki:sim-handoff:a", "{");
    expect(takeHandoff("a")).toBeNull();
    vi.stubGlobal("sessionStorage", undefined);
    expect(sendHandoff("a", handoff(1))).toBe(false);
  });

  it("entran en un bando enemigo, sin tocar al que ya tiene gente", () => {
    let state = receiveCreatures(initialSetup(newId), handoff(2), newId);
    expect(state.sides).toHaveLength(2);
    expect(state.sides[1]).toMatchObject({ name: "Enemigos" });
    expect(state.sides[1]!.combatants.map((one) => one.name)).toEqual([
      "Esqueleto gigante 1",
      "Esqueleto gigante 2",
    ]);
    // Las que llegan después van al mismo bando
    state = receiveCreatures(state, handoff(1), newId);
    expect(state.sides.map((side) => side.combatants.length)).toEqual([0, 3]);
    // Reemplazar empieza de cero
    expect(countCombatants(receiveCreatures(state, handoff(1, true), newId))).toBe(1);
  });

  it("lo que no entra queda afuera", () => {
    const state = receiveCreatures(initialSetup(newId), handoff(99), newId);
    expect(countCombatants(state)).toBe(MAX_COMBATANTS);
  });
});
