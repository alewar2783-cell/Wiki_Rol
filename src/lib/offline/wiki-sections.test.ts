import { describe, expect, it } from "vitest";
import { bareId, isWhole, looseId, offlineSections, wholeId } from "./wiki-sections";

type Node = { id: string; kind: string; title: string; children: Node[] };
const page = (id: string, ...children: Node[]): Node => ({
  id,
  kind: "page",
  title: `T ${id}`,
  children,
});
const folder = (id: string, ...children: Node[]): Node => ({
  ...page(id, ...children),
  kind: "folder",
});

describe("offlineSections", () => {
  it("una página con subpáginas es una sección y se cuenta ella misma", () => {
    expect(offlineSections([page("a", page("b", page("c")))], "w")).toEqual([
      { id: "a", title: "T a", pages: ["a", "b", "c"] },
    ]);
  });

  it("una carpeta no se cuenta, y vacía no se ofrece", () => {
    const tree = [folder("f", page("a"), folder("g", page("b"))), folder("vacía", folder("h"))];
    expect(offlineSections(tree, "w")).toEqual([{ id: "f", title: "T f", pages: ["a", "b"] }]);
  });

  it("las sueltas van juntas al final, también la que solo tiene carpetas vacías", () => {
    const tree = [page("a"), page("b", page("c")), page("d", folder("vacía"))];
    expect(offlineSections(tree, "w")).toEqual([
      { id: "b", title: "T b", pages: ["b", "c"] },
      { id: looseId("w"), title: null, pages: ["a", "d"] },
    ]);
    expect(offlineSections([], "w")).toEqual([]);
  });

  it("reparte cada página una sola vez", () => {
    const tree = [folder("f", page("a", page("b"))), page("c", page("d")), page("e")];
    const pages = offlineSections(tree, "w").flatMap((one) => one.pages);
    expect(pages.sort()).toEqual(["a", "b", "c", "d", "e"]);
  });
});

it("los ids propios se reconocen", () => {
  expect(isWhole(wholeId("w"))).toBe(true);
  expect(isWhole(looseId("w"))).toBe(false);
  expect([wholeId("w"), looseId("w"), "w"].map(bareId)).toEqual(["w", "w", "w"]);
});
