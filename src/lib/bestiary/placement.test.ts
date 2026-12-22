import { describe, expect, it } from "vitest";
import { placedBeasts } from "./placement";
import { factoryLibrary, recipeOf } from "./test-library";

const lib = factoryLibrary();

describe("poner en la partida", () => {
  it("lleva los números ya calculados, con las claves que lee el combate", () => {
    const [beast] = placedBeasts(lib, [
      { recipe: recipeOf(lib, "esqueleto", ["gigante"]), count: 1 },
    ]);
    expect(beast).toMatchObject({
      name: "Esqueleto gigante",
      hp: 60,
      fields: {
        especie: { text: "Esqueleto" },
        vida: { current: 60, max: 60 },
        velocidad: { notation: "1d8" },
        dano: { notation: "1d10" },
        dano_magico: { notation: "" },
      },
    });
  });

  it("una habilidad cuesta maná solo si lo tiene, y conserva lo que entiende el combate", () => {
    const [mage] = placedBeasts(lib, [{ recipe: recipeOf(lib, "mago"), count: 1 }]);
    const bolt = mage!.abilities.find((one) => one.name === "Proyectil mágico")!;
    expect(bolt.patch.costs).toEqual([{ kind: "resource", key: "mana", amount: 8 }]);
    expect(bolt.combat).not.toBeNull();
    expect(mage!.abilities.find((one) => one.name === "Curar")!.combat).toBeNull();
  });

  it("numera las repetidas, también entre renglones, y el nombre entra en una mini-ficha", () => {
    const one = recipeOf(lib, "esqueleto");
    const long = { ...one, name: "x".repeat(120) };
    const names = placedBeasts(lib, [
      { recipe: one, count: 2 },
      { recipe: one, count: 1 },
      { recipe: recipeOf(lib, "mago"), count: 1 },
      { recipe: long, count: 20 },
    ]).map((beast) => beast.name);
    expect(names.slice(0, 4)).toEqual(["Esqueleto 1", "Esqueleto 2", "Esqueleto 3", "Mago"]);
    expect(names.at(-1)).toMatch(/^x+ 20$/);
    expect(Math.max(...names.map((name) => name.length))).toBeLessThanOrEqual(80);
  });
});
