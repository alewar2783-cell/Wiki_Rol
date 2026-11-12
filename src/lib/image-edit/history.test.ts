import { describe, expect, it } from "vitest";
import { DEFAULT_FILTERS, type EditorDoc } from "./schema";
import { HISTORY_LIMIT, canRedo, canUndo, commit, createHistory, redo, undo } from "./history";

/** Documento distinto por cada `n` (cambia el brillo) para poder distinguirlos. */
const doc = (n: number): EditorDoc => ({
  annotations: [],
  filters: { ...DEFAULT_FILTERS, brightness: n / 100 },
});

describe("historial deshacer/rehacer", () => {
  it("createHistory arranca sin pasado ni futuro", () => {
    const d = doc(0);
    const h = createHistory(d);
    expect(h).toEqual({ past: [], present: d, future: [] });
    expect(canUndo(h)).toBe(false);
    expect(canRedo(h)).toBe(false);
  });

  it("commit guarda el pasado y cambia el presente", () => {
    const a = doc(1);
    const b = doc(2);
    const h = commit(createHistory(a), b);
    expect(h.past).toEqual([a]);
    expect(h.present).toBe(b);
    expect(canUndo(h)).toBe(true);
  });

  it("undo y luego redo vuelven al mismo presente", () => {
    const a = doc(1);
    const b = doc(2);
    const h1 = commit(createHistory(a), b);
    const h2 = undo(h1);
    expect(h2.present).toBe(a);
    expect(h2.future).toEqual([b]);
    expect(canRedo(h2)).toBe(true);
    const h3 = redo(h2);
    expect(h3.present).toBe(b);
    expect(h3.past).toEqual([a]);
    expect(h3.future).toEqual([]);
  });

  it("commit tras undo vacía el futuro", () => {
    const h = undo(commit(createHistory(doc(1)), doc(2)));
    expect(canRedo(h)).toBe(true);
    const h2 = commit(h, doc(3));
    expect(h2.future).toEqual([]);
    expect(canRedo(h2)).toBe(false);
  });

  it("con 60 commits seguidos el pasado queda en 50 y se pierden los más viejos", () => {
    let h = createHistory(doc(0));
    for (let i = 1; i <= 60; i++) h = commit(h, doc(i));
    expect(HISTORY_LIMIT).toBe(50);
    expect(h.past).toHaveLength(50);
    // El pasado más viejo conservado es doc(10) (doc(0)…doc(9) se perdieron); el último es doc(59).
    expect(h.past[0]?.filters.brightness).toBe(0.1);
    expect(h.past[49]?.filters.brightness).toBe(0.59);
    expect(h.present.filters.brightness).toBe(0.6);
  });

  it("undo en un historial vacío devuelve el mismo objeto", () => {
    const h = createHistory(doc(1));
    expect(undo(h)).toBe(h);
  });

  it("redo sin futuro devuelve el mismo objeto", () => {
    const h = createHistory(doc(1));
    expect(redo(h)).toBe(h);
  });

  it("commit con el mismo documento (por referencia) no crece el pasado", () => {
    const a = doc(1);
    const h = createHistory(a);
    expect(commit(h, a)).toBe(h);
  });
});
