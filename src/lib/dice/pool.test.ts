import { describe, expect, it } from "vitest";
import { poolFormula, withModifier } from "./pool";

describe("poolFormula", () => {
  it("junta los dados y el modificador", () => {
    expect(poolFormula({ 20: 1 }, 0)).toBe("1d20");
    expect(poolFormula({ 20: 1, 6: 2 }, 3)).toBe("2d6 + 1d20 + 3");
    expect(poolFormula({ 8: 1, 6: 0 }, -2)).toBe("1d8 - 2");
  });
  it("sin dados no hay nada que tirar", () => {
    expect(poolFormula({}, 4)).toBe("");
  });
  it("el modificador también se suma a una fórmula escrita", () => {
    expect(withModifier("3d7 + 2", 0)).toBe("3d7 + 2");
    expect(withModifier("3d7 + 2", -1)).toBe("3d7 + 2 - 1");
    expect(withModifier("", 3)).toBe("");
  });
});
