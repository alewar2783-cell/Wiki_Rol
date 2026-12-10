import { describe, expect, it } from "vitest";
import { exampleCalendar } from "@/engines/calendar";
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

describe("valueText con una fecha", () => {
  const calendar = { ...exampleCalendar, id: "c1", isDefault: true, moons: [] };
  const date = (value: Record<string, unknown>, one: typeof calendar | null | undefined) =>
    valueText("date", [], value, undefined, one);

  it("la escribe con el calendario de la propiedad y la precisión guardada", () => {
    expect(date({ day: 41, precision: "day" }, calendar)).toBe("12 de Brumal de 1 E.H.");
    expect(date({ day: 41, precision: "month" }, calendar)).toBe("Brumal de 1 E.H.");
    expect(date({ day: 41, precision: "year" }, calendar)).toBe("1 E.H.");
  });

  it("sin día está vacía, con o sin calendario", () => {
    expect(date({ day: null, precision: "day" }, calendar)).toBeNull();
    expect(date({ day: null, precision: "day" }, null)).toBeNull();
    expect(date({}, null)).toBeNull();
  });

  it("con el calendario borrado lo dice", () => {
    expect(date({ day: 41, precision: "day" }, null)).toBe("Fecha (calendario borrado)");
  });

  it("si no se pudieron leer los calendarios no lo da por borrado", () => {
    expect(date({ day: 41, precision: "day" }, undefined)).toBe("Fecha (no disponible)");
  });
});
