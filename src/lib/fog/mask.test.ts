import { describe, expect, it } from "vitest";
import {
  MAX_FOG_CELLS,
  applyCircle,
  applyEllipse,
  applyRect,
  cloneMask,
  createMask,
  fillMask,
  gridFor,
  isRevealedAt,
  packMask,
  packedLength,
  pinsVisible,
  toRgba,
  unpackMask,
  type FogGrid,
  type FogMask,
} from "./mask";

/** Celdas reveladas como lista de "col,fila" ordenada por filas, para comparar fácil. */
function revealedCells(mask: FogMask): string[] {
  const out: string[] = [];
  for (let r = 0; r < mask.rows; r++) {
    for (let c = 0; c < mask.cols; c++) {
      const i = r * mask.cols + c;
      if (((mask.bits[i >> 3] ?? 0) >> (i & 7)) & 1) out.push(`${c},${r}`);
    }
  }
  return out;
}

/** Grilla de prueba con celdas de 10 px: 10 columnas × 8 filas (mapa de 100 × 80). */
const GRID: FogGrid = { cols: 10, rows: 8, cell: 10 };

describe("gridFor", () => {
  it("el lado mayor tiene como máximo 512 celdas y cell = ceil(lado mayor / 512)", () => {
    expect(MAX_FOG_CELLS).toBe(512);
    // 8000/512 = 15,6 → celda de 16 px → 500 × 250 celdas (la última celda cubre el sobrante).
    expect(gridFor(8000, 4000)).toEqual({ cols: 500, rows: 250, cell: 16 });
    // Cuando el lado mayor es múltiplo exacto se llega a 512 celdas.
    expect(gridFor(8192, 4096)).toEqual({ cols: 512, rows: 256, cell: 16 });
  });

  it("un mapa chico usa celdas de 1 px y el tamaño del mapa", () => {
    expect(gridFor(300, 200)).toEqual({ cols: 300, rows: 200, cell: 1 });
    expect(gridFor(512, 512)).toEqual({ cols: 512, rows: 512, cell: 1 });
  });

  it("nunca pasa de 512 celdas por lado ni baja de 1", () => {
    for (const [w, h] of [
      [513, 10],
      [10, 513],
      [8000, 8000],
      [1, 1],
      [4000, 1],
      [1, 4000],
    ] as const) {
      const g = gridFor(w, h);
      expect(g.cols).toBeGreaterThanOrEqual(1);
      expect(g.rows).toBeGreaterThanOrEqual(1);
      expect(g.cols).toBeLessThanOrEqual(MAX_FOG_CELLS);
      expect(g.rows).toBeLessThanOrEqual(MAX_FOG_CELLS);
      expect(g.cell).toBeGreaterThanOrEqual(1);
      // La grilla cubre todo el mapa.
      expect(g.cols * g.cell).toBeGreaterThanOrEqual(w);
      expect(g.rows * g.cell).toBeGreaterThanOrEqual(h);
    }
  });

  it("medidas no válidas dan una grilla mínima de 1 × 1", () => {
    expect(gridFor(0, 0)).toEqual({ cols: 1, rows: 1, cell: 1 });
    expect(gridFor(Number.NaN, -5)).toEqual({ cols: 1, rows: 1, cell: 1 });
  });
});

describe("packedLength", () => {
  it("es la longitud exacta del base64 con relleno", () => {
    expect(packedLength(512, 512)).toBe(43692); // 4 * ceil(32768 / 3)
    expect(packedLength(8, 1)).toBe(4); // 1 byte → 4 caracteres
    expect(packedLength(3, 8)).toBe(4); // 24 celdas = 3 bytes
    expect(packedLength(4, 8)).toBe(8); // 32 celdas = 4 bytes → 2 grupos
    expect(packedLength(1, 1)).toBe(4);
  });
});

