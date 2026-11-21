import { describe, expect, test } from "vitest";
import { DEFAULT_CELL, MAX_CELL, MIN_CELL } from "@/components/dungeons/zoom-bar";
import {
  FULLSCREEN_MAX_CELL,
  fitCell,
  gridPixels,
  isCellVisible,
  tokenCell,
  tokenPlacements,
} from "./player-view";
import type { PlayerToken } from "./player-types";

describe("fitCell", () => {
  test("elige el lado entero más grande con el que el piso cabe en ancho y en alto", () => {
    // 20 × 10 casillas en 600 × 300: 30 por casilla en los dos ejes
    expect(fitCell(600, 300, 20, 10)).toBe(30);
    // limita el ancho (400 / 20 = 20) aunque el alto daría 30
    expect(fitCell(400, 300, 20, 10)).toBe(20);
    // limita el alto (150 / 10 = 15 → sube al mínimo)
    expect(fitCell(600, 150, 20, 10)).toBe(MIN_CELL);
  });

  test("redondea hacia abajo: nunca se pasa del contenedor", () => {
    expect(fitCell(599, 1000, 20, 5)).toBe(29);
  });

  test("respeta los topes del zoom del editor", () => {
    expect(fitCell(5000, 5000, 4, 4)).toBe(MAX_CELL);
    expect(fitCell(10, 10, 40, 40)).toBe(MIN_CELL);
  });

  test("en pantalla completa admite casillas más grandes", () => {
    expect(fitCell(1920, 1080, 20, 10, { max: FULLSCREEN_MAX_CELL })).toBe(96);
    expect(fitCell(1920, 1080, 30, 20, { max: FULLSCREEN_MAX_CELL })).toBe(54);
  });

  test("un `max` menor que el mínimo no rompe el rango", () => {
    expect(fitCell(1000, 1000, 5, 5, { min: 20, max: 10 })).toBe(20);
  });

  test.each([
    [0, 300, 20, 10],
    [600, 0, 20, 10],
    [-5, 300, 20, 10],
    [Number.NaN, 300, 20, 10],
    [Infinity, 300, 20, 10],
    [600, 300, 0, 10],
    [600, 300, 20, 0],
  ])("con medidas que no sirven (%j, %j, %j, %j) da el tamaño por defecto", (w, h, c, r) => {
    expect(fitCell(w, h, c, r)).toBe(DEFAULT_CELL);
  });
});

describe("gridPixels", () => {
  test("multiplica por el lado de casilla", () => {
    expect(gridPixels(6, 4, 28)).toEqual({ w: 168, h: 112 });
  });
});

describe("isCellVisible", () => {
  // 3 × 2: fila 0 = «110», fila 1 = «100»
  const visible = "110100";
  test("lee el símbolo de la casilla (fila mayor primero)", () => {
    expect(isCellVisible(visible, 3, 0, 0)).toBe(true);
    expect(isCellVisible(visible, 3, 1, 0)).toBe(true);
    expect(isCellVisible(visible, 3, 2, 0)).toBe(false);
    expect(isCellVisible(visible, 3, 0, 1)).toBe(true);
    expect(isCellVisible(visible, 3, 1, 1)).toBe(false);
  });
  test("fuera del piso no se ve (y no se salta a la fila de al lado)", () => {
    expect(isCellVisible(visible, 3, 3, 0)).toBe(false);
    expect(isCellVisible(visible, 3, -1, 0)).toBe(false);
    expect(isCellVisible(visible, 3, 0, 2)).toBe(false);
    expect(isCellVisible(visible, 3, 0.5, 0)).toBe(false);
  });
});

const token = (id: string, col: number, row: number): PlayerToken => ({
  id,
  label: id,
  col,
  row,
  colorIndex: 0,
});

describe("tokenCell", () => {
  test("da la esquina y el centro de la casilla", () => {
    expect(tokenCell({ col: 2, row: 3 }, 20)).toEqual({ x: 40, y: 60, cx: 50, cy: 70 });
  });
});

describe("tokenPlacements", () => {
  test("una ficha sola queda en el centro de su casilla", () => {
    const [placement] = tokenPlacements([token("a", 1, 1)], 20);
    expect(placement).toMatchObject({ x: 20, y: 20, cx: 30, cy: 30 });
  });

  test("dos fichas en la misma casilla se corren: la primera (por id) queda en el centro", () => {
    const placements = tokenPlacements([token("b", 0, 0), token("a", 0, 0)], 20);
    expect(placements.map((p) => p.token.id)).toEqual(["a", "b"]);
    expect(placements[0]).toMatchObject({ cx: 10, cy: 10 });
    expect(placements[1]?.cx).not.toBe(10);
    // sigue dentro de su casilla
    expect(placements[1]?.cx).toBeGreaterThan(0);
    expect(placements[1]?.cx).toBeLessThan(20);
  });

  test("el orden no depende del orden de entrada", () => {
    const one = tokenPlacements([token("b", 0, 0), token("a", 0, 0)], 20);
    const two = tokenPlacements([token("a", 0, 0), token("b", 0, 0)], 20);
    expect(one).toEqual(two);
  });

  test("sin fichas, nada", () => {
    expect(tokenPlacements([], 20)).toEqual([]);
  });
});
