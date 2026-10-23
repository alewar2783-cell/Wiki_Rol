import { describe, expect, it } from "vitest";
import { rollDie } from "./roll-die";

describe("rollDie", () => {
  it("devuelve 1 cuando el azar da el mínimo", () => {
    expect(rollDie(20, () => 0)).toBe(1);
  });

  it("devuelve el máximo cuando el azar da casi 1", () => {
    expect(rollDie(20, () => 0.9999)).toBe(20);
  });

  it("acepta dados raros como el d14", () => {
    expect(rollDie(14, () => 0.5)).toBe(8);
  });

  it("siempre queda entre 1 y el número de caras", () => {
    for (let i = 0; i < 1000; i++) {
      const value = rollDie(6);
      expect(value).toBeGreaterThanOrEqual(1);
      expect(value).toBeLessThanOrEqual(6);
    }
  });

  it.each([1, 0, -4, 1001, 2.5, Number.NaN])("rechaza un dado de %s caras", (sides) => {
    expect(() => rollDie(sides)).toThrow(RangeError);
  });
});
