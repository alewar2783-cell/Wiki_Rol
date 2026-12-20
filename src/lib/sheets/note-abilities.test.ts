import { describe, expect, it } from "vitest";
import { matchesNoteAbility, noteAbilities, plainText } from "./note-abilities";

const rich = (...lines: string[]) => ({
  rich: {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: lines.flatMap((line, index) => [
          ...(index > 0 ? [{ type: "hardBreak" }] : []),
          { type: "text", text: line },
        ]),
      },
    ],
  },
});

const block = (id: string, type: string, ...lines: string[]) => ({
  id,
  type,
  content: rich(...lines),
});

describe("noteAbilities", () => {
  it("arma una habilidad por cada título «Habilidad: X» con el texto que le sigue", () => {
    const blocks = [
      block("a", "heading_3", "Datos sueltos"),
      block("b", "paragraph", "No es una habilidad"),
      block("c", "heading_3", "Habilidad: Paso ligero"),
      block("d", "paragraph", "**+5** de velocidad", "- Solo de noche"),
      block("e", "heading_3", "habilidad:   Ojo de halcón"),
      block("f", "paragraph", "Ve lejos."),
      block("g", "heading_2", "Otra cosa"),
      block("h", "paragraph", "Tampoco entra."),
    ];
    expect(noteAbilities(blocks)).toEqual([
      { id: "c", name: "Paso ligero", lines: ["+5 de velocidad", "• Solo de noche"] },
      { id: "e", name: "Ojo de halcón", lines: ["Ve lejos."] },
    ]);
  });

  it("no arma nada sin títulos de habilidad ni con un título vacío", () => {
    expect(noteAbilities([block("a", "paragraph", "Hola")])).toEqual([]);
    expect(noteAbilities([block("a", "heading_3", "Habilidad: ")])).toEqual([]);
  });

  it("lee texto suelto y saltos de renglón", () => {
    expect(plainText("hola")).toBe("hola");
    expect(plainText({ type: "doc", content: [{ type: "paragraph", content: [] }] })).toBe("");
  });
});

describe("matchesNoteAbility", () => {
  const ability = { id: "x", name: "Ojo de halcón", lines: ["Ve muy lejos"] };
  it("busca en el nombre y en el texto, sin tildes", () => {
    expect(matchesNoteAbility(ability, "halcon")).toBe(true);
    expect(matchesNoteAbility(ability, "LEJOS")).toBe(true);
    expect(matchesNoteAbility(ability, "fuego")).toBe(false);
    expect(matchesNoteAbility(ability, "  ")).toBe(true);
  });
});
