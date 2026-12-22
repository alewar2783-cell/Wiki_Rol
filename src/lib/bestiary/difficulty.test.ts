import { describe, expect, it } from "vitest";

import { rolleandou } from "@/engines/combat/rolleandou/fight";
import { runFight } from "@/engines/combat/system";
import { addResult, emptyTally, seedFor } from "@/lib/combat/compare";
import { difficultyOf, lossOf } from "./difficulty";
import { factoryLibrary, recipeOf } from "./test-library";
import { measuredLevel, trialCombatants, trialResult } from "./trial";
import { DEFAULT_PARTY, type GroupItem } from "./types";

const lib = factoryLibrary();
const ONE = { ...DEFAULT_PARTY, count: 1 };
const row = (species: string, count = 1, mods: string[] = []): GroupItem[] => [
  { recipe: recipeOf(lib, species, mods), count },
];

function measure(items: GroupItem[], party: typeof ONE, runs: number) {
  const combatants = trialCombatants(lib, items, party)!;
  const tally = emptyTally();
  for (let i = 0; i < runs; i++) {
    const fight = runFight(rolleandou, { combatants, seed: seedFor(2026, i) });
    addResult(tally, combatants, fight);
  }
  return trialResult(tally, party);
}

// Si alguien cambia el motor o la base de fábrica y esto falla, hay que volver a ajustar la fórmula de `lossOf`.
describe("la dificultad ordena igual que el motor de combate", () => {
  it.each([
    ["un personaje", ONE, 12, [row("goblin"), row("lobo"), row("orco"), row("dragon")]],
    [
      "el grupo",
      DEFAULT_PARTY,
      4,
      [row("lobo"), row("orco", 1, ["jefe"]), row("orco", 4), row("dragon")],
    ],
  ])(
    "contra %s",
    (_, party, runs, cases) => {
      const real = cases.map((items) => measure(items, party, runs).lostPct);
      const guess = cases.map((items) => lossOf(lib, items, party));
      const sorted = (list: number[]) => [...list].sort((a, b) => a - b);
      expect(real).toEqual(sorted(real));
      expect(new Set(real).size).toBe(cases.length);
      expect(guess).toEqual(sorted(guess));
    },
    60_000,
  );

  it("dice lo que pasó en las peleas medidas", () => {
    const of = (items: GroupItem[], party = DEFAULT_PARTY) => difficultyOf(lib, items, party);
    // Contra el grupo: el dragón gana casi siempre; 4 lobos y el jefe orco pierden siempre
    expect(of(row("dragon"))).toBe("deadly");
    expect(of(row("lobo", 4))).toBe("even");
    expect(of(row("orco", 1, ["jefe"]))).toBe("even");
    expect(of(row("orco", 4))).toBe("hard");
    // Contra uno solo
    expect(of(row("goblin"), ONE)).toBe("easy");
    expect(of(row("lobo"), ONE)).toBe("even");
    expect(of(row("orco"), ONE)).toBe("hard");
    expect(of(row("dragon"), ONE)).toBe("deadly");
  });

  it("partir un grupo en dos renglones no cambia la cuenta, y un grupo vacío es fácil", () => {
    const split = [...row("lobo", 1), ...row("lobo", 3)];
    expect(lossOf(lib, split, DEFAULT_PARTY)).toBeCloseTo(
      lossOf(lib, row("lobo", 4), DEFAULT_PARTY),
    );
    expect(difficultyOf(lib, [], DEFAULT_PARTY)).toBe("easy");
  });
});

describe("las peleas de prueba", () => {
  it("arma los dos bandos y rechaza lo que el motor no acepta", () => {
    const sides = trialCombatants(lib, row("lobo", 3), DEFAULT_PARTY)!.map((one) => one.side);
    expect(sides).toEqual([0, 0, 0, 0, 1, 1, 1]);
    expect(trialCombatants(lib, row("lobo", 99), DEFAULT_PARTY)).toBeNull();
    expect(trialCombatants(lib, [], DEFAULT_PARTY)).toBeNull();
  });
  it("resume victorias y vida perdida", () => {
    const tally = { ...emptyTally(), runs: 2, wins: [1, 1], damage: [150, 80] };
    expect(trialResult(tally, DEFAULT_PARTY)).toEqual({ runs: 2, wins: 1, lostPct: 38 });
  });
  it("la etiqueta medida mira primero quién gana y después cuánto cuesta", () => {
    const of = (wins: number, lostPct: number) => measuredLevel({ runs: 10, wins, lostPct });
    expect([of(10, 10), of(10, 46), of(10, 70), of(7, 50), of(1, 95)]).toEqual([
      "easy",
      "even",
      "hard",
      "hard",
      "deadly",
    ]);
  });
});
