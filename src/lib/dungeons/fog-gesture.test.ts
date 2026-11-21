import { describe, expect, it } from "vitest";
import { gestureRect, moveGesture, startGesture, type PaintOptions } from "./fog-gesture";

const brush: PaintOptions = { shape: "brush", mode: "show", size: 1 };
const rect: PaintOptions = { shape: "rect", mode: "hide", size: 1 };
const EMPTY = "0".repeat(16); // 4x4

const grid = (text: string) => text.match(/.{4}/g)?.join("|");

describe("startGesture", () => {
  it("pinta la casilla donde se apoya el puntero", () => {
    const g = startGesture(EMPTY, 7, { col: 1, row: 2 }, brush, 4, 4);
    expect(g.pointerId).toBe(7);
    expect(grid(g.draft)).toBe("0000|0000|0100|0000");
    expect(g.base).toBe(EMPTY);
  });

  it("un punto fuera del piso se lleva al borde", () => {
    const g = startGesture(EMPTY, 1, { col: 9, row: -3 }, brush, 4, 4);
    expect(grid(g.draft)).toBe("0001|0000|0000|0000");
  });
});

describe("moveGesture con el pincel", () => {
  it("une la casilla anterior con la nueva (un arrastre rápido no deja huecos)", () => {
    const g = startGesture(EMPTY, 1, { col: 0, row: 0 }, brush, 4, 4);
    const moved = moveGesture(g, { col: 3, row: 0 }, 4, 4);
    expect(grid(moved.draft)).toBe("1111|0000|0000|0000");
  });

  it("acumula los pasos sobre lo ya pintado del trazo", () => {
    let g = startGesture(EMPTY, 1, { col: 0, row: 0 }, brush, 4, 4);
    g = moveGesture(g, { col: 1, row: 0 }, 4, 4);
    g = moveGesture(g, { col: 1, row: 2 }, 4, 4);
    expect(grid(g.draft)).toBe("1100|0100|0100|0000");
  });

  it("moverse dentro de la misma casilla no cambia nada (ni crea otro objeto)", () => {
    const g = startGesture(EMPTY, 1, { col: 1, row: 1 }, brush, 4, 4);
    expect(moveGesture(g, { col: 1, row: 1 }, 4, 4)).toBe(g);
  });

  it("respeta el tamaño del pincel", () => {
    const g = startGesture(EMPTY, 1, { col: 1, row: 1 }, { ...brush, size: 3 }, 4, 4);
    expect(grid(g.draft)).toBe("1110|1110|1110|0000");
  });

  it("un trazo de «Tapar» pisa lo mostrado", () => {
    const shown = "1111" + "0".repeat(12);
    const g = startGesture(shown, 1, { col: 0, row: 0 }, { ...brush, mode: "hide" }, 4, 4);
    expect(grid(g.draft)).toBe("2111|0000|0000|0000");
  });
});

describe("rectángulo", () => {
  it("se recalcula entre la esquina de salida y la casilla actual, en cualquier dirección", () => {
    let g = startGesture(EMPTY, 1, { col: 2, row: 2 }, rect, 4, 4);
    expect(grid(g.draft)).toBe("0000|0000|0020|0000");
    g = moveGesture(g, { col: 0, row: 1 }, 4, 4);
    expect(grid(g.draft)).toBe("0000|2220|2220|0000");
    // al volver hacia atrás el rectángulo se achica (no deja restos)
    g = moveGesture(g, { col: 2, row: 2 }, 4, 4);
    expect(grid(g.draft)).toBe("0000|0000|0020|0000");
  });

  it("gestureRect devuelve el rectángulo de la vista previa en casillas; el pincel no tiene", () => {
    let g = startGesture(EMPTY, 1, { col: 3, row: 3 }, rect, 4, 4);
    g = moveGesture(g, { col: 1, row: 2 }, 4, 4);
    expect(gestureRect(g)).toEqual({ x: 1, y: 2, w: 3, h: 2 });
    expect(gestureRect(startGesture(EMPTY, 1, { col: 0, row: 0 }, brush, 4, 4))).toBeNull();
  });
});
