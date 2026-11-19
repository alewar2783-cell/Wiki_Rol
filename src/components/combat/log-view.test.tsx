import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { LogLine } from "@/lib/combat/log-text";
import { filterLines, LogView } from "./log-view";

const names = { a: "Brisa", b: "Ogro" };
const lines: LogLine[] = [
  { round: 0, actors: ["a", "b"], depth: 0, text: "Orden de iniciativa" },
  { round: 1, actors: [], depth: 0, text: "Ronda 1" },
  { round: 1, actors: ["a", "b"], depth: 0, text: "Brisa ataca a Ogro" },
  { round: 1, actors: ["b"], depth: 1, text: "Ogro piensa" },
  { round: 2, actors: ["a"], depth: 0, text: "Brisa descansa" },
  { round: 2, actors: [], depth: 0, text: "Gana Bando 1 en la ronda 2." },
];

describe("filterLines", () => {
  it("sin filtros deja todo", () => {
    expect(filterLines(lines, { round: "all", actor: "all" })).toEqual(lines);
  });

  it("filtra por ronda", () => {
    const out = filterLines(lines, { round: 2, actor: "all" });
    expect(out.map((l) => l.text)).toEqual(["Brisa descansa", "Gana Bando 1 en la ronda 2."]);
  });

  it("filtra por combatiente", () => {
    const out = filterLines(lines, { round: "all", actor: "b" });
    // Las líneas sin actores (marcador de ronda y fin de la pelea) se conservan
    expect(out.map((l) => l.text)).toEqual([
      "Orden de iniciativa",
      "Ronda 1",
      "Brisa ataca a Ogro",
      "Ogro piensa",
      "Gana Bando 1 en la ronda 2.",
    ]);
  });

  it("combina ronda y combatiente", () => {
    const out = filterLines(lines, { round: 1, actor: "a" });
    expect(out.map((l) => l.text)).toEqual(["Ronda 1", "Brisa ataca a Ogro"]);
  });
});

describe("LogView", () => {
  it("agrupa bajo «Ronda N», sangra por profundidad y ofrece los filtros", () => {
    const html = renderToStaticMarkup(<LogView lines={lines} names={names} />);
    expect(html).toContain("Ronda 1");
    expect(html).toContain("Ronda 2");
    expect(html).toContain("Brisa ataca a Ogro");
    expect(html).toContain("Ogro piensa");
    expect(html).toContain('data-depth="1"');
    expect(html).toContain("<option");
    expect(html).toContain("Ogro</option>");
  });

  it("muestra «Ronda N» una sola vez por ronda (el h3, no la línea)", () => {
    const html = renderToStaticMarkup(<LogView lines={lines} names={names} />);
    expect(html.match(/<h3[^>]*>Ronda 1</g)).toHaveLength(1);
    expect(html).not.toMatch(/<li[^>]*>Ronda 1</);
  });

  it("sin líneas avisa que el registro está vacío", () => {
    const html = renderToStaticMarkup(<LogView lines={[]} names={names} />);
    expect(html).toContain("Todavía no hay nada en el registro.");
  });
});
