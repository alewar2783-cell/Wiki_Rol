import { describe, expect, it } from "vitest";
import { abilitiesFromMarkdown } from "./abilities";

const TEXT = [
  "# Habilidades y Rasgos",
  "# Habilidades Principales",
  "## **Semi Elfo**",
  "Vive unos 300 años.",
  "## Meditación",
  "Recupera maná.",
  "### Notas rápidas de habilidades:",
  "Algo suelto",
  "## Habilidades Secundarias",
  "### Patitas Suaves",
  "Camina sin ruido.",
  "# Rasgos",
  "### Memoria Fotográfica",
  "No olvida.",
  "### Sin texto",
].join("\n");

describe("habilidades desde un texto con títulos", () => {
  const found = abilitiesFromMarkdown(TEXT, "Habilidades y Rasgos");
  it("cada título con texto es una habilidad, con su texto de descripción", () => {
    expect(found.map((a) => a.name)).toEqual([
      "Semi Elfo",
      "Meditación",
      "Patitas Suaves",
      "Memoria Fotográfica",
    ]);
    expect(found[0]!.description).toBe("Vive unos 300 años.");
  });
  it("la categoría sale del título de más arriba, no del título de la página", () => {
    expect(found.map((a) => a.category)).toEqual([
      "Habilidades Principales",
      "Habilidades Principales",
      "Habilidades Secundarias",
      "Rasgos",
    ]);
  });
  it("sin título de más arriba usa la categoría que se le da", () => {
    const sub = abilitiesFromMarkdown("## Eco\nHola", "Libro", "Libro");
    expect(sub[0]).toMatchObject({ name: "Eco", category: "Libro" });
  });
  it("no pasa de los largos que acepta la ficha", () => {
    const long = abilitiesFromMarkdown(
      `## ${"n".repeat(300)}\n${"x".repeat(3000)}`,
      "P",
      "c".repeat(80),
    );
    expect(long[0]!.name).toHaveLength(120);
    expect(long[0]!.description).toHaveLength(2000);
    expect(long[0]!.category).toHaveLength(40);
  });
});