describe("createMask / fillMask / cloneMask", () => {
  it("bits.length = ceil(cols*rows/8) y todo oculto o todo revelado según se pida", () => {
    const hidden = createMask(GRID, false);
    expect(hidden.bits.length).toBe(10); // 80 celdas
    expect(revealedCells(hidden)).toHaveLength(0);
    expect(hidden).toMatchObject(GRID);

    const open = createMask(GRID, true);
    expect(revealedCells(open)).toHaveLength(80);
  });

  it("los bits sobrantes del último byte se mantienen en 0 (representación canónica)", () => {
    const open = createMask({ cols: 3, rows: 1, cell: 1 }, true);
    expect(open.bits[0]).toBe(0b111);
    fillMask(open, false);
    expect(open.bits[0]).toBe(0);
    fillMask(open, true);
    expect(open.bits[0]).toBe(0b111);
  });

  it("fillMask cambia todas las celdas", () => {
    const m = createMask(GRID, false);
    fillMask(m, true);
    expect(revealedCells(m)).toHaveLength(80);
    fillMask(m, false);
    expect(revealedCells(m)).toHaveLength(0);
  });

  it("cloneMask copia los bits sin compartirlos", () => {
    const a = createMask(GRID, false);
    applyRect(a, 0, 0, 20, 20, true);
    const b = cloneMask(a);
    expect(b).toEqual(a);
    expect(b.bits).not.toBe(a.bits);
    fillMask(b, true);
    expect(revealedCells(a)).not.toHaveLength(80);
  });
});

describe("orden de bits", () => {
  it("las celdas van fila por fila; la celda 0 de la fila 0 es el bit 0 del byte 0", () => {
    const m = createMask({ cols: 4, rows: 4, cell: 1 }, false);
    // Celda (col 0, fila 0) → índice 0 → bit 0 del byte 0.
    applyRect(m, 0, 0, 1, 1, true);
    expect(m.bits[0]).toBe(0b0000_0001);
    // Celda (col 3, fila 0) → índice 3 → bit 3 del byte 0.
    fillMask(m, false);
    applyRect(m, 3, 0, 4, 1, true);
    expect(m.bits[0]).toBe(0b0000_1000);
    // Celda (col 0, fila 2) → índice 8 → bit 0 del byte 1.
    fillMask(m, false);
    applyRect(m, 0, 2, 1, 3, true);
    expect(m.bits[0]).toBe(0);
    expect(m.bits[1]).toBe(0b0000_0001);
  });

  it("el byte 0 en base64 refleja ese orden (bit 0 = celda más a la izquierda)", () => {
    const m = createMask({ cols: 8, rows: 1, cell: 1 }, false);
    applyRect(m, 0, 0, 1, 1, true); // solo la celda 0 → byte 0x01
    expect(packMask(m)).toBe("AQ=="); // 0x01
  });
});

