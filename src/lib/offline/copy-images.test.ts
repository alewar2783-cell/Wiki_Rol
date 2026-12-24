import { describe, expect, it } from "vitest";
import { pageImages, savedWeight, totalWeight } from "./copy-images";

describe("las imágenes de una copia", () => {
  it("primero las de la ficha de datos y después las del texto, también las de adentro", () => {
    const blocks = [
      { kind: "image" as const, asset: "b" },
      { kind: "toggle" as const, children: [{ kind: "image" as const, asset: "c" }] },
    ];
    expect(pageImages({ pictures: [{ asset: "a", text: "" }], blocks })).toEqual(["a", "b", "c"]);
    expect(pageImages({ blocks: [] })).toEqual([]);
  });

  it("una foto grande se calcula achicada, y una chica no pesa más que ahora", () => {
    expect(savedWeight({ bytes: 5_000_000, width: 4000, height: 2000 })).toBe(100_000);
    expect(savedWeight({ bytes: 3_000, width: 500, height: 500 })).toBe(3_000);
    expect(savedWeight({ bytes: 5_000_000, width: null, height: null })).toBe(200_000);
  });

  it("la que está en dos páginas se cuenta una vez", () => {
    const [a, b] = [
      { id: "a", bytes: 10 },
      { id: "b", bytes: 5 },
    ];
    expect(totalWeight([a, b, a])).toBe(15);
  });
});
