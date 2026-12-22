import { describe, expect, it } from "vitest";
import { factoryLibrary, keyed } from "@/lib/bestiary/test-library";
import { beastChoices } from "./beast-choices";

const lib = factoryLibrary();
const saved = { combos: [], groups: [] };
const names = (query: string) => beastChoices({ lib, saved }, query).map((one) => one.beast.name);

describe("elegir la criatura de un pin", () => {
  it("escribir una criatura armada la pone primera, con su nombre guardado", () => {
    const [first] = beastChoices({ lib, saved }, "lobo gigante");
    expect(first?.beast.name).toBe("Lobo gigante");
    expect(first?.recipe).toMatchObject({
      species: keyed(lib, "species", "lobo").id,
      name: "Lobo gigante",
    });
  });
  it("una especie sola no sale repetida", () => {
    expect(names("lobo")).toEqual(["Lobo"]);
    expect(names("zorblax")).toEqual([]);
  });
});