describe("packMask / unpackMask", () => {
  it("la longitud del texto coincide con packedLength", () => {
    const m = createMask({ cols: 512, rows: 512, cell: 1 }, true);
    expect(packMask(m)).toHaveLength(43692);
  });

  it("ida y vuelta: igual bit a bit para un patrón", () => {
    const grid: FogGrid = { cols: 37, rows: 23, cell: 5 };
    const m = createMask(grid, false);
    // Patrón determinista no trivial.
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        if ((c * 7 + r * 3) % 5 < 2) applyRect(m, c * 5, r * 5, c * 5 + 5, r * 5 + 5, true);
      }
    }
    expect(revealedCells(m).length).toBeGreaterThan(0);
    const back = unpackMask(grid, packMask(m));
    expect(back).not.toBeNull();
    expect(back!.bits).toEqual(m.bits);
    expect(back).toEqual(m);
  });

  it("ida y vuelta de una máscara toda oculta y toda revelada", () => {
    for (const revealed of [false, true]) {
      const m = createMask(GRID, revealed);
      expect(unpackMask(GRID, packMask(m))).toEqual(m);
    }
  });

  it("unpackMask devuelve null si la longitud no corresponde", () => {
    const packed = packMask(createMask(GRID, true));
    expect(unpackMask(GRID, packed.slice(4))).toBeNull();
    expect(unpackMask(GRID, packed + "AAAA")).toBeNull();
    expect(unpackMask(GRID, "")).toBeNull();
    // Cadena correcta pero para otra grilla.
    expect(unpackMask({ cols: 100, rows: 100, cell: 1 }, packed)).toBeNull();
  });

  it("unpackMask devuelve null si hay caracteres que no son base64", () => {
    const packed = packMask(createMask(GRID, true));
    const len = packed.length;
    expect(unpackMask(GRID, "*" + packed.slice(1))).toBeNull();
    expect(unpackMask(GRID, "*".repeat(len))).toBeNull();
    expect(unpackMask(GRID, packed.slice(0, len - 1) + " ")).toBeNull();
    expect(unpackMask(GRID, "-".repeat(len))).toBeNull();
    expect(unpackMask(GRID, "_".repeat(len))).toBeNull();
  });

  it("unpackMask pone en 0 los bits sobrantes del último byte", () => {
    // 3 celdas → 1 byte; "/w==" es 0xFF (los 5 bits sobrantes vienen en 1).
    const m = unpackMask({ cols: 3, rows: 1, cell: 1 }, "/w==");
    expect(m).not.toBeNull();
    expect(m!.bits[0]).toBe(0b111);
  });
});

describe("applyCircle", () => {
  it("revela solo las celdas cuyo CENTRO cae dentro del radio (borde incluido)", () => {
    const m = createMask(GRID, false);
    // Centros de celda: (5,5), (15,5), (25,5)... Círculo en (15,15) de radio 10.
    // Centros a distancia: (15,15)=0, (5,15)(25,15)(15,5)(15,25)=10 (justo en el borde → entra),
    // (5,5) = 14,1 → no entra.
    applyCircle(m, 15, 15, 10, true);
    expect(revealedCells(m)).toEqual(["1,0", "0,1", "1,1", "2,1", "1,2"]);
  });

  it("un radio menor al medio lado de celda no alcanza a ningún centro", () => {
    const m = createMask(GRID, false);
    applyCircle(m, 10, 10, 4, true); // el punto está en la esquina de 4 celdas: centros a 7,07
    expect(revealedCells(m)).toEqual([]);
  });

  it("radio 0: solo afecta si el punto cae justo en el centro de una celda, si no ninguna", () => {
    const a = createMask(GRID, false);
    applyCircle(a, 17, 13, 0, true); // dentro de la celda (1,1) pero no en su centro (15,15)
    expect(revealedCells(a)).toEqual([]);

    const b = createMask(GRID, false);
    applyCircle(b, 15, 15, 0, true); // exactamente el centro de la celda (1,1)
    expect(revealedCells(b)).toEqual(["1,1"]);
  });

  it("radio negativo no cambia nada", () => {
    const m = createMask(GRID, false);
    applyCircle(m, 50, 40, -5, true);
    expect(revealedCells(m)).toEqual([]);
  });

  it("también oculta (reveal = false)", () => {
    const m = createMask(GRID, true);
    applyCircle(m, 15, 15, 10, false);
    expect(revealedCells(m)).toHaveLength(80 - 5);
    expect(isRevealedAt(m, 15, 15)).toBe(false);
    expect(isRevealedAt(m, 75, 75)).toBe(true);
  });

  it("en el borde derecho e inferior no pasa de la grilla", () => {
    const m = createMask(GRID, false);
    applyCircle(m, 100, 80, 25, true); // esquina inferior derecha del mapa
    const cells = revealedCells(m);
    expect(cells.length).toBeGreaterThan(0);
    for (const cell of cells) {
      const [c, r] = cell.split(",").map(Number);
      expect(c).toBeLessThan(GRID.cols);
      expect(r).toBeLessThan(GRID.rows);
    }
    // Los bits sobrantes del último byte no se ensucian (80 celdas = 10 bytes justos).
    expect(m.bits).toHaveLength(10);
  });

  it("con una grilla que deja bits sobrantes tampoco los ensucia", () => {
    const m = createMask({ cols: 3, rows: 3, cell: 1 }, false); // 9 celdas → 2 bytes
    applyCircle(m, 1.5, 1.5, 1000, true);
    expect(m.bits[0]).toBe(0xff);
    expect(m.bits[1]).toBe(0b1); // solo la celda 8
  });

  it("radio enorme revela toda la grilla; coordenadas fuera de la imagen no explotan", () => {
    const m = createMask(GRID, false);
    applyCircle(m, 50, 40, 1e9, true);
    expect(revealedCells(m)).toHaveLength(80);

    const far = createMask(GRID, false);
    applyCircle(far, -500, 9000, 20, true);
    expect(revealedCells(far)).toEqual([]);

    const edge = createMask(GRID, false);
    applyCircle(edge, -5, 5, 12, true); // asoma por la izquierda: entra el centro (5,5)
    expect(revealedCells(edge)).toEqual(["0,0"]);
  });

  it("NaN e Infinity no cambian nada", () => {
    const m = createMask(GRID, false);
    const before = m.bits.slice();
    applyCircle(m, Number.NaN, 5, 10, true);
    applyCircle(m, 5, Number.NaN, 10, true);
    applyCircle(m, 5, 5, Number.NaN, true);
    applyCircle(m, Number.POSITIVE_INFINITY, 5, 10, true);
    applyCircle(m, 5, Number.NEGATIVE_INFINITY, 10, true);
    applyCircle(m, 5, 5, Number.POSITIVE_INFINITY, true);
    expect(m.bits).toEqual(before);
  });
});

