import { describe, expect, it } from "vitest";
import { boundarySegments, flagRuns, symbolFlags } from "./fog-view";

describe("flagRuns", () => {
  it("junta las casillas marcadas contiguas de una fila en una sola tira", () => {
    // 4x2: fila 0 = X X . X ; fila 1 = . X X X
    const flags = [true, true, false, true, false, true, true, true];
    expect(flagRuns(flags, 4, 2)).toEqual([
      { col: 0, row: 0, len: 2 },
      { col: 3, row: 0, len: 1 },
      { col: 1, row: 1, len: 3 },
    ]);
  });

  it("una tira no pasa de una fila a la siguiente", () => {
    expect(flagRuns([false, false, true, true, false, false], 3, 2)).toEqual([
      { col: 2, row: 0, len: 1 },
      { col: 0, row: 1, len: 1 },
    ]);
  });

  it("sin nada marcado (o sin grilla) no hay tiras", () => {
    expect(flagRuns([false, false, false, false], 2, 2)).toEqual([]);
    expect(flagRuns([], 0, 0)).toEqual([]);
  });
});

describe("symbolFlags", () => {
  it("marca las casillas con ese símbolo; sin niebla no marca ninguna", () => {
    expect(symbolFlags("0120", "1")).toEqual([false, true, false, false]);
    expect(symbolFlags("0120", "2")).toEqual([false, false, true, false]);
    expect(symbolFlags(null, "1", 4)).toEqual([false, false, false, false]);
  });
});

describe("boundarySegments", () => {
  it("una casilla suelta lleva sus cuatro lados", () => {
    // 3x3 con solo el centro marcado
    const flags = [false, false, false, false, true, false, false, false, false];
    const segments = boundarySegments(flags, 3, 3);
    expect(segments).toHaveLength(4);
    expect(segments).toContainEqual([1, 1, 2, 1]); // arriba
    expect(segments).toContainEqual([1, 2, 2, 2]); // abajo
    expect(segments).toContainEqual([1, 1, 1, 2]); // izquierda
    expect(segments).toContainEqual([2, 1, 2, 2]); // derecha
  });

  it("entre dos casillas marcadas pegadas no hay borde", () => {
    const flags = [true, true];
    const segments = boundarySegments(flags, 2, 1);
    expect(segments).toHaveLength(6);
    expect(segments).not.toContainEqual([1, 0, 1, 1]);
  });

  it("el borde del piso también cuenta como borde", () => {
    const segments = boundarySegments([true], 1, 1);
    expect(segments).toHaveLength(4);
  });

  it("sin nada marcado no hay bordes", () => {
    expect(boundarySegments([false, false], 2, 1)).toEqual([]);
  });
});
