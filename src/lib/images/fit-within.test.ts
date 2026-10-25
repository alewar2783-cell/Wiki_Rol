import { describe, expect, it } from "vitest";
import { fitWithin } from "./fit-within";

describe("fitWithin", () => {
  it("reduce una foto horizontal al máximo por el lado largo", () => {
    expect(fitWithin({ width: 4000, height: 3000 }, 512)).toEqual({ width: 512, height: 384 });
  });

  it("reduce una foto vertical al máximo por el lado largo", () => {
    expect(fitWithin({ width: 1080, height: 1920 }, 512)).toEqual({ width: 288, height: 512 });
  });

  it("no agranda una imagen que ya es chica", () => {
    expect(fitWithin({ width: 200, height: 100 }, 512)).toEqual({ width: 200, height: 100 });
  });

  it("nunca devuelve 0 píxeles en imágenes muy alargadas", () => {
    expect(fitWithin({ width: 10000, height: 1 }, 512)).toEqual({ width: 512, height: 1 });
  });

  it("rechaza medidas inválidas", () => {
    expect(() => fitWithin({ width: 0, height: 10 }, 512)).toThrow(RangeError);
  });
});
