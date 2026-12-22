import { describe, expect, it } from "vitest";
import { visiblePlan } from "./plan";

describe("visiblePlan", () => {
  it("dibuja solo las casillas visibles, en rectángulos", () => {
    const plan = visiblePlan({ cols: 4, rows: 2, visible: "01100001" });
    expect(plan.shapes).toEqual([
      { x: 1, y: 0, w: 2, h: 1, state: "solid" },
      { x: 3, y: 1, w: 1, h: 1, state: "solid" },
    ]);
  });

  it("junta las filas iguales que se tocan", () => {
    const plan = visiblePlan({ cols: 3, rows: 4, visible: "110110000110" });
    expect(plan.shapes.map(({ y, h }) => [y, h])).toEqual([
      [0, 2],
      [3, 1],
    ]);
  });

  it("sin nada visible no dibuja nada", () => {
    expect(visiblePlan({ cols: 2, rows: 2, visible: "0000" }).shapes).toEqual([]);
  });
});
