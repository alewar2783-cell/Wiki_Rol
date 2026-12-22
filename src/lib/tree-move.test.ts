import { describe, expect, it } from "vitest";
import { computeMove, type MovableNode, moveTargets, zoneAt } from "./tree-move";

const node = (id: string, position: string, children: MovableNode[] = []): MovableNode => ({
  id,
  position,
  children,
});

// Lugares(a0) › [Puerto(a0) › [Muelle(a0)], Bosque(a1)] · Mapa(a1) · Suelta(a2)
const tree = (): MovableNode[] => [
  node("lugares", "a0", [node("puerto", "a0", [node("muelle", "a0")]), node("bosque", "a1")]),
  node("mapa", "a1"),
  node("suelta", "a2"),
];

describe("zoneAt", () => {
  it("divide la fila en arriba, centro y abajo", () => {
    expect(zoneAt(2, 20)).toBe("before");
    expect(zoneAt(10, 20)).toBe("inside");
    expect(zoneAt(18, 20)).toBe("after");
  });
});

describe("computeMove", () => {
  it("dentro de un nodo: queda al final de sus hijos", () => {
    const move = computeMove(tree(), "suelta", "lugares", "inside");
    expect(move?.parentId).toBe("lugares");
    expect(move!.position > "a1").toBe(true);
  });

  it("encima de un nodo: entre el anterior y él, con el mismo padre", () => {
    const move = computeMove(tree(), "suelta", "mapa", "before");
    expect(move?.parentId).toBeNull();
    expect(move!.position > "a0" && move!.position < "a1").toBe(true);
  });

  it("debajo del último: al final de esa lista", () => {
    const move = computeMove(tree(), "mapa", "bosque", "after");
    expect(move?.parentId).toBe("lugares");
    expect(move!.position > "a1").toBe(true);
  });

  it("reordenar entre hermanos ignora la posición vieja de la que se mueve", () => {
    // Suelta (a2) pasa encima de Mapa (a1): queda entre Lugares (a0) y Mapa
    const move = computeMove(tree(), "suelta", "mapa", "before");
    expect(move!.position < "a1").toBe(true);
  });

  it("no deja meter una página dentro de sí misma ni de su rama", () => {
    expect(computeMove(tree(), "lugares", "lugares", "inside")).toBeNull();
    expect(computeMove(tree(), "lugares", "muelle", "after")).toBeNull();
  });
});

describe("moveTargets", () => {
  it("ofrece todo el árbol con sangría, menos la propia página y lo que tiene adentro", () => {
    const leaf = (id: string) => ({ id, title: id.toUpperCase(), children: [] });
    const tree = [
      { ...leaf("a"), children: [{ ...leaf("b"), children: [leaf("c")] }, leaf("d")] },
      leaf("e"),
    ];
    expect(moveTargets(tree, "b")).toEqual([
      { id: "a", label: "A" },
      { id: "d", label: "— D" },
      { id: "e", label: "E" },
    ]);
  });
});
