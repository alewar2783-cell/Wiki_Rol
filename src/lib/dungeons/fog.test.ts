import { describe, expect, it } from "vitest";
import { clearFog, emptyFog, isCellVisible, isValidFog, paintCells, visibleGrid } from "./fog";
import type { RoomState } from "./play-types";

/** Texto de una grilla a partir de filas legibles («.»=0, «+»=1, «-»=2). */
const fog = (...lines: string[]): string =>
  lines.join("").replace(/\./g, "0").replace(/\+/g, "1").replace(/-/g, "2");

/** Lo contrario: el texto en filas legibles, para que los fallos se lean. */
const show = (cells: string, cols: number): string[] => {
  const out: string[] = [];
  for (let i = 0; i < cells.length; i += cols) {
    out.push(
      cells
        .slice(i, i + cols)
        .replace(/0/g, ".")
        .replace(/1/g, "+")
        .replace(/2/g, "-"),
    );
  }
  return out;
};

describe("emptyFog (medidas dudosas)", () => {
  it("medidas negativas, no enteras o no finitas dan cadena vacía", () => {
    expect(emptyFog(-2, 3)).toBe("");
    expect(emptyFog(2, -3)).toBe("");
    expect(emptyFog(1.5, 2)).toBe("");
    expect(emptyFog(2, 0.5)).toBe("");
    expect(emptyFog(Number.NaN, 2)).toBe("");
    expect(emptyFog(2, Number.POSITIVE_INFINITY)).toBe("");
    expect(clearFog(-1, -1)).toBe("");
  });
});

describe("emptyFog", () => {
  it("es una cadena de ceros de cols*rows", () => {
    expect(emptyFog(4, 3)).toBe("000000000000");
  });
  it("una grilla vacía da cadena vacía", () => {
    expect(emptyFog(0, 5)).toBe("");
  });
});

describe("isValidFog", () => {
  it("acepta el largo exacto con 0, 1 y 2", () => {
    expect(isValidFog("012012", 3, 2)).toBe(true);
    expect(isValidFog(emptyFog(60, 60), 60, 60)).toBe(true);
  });
  it("rechaza largo distinto, símbolos raros y no-cadenas", () => {
    expect(isValidFog("01201", 3, 2)).toBe(false);
    expect(isValidFog("0120120", 3, 2)).toBe(false);
    expect(isValidFog("01201x", 3, 2)).toBe(false);
    expect(isValidFog("012013", 3, 2)).toBe(false);
    expect(isValidFog(null, 3, 2)).toBe(false);
    expect(isValidFog(12, 3, 2)).toBe(false);
  });
  it("rechaza medidas que no son enteros positivos", () => {
    expect(isValidFog("", 0, 0)).toBe(false);
    expect(isValidFog("00", 1.5, 1)).toBe(false);
    expect(isValidFog("00", -1, -2)).toBe(false);
  });
});

describe("clearFog", () => {
  it("devuelve todo sin pincelar", () => {
    expect(clearFog(3, 2)).toBe("000000");
  });
});

