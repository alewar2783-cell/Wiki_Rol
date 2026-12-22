import { describe, expect, it } from "vitest";
import { textRolls } from "./text-rolls";

describe("textRolls", () => {
  it("separa las tiradas del texto que las rodea", () => {
    expect(textRolls("Un rayo. [Daño: 2d8 + @fuerza] Y salta.")).toEqual([
      { text: "Un rayo. " },
      { label: "Daño", formula: "2d8 + @fuerza" },
      { text: " Y salta." },
    ]);
  });

  it("reconoce varias tiradas y un dado sin cantidad", () => {
    expect(textRolls("[Ataque: d20][Daño: 1D6]")).toEqual([
      { label: "Ataque", formula: "d20" },
      { label: "Daño", formula: "1D6" },
    ]);
  });

  it("un corchete sin dados queda como texto", () => {
    for (const text of ["[Nota: ver página 3]", "Sin nada", "[Regla: @d20x]", "[ : 1d6]"])
      expect(textRolls(text)).toEqual([{ text }]);
    expect(textRolls("")).toEqual([]);
  });
});
