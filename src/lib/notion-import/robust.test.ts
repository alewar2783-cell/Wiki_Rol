import { strToU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { abilitiesFromMarkdown } from "@/lib/import-tree/abilities";
import { extraerPares, textoDe } from "@/lib/obsidian-import/ficha.mjs";
import { flatParents } from "./flat";
import { buildPlan } from "./plan";

// Bordes del lector: nombres raros, renglones mezclados y tamaños grandes. Todo inventado.
describe("bordes del lector", () => {
  it("una foto con un paréntesis sin cerrar en el nombre sigue siendo una foto", () => {
    const plan = buildPlan([
      { path: `Kira ${"a".repeat(32)}.md`, data: strToU8("![foto](foto_(1.jpeg)") },
      { path: "foto_(1.jpeg", data: new Uint8Array([1]) },
    ]);
    expect(plan.pages[0]!.blocks[0]).toMatchObject({ type: "image", assetPath: "foto_(1.jpeg" });
  });

  it("el texto que comparte renglón con una foto no se pierde", () => {
    const [ability] = abilitiesFromMarkdown("## Salto\n![a](a.png) Salta alto (mucho)", "P");
    expect(ability!.description).toContain("Salta alto (mucho)");
  });

  it("un texto con la etiqueta en negrita termina en la etiqueta siguiente", () => {
    const text = "**Aspecto Físico:**\nAlta.\n\n**Personalidad:**\nCuriosa.\n\n---\n\n---\n";
    expect(textoDe(text, "Aspecto Físico")).toBe("Alta.");
    expect(textoDe(text, "Personalidad")).toBe("Curiosa.");
  });

  it("muchas rayas seguidas no traban la lectura", () => {
    const text = `## Historia\n${"---\n\n\n\n".repeat(400)}fin`;
    const start = performance.now();
    expect(textoDe(text, "Historia")).toMatch(/fin$/);
    expect(performance.now() - start).toBeLessThan(500);
  });

  it("una tabla acostada con una columna «Total» se lee como antes", () => {
    const pairs = extraerPares("| Suerte | Total |\n| --- | --- |\n| 5 | 9 |");
    expect(pairs.map((p: { etiqueta: string; valor: string }) => [p.etiqueta, p.valor])).toEqual([
      ["Suerte", "5"],
      ["Total", "9"],
    ]);
  });

  it("ordena una descarga de miles de páginas sin demorar", () => {
    const n = 3000;
    const pages = Array.from({ length: n }, (_, i) => ({
      key: `p${i}`,
      title: `Página ${i}`,
      links: i === 0 ? ["l"] : [],
      properties: [],
    }));
    const rows = pages.slice(1).map((p) => [p.title]);
    const start = performance.now();
    const parents = flatParents(pages, [{ key: "l", columns: ["Nombre"], rows }]);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(parents.get("l")).toBe("p0");
    expect([...parents.values()].filter((p) => p === "l")).toHaveLength(n - 1);
  });
});