describe("paintCells: pincel", () => {
  const cols = 5;
  const rows = 4;
  const base = emptyFog(cols, rows);
  const stamp = (
    at: { col: number; row: number },
    size: 1 | 2 | 3,
    mode: "show" | "hide" = "show",
  ) => show(paintCells(base, cols, rows, { shape: "brush", mode, from: at, to: at, size }), cols);

  it("tamaño 1 pinta una sola casilla (mostrar = 1)", () => {
    expect(stamp({ col: 2, row: 1 }, 1)).toEqual([".....", "..+..", ".....", "....."]);
  });

  it("tapar pinta 2", () => {
    expect(stamp({ col: 0, row: 0 }, 1, "hide")[0]).toBe("-....");
  });

  it("tamaño 2 pinta 2×2 con la casilla apuntada arriba a la izquierda", () => {
    expect(stamp({ col: 1, row: 1 }, 2)).toEqual([".....", ".++..", ".++..", "....."]);
  });

  it("tamaño 3 pinta 3×3 centrado en la casilla apuntada", () => {
    expect(stamp({ col: 2, row: 1 }, 3)).toEqual([".+++.", ".+++.", ".+++.", "....."]);
  });

  it("se recorta a los bordes sin envolver a la fila de al lado", () => {
    expect(stamp({ col: 0, row: 0 }, 3)).toEqual(["++...", "++...", ".....", "....."]);
    expect(stamp({ col: 4, row: 3 }, 3)).toEqual([".....", ".....", "...++", "...++"]);
    expect(stamp({ col: 4, row: 0 }, 2)).toEqual(["....+", "....+", ".....", "....."]);
  });

  it("un trazo une el punto de partida con el de llegada (sin huecos)", () => {
    const next = paintCells(base, cols, rows, {
      shape: "brush",
      mode: "show",
      from: { col: 0, row: 0 },
      to: { col: 4, row: 0 },
      size: 1,
    });
    expect(show(next, cols)[0]).toBe("+++++");
  });

  it("un trazo en diagonal pinta una casilla por paso", () => {
    const next = paintCells(base, cols, rows, {
      shape: "brush",
      mode: "show",
      from: { col: 0, row: 0 },
      to: { col: 3, row: 3 },
      size: 1,
    });
    expect(show(next, cols)).toEqual(["+....", ".+...", "..+..", "...+."]);
  });

  it("un trazo de tamaño 1 pinta lo mismo en cualquier sentido", () => {
    const args = { shape: "brush", mode: "show", size: 1 } as const;
    const a = paintCells(base, cols, rows, {
      ...args,
      from: { col: 0, row: 3 },
      to: { col: 4, row: 1 },
    });
    const b = paintCells(base, cols, rows, {
      ...args,
      from: { col: 4, row: 1 },
      to: { col: 0, row: 3 },
    });
    expect(a).toBe(b);
    expect(a[3 * cols + 0]).toBe("1");
    expect(a[1 * cols + 4]).toBe("1");
  });

  it("un trazo con pincel grueso cubre todo el recorrido", () => {
    const next = paintCells(base, cols, rows, {
      shape: "brush",
      mode: "show",
      from: { col: 1, row: 1 },
      to: { col: 3, row: 1 },
      size: 3,
    });
    expect(show(next, cols)).toEqual(["+++++", "+++++", "+++++", "....."]);
  });

  it("un punto fuera de la grilla se lleva al borde (el puntero salió del piso)", () => {
    const next = paintCells(base, cols, rows, {
      shape: "brush",
      mode: "show",
      from: { col: 3, row: 1 },
      to: { col: 99, row: 1 },
      size: 1,
    });
    expect(show(next, cols)[1]).toBe("...++");
    const negative = paintCells(base, cols, rows, {
      shape: "brush",
      mode: "show",
      from: { col: 1, row: 1 },
      to: { col: -7, row: -7 },
      size: 1,
    });
    expect(show(negative, cols)[0]).toBe("+....");
  });

  it("pintar mostrar sobre tapadas (y al revés) pisa el valor", () => {
    const start = fog("-----", "-----", "-----", "-----");
    const at = { col: 1, row: 1 };
    const shown = paintCells(start, cols, rows, {
      shape: "brush",
      mode: "show",
      from: at,
      to: at,
      size: 1,
    });
    expect(show(shown, cols)[1]).toBe("-+---");
    const back = paintCells(shown, cols, rows, {
      shape: "brush",
      mode: "hide",
      from: at,
      to: at,
      size: 1,
    });
    expect(back).toBe(start);
  });

  it("no modifica el texto recibido y devuelve otro válido", () => {
    const before = emptyFog(cols, rows);
    const next = paintCells(before, cols, rows, {
      shape: "brush",
      mode: "show",
      from: { col: 1, row: 1 },
      to: { col: 2, row: 2 },
      size: 2,
    });
    expect(before).toBe(emptyFog(cols, rows));
    expect(next).not.toBe(before);
    expect(isValidFog(next, cols, rows)).toBe(true);
  });
});