describe("applyRect", () => {
  it("revela las celdas cuyo centro cae dentro del rectángulo", () => {
    const m = createMask(GRID, false);
    applyRect(m, 10, 10, 30, 20, true); // centros x: 15, 25; y: 15
    expect(revealedCells(m)).toEqual(["1,1", "2,1"]);
  });

  it("acepta las esquinas en cualquier orden", () => {
    const a = createMask(GRID, false);
    const b = createMask(GRID, false);
    const c = createMask(GRID, false);
    applyRect(a, 10, 10, 30, 20, true);
    applyRect(b, 30, 20, 10, 10, true);
    applyRect(c, 30, 10, 10, 20, true);
    expect(b.bits).toEqual(a.bits);
    expect(c.bits).toEqual(a.bits);
  });

  it("se recorta a la grilla cuando se sale del mapa", () => {
    const m = createMask(GRID, false);
    applyRect(m, 85, 65, 500, 500, true); // centros x: 85,95 → col 8, 9; y: 65,75 → filas 6, 7
    expect(revealedCells(m)).toEqual(["8,6", "9,6", "8,7", "9,7"]);

    const left = createMask(GRID, false);
    applyRect(left, -100, -100, 10, 10, true); // solo el centro (5,5)
    expect(revealedCells(left)).toEqual(["0,0"]);

    const all = createMask(GRID, false);
    applyRect(all, -1e9, -1e9, 1e9, 1e9, true);
    expect(revealedCells(all)).toHaveLength(80);
  });

  it("un rectángulo totalmente fuera del mapa no cambia nada", () => {
    const m = createMask(GRID, false);
    applyRect(m, 200, 200, 300, 300, true);
    applyRect(m, -300, -300, -200, -200, true);
    expect(revealedCells(m)).toEqual([]);
  });

  it("también oculta, y un valor no finito no cambia nada", () => {
    const m = createMask(GRID, true);
    applyRect(m, 0, 0, 100, 10, false); // fila 0 entera
    expect(revealedCells(m)).toHaveLength(70);
    const before = m.bits.slice();
    applyRect(m, Number.NaN, 0, 10, 10, false);
    applyRect(m, 0, Number.POSITIVE_INFINITY, 10, 10, false);
    applyRect(m, 0, 0, Number.NEGATIVE_INFINITY, 10, false);
    applyRect(m, 0, 0, 10, Number.NaN, false);
    expect(m.bits).toEqual(before);
  });
});

