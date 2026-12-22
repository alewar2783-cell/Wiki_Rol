import { describe, expect, it } from "vitest";

import { autoName, breakdown, calculate, gearChanges } from "./calc";
import { difficultyOf } from "./difficulty";
import { addToGroup, putGear, putMod, putSpecies, randomRecipe, usesOf } from "./recipe";
import { factoryLibrary, keyed, recipeOf } from "./test-library";
import { DEFAULT_PARTY, type Library, type Recipe } from "./types";
import { feminineOf, formatNumber, genderOf, joinWords, parseNumber } from "./words";

const lib = factoryLibrary();
const calc = (recipe: Recipe, from: Library = lib) => calculate(from, recipe)!;
const golden = recipeOf(lib, "esqueleto", ["gigante"], [["armadura", "oro"]]);

describe("la cuenta", () => {
  it("el ejemplo del dueño: esqueleto gigante con armadura de oro", () => {
    const beast = calc(golden);
    expect(beast.name).toBe("Esqueleto gigante con armadura de oro");
    expect(beast.stats.hp).toMatchObject({ base: 30, computed: 84, value: 84, adjusted: false });
    expect(breakdown(beast.stats.hp)).toBe("30 × 2 (Gigante) + 24 (Armadura de oro)");
    expect(breakdown(beast.stats.v)).toBe("10 − 2 (Gigante) − 2 (Armadura de oro)");
    expect(beast.stats.v.value).toBe(6);
    expect(beast.stats.dmg.value).toBe(10);
  });

  it("multiplica antes de sumar, y fijar gana, en cualquier orden", () => {
    const odd: Library = {
      ...lib,
      modifier: lib.modifier.map((mod) =>
        mod.baseKey === "gigante"
          ? {
              ...mod,
              changes: [
                { stat: "hp", op: "add", value: 10 },
                { stat: "hp", op: "mul", value: 2 },
                { stat: "v", op: "set", value: 3 },
                { stat: "v", op: "add", value: 50 },
              ],
            }
          : mod,
      ),
    };
    const beast = calc(recipeOf(odd, "esqueleto", ["gigante"]), odd);
    expect(beast.stats.hp.value).toBe(70);
    expect(beast.stats.v.value).toBe(3);
  });

  it("redondea una sola vez, al final", () => {
    const beast = calc(recipeOf(lib, "goblin", ["debil", "herido"]));
    expect(beast.stats.hp).toMatchObject({ value: 5, rounded: true }); // 14 × 0,7 × 0,5 = 4,9
  });

  it("la vida no baja de 1 ni el resto de 0, y nada pasa del tope", () => {
    const beast = calc({ ...recipeOf(lib, "golem", ["gigante", "acorazado", "herido"]) });
    expect(beast.stats.v.value).toBe(0);
    const huge: Library = {
      ...lib,
      modifier: lib.modifier.map((mod) => ({
        ...mod,
        changes: [
          { stat: "hp", op: "mul", value: 0 },
          { stat: "dmg", op: "mul", value: 9999 },
        ],
      })),
    };
    const extreme = calc(recipeOf(huge, "dragon", ["gigante"]), huge);
    expect(extreme.stats.hp.value).toBe(1);
    expect(extreme.stats.dmg.value).toBe(1000);
  });

  it("multiplicar un 0 no se cuenta en el desglose", () => {
    const beast = calc(recipeOf(lib, "fantasma", ["furioso"]));
    expect(beast.stats.dmg).toMatchObject({ value: 0, steps: [] });
  });

  it("el ajuste a mano gana y se puede ver lo que daba la cuenta", () => {
    const beast = calc({ ...golden, adjust: { hp: 100 } });
    expect(beast.stats.hp).toMatchObject({ computed: 84, value: 100, adjusted: true });
  });

  it("el material multiplica lo bueno y deja lo malo igual", () => {
    expect(gearChanges(keyed(lib, "gear", "armadura"), keyed(lib, "material", "oro"))).toEqual([
      { stat: "hp", op: "add", value: 24 },
      { stat: "v", op: "add", value: -2 },
    ]);
    expect(gearChanges(keyed(lib, "gear", "espada"), keyed(lib, "material", "plata"))).toEqual([
      { stat: "dmg", op: "add", value: 6 },
      { stat: "dmgM", op: "add", value: 2 },
    ]);
  });

  it("suma habilidades sin repetir y dice de dónde salen", () => {
    const beast = calc(recipeOf(lib, "arana", ["venenoso", "de-hielo"], [], ["veneno", "curar"]));
    expect(beast.abilities.map((one) => [one.name, one.source])).toEqual([
      ["Veneno", "own"],
      ["Atrapar", "own"],
      ["Curar", "added"],
    ]);
    expect(beast.rules).toEqual([{ from: "De hielo", text: "El frío no lo daña." }]);
  });

  it("sin la especie no hay criatura; una pieza borrada se saltea", () => {
    expect(calculate(lib, { ...golden, species: null })).toBeNull();
    expect(calculate({ ...lib, species: [] }, golden)).toBeNull();
    const without = { ...lib, material: [], modifier: [] };
    expect(calc(golden, without)).toMatchObject({
      name: "Esqueleto",
      stats: { hp: { value: 30 } },
    });
  });
});

