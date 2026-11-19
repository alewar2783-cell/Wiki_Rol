import { describe, expect, it } from "vitest";
import { chance, createRng, roundHalfUp } from "./rng";

describe("createRng", () => {
  it("misma semilla, misma secuencia; distinta semilla, distinta", () => {
    const a = createRng(5);
    const b = createRng(5);
    const seqA = [a(), a(), a()];
    expect(seqA).toEqual([b(), b(), b()]);
    const c = createRng(6);
    expect([c(), c(), c()]).not.toEqual(seqA);
  });

  it("devuelve valores en [0, 1)", () => {
    const rng = createRng(123);
    for (let i = 0; i < 1000; i++) {
      const v = rng();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe("roundHalfUp", () => {
  it("el 0,5 sube", () => {
    expect(roundHalfUp(8.5)).toBe(9);
    expect(roundHalfUp(3.33)).toBe(3);
    expect(roundHalfUp(2.25)).toBe(2);
    expect(roundHalfUp(0)).toBe(0);
  });
});

describe("chance", () => {
  it("compara el azar con la probabilidad", () => {
    expect(chance(0.5, () => 0.49)).toBe(true);
    expect(chance(0.5, () => 0.5)).toBe(false);
    expect(chance(0, () => 0)).toBe(false);
    expect(chance(1, () => 0.999)).toBe(true);
  });
});
