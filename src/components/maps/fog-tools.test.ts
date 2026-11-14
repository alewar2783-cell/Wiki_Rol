import { describe, expect, it } from "vitest";
import { createMask, isRevealedAt, type FogMask } from "@/lib/fog/mask";
import {
  applyGesture,
  beginGesture,
  brushSizeBounds,
  clampBrushSize,
  extendGesture,
  previewMask,
  SAVE_DELAY_MS,
  shouldAdoptServerMask,
  toolReveals,
  toolShape,
} from "./fog-tools";

// Grilla de 40 × 20 celdas de 10 px (mapa de 400 × 200)
const GRID = { cols: 40, rows: 20, cell: 10 };
const hidden = (): FogMask => createMask(GRID, false);
const revealedCount = (mask: FogMask): number => {
  let n = 0;
  for (let r = 0; r < mask.rows; r++)
    for (let c = 0; c < mask.cols; c++)
      if (isRevealedAt(mask, (c + 0.5) * mask.cell, (r + 0.5) * mask.cell)) n++;
  return n;
};
const at = (mask: FogMask, x: number, y: number) => isRevealedAt(mask, x, y);

describe("herramientas", () => {
  it("revelan u ocultan según su nombre y tienen una forma", () => {
    expect(toolReveals("brush-reveal")).toBe(true);
    expect(toolReveals("rect-hide")).toBe(false);
    expect(toolShape("brush-hide")).toBe("brush");
    expect(toolShape("rect-reveal")).toBe("rect");
    expect(toolShape("ellipse-hide")).toBe("ellipse");
  });

  it("espera 400 ms antes de guardar", () => {
    expect(SAVE_DELAY_MS).toBe(400);
  });
});

describe("pincel", () => {
  it("pinta un círculo en el punto de partida", () => {
    const mask = hidden();
    const gesture = beginGesture("brush-reveal", { x: 100, y: 100 }, 25);
    applyGesture(mask, gesture, 25);
    expect(at(mask, 105, 105)).toBe(true);
    expect(at(mask, 100, 140)).toBe(false);
  });

  it("une los puntos: un trazo rápido no deja huecos entre dos puntos lejanos", () => {
    const mask = hidden();
    const gesture = extendGesture(beginGesture("brush-reveal", { x: 50, y: 100 }, 15), {
      x: 350,
      y: 100,
    });
    applyGesture(mask, gesture, 15);
    for (let x = 55; x < 350; x += 10) expect(at(mask, x, 105)).toBe(true);
    expect(at(mask, 200, 150)).toBe(false);
  });

  it("el trazo encadenado cubre todo el recorrido aunque cada tramo se aplique por separado", () => {
    const mask = hidden();
    let gesture = beginGesture("brush-reveal", { x: 20, y: 20 }, 12);
    applyGesture(mask, gesture, 12);
    for (const point of [
      { x: 180, y: 20 },
      { x: 180, y: 160 },
    ]) {
      gesture = extendGesture(gesture, point);
      applyGesture(mask, gesture, 12);
    }
    expect(at(mask, 100, 25)).toBe(true);
    expect(at(mask, 185, 90)).toBe(true);
    expect(at(mask, 100, 100)).toBe(false);
  });

  it("el pincel de ocultar vuelve a tapar lo revelado", () => {
    const mask = createMask(GRID, true);
    applyGesture(mask, beginGesture("brush-hide", { x: 200, y: 100 }, 30), 30);
    expect(at(mask, 200, 105)).toBe(false);
    expect(at(mask, 20, 20)).toBe(true);
  });

  it("un pincel de una celda de radio siempre afecta a alguna celda", () => {
    for (const [x, y] of [
      [100, 100],
      [103, 107],
      [95, 95],
      [101.5, 98.2],
    ] as const) {
      const mask = hidden();
      const { min } = brushSizeBounds(GRID);
      applyGesture(mask, beginGesture("brush-reveal", { x, y }, min), min);
      expect(revealedCount(mask)).toBeGreaterThan(0);
    }
  });

  it("no pasa coordenadas inválidas a la máscara", () => {
    const mask = hidden();
    applyGesture(mask, beginGesture("brush-reveal", { x: NaN, y: 10 }, 20), 20);
    applyGesture(
      mask,
      extendGesture(beginGesture("brush-reveal", { x: 10, y: 10 }, 20), { x: Infinity, y: 5 }),
      20,
    );
    applyGesture(mask, beginGesture("brush-reveal", { x: 100, y: 100 }, NaN), NaN);
    applyGesture(mask, beginGesture("brush-reveal", { x: 100, y: 100 }, -5), -5);
    expect(revealedCount(mask)).toBe(0);
  });

  it("un tramo desde un punto inválido pinta solo el destino", () => {
    const mask = hidden();
    const gesture = extendGesture(beginGesture("brush-reveal", { x: NaN, y: 0 }, 20), {
      x: 100,
      y: 100,
    });
    applyGesture(mask, gesture, 20);
    expect(at(mask, 100, 105)).toBe(true);
  });
});