describe("el nombre", () => {
  it.each([
    ["arana", ["jefe", "gigante", "venenoso", "de-hielo"], "Jefa araña gigante venenosa de hielo"],
    ["esqueleto", ["veterano", "furioso", "gigante"], "Esqueleto gigante furioso veterano"],
    ["serpiente", ["volador"], "Serpiente voladora"],
  ])("%s con %s", (species, mods, name) => {
    expect(autoName(lib, recipeOf(lib, species, mods))).toBe(name);
  });

  it("enumera el equipo en español", () => {
    const gear: [string, string][] = [
      ["espada", "hierro"],
      ["escudo", "oro"],
    ];
    expect(autoName(lib, recipeOf(lib, "orco", [], gear))).toBe(
      "Orco con espada de hierro y escudo de oro",
    );
    expect(joinWords(["hacha", "iris"])).toBe("hacha e iris");
    expect(joinWords(["a", "b", "hielo"])).toBe("a, b y hielo");
  });

  it("adivina femenino y género", () => {
    expect(["Acorazado", "Volador", "De hielo", "Gigante"].map(feminineOf)).toEqual([
      "Acorazada",
      "Voladora",
      "De hielo",
      "Gigante",
    ]);
    expect(genderOf("Araña lobo")).toBe("f");
    expect(genderOf("Esqueleto")).toBe("m");
  });

  it("lee y escribe números con coma", () => {
    expect(formatNumber(-1.5)).toBe("−1,5");
    expect(["1,5", "−2", "+3", "1.25", "", "hola", "1e9"].map(parseNumber)).toEqual([
      1.5,
      -2,
      3,
      1.25,
      null,
      null,
      null,
    ]);
  });
});

describe("cambios sobre una receta", () => {
  it("de un grupo de a uno queda el último; de los otros, todos", () => {
    let recipe = recipeOf(lib, "esqueleto", ["gigante", "furioso"]);
    recipe = putMod(lib, recipe, keyed(lib, "modifier", "chico").id);
    recipe = putMod(lib, recipe, keyed(lib, "modifier", "volador").id);
    expect(recipe.mods).toEqual(
      ["furioso", "chico", "volador"].map((key) => keyed(lib, "modifier", key).id),
    );
  });

  it("de cada pieza se lleva una sola", () => {
    const next = putGear(golden, golden.gear[0]![0], keyed(lib, "material", "hierro").id);
    expect(next.gear).toHaveLength(1);
    expect(calc(next).stats.hp.value).toBe(78);
  });

  it("cambiar de criatura conserva lo puesto y suelta lo escrito a mano", () => {
    const next = putSpecies(
      { ...golden, adjust: { hp: 5 }, name: "Huesitos" },
      keyed(lib, "species", "orco").id,
    );
    expect(next).toMatchObject({ mods: golden.mods, gear: golden.gear, adjust: {}, name: "" });
  });

  it("sumar lo mismo al grupo sube la cantidad, hasta 20", () => {
    const once = addToGroup([], { recipe: golden, count: 15 });
    expect(addToGroup(once, { recipe: { ...golden }, count: 9 })).toEqual([
      { recipe: golden, count: 20 },
    ]);
  });

  it("dice dónde se usa una pieza", () => {
    const saved = {
      combos: [{ id: "1", position: "a0", recipe: golden }],
      groups: [
        {
          id: "2",
          position: "a0",
          name: "Cripta",
          items: [{ recipe: golden, count: 3 }],
          fights: "",
          loot: "",
        },
      ],
    };
    const uses = (kind: Parameters<typeof usesOf>[2], id: string) =>
      usesOf(lib, saved, kind, id, "?").map((use) => `${use.where}: ${use.name}`);
    expect(uses("material", keyed(lib, "material", "oro").id)).toEqual([
      "combo: Esqueleto gigante con armadura de oro",
      "group: Cripta",
    ]);
    expect(uses("ability", keyed(lib, "ability", "invisibilidad").id)).toEqual([
      "species: Fantasma",
      "species: Vampiro",
      "modifier: De sombra",
    ]);
    expect(uses("gear", keyed(lib, "gear", "arco").id)).toEqual([]);
  });
});

describe("la dificultad", () => {
  const of = (recipe: Recipe, count = 1) => difficultyOf(lib, [{ recipe, count }], DEFAULT_PARTY);
  it("crece con la cantidad y con el rango", () => {
    expect(of(recipeOf(lib, "goblin"))).toBe("easy");
    expect(of(recipeOf(lib, "dragon"))).toBe("deadly");
    expect(of(recipeOf(lib, "orco", ["jefe"]))).toBe("even");
    expect(of(recipeOf(lib, "orco"), 4)).toBe("hard");
    expect(of(recipeOf(lib, "goblin"), 20)).toBe("deadly");
  });
  it("Sorprendeme respeta tipo y dificultad, y avisa si no se puede", () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const typeId = keyed(lib, "type", "bestias").id;
    const recipe = randomRecipe(lib, DEFAULT_PARTY, { typeId, difficulty: "even" }, random)!;
    expect(calc(recipe).species.typeId).toBe(typeId);
    expect(of(recipe)).toBe("even");
    expect(randomRecipe(lib, DEFAULT_PARTY, { typeId: "nada" }, random)).toBeNull();
    expect(
      randomRecipe(lib, { count: 1, hp: 1, dmg: 1 }, { typeId, difficulty: "easy" }, random),
    ).toBeNull();
  });
});
