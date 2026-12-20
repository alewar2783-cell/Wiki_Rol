import { describe, expect, it } from "vitest";
import { extractFolder, extractNodes } from "./diaries";

type N = { id: string; children: N[] };
const n = (id: string, children: N[] = []): N => ({ id, children });

describe("extractFolder", () => {
  it("saca la carpeta y devuelve sus entradas", () => {
    const tree = [n("a", [n("b")]), n("diarios", [n("d1"), n("d2")]), n("c")];
    const out = extractFolder(tree, "diarios");
    expect(out.tree.map((x) => x.id)).toEqual(["a", "c"]);
    expect(out.entries.map((x) => x.id)).toEqual(["d1", "d2"]);
  });
  it("la encuentra aunque esté anidada", () => {
    const out = extractFolder([n("a", [n("diarios", [n("d1")])])], "diarios");
    expect(out.tree[0]?.children).toEqual([]);
    expect(out.entries).toHaveLength(1);
  });
  it("sin carpeta (o si no se ve) no toca nada", () => {
    const tree = [n("a")];
    expect(extractFolder(tree, null).tree).toBe(tree);
    expect(extractFolder(tree, "no-esta").entries).toEqual([]);
  });
});

describe("extractNodes", () => {
  it("saca cada nodo con lo que cuelga de él", () => {
    const tree = [n("a"), n("f1", [n("x", [n("notion")]), n("y")])];
    const out = extractNodes(tree, new Set(["x"]));
    expect(out.removed.map((x) => x.id)).toEqual(["x"]);
    expect(out.removed[0]?.children.map((x) => x.id)).toEqual(["notion"]);
    expect(out.tree[1]?.children.map((x) => x.id)).toEqual(["y"]);
  });
  it("una carpeta que queda vacía se va; una que ya estaba vacía se queda", () => {
    const tree = [n("fichas", [n("x")]), n("vacia")];
    const out = extractNodes(tree, new Set(["x"]), () => true);
    expect(out.tree.map((x) => x.id)).toEqual(["vacia"]);
  });
  it("sin ids no toca nada", () => {
    const tree = [n("a")];
    expect(extractNodes(tree, new Set()).tree).toBe(tree);
  });
});
