import { describe, expect, it } from "vitest";
import { FOG_HISTORY_LIMIT, canUndo, emptyHistory, pushSnapshot, undoSnapshot } from "./history";
import { createMask, type FogMask } from "./mask";

const grid = { cols: 4, rows: 4, cell: 8 };

/** Máscara de 16 celdas con una sola celda revelada (el índice `n`), para distinguir snapshots. */
function marked(n: number): FogMask {
  const mask = createMask(grid, false);
  mask.bits[n >> 3] = 1 << (n & 7);
  return mask;
}

describe("historial de la niebla", () => {
  it("arranca vacío y sin nada que deshacer", () => {
    const history = emptyHistory();
    expect(history.past).toEqual([]);
    expect(canUndo(history)).toBe(false);
  });

  it("pushSnapshot guarda un clon: mutar el original después no cambia el snapshot", () => {
    const mask = marked(3);
    const history = pushSnapshot(emptyHistory(), mask);
    mask.bits.fill(0xff);
    expect(history.past).toHaveLength(1);
    expect(history.past[0]?.bits).toEqual(marked(3).bits);
    expect(history.past[0]).not.toBe(mask);
    expect(canUndo(history)).toBe(true);
  });

  it("pushSnapshot no modifica el historial recibido", () => {
    const before = emptyHistory();
    pushSnapshot(before, marked(1));
    expect(before.past).toHaveLength(0);
  });

  it("25 pushes dejan 20 y se pierden los más viejos", () => {
    let history = emptyHistory();
    for (let i = 0; i < 25; i++) history = pushSnapshot(history, marked(i % 16));
    expect(FOG_HISTORY_LIMIT).toBe(20);
    expect(history.past).toHaveLength(20);
  });

  it("al recortar descarta el más viejo y conserva el orden de los demás", () => {
    // Cada snapshot se distingue por el tamaño de la grilla (cols = i + 1).
    let history = emptyHistory();
    for (let i = 0; i < 25; i++) {
      history = pushSnapshot(history, createMask({ cols: i + 1, rows: 1, cell: 1 }, false));
    }
    expect(history.past.map((m) => m.cols)).toEqual(Array.from({ length: 20 }, (_, i) => i + 6));
  });

  it("undoSnapshot devuelve el último snapshot y lo quita", () => {
    let history = emptyHistory();
    history = pushSnapshot(history, marked(1));
    history = pushSnapshot(history, marked(2));
    const result = undoSnapshot(history);
    expect(result.mask?.bits).toEqual(marked(2).bits);
    expect(result.history.past).toHaveLength(1);
    expect(result.history.past[0]?.bits).toEqual(marked(1).bits);
    expect(history.past).toHaveLength(2);
  });

  it("deshacer todo vacía el historial y luego devuelve mask: null", () => {
    let history = pushSnapshot(emptyHistory(), marked(5));
    const first = undoSnapshot(history);
    expect(first.mask).not.toBeNull();
    expect(canUndo(first.history)).toBe(false);
    history = first.history;
    const second = undoSnapshot(history);
    expect(second.mask).toBeNull();
    expect(second.history).toBe(history);
  });

  it("en vacío, undoSnapshot devuelve mask: null", () => {
    const result = undoSnapshot(emptyHistory());
    expect(result.mask).toBeNull();
    expect(result.history.past).toEqual([]);
  });
});
