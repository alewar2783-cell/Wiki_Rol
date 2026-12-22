import { describe, expect, it } from "vitest";
import { pageCount, stepPosition, wikiSections } from "./sections";

const node = (id: string, position: string, kind = "folder", children: Node[] = []): Node => ({
  id,
  position,
  kind,
  children,
});
type Node = { id: string; position: string; kind: string; children: Node[] };

describe("wikiSections", () => {
  it("separa las carpetas de arriba de las páginas sueltas", () => {
    const { sections, loose } = wikiSections([node("a", "a0"), node("b", "a1", "page")]);
    expect(sections.map((one) => one.id)).toEqual(["a"]);
    expect(loose.map((one) => one.id)).toEqual(["b"]);
  });
});

describe("pageCount", () => {
  it("cuenta las páginas de adentro a cualquier profundidad, sin las carpetas", () => {
    const inner = node("c", "a0", "folder", [
      node("d", "a0", "page", [node("e", "a0", "page")]),
      node("f", "a1"),
    ]);
    expect(pageCount([inner])).toBe(2);
    expect(pageCount([])).toBe(0);
  });
});

describe("stepPosition", () => {
  const list = [node("a", "a0"), node("b", "a1"), node("c", "a2")];

  it("mueve un lugar hacia cada lado", () => {
    const before = stepPosition(list, "c", -1) as string;
    expect(before > "a0" && before < "a1").toBe(true);
    const after = stepPosition(list, "a", 1) as string;
    expect(after > "a1" && after < "a2").toBe(true);
  });

  it("no hace nada en la punta ni con una sección que no está", () => {
    expect(stepPosition(list, "a", -1)).toBeNull();
    expect(stepPosition(list, "c", 1)).toBeNull();
    expect(stepPosition(list, "z", 1)).toBeNull();
  });
});
