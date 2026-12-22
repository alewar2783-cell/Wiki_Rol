import { describe, expect, it } from "vitest";

import { autoName } from "./calc";
import { oneTypo, readText } from "./read-text";
import { factoryLibrary, keyed } from "./test-library";

const lib = factoryLibrary();
const read = (text: string) => {
  const { recipe, count, leftovers } = readText(lib, text);
  return {
    name: autoName(lib, recipe),
    count,
    abilities: recipe.abilities.map((id) => lib.ability.find((one) => one.id === id)!.name),
    left: leftovers.map((one) => one.text),
  };
};

describe("leer lo que se escribe", () => {
  it.each([
    ["esqueleto gigante armadura de oro", "Esqueleto gigante con armadura de oro", 1],
    ["3 esqueletos gigantes con armadura de oro", "Esqueleto gigante con armadura de oro", 3],
    ["ARAÑA venenosa jefa", "Jefa araña venenosa", 1],
    ["dragon de fuego", "Dragón de fuego", 1],
    ["orco con espada", "Orco con espada de hierro", 1],
    ["orco espada y escudo dorado", "Orco con espada de oro y escudo de oro", 1],
    ["esqeleto gigante", "Esqueleto gigante", 1],
    ["99 goblins", "Goblin", 20],
  ])("%s", (text, name, count) => {
    expect(read(text)).toMatchObject({ name, count, left: [] });
  });

  it("entiende habilidades de dos palabras", () => {
    expect(read("lobo golpe fuerte y regenerar")).toMatchObject({
      name: "Lobo",
      abilities: ["Golpe fuerte", "Regenerar"],
      left: [],
    });
  });

  it("devuelve lo que no existe, como se escribió", () => {
    expect(read("esqueleto de Cristal").left).toEqual(["de Cristal"]);
    expect(read("esqueleto mojado").left).toEqual(["mojado"]);
    const sword = readText(lib, "orco con espada de cristal");
    expect(sword.leftovers).toEqual([
      { text: "de cristal", gearId: keyed(lib, "gear", "espada").id },
    ]);
  });

  it("vacío no es nada", () => {
    expect(readText(lib, "  ")).toMatchObject({ found: 0, leftovers: [], count: 1 });
  });

  it("perdona una letra", () => {
    expect([oneTypo("troll", "trol"), oneTypo("trall", "troll"), oneTypo("tal", "troll")]).toEqual([
      true,
      true,
      false,
    ]);
  });
});
