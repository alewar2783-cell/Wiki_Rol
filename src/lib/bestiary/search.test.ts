import { describe, expect, it } from "vitest";
import { searchOptions } from "./search";
import { factoryLibrary, keyed, recipeOf } from "./test-library";
import { emptyRecipe } from "./types";

const lib = factoryLibrary();
const nothing = emptyRecipe();
const options = (text: string, current = nothing, gallery: { matches: number } | null = null) =>
  searchOptions(lib, current, text, gallery);

describe("sugerencias del buscador", () => {
  it("lo primero es armar lo que se escribió entero", () => {
    expect(options("3 esqueletos gigantes con armadura de oro")[0]).toMatchObject({
      do: "build",
      label: "3 × Esqueleto gigante con armadura de oro",
      note: "Armar",
    });
  });

  it("si sobra una palabra, ofrece armar sin ella o crearla", () => {
    const list = options("esqueleto pegajoso");
    expect(list[0]).toMatchObject({ do: "build", note: "Armar sin «pegajoso»" });
    expect(list).toContainEqual(
      expect.objectContaining({ do: "create", kind: "modifier", name: "Pegajoso" }),
    );
  });

  it("un material que no existe se crea para esa pieza", () => {
    expect(options("goblin con espada de obsidiana")).toContainEqual(
      expect.objectContaining({
        do: "create",
        kind: "material",
        name: "Obsidiana",
        gearId: keyed(lib, "gear", "espada").id,
      }),
    );
  });

  it("sin criatura en el texto, se suma a la que se está armando; si no hay ninguna, avisa", () => {
    expect(options("gigante", recipeOf(lib, "goblin"))[0]).toMatchObject({
      do: "add",
      label: "Sumar Gigante",
      note: "a Goblin",
    });
    expect(options("gigante")[0]).toMatchObject({ do: "none" });
  });

  it("en la galería calla cuando las tarjetas ya lo muestran", () => {
    expect(options("esqueleto", nothing, { matches: 1 })).toEqual([]);
    expect(options("esq", nothing, { matches: 1 })).toEqual([]);
    expect(options("esqueleto gigante", nothing, { matches: 1 })).toHaveLength(1);
    expect(options("   ")).toEqual([]);
  });
});
