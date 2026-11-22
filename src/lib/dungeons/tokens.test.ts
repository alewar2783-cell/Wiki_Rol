import { describe, expect, it } from "vitest";
import { TOKEN_COLORS, clampToFloor, nextFreeCell, tokenColor, type Token } from "./tokens";

const token = (col: number, row: number, id = `${col}-${row}`): Token => ({
  id,
  participationId: null,
  label: id,
  floorId: "f1",
  col,
  row,
});

describe("tokenColor", () => {
  it("hay 8 colores, todos variables del tema y distintos", () => {
    expect(TOKEN_COLORS).toHaveLength(8);
    expect(new Set(TOKEN_COLORS).size).toBe(8);
    for (const color of TOKEN_COLORS) expect(color).toMatch(/^var\(--[a-z-]+\)$/);
  });
  it("es estable: el mismo orden da el mismo color", () => {
    expect(tokenColor(0)).toBe(tokenColor(0));
    expect(tokenColor(3)).toBe(TOKEN_COLORS[3]);
  });
  it("da la vuelta después del octavo", () => {
    expect(tokenColor(8)).toBe(tokenColor(0));
    expect(tokenColor(19)).toBe(tokenColor(3));
  });
  it("un índice negativo o raro no rompe", () => {
    expect(tokenColor(-1)).toBe(TOKEN_COLORS[7]);
    expect(tokenColor(Number.NaN)).toBe(TOKEN_COLORS[0]);
    expect(tokenColor(2.7)).toBe(TOKEN_COLORS[2]);
  });
});

describe("clampToFloor", () => {
  it("deja igual lo que ya está dentro", () => {
    expect(clampToFloor(2, 3, 6, 4)).toEqual({ col: 2, row: 3 });
  });
  it("lleva al borde lo que se pasa por cualquier lado", () => {
    expect(clampToFloor(-3, 2, 6, 4)).toEqual({ col: 0, row: 2 });
    expect(clampToFloor(9, 2, 6, 4)).toEqual({ col: 5, row: 2 });
    expect(clampToFloor(2, -1, 6, 4)).toEqual({ col: 2, row: 0 });
    expect(clampToFloor(2, 40, 6, 4)).toEqual({ col: 2, row: 3 });
  });
  it("redondea hacia abajo las fracciones", () => {
    expect(clampToFloor(2.9, 1.2, 6, 4)).toEqual({ col: 2, row: 1 });
  });
  it("usa la misma regla que paintCells para valores no finitos: NaN es 0, ±Infinity va al borde", () => {
    expect(clampToFloor(Number.NaN, Number.NaN, 6, 4)).toEqual({ col: 0, row: 0 });
    expect(clampToFloor(Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, 6, 4)).toEqual({
      col: 5,
      row: 3,
    });
    expect(clampToFloor(Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, 6, 4)).toEqual({
      col: 0,
      row: 0,
    });
  });
  it("un piso de una casilla siempre da (0,0)", () => {
    expect(clampToFloor(5, 5, 1, 1)).toEqual({ col: 0, row: 0 });
  });
});

describe("nextFreeCell", () => {
  const rooms = [
    { id: "a", x: 2, y: 1, w: 2, h: 2 },
    { id: "b", x: 5, y: 3, w: 3, h: 1 },
  ];

  it("sin sala del grupo, usa la primera sala (esquina de arriba a la izquierda)", () => {
    expect(nextFreeCell([], rooms, 10, 6)).toEqual({ col: 2, row: 1 });
  });

  it("con la sala del grupo, usa esa sala", () => {
    expect(nextFreeCell([], rooms, 10, 6, rooms[1])).toEqual({ col: 5, row: 3 });
  });

  it("sin salas ni grupo, usa la casilla (0,0)", () => {
    expect(nextFreeCell([], [], 10, 6)).toEqual({ col: 0, row: 0 });
  });

  it("no pisa otra ficha: sigue por la fila de la sala y luego baja", () => {
    expect(nextFreeCell([token(2, 1)], rooms, 10, 6)).toEqual({ col: 3, row: 1 });
    expect(nextFreeCell([token(2, 1), token(3, 1)], rooms, 10, 6)).toEqual({ col: 2, row: 2 });
  });

  it("si la sala se llena, sigue por el resto del piso", () => {
    const full = [token(2, 1), token(3, 1), token(2, 2), token(3, 2)];
    expect(nextFreeCell(full, rooms, 10, 6)).toEqual({ col: 0, row: 0 });
  });

  it("devuelve null si el piso entero está ocupado", () => {
    const all: Token[] = [];
    for (let row = 0; row < 2; row++) for (let col = 0; col < 2; col++) all.push(token(col, row));
    expect(nextFreeCell(all, [], 2, 2)).toBeNull();
  });

  it("una sala que se sale del piso se recorta", () => {
    const out = [{ id: "o", x: 8, y: 4, w: 5, h: 5 }];
    expect(nextFreeCell([], out, 10, 6)).toEqual({ col: 8, row: 4 });
    expect(nextFreeCell([token(8, 4), token(9, 4)], out, 10, 6)).toEqual({ col: 8, row: 5 });
  });

  it("una sala totalmente fuera del piso cae al (0,0)", () => {
    const out = [{ id: "o", x: 20, y: 20, w: 2, h: 2 }];
    expect(nextFreeCell([], out, 10, 6)).toEqual({ col: 0, row: 0 });
  });

  it("un piso sin casillas da null", () => {
    expect(nextFreeCell([], [], 0, 0)).toBeNull();
  });
});
