import { describe, expect, it } from "vitest";
import {
  addBlock,
  addTab,
  currentStageIndex,
  customBlockTypes,
  emptyBlock,
  moveBlock,
  pageIdsOf,
  readCustomTabs,
  removeBlock,
  removeTab,
  renameTab,
  stageAbilities,
  type StagesBlock,
  updateBlock,
  MAX_TABS,
} from "./custom-tabs";

const T1 = "11111111-1111-4111-8111-111111111111";
const T2 = "22222222-2222-4222-8222-222222222222";

describe("pestañas propias", () => {
  it("agrega, renombra y quita pestañas sin tocar la lista vieja", () => {
    const base = addTab([], T1, "  Invocaciones ", "p");
    expect(base).toEqual([
      {
        id: T1,
        name: "Invocaciones",
        blocks: [{ id: "p", type: "page", title: "", pageId: null }],
      },
    ]);
    expect(addTab(base, T2, "   ", "q")).toBe(base);
    expect(renameTab(base, T1, "Aliados")[0]?.name).toBe("Aliados");
    expect(renameTab(base, T1, " ")).toBe(base);
    expect(removeTab(base, T1)).toEqual([]);
    expect(base).toHaveLength(1);
  });

  it("no pasa del máximo de pestañas", () => {
    let tabs = addTab([], T1, "uno", "p");
    for (let i = 0; i < MAX_TABS + 2; i += 1) tabs = addTab(tabs, `t${i}`, "otra", "p");
    expect(tabs).toHaveLength(MAX_TABS);
  });

  it("agrega, edita, mueve y quita bloques", () => {
    let tabs = removeBlock(addTab([], T1, "Mía", "p"), T1, "p");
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

  it("un bloque desconocido se saltea solo él, no la pestaña", () => {
    const raw = [
      {
        id: T1,
        name: "Buena",
        blocks: [
          { id: "a", type: "text", title: "", text: "hola" },
          { id: "b", type: "del-futuro", title: "" },
          { id: "c", type: "page", title: "" },
        ],
      },
    ];
    expect(readCustomTabs(raw)[0]?.blocks).toEqual([
      { id: "a", type: "text", title: "", text: "hola" },
      { id: "c", type: "page", title: "", pageId: null },
    ]);
  });

  it("todo bloque vacío del menú se vuelve a leer igual", () => {
    const blocks = customBlockTypes.map((type) => emptyBlock(type, type));
    const tabs = [{ id: T1, name: "Todo", blocks }];
    expect(readCustomTabs(tabs)).toEqual(tabs);
  });

  it("junta las páginas que usan los bloques", () => {
    const page = "33333333-3333-4333-8333-333333333333";
    expect(
      pageIdsOf([
        { id: "a", type: "page", title: "", pageId: page },
        { id: "b", type: "page", title: "", pageId: null },
        { id: "c", type: "text", title: "", text: "" },
      ]),
    ).toEqual([page]);
  });
});

describe("etapas", () => {
  const ability = (id: string) => ({ id, name: id, text: "", passive: false });
  const stage = (id: string, ...abilities: string[]) => ({
    id,
    name: id,
    form: "",
    price: "",
    stats: [],
    abilities: abilities.map(ability),
  });
  const block: StagesBlock = {
    id: "b",
    type: "stages",
    title: "Brasa",
    text: "",
    current: "dos",
    stages: [stage("uno", "Chispa"), stage("dos", "Llama"), stage("tres")],
  };

  it("cada etapa conserva las habilidades de las anteriores", () => {
    const { own, kept } = stageAbilities(block, 2);
    expect(own).toEqual([]);
    expect(kept.map((one) => [one.from, one.ability.name])).toEqual([
      [0, "Chispa"],
      [1, "Llama"],
    ]);
    expect(stageAbilities(block, 0).kept).toEqual([]);
  });

  it("sin etapa marcada, o si ya no existe, la actual es la primera", () => {
    expect(currentStageIndex(block)).toBe(1);
    expect(currentStageIndex({ ...block, current: null })).toBe(0);
    expect(currentStageIndex({ ...block, current: "borrada" })).toBe(0);
  });

  it("lo guardado con lo justo se completa", () => {
    const [tab] = readCustomTabs([
      {
        id: T1,
        name: "x",
        blocks: [{ id: "b", type: "stages", title: "", stages: [{ id: "a" }] }],
      },
    ]);
    expect(tab?.blocks[0]).toEqual({
      ...block,
      title: "",
      current: null,
      stages: [{ ...stage("a"), name: "" }],
    });
  });
});
