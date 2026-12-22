import { describe, expect, test } from "vitest";
import { filterLoose, type LooseExtras, looseKinds, moveOut, noExtras } from "./loose";

const pages = [{ id: "a" }, { id: "b" }, { id: "c" }];
const extras: LooseExtras = {
  boards: [{ id: "t", title: "Intriga", href: "/t", kind: "tree" }],
  media: { audio: ["b"], image: ["zzz"] },
};

describe("«Sin agrupar»", () => {
  test("solo ofrece los tipos que hay, contando lo que está a la vista", () => {
    expect(looseKinds(pages, extras)).toEqual([
      { kind: "page", count: 3 },
      { kind: "tree", count: 1 },
      { kind: "audio", count: 1 },
    ]);
    expect(looseKinds([], noExtras)).toEqual([]);
  });

  test("filtra por tipo", () => {
    expect(filterLoose(pages, extras, "audio")).toEqual({ pages: [{ id: "b" }], boards: [] });
    expect(filterLoose(pages, extras, "tree").pages).toEqual([]);
    expect(filterLoose(pages, extras, null).boards).toHaveLength(1);
  });

  test("soltar ahí saca la página de su carpeta, al final; si ya estaba suelta, nada", () => {
    const roots = [
      { id: "carpeta", position: "a0", children: [{ id: "x", position: "a0", children: [] }] },
      { id: "suelta", position: "a1", children: [] },
    ];
    const move = moveOut(roots, "x");
    expect(move?.parentId).toBeNull();
    expect(move!.position > "a1").toBe(true);
    expect(moveOut(roots, "suelta")).toBeNull();
  });
});