describe("rectángulo y elipse", () => {
  it("el rectángulo cubre la caja entre inicio y fin", () => {
    const mask = hidden();
    const gesture = extendGesture(beginGesture("rect-reveal", { x: 100, y: 50 }, 20), {
      x: 200,
      y: 120,
    });
    applyGesture(mask, gesture, 20);
    expect(at(mask, 150, 85)).toBe(true);
    expect(at(mask, 95, 85)).toBe(false);
    expect(at(mask, 150, 125)).toBe(false);
  });

  it("acepta las esquinas invertidas (de abajo a la derecha hacia arriba a la izquierda)", () => {
    const direct = hidden();
    const inverted = hidden();
    const a = { x: 100, y: 50 };
    const b = { x: 200, y: 120 };
    applyGesture(direct, extendGesture(beginGesture("rect-reveal", a, 20), b), 20);
    applyGesture(inverted, extendGesture(beginGesture("rect-reveal", b, 20), a), 20);
    expect(inverted.bits).toEqual(direct.bits);
    expect(revealedCount(inverted)).toBeGreaterThan(0);
  });

  it("la elipse cubre el centro de la caja pero no sus esquinas", () => {
    const mask = hidden();
    const gesture = extendGesture(beginGesture("ellipse-reveal", { x: 100, y: 40 }, 20), {
      x: 300,
      y: 160,
    });
    applyGesture(mask, gesture, 20);
    expect(at(mask, 200, 100)).toBe(true);
    expect(at(mask, 105, 45)).toBe(false);
  });

  it("el rectángulo de ocultar tapa lo revelado", () => {
    const mask = createMask(GRID, true);
    applyGesture(
      mask,
      extendGesture(beginGesture("rect-hide", { x: 0, y: 0 }, 20), { x: 100, y: 100 }),
      20,
    );
    expect(at(mask, 50, 50)).toBe(false);
    expect(at(mask, 300, 150)).toBe(true);
  });

  it("un rectángulo con coordenadas inválidas no cambia nada", () => {
    const mask = hidden();
    applyGesture(
      mask,
      extendGesture(beginGesture("rect-reveal", { x: 0, y: 0 }, 20), { x: NaN, y: 100 }),
      20,
    );
    expect(revealedCount(mask)).toBe(0);
  });
});

describe("vista previa", () => {
  it("devuelve una copia y no muta la máscara base", () => {
    const base = hidden();
    const before = base.bits.slice();
    const gesture = extendGesture(beginGesture("rect-reveal", { x: 0, y: 0 }, 20), {
      x: 200,
      y: 100,
    });
    const preview = previewMask(base, gesture);
    expect(preview).not.toBe(base);
    expect(preview.bits).not.toBe(base.bits);
    expect(base.bits).toEqual(before);
    expect(at(preview, 100, 50)).toBe(true);
    expect(at(base, 100, 50)).toBe(false);
  });

  it("con el pincel también deja la base intacta", () => {
    const base = hidden();
    const preview = previewMask(base, beginGesture("brush-reveal", { x: 100, y: 100 }, 30));
    expect(revealedCount(base)).toBe(0);
    expect(revealedCount(preview)).toBeGreaterThan(0);
  });
});

describe("tamaño del pincel", () => {
  it("el mínimo es una celda y nunca baja de media celda (si no, no revelaría nada)", () => {
    const bounds = brushSizeBounds(GRID);
    expect(bounds.min).toBe(GRID.cell);
    expect(bounds.min).toBeGreaterThanOrEqual(GRID.cell / 2);
  });

  it("el máximo es un quinto del lado mayor y el valor por defecto un 3 % (dentro del rango)", () => {
    const bounds = brushSizeBounds({ cols: 400, rows: 200, cell: 10 }); // lado mayor 4000 px
    expect(bounds.max).toBe(800);
    expect(bounds.default).toBeCloseTo(120, 0);
    expect(bounds.default).toBeGreaterThanOrEqual(bounds.min);
    expect(bounds.default).toBeLessThanOrEqual(bounds.max);
  });

  it("en un mapa muy chico el rango no se invierte", () => {
    const bounds = brushSizeBounds({ cols: 3, rows: 2, cell: 4 });
    expect(bounds.min).toBe(4);
    expect(bounds.max).toBeGreaterThanOrEqual(bounds.min);
    expect(bounds.default).toBeGreaterThanOrEqual(bounds.min);
    expect(bounds.default).toBeLessThanOrEqual(bounds.max);
  });

  it("una grilla rara (celda 0 o NaN) sigue dando números usables", () => {
    for (const cell of [0, NaN, -3]) {
      const bounds = brushSizeBounds({ cols: 10, rows: 10, cell });
      expect(Number.isFinite(bounds.min)).toBe(true);
      expect(bounds.min).toBeGreaterThan(0);
      expect(bounds.max).toBeGreaterThanOrEqual(bounds.min);
    }
  });

  it("clampBrushSize deja el valor dentro del rango y ante NaN usa el por defecto", () => {
    const bounds = brushSizeBounds({ cols: 400, rows: 200, cell: 10 });
    expect(clampBrushSize(1, bounds)).toBe(bounds.min);
    expect(clampBrushSize(99999, bounds)).toBe(bounds.max);
    expect(clampBrushSize(300, bounds)).toBe(300);
    expect(clampBrushSize(NaN, bounds)).toBe(bounds.default);
  });
});

describe("shouldAdoptServerMask", () => {
  const base = { incoming: "B", current: "A", dirty: false, saved: ["A"] };

  it("adopta una máscara distinta cuando no hay cambios sin guardar", () => {
    expect(shouldAdoptServerMask(base)).toBe(true);
  });

  it("no pisa los cambios locales sin guardar", () => {
    expect(shouldAdoptServerMask({ ...base, dirty: true })).toBe(false);
  });

  it("no hace nada si es la misma que ya se tiene (el eco del propio guardado)", () => {
    expect(shouldAdoptServerMask({ ...base, incoming: "A" })).toBe(false);
  });

  it("ignora el eco atrasado de un guardado propio anterior", () => {
    expect(shouldAdoptServerMask({ ...base, current: "C", saved: ["A", "C"], incoming: "A" })).toBe(
      false,
    );
  });

  it("la primera vez (sin nada) adopta", () => {
    expect(shouldAdoptServerMask({ incoming: "B", current: null, dirty: false, saved: [] })).toBe(
      true,
    );
  });
});
