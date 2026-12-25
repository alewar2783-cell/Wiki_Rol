import { describe, expect, it } from "vitest";
import { pickSortTarget } from "./sort-target";

const box = (id: string, left: number, top: number, width = 100, height = 50) => ({
  id,
  left,
  top,
  right: left + width,
  bottom: top + height,
});

describe("dónde cae lo que se arrastra", () => {
  const list = [box("a", 0, 0), box("b", 0, 60), box("c", 0, 120)];
  const grid = [box("a", 0, 0), box("b", 110, 0), box("c", 0, 60), box("d", 110, 60)];

  it("en una lista, arriba o abajo del vecino", () => {
    expect(pickSortTarget(list, "a", 50, 125)).toEqual({ id: "c", side: "before", axis: "y" });
    expect(pickSortTarget(list, "a", 50, 165)).toEqual({ id: "c", side: "after", axis: "y" });
  });

  it("en una grilla, a la izquierda o a la derecha", () => {
    expect(pickSortTarget(grid, "a", 120, 70)).toEqual({ id: "d", side: "before", axis: "x" });
    expect(pickSortTarget(grid, "a", 200, 70)).toEqual({ id: "d", side: "after", axis: "x" });
  });

  it("al lado de la que se arrastra también hay columnas", () => {
    expect(pickSortTarget(grid.slice(0, 2), "a", 200, 5)).toEqual({
      id: "b",
      side: "after",
      axis: "x",
    });
  });

  it("una fila entera de una grilla se parte arriba y abajo", () => {
    const rows = [...grid, box("ancha", 0, 120, 210)];
    expect(pickSortTarget(rows, "a", 200, 125)).toEqual({ id: "ancha", side: "before", axis: "y" });
  });

  it("sobre sí misma o muy lejos no hace nada", () => {
    expect(pickSortTarget(list, "a", 50, 20)).toBeNull();
    expect(pickSortTarget(list, "a", 50, 900)).toBeNull();
  });
});
