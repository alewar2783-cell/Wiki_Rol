import { describe, expect, it } from "vitest";
import {
  FOG_HISTORY_LIMIT,
  canUndoFog,
  emptyFogHistory,
  pushFogSnapshot,
  undoFogSnapshot,
} from "./fog-history";

describe("historial de la niebla pintada", () => {
  it("arranca vacío y sin nada que deshacer", () => {
    const history = emptyFogHistory();
    expect(history.past).toEqual([]);
    expect(canUndoFog(history)).toBe(false);
  });

  it("pushFogSnapshot guarda el texto y no modifica el historial recibido", () => {
    const before = emptyFogHistory();
    const after = pushFogSnapshot(before, "0120");
    expect(before.past).toEqual([]);
    expect(after.past).toEqual(["0120"]);
    expect(canUndoFog(after)).toBe(true);
  });

  it("el tope es 20 y se pierden los más viejos, en orden", () => {
    let history = emptyFogHistory();
    for (let i = 0; i < 25; i++) history = pushFogSnapshot(history, String(i));
    expect(FOG_HISTORY_LIMIT).toBe(20);
    expect(history.past).toHaveLength(20);
    expect(history.past[0]).toBe("5");
    expect(history.past.at(-1)).toBe("24");
  });

  it("undoFogSnapshot devuelve la última instantánea y la quita", () => {
    let history = emptyFogHistory();
    history = pushFogSnapshot(history, "a");
    history = pushFogSnapshot(history, "b");
    const result = undoFogSnapshot(history);
    expect(result.cells).toBe("b");
    expect(result.history.past).toEqual(["a"]);
    expect(history.past).toEqual(["a", "b"]);
  });

  it("deshacer todo vacía el historial y luego devuelve cells: null", () => {
    const history = pushFogSnapshot(emptyFogHistory(), "x");
    const first = undoFogSnapshot(history);
    expect(first.cells).toBe("x");
    expect(canUndoFog(first.history)).toBe(false);
    const second = undoFogSnapshot(first.history);
    expect(second.cells).toBeNull();
    expect(second.history).toBe(first.history);
  });

  it("una instantánea vacía («sin niebla») es distinta de «nada que deshacer»", () => {
    const history = pushFogSnapshot(emptyFogHistory(), "");
    expect(undoFogSnapshot(history).cells).toBe("");
  });

  it("en vacío, undoFogSnapshot devuelve cells: null", () => {
    const result = undoFogSnapshot(emptyFogHistory());
    expect(result.cells).toBeNull();
    expect(result.history.past).toEqual([]);
  });
});
