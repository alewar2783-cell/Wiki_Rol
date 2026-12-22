import { describe, expect, it } from "vitest";
import { groupPoints, type Pill, stackPills } from ".";

const pill = (id: string, x: number, size = 100, center = x): Pill => ({ id, x, center, size });
const rowsOf = (pills: Pill[], rows = 3) =>
  Object.fromEntries(stackPills(pills, rows).map((one) => [one.ids.join(), one.row]));

describe("stackPills", () => {
  it("las que no se pisan van todas en la fila de abajo", () => {
    expect(rowsOf([pill("b", 200), pill("a", 0), pill("c", 308)])).toEqual({ a: 0, b: 0, c: 0 });
  });

  it("la que se pisa sube, y la siguiente vuelve a la primera fila libre", () => {
    expect(rowsOf([pill("a", 0), pill("b", 50), pill("c", 108)])).toEqual({ a: 0, b: 1, c: 0 });
  });

  it("sin filas libres se suma a la de al lado", () => {
    const placed = stackPills([pill("a", 0), pill("b", 1), pill("c", 2), pill("d", 9)], 2);
    expect(placed).toHaveLength(2);
    expect(placed[1]).toEqual({
      ids: ["b", "c", "d"],
      row: 1,
      x: 1,
      center: 1,
      size: 100,
      to: 9,
    });
  });

  it("con filas de sobra ninguna se agrupa", () => {
    const pills = Array.from({ length: 9 }, (_, index) => pill(`m${index}`, 0));
    const placed = stackPills(pills, Infinity);
    expect(new Set(placed.map((one) => one.row)).size).toBe(9);
  });

  it("dos del mismo lugar salen siempre en el mismo orden", () => {
    expect(rowsOf([pill("b", 0), pill("a", 0)])).toEqual({ a: 0, b: 1 });
  });

  it("desplazar todo no cambia las filas", () => {
    const pills = Array.from({ length: 40 }, (_, index) => pill(`e${index}`, index * 36));
    const rows = (shift: number) =>
      stackPills(
        pills.map((one) => ({ ...one, x: one.x + shift, center: one.center + shift })),
        3,
      ).map((one) => one.row);
    for (const shift of [0.1, 33.333, -1234.567]) expect(rows(shift)).toEqual(rows(0));
  });

  it("ordena por dónde se dibuja, no por dónde cae el punto", () => {
    expect(rowsOf([pill("a", 5, 100, 60), pill("b", 40)])).toEqual({ b: 0, a: 1 });
  });
});

describe("groupPoints", () => {
  it("junta los que quedan a menos de `gap` del primero", () => {
    const points = [
      { id: "c", x: 12 },
      { id: "a", x: 0 },
      { id: "b", x: 5 },
      { id: "d", x: 12 },
    ];
    expect(groupPoints(points, 12)).toEqual([
      { ids: ["a", "b"], x: 0 },
      { ids: ["c", "d"], x: 12 },
    ]);
  });
});