describe("applyEllipse", () => {
  it("está inscrita en su caja: revela los centros dentro de la elipse, no los de las esquinas", () => {
    const m = createMask(GRID, false);
    // Caja (10,10)-(50,50): centro (30,30), radios 20. Centros de celda en x,y ∈ {15,25,35,45}.
    // (15,15): dx=-15, dy=-15 → 450/400 > 1 → fuera (esquina de la caja).
    // (25,15): dx=-5, dy=-15 → 250/400 → dentro.
    applyEllipse(m, 10, 10, 50, 50, true);
    const cells = revealedCells(m);
    expect(cells).not.toContain("1,1"); // esquina
    expect(cells).not.toContain("4,1");
    expect(cells).not.toContain("1,4");
    expect(cells).not.toContain("4,4");
    expect(cells).toContain("2,1");
    expect(cells).toContain("3,2");
    expect(cells).toHaveLength(12); // 16 celdas de la caja menos las 4 esquinas
    // Nada fuera de la caja.
    for (const cell of cells) {
      const [c, r] = cell.split(",").map(Number);
      expect(c).toBeGreaterThanOrEqual(1);
      expect(c).toBeLessThanOrEqual(4);
      expect(r).toBeGreaterThanOrEqual(1);
      expect(r).toBeLessThanOrEqual(4);
    }
  });

  it("acepta las esquinas al revés y se recorta a la grilla", () => {
    const a = createMask(GRID, false);
    const b = createMask(GRID, false);
    applyEllipse(a, 10, 10, 50, 50, true);
    applyEllipse(b, 50, 50, 10, 10, true);
    expect(b.bits).toEqual(a.bits);

    const big = createMask(GRID, false);
    applyEllipse(big, -1e6, -1e6, 1e6, 1e6, true); // elipse enorme: cubre todo
    expect(revealedCells(big)).toHaveLength(80);
  });

  it("una caja sin ancho o sin alto, o con valores no finitos, no cambia nada", () => {
    const m = createMask(GRID, false);
    applyEllipse(m, 10, 10, 10, 50, true);
    applyEllipse(m, 10, 10, 50, 10, true);
    applyEllipse(m, Number.NaN, 10, 50, 50, true);
    applyEllipse(m, 10, 10, Number.POSITIVE_INFINITY, 50, true);
    expect(revealedCells(m)).toEqual([]);
  });
});

describe("isRevealedAt", () => {
  it("convierte píxeles a celda", () => {
    const m = createMask(GRID, false);
    applyRect(m, 10, 10, 20, 20, true); // solo la celda (1,1)
    expect(isRevealedAt(m, 10, 10)).toBe(true); // esquina de la celda
    expect(isRevealedAt(m, 19.9, 19.9)).toBe(true);
    expect(isRevealedAt(m, 20, 15)).toBe(false); // ya es la celda (2,1)
    expect(isRevealedAt(m, 5, 5)).toBe(false);
    expect(isRevealedAt(m, 15, 25)).toBe(false);
  });

  it("fuera del mapa da true: no tapa lo que no existe", () => {
    const m = createMask(GRID, false);
    expect(isRevealedAt(m, -1, 5)).toBe(true);
    expect(isRevealedAt(m, 5, -0.1)).toBe(true);
    expect(isRevealedAt(m, 100.1, 5)).toBe(true); // pasa del borde derecho de la grilla
    expect(isRevealedAt(m, 5, 80.1)).toBe(true);
    expect(isRevealedAt(m, 1e9, 1e9)).toBe(true);
    expect(isRevealedAt(m, Number.NaN, 5)).toBe(true);
    expect(isRevealedAt(m, 5, Number.POSITIVE_INFINITY)).toBe(true);
    // Dentro y oculta sigue siendo false.
    expect(isRevealedAt(m, 99.9, 79.9)).toBe(false);
  });

  it("un punto justo en el borde derecho/inferior cuenta como la última celda (la base admite x == ancho)", () => {
    // 100 × 80 con celdas de 10: el borde es x = 100, y = 80.
    const hidden = createMask(GRID, false);
    expect(isRevealedAt(hidden, 100, 5)).toBe(false); // última columna oculta
    expect(isRevealedAt(hidden, 5, 80)).toBe(false); // última fila oculta
    expect(isRevealedAt(hidden, 100, 80)).toBe(false); // esquina
    const lastCell = createMask(GRID, false);
    applyRect(lastCell, 90, 70, 100, 80, true); // solo la celda (9,7)
    expect(isRevealedAt(lastCell, 100, 80)).toBe(true);
    expect(isRevealedAt(lastCell, 100, 5)).toBe(false);
    expect(isRevealedAt(createMask(GRID, true), 100, 80)).toBe(true);
    // Más allá del borde ya es fuera de la grilla.
    expect(isRevealedAt(hidden, 100.5, 5)).toBe(true);
    expect(isRevealedAt(hidden, 5, 80.5)).toBe(true);
  });
});

