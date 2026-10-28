import { describe, expect, it } from "vitest";
import { resultPath, snippetParts } from "./results";

describe("snippetParts", () => {
  it("separa lo encontrado (entre ⟦ ⟧) del resto", () => {
    expect(snippetParts("El ⟦dragón⟧ duerme con otro ⟦dragón⟧")).toEqual([
      { text: "El ", hit: false },
      { text: "dragón", hit: true },
      { text: " duerme con otro ", hit: false },
      { text: "dragón", hit: true },
    ]);
  });

  it("un fragmento sin marcas es texto normal", () => {
    expect(snippetParts("Rey Aldric")).toEqual([{ text: "Rey Aldric", hit: false }]);
  });
});

describe("resultPath", () => {
  it("pone el mundo delante, ??? en lo oculto y la página al final", () => {
    expect(
      resultPath("Eldoria", [{ id: "1", title: "Lugares" }, { hidden: true }], "Puerto Niebla"),
    ).toBe("Eldoria › Lugares › ??? › Puerto Niebla");
  });
});
