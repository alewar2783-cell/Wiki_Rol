import { describe, expect, it } from "vitest";

import { rolleandou, validateFight } from "@/engines/combat/rolleandou/fight";
import { runFight } from "@/engines/combat/system";
import { calculate } from "./calc";
import { copiesOf, dieNotation, textOnlyAbilities, toCombatant } from "./combatant";
import { factoryLibrary, recipeOf } from "./test-library";
import type { Recipe } from "./types";

const lib = factoryLibrary();
const combatant = (recipe: Recipe, id: string, side: number) => ({
  ...toCombatant(calculate(lib, recipe)!),
  id,
  name: id,
  side,
});

describe("al Simulador", () => {
  it("cada número es un dado de esas caras; 0 es sin ese ataque", () => {
    const beast = toCombatant(calculate(lib, recipeOf(lib, "esqueleto", ["gigante"]))!);
    expect(beast).toMatchObject({
      name: "Esqueleto gigante",
      hp: 60,
      hpMax: 60,
      stats: { v: "1d8", precision: "1d10", f: "1d4", dmg: "1d10", dmgD: "1d4", dmgM: "" },
      attacks: ["melee", "unarmed", "ranged"],
      abilities: [],
    });
    expect([0, 1, 2, 1000].map(dieNotation)).toEqual(["", "1", "1d2", "1d1000"]);
  });

  it("lleva solo las habilidades que el motor entiende y nombra las otras", () => {
    const mage = recipeOf(lib, "mago");
    expect(toCombatant(calculate(lib, mage)!).abilities).toMatchObject([
      { name: "Proyectil mágico", manaCost: 8, usesLeft: null, enabled: true },
    ]);
    expect(textOnlyAbilities(lib, [{ recipe: mage, count: 2 }])).toEqual(["Curar"]);
  });

  // El motor no se limita a los dados de una caja: cualquier cantidad de caras entera sirve
  it.each([1, 2, 3, 7, 13, 37, 101, 999, 1000])("pelea con dados de %i caras", (faces) => {
    const adjust = { v: faces, precision: faces, f: faces, dmg: faces, dmgD: faces, dmgM: faces };
    const one = combatant({ ...recipeOf(lib, "orco"), adjust }, "a", 0);
    const other = combatant({ ...recipeOf(lib, "ogro"), adjust }, "b", 1);
    expect(validateFight([one, other])).toBeNull();
    const result = runFight(rolleandou, { combatants: [one, other], seed: 5 });
    expect(result.events.length).toBeGreaterThan(0);
  });

  it("numera las copias aunque estén en renglones distintos", () => {
    const goblin = recipeOf(lib, "goblin");
    const other = { ...recipeOf(lib, "goblin", ["chico"]), name: "Goblin" };
    const items = [
      { recipe: goblin, count: 2 },
      { recipe: other, count: 1 },
      { recipe: recipeOf(lib, "orco", ["jefe"]), count: 1 },
    ];
    expect(copiesOf(lib, items)).toEqual([
      { name: "Goblin 1", hp: 14 },
      { name: "Goblin 2", hp: 14 },
      { name: "Goblin 3", hp: 7 },
      { name: "Jefe orco", hp: 100 },
    ]);
  });
});