describe("pinsVisible", () => {
  const pins = [
    { id: "a", x: 5, y: 5 }, // celda (0,0)
    { id: "b", x: 15, y: 15 }, // celda (1,1)
    { id: "c", x: 500, y: 500 }, // fuera del mapa
  ];
  const edge = [{ id: "e", x: 100, y: 80 }]; // justo en la esquina inferior derecha

  it("sin máscara devuelve todos", () => {
    expect(pinsVisible(pins, null)).toEqual(pins);
  });

  it("quita los pines cuyo centro cae en una celda oculta y conserva el tipo", () => {
    const m = createMask(GRID, false);
    applyRect(m, 10, 10, 20, 20, true); // solo (1,1)
    const visible = pinsVisible(pins, m);
    expect(visible.map((p) => p.id)).toEqual(["b", "c"]);
  });

  it("con todo oculto solo quedan los que están fuera del mapa; con todo revelado, todos", () => {
    expect(pinsVisible(pins, createMask(GRID, false)).map((p) => p.id)).toEqual(["c"]);
    expect(pinsVisible(pins, createMask(GRID, true))).toHaveLength(3);
  });

  it("un pin en el borde del mapa se oculta con su última celda y se muestra cuando se revela", () => {
    expect(pinsVisible(edge, createMask(GRID, false))).toEqual([]);
    expect(pinsVisible(edge, createMask(GRID, true))).toEqual(edge);
  });
});

describe("toRgba", () => {
  it("negro con hiddenAlpha donde está oculta y alfa 0 donde está revelada", () => {
    const m = createMask({ cols: 2, rows: 1, cell: 1 }, false);
    applyRect(m, 1, 0, 2, 1, true); // revela la celda 1
    const rgba = toRgba(m, 255);
    expect(rgba).toBeInstanceOf(Uint8ClampedArray);
    expect(rgba).toHaveLength(2 * 1 * 4);
    expect(Array.from(rgba)).toEqual([0, 0, 0, 255, 0, 0, 0, 0]);
  });

  it("usa el alfa pedido (por ejemplo la niebla del GM)", () => {
    const m = createMask({ cols: 1, rows: 1, cell: 1 }, false);
    expect(Array.from(toRgba(m, 140))).toEqual([0, 0, 0, 140]);
  });

  it("largo cols*rows*4", () => {
    expect(toRgba(createMask(GRID, false), 255)).toHaveLength(10 * 8 * 4);
    const big = createMask({ cols: 37, rows: 23, cell: 3 }, true);
    expect(toRgba(big, 255)).toHaveLength(37 * 23 * 4);
    expect(toRgba(big, 255).every((v) => v === 0)).toBe(true); // todo revelado: todo transparente
  });
});