describe("paintCells: rectángulo", () => {
  const cols = 5;
  const rows = 4;
  const base = emptyFog(cols, rows);
  const rect = (from: { col: number; row: number }, to: { col: number; row: number }) =>
    show(paintCells(base, cols, rows, { shape: "rect", mode: "show", from, to, size: 1 }), cols);

  it("pinta el rectángulo entre dos esquinas, ambas incluidas", () => {
    expect(rect({ col: 1, row: 1 }, { col: 3, row: 2 })).toEqual([
      ".....",
      ".+++.",
      ".+++.",
      ".....",
    ]);
  });

  it("sirve en cualquier dirección de arrastre", () => {
    const expected = rect({ col: 1, row: 1 }, { col: 3, row: 2 });
    expect(rect({ col: 3, row: 2 }, { col: 1, row: 1 })).toEqual(expected);
    expect(rect({ col: 3, row: 1 }, { col: 1, row: 2 })).toEqual(expected);
    expect(rect({ col: 1, row: 2 }, { col: 3, row: 1 })).toEqual(expected);
  });

  it("con las dos esquinas iguales pinta una casilla", () => {
    expect(rect({ col: 4, row: 3 }, { col: 4, row: 3 })).toEqual([
      ".....",
      ".....",
      ".....",
      "....+",
    ]);
  });

  it("ignora el tamaño del pincel", () => {
    const next = paintCells(base, cols, rows, {
      shape: "rect",
      mode: "hide",
      from: { col: 0, row: 0 },
      to: { col: 1, row: 1 },
      size: 3,
    });
    expect(show(next, cols)).toEqual(["--...", "--...", ".....", "....."]);
  });

  it("se recorta a los bordes", () => {
    expect(rect({ col: 3, row: 2 }, { col: 9, row: 9 })).toEqual([
      ".....",
      ".....",
      "...++",
      "...++",
    ]);
  });
});

describe("paintCells: coordenadas no finitas", () => {
  // Regla: NaN cuenta como la casilla 0; ±Infinity se lleva al borde más cercano. Nunca se cuelga.
  const cols = 5;
  const rows = 3;
  const base = emptyFog(cols, rows);
  const run = (
    shape: "brush" | "rect",
    from: { col: number; row: number },
    to: { col: number; row: number },
  ) => show(paintCells(base, cols, rows, { shape, mode: "show", from, to, size: 1 }), cols);

  it("NaN en cualquier coordenada del pincel termina y cuenta como 0", () => {
    expect(run("brush", { col: Number.NaN, row: 0 }, { col: 1, row: 1 })).toEqual([
      "+....",
      ".+...",
      ".....",
    ]);
    expect(run("brush", { col: 0, row: Number.NaN }, { col: 2, row: 0 })).toEqual([
      "+++..",
      ".....",
      ".....",
    ]);
    expect(run("brush", { col: 0, row: 0 }, { col: Number.NaN, row: Number.NaN })).toEqual([
      "+....",
      ".....",
      ".....",
    ]);
  });

  it("NaN en el rectángulo cuenta como 0", () => {
    expect(run("rect", { col: Number.NaN, row: Number.NaN }, { col: 1, row: 1 })).toEqual([
      "++...",
      "++...",
      ".....",
    ]);
  });

  it("±Infinity se lleva al borde más cercano", () => {
    expect(run("brush", { col: 2, row: 1 }, { col: Number.POSITIVE_INFINITY, row: 1 })).toEqual([
      ".....",
      "..+++",
      ".....",
    ]);
    expect(run("brush", { col: 2, row: 1 }, { col: Number.NEGATIVE_INFINITY, row: 1 })).toEqual([
      ".....",
      "+++..",
      ".....",
    ]);
    expect(
      run(
        "rect",
        { col: 3, row: 1 },
        {
          col: Number.POSITIVE_INFINITY,
          row: Number.POSITIVE_INFINITY,
        },
      ),
    ).toEqual([".....", "...++", "...++"]);
  });
});

