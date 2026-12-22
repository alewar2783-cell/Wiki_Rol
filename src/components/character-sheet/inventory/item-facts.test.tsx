import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { ItemFacts } from "./item-facts";

const text = (item: Parameters<typeof ItemFacts>[0]["item"]) =>
  renderToStaticMarkup(<ItemFacts item={item} graded={["Reliquia"]} />).replace(/<[^>]+>/g, "");

describe("ItemFacts", () => {
  test("los usos primero, después el tipo con su categoría y la rareza", () => {
    expect(text({ uses: 3, types: ["Reliquia"], grade: 3.5, rarity: "Raro" })).toBe(
      "3 usos · Reliquia 3,5 · Raro",
    );
    expect(text({ uses: 1, types: [], grade: null, rarity: null })).toBe("1 uso");
    expect(text({ uses: 0, types: [], grade: null, rarity: null })).toBe("0 usos");
  });

  test("sin datos no ocupa lugar", () => {
    expect(text({ uses: null, types: [], grade: null, rarity: null })).toBe("");
  });
});
