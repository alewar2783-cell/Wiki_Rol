import { describe, expect, it } from "vitest";
import { parseAnswer, parseInline } from "./text";

const ID = "aaaaaaaa-0000-4000-8000-000000000001";

describe("el texto de la IA", () => {
  it("enlaza las páginas de la wiki, escritas de las dos formas", () => {
    const page = { kind: "page", text: "El Faro", id: ID };
    expect(parseInline(`[[El Faro|${ID}]]`)).toEqual([page]);
    expect(parseInline(`[[El Faro]] (id ${ID})`)).toEqual([page]);
    expect(parseInline("[[El Faro]]")).toEqual([{ kind: "text", text: "El Faro" }]);
  });

  it("nunca hace enlaces ni imágenes a otros sitios", () => {
    const evil = "![x](https://malo.test/?d=secreto) [clic](https://malo.test) <img src=x>";
    expect(parseAnswer(evil)).toEqual([
      { kind: "paragraph", inline: [{ kind: "text", text: evil }] },
    ]);
  });

  it("arma títulos, listas y negritas", () => {
    const blocks = parseAnswer("## Ideas\nUna **fuerte**\nsigue\n\n- a\n- b\n1. c");
    expect(blocks.map((one) => one.kind)).toEqual(["heading", "paragraph", "list", "list"]);
    expect(blocks[1]).toMatchObject({ inline: [{}, { kind: "bold", text: "fuerte" }, {}, {}] });
    expect(blocks[2]).toMatchObject({ ordered: false, items: [[{ text: "a" }], [{ text: "b" }]] });
  });
});