describe("paintCells: entradas dudosas", () => {
  it("si el texto no es válido para la grilla, parte de una niebla vacía", () => {
    const next = paintCells("xx", 3, 2, {
      shape: "brush",
      mode: "show",
      from: { col: 0, row: 0 },
      to: { col: 0, row: 0 },
      size: 1,
    });
    expect(next).toBe("100000");
  });
});

// ---------------------------------------------------------------------------------------------
// visibleGrid: la ÚNICA definición de «casilla visible» para los jugadores
// ---------------------------------------------------------------------------------------------

describe("visibleGrid / isCellVisible", () => {
  // Piso de 6×4. Sala A: 2×2 en (0,0). Pasillo B: 1×4 en x=3. Sala C: 2×2 en (4,2).
  const cols = 6;
  const rows = 4;
  const rooms = [
    { id: "a", x: 0, y: 0, w: 2, h: 2 },
    { id: "b", x: 3, y: 0, w: 1, h: 4 },
    { id: "c", x: 4, y: 2, w: 2, h: 2 },
  ];
  const states = (...revealed: string[]): Record<string, RoomState> =>
    Object.fromEntries(revealed.map((id) => [id, { revealed: true, visited: false }]));
  const draw = (grid: boolean[]): string[] => {
    const out: string[] = [];
    for (let r = 0; r < rows; r++) {
      out.push(
        grid
          .slice(r * cols, (r + 1) * cols)
          .map((v) => (v ? "#" : "."))
          .join(""),
      );
    }
    return out;
  };

  it("sin niebla (null) y sin salas reveladas: nada visible", () => {
    expect(draw(visibleGrid(null, rooms, {}, cols, rows))).toEqual([
      "......",
      "......",
      "......",
      "......",
    ]);
  });

  it("sin niebla (null): solo se ven las salas reveladas", () => {
    expect(draw(visibleGrid(null, rooms, states("a"), cols, rows))).toEqual([
      "##....",
      "##....",
      "......",
      "......",
    ]);
  });

  it("niebla toda en 0 equivale a niebla null", () => {
    const all0 = emptyFog(cols, rows);
    expect(visibleGrid(all0, rooms, states("a", "c"), cols, rows)).toEqual(
      visibleGrid(null, rooms, states("a", "c"), cols, rows),
    );
  });

  it("sala revelada sin pincel: se ve entera", () => {
    expect(draw(visibleGrid(emptyFog(cols, rows), rooms, states("c"), cols, rows))).toEqual([
      "......",
      "......",
      "....##",
      "....##",
    ]);
  });

  it("sala revelada con casillas tapadas (2): esas casillas dejan de verse", () => {
    const cells = fog("......", "......", "....-.", "......");
    expect(draw(visibleGrid(cells, rooms, states("c"), cols, rows))).toEqual([
      "......",
      "......",
      ".....#",
      "....##",
    ]);
  });

  it("sala oculta con casillas mostradas (1): solo se ven esas casillas", () => {
    const cells = fog("......", "......", "....+.", ".....+");
    expect(draw(visibleGrid(cells, rooms, {}, cols, rows))).toEqual([
      "......",
      "......",
      "....#.",
      ".....#",
    ]);
  });

  it("casillas mostradas fuera de toda sala se ven", () => {
    const cells = fog("..+...", "......", "......", "......");
    expect(draw(visibleGrid(cells, rooms, {}, cols, rows))[0]).toBe("..#...");
  });

  it("casillas tapadas fuera de toda sala no cambian nada (ya no se veían)", () => {
    const cells = fog("..-...", "......", "......", "......");
    expect(draw(visibleGrid(cells, rooms, states("a"), cols, rows))).toEqual([
      "##....",
      "##....",
      "......",
      "......",
    ]);
  });

  it("un pasillo que es una sala se revela como cualquier sala", () => {
    expect(draw(visibleGrid(null, rooms, states("b"), cols, rows))).toEqual([
      "...#..",
      "...#..",
      "...#..",
      "...#..",
    ]);
  });

  it("mostrada y tapada conviven en la misma sala revelada", () => {
    const cells = fog("-+....", "......", "......", "......");
    expect(draw(visibleGrid(cells, rooms, states("a"), cols, rows))).toEqual([
      ".#....",
      "##....",
      "......",
      "......",
    ]);
  });

  it("una sala visitada pero no revelada no se ve", () => {
    const state: Record<string, RoomState> = { a: { revealed: false, visited: true } };
    expect(visibleGrid(null, rooms, state, cols, rows).some(Boolean)).toBe(false);
    expect(visibleGrid(emptyFog(cols, rows), rooms, state, cols, rows).some(Boolean)).toBe(false);
  });

  it("una sala que se sale del piso se recorta a los bordes", () => {
    const wide = [{ id: "w", x: 4, y: 3, w: 5, h: 5 }];
    const grid = visibleGrid(null, wide, states("w"), cols, rows);
    expect(grid).toHaveLength(cols * rows);
    expect(draw(grid)).toEqual(["......", "......", "......", "....##"]);
  });

  it("una sala con coordenadas negativas se recorta por arriba y por la izquierda", () => {
    const off = [{ id: "n", x: -1, y: -1, w: 3, h: 3 }];
    expect(draw(visibleGrid(null, off, states("n"), cols, rows))).toEqual([
      "##....",
      "##....",
      "......",
      "......",
    ]);
  });

  it("un texto de niebla de largo equivocado se ignora (como si no hubiera niebla)", () => {
    expect(visibleGrid("1", rooms, states("a"), cols, rows)).toEqual(
      visibleGrid(null, rooms, states("a"), cols, rows),
    );
  });

  it("el piso entero mostrado se ve aunque no haya salas", () => {
    expect(visibleGrid("1".repeat(cols * rows), [], {}, cols, rows).every(Boolean)).toBe(true);
  });

  it("el piso entero tapado no se ve aunque todas las salas estén reveladas", () => {
    const all = states("a", "b", "c");
    expect(visibleGrid("2".repeat(cols * rows), rooms, all, cols, rows).some(Boolean)).toBe(false);
  });

  it("el largo del resultado es cols*rows", () => {
    expect(visibleGrid(null, rooms, states("a"), cols, rows)).toHaveLength(cols * rows);
    expect(visibleGrid(null, [], {}, 0, 0)).toEqual([]);
  });

  it("isCellVisible coincide con visibleGrid en todas las casillas", () => {
    const cells = fog("-+....", "..+...", "...-+.", "+....-");
    const all = states("a", "b");
    const grid = visibleGrid(cells, rooms, all, cols, rows);
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        expect(isCellVisible(cells, rooms, all, cols, rows, col, row)).toBe(grid[row * cols + col]);
      }
    }
  });

  it("isCellVisible: fuera del piso nunca es visible", () => {
    const cells = "1".repeat(cols * rows);
    expect(isCellVisible(cells, rooms, {}, cols, rows, -1, 0)).toBe(false);
    expect(isCellVisible(cells, rooms, {}, cols, rows, 0, rows)).toBe(false);
    expect(isCellVisible(cells, rooms, {}, cols, rows, cols, 0)).toBe(false);
  });

  it("isCellVisible con niebla null", () => {
    expect(isCellVisible(null, rooms, states("a"), cols, rows, 1, 1)).toBe(true);
    expect(isCellVisible(null, rooms, states("a"), cols, rows, 3, 1)).toBe(false);
  });
});
