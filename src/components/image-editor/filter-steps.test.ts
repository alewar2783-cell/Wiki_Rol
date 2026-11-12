import { describe, expect, it } from "vitest";
import { stepValue } from "./filter-steps";

describe("stepValue (pixelado y posterizado: 0 = apagado, si no 2…máx; el 1 no existe)", () => {
  it("desde «Apagado» (0), la flecha hacia arriba (0 → 1) cae en 2", () => {
    expect(stepValue(0, 1)).toBe(2);
  });

  it("desde 2, la flecha hacia abajo (2 → 1) apaga (0)", () => {
    expect(stepValue(2, 1)).toBe(0);
  });

  it("un valor que ya es 0 o ≥ 2 pasa tal cual (ratón, Inicio, Fin, AvPág)", () => {
    expect(stepValue(0, 0)).toBe(0);
    expect(stepValue(7, 0)).toBe(0);
    expect(stepValue(0, 2)).toBe(2);
    expect(stepValue(0, 10)).toBe(10);
    expect(stepValue(5, 6)).toBe(6);
    expect(stepValue(6, 5)).toBe(5);
  });

  it("respeta los máximos (40 y 32) subiendo y bajando", () => {
    expect(stepValue(39, 40)).toBe(40);
    expect(stepValue(40, 39)).toBe(39);
    expect(stepValue(31, 32)).toBe(32);
    expect(stepValue(0, 32)).toBe(32);
  });

  it("bajando de a uno desde el máximo se llega a 0 sin pararse en 1", () => {
    let value = 40;
    const seen: number[] = [value];
    while (value > 0) {
      value = stepValue(value, value - 1);
      seen.push(value);
    }
    expect(seen).not.toContain(1);
    expect(seen.at(-1)).toBe(0);
    expect(seen.at(-2)).toBe(2);
  });

  it("subiendo de a uno desde 0 nunca aterriza en 1", () => {
    let value = 0;
    const seen: number[] = [];
    for (let i = 0; i < 5; i++) {
      value = stepValue(value, value + 1);
      seen.push(value);
    }
    expect(seen).toEqual([2, 3, 4, 5, 6]);
  });

  it("una posición intermedia entre 0 y 2 (arrastre que cae en 1) sigue la dirección", () => {
    expect(stepValue(0, 1)).toBe(2);
    expect(stepValue(30, 1)).toBe(0);
  });
});
