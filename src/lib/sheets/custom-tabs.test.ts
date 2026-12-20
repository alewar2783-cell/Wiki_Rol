import { describe, expect, it } from "vitest";
import {
  addBlock,
  addTab,
  emptyBlock,
  moveBlock,
  readCustomTabs,
  removeBlock,
  removeTab,
  renameTab,
  updateBlock,
  MAX_TABS,
} from "./custom-tabs";

const T1 = "11111111-1111-4111-8111-111111111111";
const T2 = "22222222-2222-4222-8222-222222222222";

describe("pestañas propias", () => {
  it("agrega, renombra y quita pestañas sin tocar la lista vieja", () => {
    const base = addTab([], T1, "  Invocaciones ");
    expect(base).toEqual([{ id: T1, name: "Invocaciones", blocks: [] }]);
    expect(addTab(base, T2, "   ")).toBe(base);
    expect(renameTab(base, T1, "Aliados")[0]?.name).toBe("Aliados");
    expect(renameTab(base, T1, " ")).toBe(base);
    expect(removeTab(base, T1)).toEqual([]);
    expect(base).toHaveLength(1);
  });

  it("no pasa del máximo de pestañas", () => {
    let tabs = addTab([], T1, "uno");
    for (let i = 0; i < MAX_TABS + 2; i += 1) tabs = addTab(tabs, `t${i}`, "otra");
    expect(tabs).toHaveLength(MAX_TABS);
  });

  it("agrega, edita, mueve y quita bloques", () => {
    let tabs = addTab([], T1, "Mía");
    tabs = addBlock(tabs, T1, emptyBlock("text", "a"));
    tabs = addBlock(tabs, T1, emptyBlock("checklist", "b"));
    tabs = addBlock(tabs, T1, emptyBlock("counters", "c"));
    expect(tabs[0]?.blocks.map((b) => b.id)).toEqual(["a", "b", "c"]);
    tabs = moveBlock(tabs, T1, "c", -1);
    expect(tabs[0]?.blocks.map((b) => b.id)).toEqual(["a", "c", "b"]);
    expect(moveBlock(tabs, T1, "a", -1)[0]?.blocks.map((b) => b.id)).toEqual(["a", "c", "b"]);
    tabs = updateBlock(tabs, T1, { id: "a", type: "text", title: "Notas", text: "hola" });
    expect(tabs[0]?.blocks[0]).toMatchObject({ title: "Notas", text: "hola" });
    tabs = removeBlock(tabs, T1, "c");
    expect(tabs[0]?.blocks.map((b) => b.id)).toEqual(["a", "b"]);
  });
});

describe("readCustomTabs", () => {
  it("devuelve lo válido y descarta lo roto", () => {
    const good = { id: T1, name: "Buena", blocks: [] };
    expect(readCustomTabs([good, { id: "x", name: "" }])).toEqual([good]);
    expect(readCustomTabs("nada")).toEqual([]);
    expect(readCustomTabs(null)).toEqual([]);
  });
});
