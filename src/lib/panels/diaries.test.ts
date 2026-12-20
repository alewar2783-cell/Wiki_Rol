import { describe, expect, it } from "vitest";
import { extractFolder } from "./diaries";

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
