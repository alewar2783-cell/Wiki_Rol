import { describe, expect, it } from "vitest";
import { optionIds, relatedPageIds, relatedPages, valueText } from "./values";

const options = [
  { id: "bosque", label: "Bosque" },
  { id: "montana", label: "Montaña" },
];
const relation = {
  pages: [
    { id: "p1", title: "Puerto Niebla" },
    { hidden: true },
    { id: "p2", title: "Faro", icon: "🗼" },
  ],
};

describe("relatedPages", () => {
  it("lee las páginas visibles y las ocultas (sin id)", () => {
    expect(relatedPages(relation)).toEqual([
      { id: "p1", title: "Puerto Niebla", icon: null },
      { hidden: true },
      { id: "p2", title: "Faro", icon: "🗼" },
    ]);
    expect(relatedPages(null)).toEqual([]);
    expect(relatedPages({ pages: "nada" })).toEqual([]);
  });

  it("al editar solo se conservan los ids que se ven", () => {
    expect(relatedPageIds(relation)).toEqual(["p1", "p2"]);
  });
});

describe("valueText", () => {
  it("escribe cada tipo como texto", () => {
    expect(valueText("text", [], { text: "Rey" })).toBe("Rey");
    expect(valueText("number", [], { number: 1500 })).toBe((1500).toLocaleString("es"));
    expect(valueText("checkbox", [], { checked: true })).toBe("Sí");
    expect(valueText("select", options, { option_id: "montana" })).toBe("Montaña");
    expect(valueText("multi_select", options, { option_ids: ["montana", "bosque"] })).toBe(
      "Bosque, Montaña",
    );
    expect(valueText("relation", [], relation)).toBe("Puerto Niebla, ???, Faro");
  });

  it("devuelve null si no hay nada", () => {
    expect(valueText("text", [], { text: "" })).toBeNull();
    expect(valueText("multi_select", options, { option_ids: [] })).toBeNull();
    expect(valueText("relation", [], { pages: [] })).toBeNull();
    expect(valueText("select", options, null)).toBeNull();
  });

  it("lee las etiquetas elegidas", () => {
    expect(optionIds({ option_ids: ["a", 3, "b"] })).toEqual(["a", "b"]);
  });
});
