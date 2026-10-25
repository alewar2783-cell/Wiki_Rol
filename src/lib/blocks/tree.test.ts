import { describe, expect, it } from "vitest";
import {
  childrenMap,
  depthOf,
  descendantsDeepestFirst,
  type FlatBlock,
  flattenTree,
  isInside,
  readingOrder,
  siblingsOf,
} from "./tree";

const b = (
  id: string,
  parentId: string | null,
  position: string,
  type = "paragraph",
): FlatBlock => ({
  id,
  parentId,
  type,
  content: {},
  position,
});

// intro · columnas[ col1[ p1 ] · col2[ p2, p3 ] ] · fin
const page = [
  b("fin", null, "a2"),
  b("cols", null, "a1", "columns"),
  b("intro", null, "a0"),
  b("col2", "cols", "a1", "column"),
  b("col1", "cols", "a0", "column"),
  b("p3", "col2", "a1"),
  b("p2", "col2", "a0"),
  b("p1", "col1", "a0"),
];
const ids = (blocks: FlatBlock[]) => blocks.map((block) => block.id);

describe("árbol de bloques", () => {
  it("ordena los hijos de cada bloque por posición", () => {
    expect(ids(childrenMap(page).get("") ?? [])).toEqual(["intro", "cols", "fin"]);
    expect(ids(siblingsOf(page, "p3"))).toEqual(["p2", "p3"]);
  });

  it("lista los descendientes empezando por los más profundos (para borrar en orden)", () => {
    expect(ids(descendantsDeepestFirst(page, "cols"))).toEqual(["p1", "col1", "p2", "p3", "col2"]);
  });

  it("sabe si un bloque está dentro de otro (para no meter un contenedor en sí mismo)", () => {
    expect(isInside(page, "p2", "cols")).toBe(true);
    expect(isInside(page, "intro", "cols")).toBe(false);
  });

  it("recorre en orden de lectura entrando en los contenedores", () => {
    expect(ids(readingOrder(page))).toEqual([
      "intro",
      "cols",
      "col1",
      "p1",
      "col2",
      "p2",
      "p3",
      "fin",
    ]);
  });

  it("calcula la profundidad", () => {
    expect(depthOf(page, "p2")).toBe(2);
    expect(depthOf(page, "intro")).toBe(0);
  });

  it("convierte el árbol del servidor en lista plana con padres", () => {
    const flat = flattenTree([
      {
        id: "panel",
        type: "panel",
        content: {},
        position: "a0",
        children: [{ id: "x", type: "paragraph", content: {}, position: "a0", children: [] }],
      },
    ]);
    expect(flat.map((block) => `${block.id}<${block.parentId ?? "raíz"}`)).toEqual([
      "panel<raíz",
      "x<panel",
    ]);
  });
});
